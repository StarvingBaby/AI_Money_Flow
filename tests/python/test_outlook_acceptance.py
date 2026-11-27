"""Independent source-lineage reconciliation and Decimal quarterly references."""
import json
import unittest
from datetime import date, timedelta
from decimal import Decimal, localcontext
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class OutlookAcceptanceTests(unittest.TestCase):
    def test_pinned_ttm_reconciles_to_original_source_values(self):
        data = json.loads((ROOT / "public/data/financials.json").read_text(encoding="utf-8"))
        records = {r["record_id"]: r for r in data["records"]}
        sources = {r["record_id"]: r for r in data["source_observations"]}
        metrics = ("revenue", "operating_cash_flow", "cash_capex", "free_cash_flow")
        totals = dict.fromkeys(metrics, 0)
        ends = ("2025-10-26", "2026-01-25", "2026-04-26", "2026-07-26")
        previous = date(2025, 7, 27)
        sequence = 2026 * 4 + 2

        def original_amount(row):
            if row["metric"] == "free_cash_flow":
                ocf, capex = (records[key] for key in row["component_ids"])
                return original_amount(ocf) - original_amount(capex)
            observations = [sources[key] for key in row["component_ids"]]
            for source in observations:
                self.assertEqual(source["unit"], "USD")
                self.assertEqual(source["original"]["val"], source["value"])
            if len(observations) == 1:
                return observations[0]["original"]["val"]
            self.assertEqual(len(observations), 2)
            self.assertEqual(observations[0]["source_tag"], observations[1]["source_tag"])
            return observations[0]["original"]["val"] - observations[1]["original"]["val"]

        for end in ends:
            quarter = [records[f"NVDA:{metric}:{end}"] for metric in metrics]
            self.assertEqual(date.fromisoformat(quarter[0]["period_start"]), previous + timedelta(days=1))
            self.assertEqual(quarter[0]["fiscal_year"] * 4 + int(quarter[0]["fiscal_quarter"][1]), sequence + 1)
            for row in quarter:
                self.assertIsNotNone(row["value"])
                self.assertEqual(row["period_start"], quarter[0]["period_start"])
                self.assertEqual(original_amount(row), row["value"])
                totals[row["metric"]] += row["value"]
            previous, sequence = date.fromisoformat(end), sequence + 1
        self.assertEqual(totals, dict(zip(metrics, (302969000000, 134360000000, 7354000000, 127006000000))))
        self.assertAlmostEqual(totals["free_cash_flow"] / totals["revenue"] * 100, 41.920460509161)

    def test_reference_cash_flows_use_direct_fractional_year_annual_factors(self):
        reference = json.loads((ROOT / "tests/fixtures/outlook_reference.json").read_text())
        with localcontext() as ctx:
            ctx.prec = 45
            for case in reference["cases"]:
                with self.subTest(case=case["name"]):
                    g, m, r = (Decimal(str(case["assumptions"][key])) / 100 for key in ("growth", "margin", "discount"))
                    rows = []
                    for q in range(1, 5):
                        revenue = Decimal(str(case["ttm_revenue"])) / 4 * (1 + g) ** (Decimal(q) / 4)
                        fcf = revenue * m
                        pv = fcf / (1 + r) ** (Decimal(q) / 4)
                        rows.append((revenue, fcf, pv))
                        for key, actual in zip(("revenue", "fcf", "presentValue"), rows[-1]):
                            self.assertLess(abs(actual - Decimal(case["quarters"][q-1][key])), Decimal("1e-35"))
                    for column, key in enumerate(("revenue", "fcf", "presentValue")):
                        self.assertLess(abs(sum(row[column] for row in rows) - Decimal(case[key])), Decimal("1e-35"))


if __name__ == "__main__":
    unittest.main()
