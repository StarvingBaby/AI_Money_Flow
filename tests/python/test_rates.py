"""Offline rates release gates. Synthetic fixtures never enter public data."""
import copy
import hashlib
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from scripts.normalize_financials import DataError
from scripts.rates import build_rates, parse_source, quoted_yield, validate_rates, version
from scripts.refresh_rates import fetch_rates, main, publish_rates, source_url

ROOT = Path(__file__).resolve().parents[2]
NOW = datetime(2025, 1, 7, 12, tzinfo=timezone.utc)
START, END = "2024-12-30", "2025-01-06"


def envelope(body=None):
    body = body if body is not None else (ROOT / "tests/fixtures/rates.csv").read_text()
    return {"url": source_url(START, END, "csv"), "transport": "csv", "body": body,
            "retrieved_at": NOW.isoformat(), "sha256": hashlib.sha256(body.encode()).hexdigest()}


class RatesTests(unittest.TestCase):
    def test_curl_body_excludes_diagnostic_status_and_errors_are_redacted(self):
        body = envelope()['body'].encode()
        with patch('scripts.refresh_rates.subprocess.run') as run:
            run.return_value.returncode = 0
            run.return_value.stdout = body + b'\n200'
            result = fetch_rates(START,END,'csv','curl')
            self.assertEqual(result['body'].encode(),body)
            self.assertEqual(result['sha256'],hashlib.sha256(body).hexdigest())
            run.return_value.returncode = 22
            run.return_value.stdout = b'\n403'
            with patch('scripts.refresh_rates.time.sleep'), self.assertRaisesRegex(DataError,'HTTP 403'):
                fetch_rates(START,END,'csv','curl')

    def setUp(self):
        self.data = build_rates(envelope(), START, END, now=NOW)

    def test_original_quotes_units_zero_negative_and_calendar_gaps(self):
        rows = self.data["observations"]
        self.assertEqual(len(rows), 8)
        self.assertEqual([r["status"] for r in rows], ["reported", "reported", "source_missing", "reported", "source_missing", "no_observation", "no_observation", "reported"])
        self.assertEqual((rows[1]["yield_percent"], rows[1]["original_value"]), (0.0, "0.00"))
        self.assertEqual(rows[-1]["yield_percent"], -0.1)
        self.assertTrue(all(r["yield_percent"] is None for r in rows[4:7]))
        self.assertEqual(self.data["source"]["unit"], "percent_per_annum")
        self.assertEqual(self.data["policy"]["conversion_status"], "documented_only_not_calculated")
        self.assertNotIn("daily_rate", rows[0])

    def test_api_and_csv_observations_are_equivalent_and_pagination_rejected(self):
        body = envelope()["body"]
        parsed = parse_source(body, "csv")
        payload = {"count": len(parsed), "offset": 0, "observations": [{"date": k, "value": v} for k, v in parsed.items()]}
        self.assertEqual(parsed, parse_source(json.dumps(payload), "api"))
        payload["count"] += 1
        with self.assertRaises(DataError): parse_source(json.dumps(payload), "api")
        for malformed in ('[]', '<html>error</html>', '{"count":1,"offset":0,"observations":[null]}'):
            with self.assertRaises(DataError): parse_source(malformed, "api")

    def test_invalid_source_rows_and_empty_responses_fail(self):
        for body in ("DATE,WRONG\n2025-01-01,1", "<html>error</html>", "DATE,DGS3MO\n", "DATE,DGS3MO\n2025-01-01,1\n2025-01-01,1", "DATE,DGS3MO\n2025-01-02,1\n2025-01-01,1", "DATE,DGS3MO\n2025-02-30,1"):
            with self.subTest(body=body), self.assertRaises(ValueError): parse_source(body, "csv")
        for raw in ("NaN", "Infinity", "-100", "101", "N/A"):
            with self.subTest(raw=raw), self.assertRaises(DataError): quoted_yield(raw)

    def test_duplicates_gaps_wrong_units_malformed_metadata_and_fabricated_fill_fail(self):
        for mutate in (
            lambda d: d["observations"].pop(),
            lambda d: d["observations"].__setitem__(1, d["observations"][0]),
            lambda d: d["source"].update(unit="decimal"),
            lambda d: d["source"].update(attribution={}),
            lambda d: d["observations"][5].update(yield_percent=0),
            lambda d: d["observations"][0].update(yield_percent=float("inf")),
            lambda d: d["policy"].update(alignment="same_day"),
        ):
            data = copy.deepcopy(self.data)
            mutate(data)
            with self.assertRaises(DataError): validate_rates(data, now=NOW)

    def test_stale_future_and_checksum_fail_without_relabeling(self):
        with self.assertRaisesRegex(DataError, "stale"): validate_rates(self.data, now=NOW+timedelta(days=4))
        validate_rates(self.data, now=NOW+timedelta(days=4), allow_stale=True)
        with self.assertRaises(DataError): validate_rates(self.data, now=NOW-timedelta(hours=1))
        bad = envelope()
        bad["body"] += "2025-01-07,4.0\n"
        with self.assertRaisesRegex(DataError, "checksum"): build_rates(bad, START, END, now=NOW)

    def test_outdated_or_truncated_history_rejected(self):
        with self.assertRaises(DataError): build_rates(envelope("DATE,DGS3MO\n2024-12-30,4.0\n"), START, "2025-01-10", now=NOW+timedelta(days=5))
        with self.assertRaises(DataError): build_rates(envelope("DATE,DGS3MO\n2025-01-06,4.0\n"), "2024-12-01", END, now=NOW)

    def test_publication_loss_and_invalid_candidate_leave_previous_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "rates.json"
            publish_rates(self.data, output, now=NOW)
            before = output.read_bytes()
            changed = copy.deepcopy(self.data)
            changed["observations"][0].update(yield_percent=None, original_value=".", status="source_missing", missing_reason="Source removed value")
            changed["dataset_version"] = version(changed)
            validate_rates(changed, now=NOW)
            with self.assertRaisesRegex(DataError, "Previously verified"): publish_rates(changed, output, now=NOW)
            self.assertEqual(before, output.read_bytes())
            changed["observations"].pop()
            with self.assertRaises(DataError): publish_rates(changed, output, now=NOW)
            self.assertEqual(before, output.read_bytes())

    def test_publication_rejects_older_source_check_without_touching_previous_file(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "rates.json"
            publish_rates(self.data, output, now=NOW)
            before = output.read_bytes()
            older = copy.deepcopy(self.data)
            older["source"]["retrieved_at"] = (NOW-timedelta(hours=1)).isoformat()
            older["last_successful_update"] = older["source"]["retrieved_at"]
            validate_rates(older, now=NOW)
            with self.assertRaisesRegex(DataError, "rollback"):
                publish_rates(older, output, now=NOW)
            self.assertEqual(before, output.read_bytes())

    def test_source_failure_never_publishes_and_retries_are_bounded(self):
        with patch("scripts.refresh_rates.urlopen", side_effect=URLError("unavailable")) as fetch, patch("scripts.refresh_rates.time.sleep"):
            with self.assertRaises(DataError): fetch_rates(START, END)
            self.assertEqual(fetch.call_count, 3)
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "rates.json"
            output.write_bytes(b"previous valid snapshot")
            with patch("sys.argv", ["rates", "--start", START, "--end", END, "--output", str(output)]), patch("scripts.refresh_rates.fetch_rates", side_effect=DataError("source failed")):
                with self.assertRaises(DataError): main()
            self.assertEqual(output.read_bytes(), b"previous valid snapshot")

    def test_api_key_is_environment_only_and_never_in_metadata_or_errors(self):
        payload = json.dumps({"count": 1, "offset": 0, "observations": [{"date": END, "value": "4.0"}]}).encode()
        with patch.dict("os.environ", {"FRED_API_KEY": "synthetic-test-key"}), patch("scripts.refresh_rates.urlopen") as fetch:
            fetch.return_value.__enter__.return_value.read.return_value = payload
            result = fetch_rates(START, END, "api")
            self.assertNotIn("synthetic-test-key", json.dumps(result))
            self.assertNotIn("api_key", result["url"])
            self.assertIn("api_key=synthetic-test-key", fetch.call_args.args[0].full_url)
            fetch.side_effect = HTTPError("https://host/?api_key=synthetic-test-key", 401, "secret", None, None)
            with self.assertRaises(DataError) as error: fetch_rates(START, END, "api")
            self.assertNotIn("synthetic-test-key", str(error.exception))
        with patch.dict("os.environ", {}, clear=True), self.assertRaisesRegex(DataError, "FRED_API_KEY"):
            fetch_rates(START, END, "api")

    def test_explicit_offline_replay_retains_timestamp_and_content_version(self):
        with tempfile.TemporaryDirectory() as folder:
            cache, output = Path(folder)/"source.json", Path(folder)/"rates.json"
            cache.write_text(json.dumps(envelope()))
            with patch("sys.argv", ["rates", "--start", START, "--end", END, "--offline", "--cache", str(cache), "--output", str(output)]), patch("scripts.refresh_rates.datetime") as clock, patch("scripts.refresh_rates.fetch_rates") as fetch, redirect_stdout(io.StringIO()):
                clock.now.return_value = NOW
                main()
                fetch.assert_not_called()
            rebuilt = json.loads(output.read_text())
            self.assertEqual(rebuilt["last_successful_update"], NOW.isoformat())
            self.assertEqual(rebuilt["dataset_version"], self.data["dataset_version"])

    def test_committed_real_rates_snapshot_is_valid_and_has_three_years(self):
        path = ROOT / "public/data/rates.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        report = validate_rates(data, allow_stale=True)
        self.assertGreaterEqual(report["reported"], 700)
        self.assertGreaterEqual(report["calendar_days"], 1096)


if __name__ == "__main__":
    unittest.main()
