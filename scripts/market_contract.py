"""Future equity-data contract only. No network adapter or return calculations."""
import math
from typing import Literal, TypedDict
from urllib.parse import urlparse

from scripts.normalize_financials import DataError
from scripts.rates import iso_date, timestamp

TICKERS = ["NVDA", "SOXX", "SPY"]


class DataRights(TypedDict):
    status: Literal["unverified", "verified", "fixture_only"]
    evidence_url: str
    reviewed_at: str
    public_display: bool
    downloadable_json: bool
    derived_series: bool


class MarketSource(TypedDict):
    source_id: str
    provider: str
    source_url: str
    retrieved_at: str
    attribution: str
    rights: DataRights


class AdjustmentPolicy(TypedDict):
    version: str
    kind: Literal["split_and_dividend_adjusted", "split_only", "unadjusted"]
    methodology_url: str
    description: str
    anchor_date: str
    dividend_reinvestment: Literal["provider_adjusted_proxy", "none", "unknown"]


class PriceObservation(TypedDict):
    ticker: Literal["NVDA", "SOXX", "SPY"]
    session_date: str
    currency: Literal["USD"]
    raw_close: float | None
    adjusted_close: float | None
    split_ratio: float
    dividend_cash: float
    missing_reason: str | None
    source_id: str


class CorporateAction(TypedDict):
    ticker: str
    ex_date: str
    kind: Literal["split", "cash_distribution"]
    value: float
    source_url: str


class PriceDataset(TypedDict):
    schema_version: int
    kind: Literal["equity_prices"]
    purpose: Literal["reported", "illustrative_fixture"]
    dataset_version: str
    as_of: str
    tickers: list[str]
    calendar_source_url: str
    expected_sessions: list[str]
    source: MarketSource
    adjustment: AdjustmentPolicy
    observations: list[PriceObservation]
    corporate_actions: list[CorporateAction]


def text(value):
    return isinstance(value, str) and bool(value.strip())


def https(value):
    if not text(value):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.netloc) and not parsed.query and not parsed.username and not parsed.password


def number(value, minimum=0, strict=False):
    return type(value) in (int, float) and math.isfinite(value) and (value > minimum if strict else value >= minimum)


def validate_prices(data, allow_fixture=False):
    try:
        if data["schema_version"] != 1 or data["kind"] != "equity_prices" or data["tickers"] != TICKERS or not text(data["dataset_version"]):
            raise DataError("Unsupported price contract")
        fixture = data["purpose"] == "illustrative_fixture"
        if data["purpose"] not in ("reported", "illustrative_fixture") or (fixture and not allow_fixture):
            raise DataError("Illustrative fixtures cannot be published as market observations")
        end = iso_date(data["as_of"])
        source, adjustment = data["source"], data["adjustment"]
        if not all(text(source[k]) for k in ("source_id", "provider", "attribution")) or not https(source["source_url"]) or not https(data["calendar_source_url"]):
            raise DataError("Missing market source metadata")
        timestamp(source["retrieved_at"])
        rights = source["rights"]
        timestamp(rights["reviewed_at"])
        if not https(rights["evidence_url"]) or any(type(rights[k]) is not bool for k in ("public_display", "downloadable_json", "derived_series")):
            raise DataError("Invalid market-data license evidence")
        if rights["status"] != ("fixture_only" if fixture else "verified") or (not fixture and not all(rights[k] for k in ("public_display", "downloadable_json", "derived_series"))):
            raise DataError("Public display, JSON and derived-series rights must all be verified")
        if not all(text(adjustment[k]) for k in ("version", "description")) or not https(adjustment["methodology_url"]) or adjustment["kind"] not in ("split_and_dividend_adjusted", "split_only", "unadjusted") or adjustment["dividend_reinvestment"] not in ("provider_adjusted_proxy", "none", "unknown"):
            raise DataError("Invalid adjustment policy")
        if iso_date(adjustment["anchor_date"]) > end:
            raise DataError("Adjustment anchor later than dataset cutoff")
        if adjustment["kind"] != "split_and_dividend_adjusted" or adjustment["dividend_reinvestment"] != "provider_adjusted_proxy":
            raise DataError("V1 total-return proxy requires documented split and dividend adjustments")
        sessions = data["expected_sessions"]
        if not sessions or sessions != sorted(set(sessions)) or any(iso_date(day) > end for day in sessions):
            raise DataError("Invalid exchange-session calendar")
        if not fixture and (end-iso_date(sessions[0])).days < 1096:
            raise DataError("Three years plus a prior close required")
        keys, lookup = [], {}
        for row in data["observations"]:
            key = row["ticker"], row["session_date"]
            keys.append(key)
            lookup[key] = row
            if row["currency"] != "USD" or row["source_id"] != source["source_id"] or not number(row["split_ratio"], strict=True) or not number(row["dividend_cash"]):
                raise DataError("Invalid price unit, source or corporate action")
            for field in ("raw_close", "adjusted_close"):
                if row[field] is not None and not number(row[field], strict=True):
                    raise DataError("Prices must be positive and finite")
            missing = row["raw_close"] is None or row["adjusted_close"] is None
            if (missing and not text(row["missing_reason"])) or (not missing and row["missing_reason"] is not None):
                raise DataError("Missing prices require an explanation; never zero-fill")
        if keys != [(ticker, day) for ticker in TICKERS for day in sessions]:
            raise DataError("Missing, duplicate or misordered ticker/session observations")
        actions = set()
        for action in data["corporate_actions"]:
            key = action["ticker"], action["ex_date"]
            kind = action["kind"]
            action_key = (*key, kind)
            row = lookup.get(key)
            if action_key in actions or row is None or kind not in ("split", "cash_distribution") or not number(action["value"], strict=True) or not https(action["source_url"]):
                raise DataError("Invalid or duplicate corporate-action evidence")
            if row["split_ratio" if kind == "split" else "dividend_cash"] != action["value"]:
                raise DataError("Action evidence differs from price observation")
            actions.add(action_key)
        for key, row in lookup.items():
            if (row["split_ratio"] != 1 and (*key, "split") not in actions) or (row["dividend_cash"] != 0 and (*key, "cash_distribution") not in actions):
                raise DataError("Corporate action lacks source evidence")
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise DataError(f"Price contract rejected: {error}") from None
    return {"tickers": TICKERS, "sessions": len(sessions), "purpose": data["purpose"]}
