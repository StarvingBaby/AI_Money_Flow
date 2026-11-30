"""Synthetic accounting fixtures plus independent real-snapshot reconciliations.

No synthetic fixture is exported to public/data.
"""
import copy
import csv
import json
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch

from scripts.fetch_financials import load_cache
from scripts.normalize_financials import DataError, derive_quarter, normalize_issuer, select_latest
from scripts.refresh_financials import attach_data_center, main, publish
from scripts.validate_data import validate_dataset

ROOT = Path(__file__).resolve().parents[2]
CONFIGS = json.loads((ROOT / "scripts/config/issuers.json").read_text())


def fixture():
    """FY2024 Microsoft-shaped, deliberately tiny synthetic values."""
    facts = {}
    for metric, values in {"revenue": [100, 220, 360, 520], "operating_cash_flow": [30, 70, 120, 180], "cash_capex": [10, 25, 45, 70]}.items():
        tag = CONFIGS["MSFT"]["metrics"][metric][0]
        rows = []
        for i, end in enumerate(["2023-09-30", "2023-12-31", "2024-03-31", "2024-06-30"]):
            rows.append({"start": "2023-07-01", "end": end, "val": values[i],
                         "accn": f"0000789019-24-00000{i}", "filed": f"2024-0{i+1}-30" if i < 2 else f"2024-0{i+3}-30",
                         "fy": 2024, "fp": ["Q1", "Q2", "Q3", "FY"][i], "form": "10-K" if i == 3 else "10-Q"})
        facts[tag] = {"label": tag, "units": {"USD": rows}}
    # Dates only need to be after the source end; no future-filed facts admitted.
    for concept in facts.values():
        for row in concept["units"]["USD"]:
            row["filed"] = {"2023-09-30": "2023-10-30", "2023-12-31": "2024-01-30", "2024-03-31": "2024-04-30", "2024-06-30": "2024-07-30"}[row["end"]]
    return {"url": "https://data.sec.gov/api/xbrl/companyfacts/CIK0000789019.json", "retrieved_at": "2024-08-01T00:00:00+00:00", "data": {"cik": 789019, "facts": {"us-gaap": facts}}}


class NormalizationTests(unittest.TestCase):
    def normalized(self, envelope=None):
        return normalize_issuer(envelope or fixture(), "MSFT", CONFIGS["MSFT"], "2023-01-01", "2024-08-01")

    def test_ytd_to_quarters_and_q4(self):
        records, sources, warnings = self.normalized()
        self.assertEqual(warnings, [])
        self.assertEqual([r["value"] for r in records if r["metric"] == "operating_cash_flow"], [30, 40, 50, 60])
        self.assertEqual([r["value"] for r in records if r["metric"] == "cash_capex"], [10, 15, 20, 25])
        self.assertEqual([r["value"] for r in records if r["metric"] == "free_cash_flow"], [20, 25, 30, 35])
        self.assertTrue(any(s["original"]["val"] == 180 for s in sources))

    def test_fiscal_dates_and_reported_calculated_status(self):
        records, _, _ = self.normalized()
        revenue = [r for r in records if r["metric"] == "revenue"]
        self.assertEqual((revenue[0]["fiscal_year"], revenue[0]["fiscal_quarter"], revenue[0]["period_start"]), (2024, "Q1", "2023-07-01"))
        self.assertEqual(revenue[-1]["period_start"], "2024-04-01")
        self.assertEqual([r["provenance"] for r in revenue], ["reported", "calculated", "calculated", "calculated"])

    def test_comparative_filing_labels_do_not_relabel_period(self):
        data = fixture()
        for concept in data["data"]["facts"]["us-gaap"].values():
            for row in concept["units"]["USD"]:
                row["fy"] = 2025
        records, _, _ = self.normalized(data)
        self.assertEqual({r["fiscal_year"] for r in records}, {2024})

    def test_missing_cumulative_predecessor_is_null_not_full_ytd(self):
        data = fixture()
        tag = CONFIGS["MSFT"]["metrics"]["cash_capex"][0]
        data["data"]["facts"]["us-gaap"][tag]["units"]["USD"].pop(1)
        records, _, warnings = self.normalized(data)
        q3 = next(r for r in records if r["metric"] == "cash_capex" and r["fiscal_quarter"] == "Q3")
        self.assertIsNone(q3["value"])
        self.assertTrue(q3["missing_reason"])
        self.assertTrue(warnings)

    def test_duplicate_frames_deduplicate_but_conflicts_fail(self):
        data = fixture()
        tag = CONFIGS["MSFT"]["metrics"]["cash_capex"][0]
        rows = data["data"]["facts"]["us-gaap"][tag]["units"]["USD"]
        rows.append({**rows[0], "frame": "CY2023Q3"})
        self.assertEqual(len(self.normalized(data)[0]), 16)
        rows.append({**rows[0], "val": 999})
        with self.assertRaises(DataError):
            self.normalized(data)

    def test_changed_later_prior_ytd_is_not_subtracted(self):
        _, sources, _ = self.normalized()
        ocf = sorted((s for s in sources if s["metric"] == "operating_cash_flow"), key=lambda s: s["period_end"])
        prior = ocf[0]
        revised = {**prior, "value": 35, "filed_at": "2024-07-31"}
        value, _, reason = derive_quarter(ocf[1], [prior, revised])
        self.assertIsNone(value)
        self.assertIn("revised", reason)

    def test_latest_filing_selected_not_obsolete_priority(self):
        _, sources, _ = self.normalized()
        row = sources[0]
        self.assertEqual(select_latest([row, {**row, "filed_at": "2024-08-01", "priority": 1, "value": 123}])["value"], 123)

    def test_negative_spending_requires_review(self):
        data = fixture()
        tag = CONFIGS["MSFT"]["metrics"]["cash_capex"][0]
        data["data"]["facts"]["us-gaap"][tag]["units"]["USD"][0]["val"] = -10
        with self.assertRaises(DataError):
            self.normalized(data)

    def test_direct_quarter_cannot_hide_newer_ytd_revision(self):
        for cumulative in (70, 90):
            with self.subTest(cumulative=cumulative):
                data = fixture()
                tag = CONFIGS["MSFT"]["metrics"]["operating_cash_flow"][0]
                rows = data["data"]["facts"]["us-gaap"][tag]["units"]["USD"]
                rows.append({**rows[1], "start": "2023-10-01", "val": 40})
                rows.append({**rows[1], "val": cumulative, "filed": "2024-08-01", "accn": "revised-ytd"})
                if cumulative == 90:
                    with self.assertRaisesRegex(DataError, "revision conflict"):
                        self.normalized(data)
                else:
                    records, _, _ = self.normalized(data)
                    q2 = next(r for r in records if r["metric"] == "operating_cash_flow" and r["fiscal_quarter"] == "Q2")
                    self.assertEqual((q2["value"], q2["provenance"]), (40, "reported"))

    def test_newer_direct_quarter_and_matching_revised_ytd_are_accepted(self):
        data = fixture()
        tag = CONFIGS["MSFT"]["metrics"]["operating_cash_flow"][0]
        rows = data["data"]["facts"]["us-gaap"][tag]["units"]["USD"]
        rows.extend([{**rows[1], "val": 90, "filed": "2024-08-01", "accn": "new-ytd"},
                     {**rows[1], "start": "2023-10-01", "val": 60, "filed": "2024-08-01", "accn": "new-direct"}])
        records, _, _ = self.normalized(data)
        self.assertEqual(next(r["value"] for r in records if r["metric"] == "operating_cash_flow" and r["fiscal_quarter"] == "Q2"), 60)

    def test_latest_direct_disclosure_is_not_replaced_by_same_filing_rounded_subtraction(self):
        data = fixture()
        tag = CONFIGS["MSFT"]["metrics"]["revenue"][0]
        rows = data["data"]["facts"]["us-gaap"][tag]["units"]["USD"]
        rows.append({**rows[1], "start": "2023-10-01", "val": 119})
        records, _, _ = self.normalized(data)
        q2 = next(r for r in records if r["metric"] == "revenue" and r["fiscal_quarter"] == "Q2")
        self.assertEqual((q2["value"], q2["provenance"]), (119, "reported"))

    def test_direct_quarter_does_not_hide_later_prior_ytd_revision(self):
        data = fixture()
        tag = CONFIGS["MSFT"]["metrics"]["operating_cash_flow"][0]
        rows = data["data"]["facts"]["us-gaap"][tag]["units"]["USD"]
        rows.append({**rows[1], "start": "2023-10-01", "val": 40})
        rows.append({**rows[0], "val": 35, "filed": "2024-08-01", "accn": "revised-prior"})
        with self.assertRaisesRegex(DataError, "revision conflict"):
            self.normalized(data)


class SnapshotValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.snapshot = json.loads((ROOT / "public/data/financials.json").read_text(encoding="utf-8"))
        cls.now = datetime.fromisoformat(cls.snapshot["last_successful_update"]) + timedelta(hours=1)
        # A refreshed release may retain first-retrieved historical evidence.
        # Validate that real archive, then give the test-only mutation copy a
        # controlled fresh source clock for the separate freshness failure cases.
        validate_dataset(cls.snapshot, now=cls.now, allow_stale=True)
        for source in cls.snapshot["source_observations"]:
            source["retrieved_at"] = cls.snapshot["last_successful_update"]

    def validate(self, data):
        return validate_dataset(data, now=self.now)

    def test_real_snapshot_and_independent_reconciliations(self):
        report = self.validate(self.snapshot)
        self.assertEqual(set(report), {"NVDA", "MSFT", "GOOGL", "META"})
        self.assertTrue(all(item["quarters"] >= 12 for item in report.values()))
        self.assertEqual(len(self.snapshot["reconciliations"]), 4)

    def test_duplicate_and_missing_quarter_fail(self):
        data = copy.deepcopy(self.snapshot)
        data["records"].append(data["records"][0])
        with self.assertRaises(DataError): self.validate(data)
        data = copy.deepcopy(self.snapshot)
        data["records"].append({**data["records"][0], "record_id": "different-id-same-quarter"})
        with self.assertRaises(DataError): self.validate(data)
        data = copy.deepcopy(self.snapshot)
        victim = next(r for r in data["records"] if r["issuer"] == "MSFT" and r["metric"] == "revenue")
        data["records"] = [r for r in data["records"] if not (r["issuer"] == "MSFT" and r["period_end"] == victim["period_end"])]
        with self.assertRaises(DataError): self.validate(data)

    def test_currency_and_scale_fail(self):
        for key, value in [("currency", "EUR"), ("scale", "millions")]:
            data = copy.deepcopy(self.snapshot)
            data["records"][0][key] = value
            with self.assertRaises(DataError): self.validate(data)

    def test_malformed_rendered_metadata_is_rejected(self):
        for group, key, value in [("source_observations", "source_tag", {}), ("source_observations", "accession", []),
                                  ("source_observations", "filed_at", "2024-02-30"), ("records", "methodology_note", {}),
                                  ("records", "source_document", []), ("records", "component_ids", [{}])]:
            with self.subTest(group=group, key=key):
                data = copy.deepcopy(self.snapshot)
                data[group][0][key] = value
                with self.assertRaises(DataError): self.validate(data)

    def test_fcf_parent_identity_period_and_order(self):
        for mode in ("self", "duplicate", "wrong_metric", "wrong_period", "reversed", "missing"):
            with self.subTest(mode=mode):
                data = copy.deepcopy(self.snapshot)
                fcf = next(r for r in data["records"] if r["metric"] == "free_cash_flow")
                parents = fcf["component_ids"]
                if mode == "self": parents[0] = fcf["record_id"]
                elif mode == "duplicate": parents[1] = parents[0]
                elif mode == "wrong_metric": parents[0] = next(r["record_id"] for r in data["records"] if r["issuer"] == fcf["issuer"] and r["period_end"] == fcf["period_end"] and r["metric"] == "revenue")
                elif mode == "wrong_period": parents[0] = next(r["record_id"] for r in data["records"] if r["issuer"] == fcf["issuer"] and r["period_end"] != fcf["period_end"] and r["metric"] == "operating_cash_flow")
                elif mode == "reversed": parents.reverse()
                else: parents[0] = "unknown"
                with self.assertRaises(DataError): self.validate(data)

    def test_publication_blocks_verified_value_loss_and_preserves_bytes(self):
        for omission in (False, True):
            with self.subTest(omission=omission), tempfile.TemporaryDirectory() as directory:
                output = Path(directory) / "financials.json"
                previous = json.dumps(self.snapshot).encode()
                output.write_bytes(previous)
                candidate = copy.deepcopy(self.snapshot)
                for row in candidate["records"]:
                    if row["issuer"] == "MSFT" and row["period_end"] == candidate["coverage"]["MSFT"]["through"] and row["metric"] in ("cash_capex", "free_cash_flow"):
                        row.update(value=None, missing_reason="Source unavailable during refresh")
                if omission:
                    candidate = copy.deepcopy(self.snapshot)
                    latest = max(r["period_end"] for r in candidate["records"] if r["metric"] == "data_center_revenue")
                    candidate["records"] = [r for r in candidate["records"] if not (r["metric"] == "data_center_revenue" and r["period_end"] == latest)]
                self.validate(candidate)  # Candidate-alone checks cannot detect loss.
                with self.assertRaisesRegex(DataError, "Previously verified"):
                    publish(candidate, output, now=self.now)
                self.assertEqual(output.read_bytes(), previous)

    def test_publication_allows_known_gaps_and_intentional_window_rolloff(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "financials.json"
            publish(self.snapshot, output, now=self.now)
            candidate = copy.deepcopy(self.snapshot)
            issuer = "MSFT"
            first = candidate["coverage"][issuer]["from"]
            candidate["records"] = [r for r in candidate["records"] if not (r["issuer"] == issuer and r["period_end"] == first)]
            candidate["coverage"][issuer]["quarters"] -= 1
            candidate["coverage"][issuer]["from"] = min(r["period_end"] for r in candidate["records"] if r["issuer"] == issuer)
            publish(candidate, output, now=self.now)
            self.assertEqual(json.loads(output.read_text())["records"], candidate["records"])

    def test_incompatible_manual_definition_is_rejected_at_both_gates(self):
        data = copy.deepcopy(self.snapshot)
        next(r for r in data["records"] if r["metric"] == "data_center_revenue" and r["value"] is not None)["definition_version"] = "incompatible"
        with self.assertRaisesRegex(DataError, "definition versions"): self.validate(data)
        with tempfile.TemporaryDirectory() as directory:
            manual = ROOT / "data/manual/nvidia_data_center.csv"
            with manual.open(newline="", encoding="utf-8") as stream:
                rows = list(csv.DictReader(stream))
            rows[0]["definition_version"] = "incompatible"
            bad = Path(directory) / "manual.csv"
            with bad.open("w", newline="", encoding="utf-8") as stream:
                writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
                writer.writeheader()
                writer.writerows(rows)
            with self.assertRaisesRegex(DataError, "definition versions"):
                attach_data_center(self.snapshot["records"], bad, "2026-11-27")

    def test_deployment_runs_browser_checks_before_artifact_upload(self):
        workflow = (ROOT / ".github/workflows/deploy.yml").read_text()
        self.assertLess(workflow.index("npm run build"), workflow.index("npx playwright install --with-deps chrome"))
        self.assertLess(workflow.index("npx playwright install --with-deps chrome"), workflow.index("npm run test:browser"))
        self.assertLess(workflow.index("npm run test:browser"), workflow.index("actions/upload-pages-artifact@"))
        self.assertNotIn("continue-on-error", workflow)

    def test_fcf_arithmetic_and_source_unit_fail(self):
        data = copy.deepcopy(self.snapshot)
        next(r for r in data["records"] if r["metric"] == "free_cash_flow" and r["value"] is not None)["value"] += 1
        with self.assertRaises(DataError): self.validate(data)
        data = copy.deepcopy(self.snapshot)
        data["source_observations"][0]["unit"] = "EUR"
        with self.assertRaises(DataError): self.validate(data)

    def test_incorrect_fiscal_sequence_fails(self):
        data = copy.deepcopy(self.snapshot)
        next(r for r in data["records"] if r["metric"] == "revenue" and r["fiscal_quarter"] == "Q2")["fiscal_quarter"] = "Q4"
        with self.assertRaises(DataError): self.validate(data)

    def test_stale_snapshot_and_cache_fail_without_relabeling(self):
        with self.assertRaises(DataError): validate_dataset(self.snapshot, now=self.now + timedelta(days=4))
        data = copy.deepcopy(self.snapshot)
        data["source_observations"][0]["retrieved_at"] = (self.now - timedelta(days=4)).isoformat()
        with self.assertRaises(DataError): self.validate(data)

    def test_invalid_candidate_preserves_previous_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "financials.json"
            output.write_bytes(b"previous validated dataset")
            data = copy.deepcopy(self.snapshot)
            data["records"].append(data["records"][0])
            with self.assertRaises(DataError): publish(data, output, now=self.now)
            self.assertEqual(output.read_bytes(), b"previous validated dataset")

    def test_manual_disclosures_are_scaled_and_publication_cutoff_is_respected(self):
        manual = ROOT / "data/manual/nvidia_data_center.csv"
        values = attach_data_center(self.snapshot["records"], manual, "2026-11-26")
        self.assertEqual(sum(r["value"] is not None for r in values), 11)
        latest = max(values, key=lambda r: r["period_end"])
        self.assertEqual(latest["value"], latest["original_reported_value"] * 1_000_000)
        self.assertEqual(latest["published_at"], "2026-11-17")
        self.assertTrue(all(r["value"] is None for r in attach_data_center(self.snapshot["records"], manual, "2025-01-01")))
        with tempfile.TemporaryDirectory() as directory:
            bad = Path(directory) / "manual.csv"
            with manual.open(newline="", encoding="utf-8") as stream:
                rows = list(csv.DictReader(stream))
            with bad.open("w", newline="", encoding="utf-8") as stream:
                writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
                writer.writeheader()
                writer.writerows([*rows, rows[0]])
            with self.assertRaises(DataError): attach_data_center(self.snapshot["records"], bad, "2026-11-26")

    def test_unavailable_source_preserves_previous_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "financials.json"
            output.write_bytes(b"previous validated dataset")
            with patch("sys.argv", ["refresh", "--output", str(output)]), patch("scripts.refresh_financials.download_json", side_effect=RuntimeError("unavailable")):
                with self.assertRaises(RuntimeError): main()
            self.assertEqual(output.read_bytes(), b"previous validated dataset")
            with self.assertRaises(FileNotFoundError): load_cache(Path(directory) / "missing.json")


if __name__ == "__main__":
    unittest.main()
