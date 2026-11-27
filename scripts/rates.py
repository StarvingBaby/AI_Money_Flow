"""DGS3MO source parsing, calendar normalization and release gates (no risk model)."""
import csv
import hashlib
import io
import json
import math
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from typing import Literal, TypedDict
from urllib.parse import urlparse, parse_qs

from scripts.normalize_financials import DataError

SERIES_URL = "https://fred.stlouisfed.org/series/DGS3MO"
POLICY = {
    "version": "dgs3mo-annual-yield-v1",
    "daily_conversion": "(1 + yield_percent / 100) ** (1 / 252) - 1",
    "conversion_status": "documented_only_not_calculated",
    "sessions_per_year": 252,
    "alignment": "latest_nonmissing_observation_strictly_before_return_date",
    "max_observation_age_calendar_days": 7,
    "vintage": "latest_revised_history_not_point_in_time",
}


class RateObservation(TypedDict):
    observation_date: str
    yield_percent: float | None
    original_value: str | None
    status: Literal["reported", "source_missing", "no_observation"]
    missing_reason: str | None


class RateSource(TypedDict):
    provider: Literal["FRED"]
    source_url: str
    download_url: str
    agency: str
    release: str
    unit: Literal["percent_per_annum"]
    basis: Literal["investment_basis"]
    frequency: Literal["daily"]
    seasonal_adjustment: Literal["not_seasonally_adjusted"]
    transport: Literal["csv", "api"]
    retrieved_at: str
    raw_sha256: str
    rights: Literal["public_domain_citation_requested"]
    license_url: str
    attribution: str


class RatePolicy(TypedDict):
    version: str
    daily_conversion: str
    conversion_status: Literal["documented_only_not_calculated"]
    sessions_per_year: Literal[252]
    alignment: Literal["latest_nonmissing_observation_strictly_before_return_date"]
    max_observation_age_calendar_days: Literal[7]
    vintage: Literal["latest_revised_history_not_point_in_time"]


class RatesDataset(TypedDict):
    schema_version: int
    kind: Literal["risk_free_rates"]
    series_id: Literal["DGS3MO"]
    dataset_version: str
    requested_start: str
    requested_end: str
    generated_at: str
    last_successful_update: str
    latest_observation_date: str
    source: RateSource
    policy: RatePolicy
    observations: list[RateObservation]


def iso_date(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise DataError("Invalid ISO observation date")
    return date.fromisoformat(value)


def timestamp(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise DataError("Source timestamp needs timezone")
    return parsed


def quoted_yield(raw):
    if raw in (".", ""):
        return None
    if not isinstance(raw, str):
        raise DataError("Original yield must be source text")
    try:
        value = Decimal(raw)
    except InvalidOperation:
        raise DataError("Unrecognized FRED yield") from None
    # Broad integrity bounds, not forecast bounds; negative yields are retained.
    if not value.is_finite() or not -100 < value <= 100:
        raise DataError("Invalid percent-per-annum yield")
    return float(value)


def parse_source(body, transport):
    if not isinstance(body, str):
        raise DataError("FRED response must be source text")
    if transport == "csv":
        reader = csv.DictReader(io.StringIO(body.lstrip("\ufeff")))
        if reader.fieldnames not in (["observation_date", "DGS3MO"], ["DATE", "DGS3MO"]):
            raise DataError("FRED CSV has unexpected series/header")
        rows = []
        for row in reader:
            if set(row) != set(reader.fieldnames) or any(v is None for v in row.values()):
                raise DataError("Malformed FRED CSV observation")
            rows.append((row[reader.fieldnames[0]], row["DGS3MO"]))
    elif transport == "api":
        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            raise DataError("Malformed FRED API JSON") from None
        if not isinstance(payload, dict) or not isinstance(payload.get("observations"), list) or type(payload.get("count")) is not int or payload.get("offset") != 0 or payload["count"] != len(payload["observations"]):
            raise DataError("Incomplete/paginated FRED response")
        if any(not isinstance(row, dict) or not isinstance(row.get("date"), str) or not isinstance(row.get("value"), str) for row in payload["observations"]):
            raise DataError("Malformed FRED API observation")
        rows = [(row["date"], row["value"]) for row in payload["observations"]]
    else:
        raise DataError("Unsupported FRED transport")
    parsed = {}
    previous = None
    for day, raw in rows:
        iso_date(day)
        if previous is not None and day <= previous:
            raise DataError("Duplicate or misordered FRED observations")
        quoted_yield(raw)
        parsed[day] = raw
        previous = day
    if not parsed:
        raise DataError("Empty FRED response")
    return parsed


def version(dataset):
    content = {key: dataset[key] for key in ("series_id", "requested_start", "requested_end", "policy", "observations")}
    return hashlib.sha256(json.dumps(content, sort_keys=True, allow_nan=False).encode()).hexdigest()[:16]


def build_rates(envelope, start, end, now=None):
    now = now or datetime.now(timezone.utc)
    first, last = iso_date(start), iso_date(end)
    if first > last or last > now.date() or (last - first).days > 366 * 10:
        raise DataError("Invalid rates request window (maximum ten years)")
    body = envelope["body"]
    if hashlib.sha256(body.encode()).hexdigest() != envelope["sha256"]:
        raise DataError("Raw FRED cache checksum mismatch")
    raw = parse_source(body, envelope["transport"])
    if any(day < start or day > end for day in raw):
        raise DataError("Source dates outside requested window")
    observations = []
    day = first
    while day <= last:
        day_text = day.isoformat()
        original = raw.get(day_text)
        value = quoted_yield(original) if original is not None else None
        status = "reported" if value is not None else "source_missing" if original is not None else "no_observation"
        observations.append({"observation_date": day_text, "yield_percent": value, "original_value": original,
                             "status": status, "missing_reason": None if value is not None else "FRED missing-value marker" if original is not None else "No source observation (weekend, holiday or unreleased/unavailable date); not filled"})
        day += timedelta(days=1)
    known = [r["observation_date"] for r in observations if r["yield_percent"] is not None]
    if not known:
        raise DataError("No usable FRED observations")
    dataset = {
        "schema_version": 1, "kind": "risk_free_rates", "series_id": "DGS3MO", "dataset_version": "",
        "requested_start": start, "requested_end": end, "latest_observation_date": max(known),
        "generated_at": now.isoformat(timespec="seconds"), "last_successful_update": envelope["retrieved_at"],
        "source": {"provider": "FRED", "source_url": SERIES_URL, "download_url": envelope["url"],
                   "agency": "Board of Governors of the Federal Reserve System (US)", "release": "H.15 Selected Interest Rates",
                   "unit": "percent_per_annum", "basis": "investment_basis", "frequency": "daily",
                   "seasonal_adjustment": "not_seasonally_adjusted", "transport": envelope["transport"],
                   "retrieved_at": envelope["retrieved_at"], "raw_sha256": envelope["sha256"],
                   "rights": "public_domain_citation_requested", "license_url": "https://fred.stlouisfed.org/legal/",
                   "attribution": "Board of Governors of the Federal Reserve System (US), DGS3MO, retrieved from FRED, Federal Reserve Bank of St. Louis; https://fred.stlouisfed.org/series/DGS3MO"},
        "policy": dict(POLICY), "observations": observations,
    }
    dataset["dataset_version"] = version(dataset)
    validate_rates(dataset, now=now)
    return dataset


def validate_rates(data, now=None, allow_stale=False):
    now = now or datetime.now(timezone.utc)
    try:
        if data["schema_version"] != 1 or data["kind"] != "risk_free_rates" or data["series_id"] != "DGS3MO" or data["policy"] != POLICY:
            raise DataError("Unsupported rates schema, series or convention")
        source = data["source"]
        for key in ("provider", "source_url", "download_url", "agency", "release", "unit", "basis", "frequency", "seasonal_adjustment", "transport", "retrieved_at", "raw_sha256", "rights", "license_url", "attribution"):
            if not isinstance(source[key], str) or not source[key].strip():
                raise DataError("Invalid rates source metadata")
        url = urlparse(source["download_url"])
        query = parse_qs(url.query, keep_blank_values=True)
        if (source["provider"], source["source_url"], source["unit"], source["basis"], source["frequency"], source["rights"]) != ("FRED", SERIES_URL, "percent_per_annum", "investment_basis", "daily", "public_domain_citation_requested"):
            raise DataError("Wrong rate source, units or basis")
        if source["seasonal_adjustment"] != "not_seasonally_adjusted" or source["license_url"] != "https://fred.stlouisfed.org/legal/":
            raise DataError("Invalid rate adjustment/rights metadata")
        if url.scheme != "https" or url.username or url.password or url.fragment or source["transport"] not in ("api", "csv"):
            raise DataError("Invalid FRED download provenance")
        expected = ("api.stlouisfed.org", "/fred/series/observations", {"series_id": ["DGS3MO"], "file_type": ["json"], "observation_start": [data["requested_start"]], "observation_end": [data["requested_end"]], "limit": ["100000"], "sort_order": ["asc"]}) if source["transport"] == "api" else ("fred.stlouisfed.org", "/graph/fredgraph.csv", {"id": ["DGS3MO"], "cosd": [data["requested_start"]], "coed": [data["requested_end"]]})
        if (url.netloc, url.path, query) != expected:
            raise DataError("FRED URL parameters invalid or credential-bearing")
        if len(source["raw_sha256"]) != 64 or any(c not in "0123456789abcdef" for c in source["raw_sha256"]):
            raise DataError("Missing raw source checksum")
        retrieved = timestamp(source["retrieved_at"])
        if data["last_successful_update"] != source["retrieved_at"] or retrieved > now + timedelta(minutes=5) or timestamp(data["generated_at"]) > now + timedelta(minutes=5):
            raise DataError("Invalid rates freshness metadata")
        if not allow_stale and now - retrieved > timedelta(hours=72):
            raise DataError("FRED source check stale (>72h)")
        start, end = iso_date(data["requested_start"]), iso_date(data["requested_end"])
        rows = data["observations"]
        if start > end or end > now.date() or (end-start).days > 3660 or len(rows) != (end-start).days+1:
            raise DataError("Missing rates calendar periods")
        known = []
        for index, row in enumerate(rows):
            if row["observation_date"] != (start + timedelta(days=index)).isoformat():
                raise DataError("Duplicate, missing or misordered rates date")
            raw = row["original_value"]
            expected_value = quoted_yield(raw) if raw is not None else None
            expected_status = "reported" if expected_value is not None else "source_missing" if raw is not None else "no_observation"
            value = row["yield_percent"]
            if value is not None and (type(value) not in (int, float) or not math.isfinite(value)):
                raise DataError("Nonfinite/invalid rate")
            if value != expected_value or row["status"] != expected_status or (value is None and (not isinstance(row["missing_reason"], str) or not row["missing_reason"])) or (value is not None and row["missing_reason"] is not None):
                raise DataError("Rate differs from original quote or missing status")
            if value is not None:
                known.append(row["observation_date"])
        if not known or max(known) != data["latest_observation_date"] or (end-iso_date(max(known))).days > 7:
            raise DataError("No recent usable FRED observation (seven-day maximum)")
        if (iso_date(min(known))-start).days > 7:
            raise DataError("FRED response omits the beginning of requested history")
        if data["dataset_version"] != version(data):
            raise DataError("Rates content version mismatch")
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise DataError(f"Rates validation failed: {error}") from None
    return {"series_id": "DGS3MO", "calendar_days": len(rows), "reported": len(known), "latest_observation_date": max(known), "dataset_version": data["dataset_version"]}
