import copy
import json
import unittest
from pathlib import Path
from scripts.market_contract import validate_prices
from scripts.normalize_financials import DataError

ROOT = Path(__file__).resolve().parents[2]


class PriceContractTests(unittest.TestCase):
    def setUp(self):
        self.fixture = json.loads((ROOT / "tests/fixtures/market_prices.json").read_text())

    def test_synthetic_fixture_requires_explicit_test_permission(self):
        self.assertEqual(validate_prices(self.fixture, allow_fixture=True)["sessions"], 3)
        with self.assertRaisesRegex(DataError, "fixtures cannot be published"):
            validate_prices(self.fixture)

    def test_license_cannot_be_inferred_from_access_or_fixture_relabeling(self):
        self.fixture["purpose"] = "reported"
        with self.assertRaisesRegex(DataError, "rights must all be verified"):
            validate_prices(self.fixture)
        self.fixture["source"]["rights"].update(status="verified", public_display=True, downloadable_json=False, derived_series=True)
        with self.assertRaisesRegex(DataError, "rights must all be verified"):
            validate_prices(self.fixture)

    def test_duplicate_missing_sessions_invalid_values_and_unverified_adjustments_fail(self):
        for mutate in (
            lambda d: d["observations"].pop(),
            lambda d: d["observations"].append(d["observations"][0]),
            lambda d: d["observations"][0].update(currency="EUR"),
            lambda d: d["observations"][0].update(adjusted_close=0),
            lambda d: d["observations"][0].update(raw_close=float("nan")),
            lambda d: d["observations"][0].update(raw_close=None),
            lambda d: d["adjustment"].update(kind="split_only"),
            lambda d: d["adjustment"].update(dividend_reinvestment="unknown"),
            lambda d: d["corporate_actions"].pop(),
            lambda d: d["corporate_actions"][0].update(value=10),
            lambda d: d["source"].update(source_url="https://host/data?api_key=not-a-real-key"),
        ):
            data = copy.deepcopy(self.fixture)
            mutate(data)
            with self.assertRaises(DataError): validate_prices(data, allow_fixture=True)

    def test_missing_adjusted_price_stays_unavailable_with_reason(self):
        row = self.fixture["observations"][0]
        row.update(adjusted_close=None, missing_reason="Provider observation unavailable")
        validate_prices(self.fixture, allow_fixture=True)


if __name__ == "__main__":
    unittest.main()
