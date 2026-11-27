"""Duration-aware SEC normalization using exact integer dollars.

`fy` and `fp` belong to a filing, including comparative facts. Fiscal periods are
reconstructed from actual cumulative start/end dates, not those filing labels.
"""
import hashlib
from collections import defaultdict
from datetime import date, timedelta


class DataError(ValueError):
    pass


def days(start, end):
    return (date.fromisoformat(end) - date.fromisoformat(start)).days + 1


def stable_id(*parts):
    return hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:24]


def quarter_number(duration):
    for quarter, (low, high) in enumerate(((70, 110), (150, 205), (240, 300), (330, 385)), 1):
        if low <= duration <= high:
            return quarter
    return None


def observations(companyfacts, issuer, config, metric, retrieved_at, as_of):
    taxonomy = companyfacts.get("facts", {}).get("us-gaap", {})
    result = []
    # Explicitly ordered per-issuer mappings. A fallback is visible in source_tag.
    for priority, tag in enumerate(config["metrics"][metric]):
        concept = taxonomy.get(tag, {})
        for fact in concept.get("units", {}).get("USD", []):
            if fact.get("form") not in ("10-Q", "10-K", "10-Q/A", "10-K/A"):
                continue
            if not fact.get("start") or fact["filed"] > as_of or fact["end"] > as_of:
                continue
            if not isinstance(fact["val"], int) or isinstance(fact["val"], bool):
                raise DataError(f"{issuer}/{tag}: monetary fact is not integer USD")
            observation = {
                "record_id": stable_id(issuer, tag, fact["start"], fact["end"], fact["accn"], fact["val"]),
                "issuer": issuer, "metric": metric, "value": fact["val"], "unit": "USD",
                "period_start": fact["start"], "period_end": fact["end"],
                "filed_at": fact["filed"], "accession": fact["accn"], "form": fact["form"],
                "source_tag": f"us-gaap:{tag}", "source_label": concept.get("label", tag),
                "source_url": f'https://www.sec.gov/Archives/edgar/data/{int(config["cik"])}/{fact["accn"].replace("-", "")}/',
                "retrieved_at": retrieved_at, "priority": priority,
                "original": fact.copy(),
            }
            result.append(observation)
    # Duplicate SEC frames do not imply duplicate economic observations.
    return list({row["record_id"]: row for row in result}.values())


def select_latest(rows):
    if not rows:
        return None
    latest_date = max(row["filed_at"] for row in rows)
    latest = [row for row in rows if row["filed_at"] == latest_date]
    priority = min(row["priority"] for row in latest)
    latest = [row for row in latest if row["priority"] == priority]
    if len({row["value"] for row in latest}) != 1:
        raise DataError("Ambiguous conflicting latest facts for the same duration")
    return sorted(latest, key=lambda row: row["accession"])[-1]


def derive_quarter(current, previous_versions):
    """Subtract comparable YTD durations; reject a subsequent changed prior YTD.

    A later filing of an unchanged prior value is safe. If it changed after the
    current observation was filed, the two bases cannot be established as equal.
    Cross-filing, same-concept differencing is explicit in methodology metadata.
    """
    prior = select_latest(previous_versions)
    if not prior:
        return None, [], "Preceding cumulative period is missing"
    if prior["period_start"] != current["period_start"] or prior["source_tag"] != current["source_tag"]:
        return None, [], "Incompatible cumulative fiscal start or concept"
    before = select_latest([row for row in previous_versions if row["filed_at"] <= current["filed_at"]])
    if prior["filed_at"] > current["filed_at"] and (not before or prior["value"] != before["value"]):
        return None, [], "Prior cumulative value revised after current filing; compatible basis unavailable"
    if not 70 <= days((date.fromisoformat(prior["period_end"]) + timedelta(days=1)).isoformat(), current["period_end"]) <= 110:
        return None, [], "Subtraction does not produce a standalone quarter"
    return current["value"] - prior["value"], [current, prior], None


def normalize_issuer(envelope, issuer, config, start_date, as_of):
    if int(envelope["data"].get("cik", -1)) != int(config["cik"]):
        raise DataError(f"{issuer}: unexpected CIK")
    by_metric = {metric: observations(envelope["data"], issuer, config, metric, envelope["retrieved_at"], as_of)
                 for metric in ("revenue", "operating_cash_flow", "cash_capex")}
    # OCF supplies actual fiscal-year-start anchors. Only cumulative contexts are
    # admitted: shorter individual Q2/Q3 disclosures must not become fiscal starts.
    starts = set()
    for row in by_metric["operating_cash_flow"]:
        duration = days(row["period_start"], row["period_end"])
        if duration >= 150 and quarter_number(duration):
            starts.add(row["period_start"])
        elif quarter_number(duration) == 1 and row["original"].get("fp") == "Q1":
            starts.add(row["period_start"])
    # Remove spurious standalone starts if they fall inside a known fiscal year.
    starts = {s for s in starts if not any(0 < days(other, s) - 1 < 330 for other in starts)}
    records, warnings, all_sources = [], [], {}
    for fiscal_start in sorted(starts):
        if date.fromisoformat(fiscal_start) < date.fromisoformat(start_date) - timedelta(days=385):
            continue
        fiscal_year = date.fromisoformat(fiscal_start).year + config["fiscal_year_offset"]
        calendar = {}
        for row in by_metric["operating_cash_flow"]:
            if row["period_start"] == fiscal_start:
                quarter = quarter_number(days(fiscal_start, row["period_end"]))
                if quarter:
                    calendar.setdefault(quarter, set()).add(row["period_end"])
        for row in by_metric["revenue"]:
            if 70 <= days(row["period_start"], row["period_end"]) <= 110:
                elapsed = days(fiscal_start, row["period_end"])
                quarter = quarter_number(elapsed)
                if quarter:
                    calendar.setdefault(quarter, set()).add(row["period_end"])
        for quarter, ends in sorted(calendar.items()):
            if len(ends) != 1:
                raise DataError(f"{issuer} FY{fiscal_year} Q{quarter}: conflicting period end dates")
            end = next(iter(ends))
            if end < start_date:
                continue
            previous_end = next(iter(calendar[quarter - 1])) if quarter - 1 in calendar and len(calendar[quarter - 1]) == 1 else None
            start = fiscal_start if quarter == 1 else (date.fromisoformat(previous_end) + timedelta(days=1)).isoformat() if previous_end else None
            for metric, rows in by_metric.items():
                direct = select_latest([r for r in rows if r["period_start"] == start and r["period_end"] == end]) if start else None
                current = select_latest([r for r in rows if r["period_start"] == fiscal_start and r["period_end"] == end])
                prior_rows = [r for r in rows if r["period_start"] == fiscal_start and r["period_end"] == previous_end]
                components, reason, value = [], None, None
                if direct and 70 <= days(direct["period_start"], end) <= 110:
                    # A newer comparative YTD must not be hidden by an older
                    # direct quarter. Conflicting bases require source review.
                    # A direct quarter in the latest filing remains authoritative:
                    # separately rounded YTD tables need not subtract exactly.
                    if current and quarter > 1 and max([current["filed_at"], *[r["filed_at"] for r in prior_rows]]) > direct["filed_at"]:
                        implied, _, conflict = derive_quarter(current, prior_rows)
                        if conflict or current["source_tag"] != direct["source_tag"] or implied != direct["value"]:
                            raise DataError(f"{issuer} {end} {metric}: standalone/cumulative revision conflict; {conflict or 'reconcile filing bases before publication'}")
                    value, components = direct["value"], [direct]
                else:
                    if current and quarter > 1 and start:
                        value, components, reason = derive_quarter(current, prior_rows)
                    else:
                        reason = "Standalone or compatible cumulative source is missing"
                if metric == "cash_capex" and value is not None and value < 0:
                    raise DataError(f"{issuer} {end}: negative cash CapEx; investigate sign/concept")
                source = components[0] if components else None
                record = {
                    "record_id": f"{issuer}:{metric}:{end}", "issuer": issuer, "metric": metric,
                    "value": value, "currency": "USD", "scale": "raw_usd",
                    "period_start": start, "period_end": end, "period_type": "quarter",
                    "fiscal_year": fiscal_year, "fiscal_quarter": f"Q{quarter}",
                    "filed_at": max((c["filed_at"] for c in components), default=None),
                    "source_url": source["source_url"] if source else envelope["url"],
                    "source_document": source["accession"] if source else None,
                    "source_tag": source["source_tag"] if source else None,
                    "provenance": "reported" if len(components) == 1 else "calculated",
                    "component_ids": [c["record_id"] for c in components],
                    "methodology_note": "Standalone reported duration" if len(components) == 1 else "Current cumulative value minus prior cumulative value; same fiscal start/concept, no conflicting subsequent revision" if components else reason,
                    "missing_reason": reason, "retrieved_at": envelope["retrieved_at"],
                }
                records.append(record)
                for component in components:
                    all_sources[component["record_id"]] = component
                if reason:
                    warnings.append(f"{issuer} {end} {metric}: {reason}")
            quarter_records = {r["metric"]: r for r in records if r["period_end"] == end}
            ocf, capex = quarter_records["operating_cash_flow"], quarter_records["cash_capex"]
            fcf = {**ocf, "record_id": f"{issuer}:free_cash_flow:{end}", "metric": "free_cash_flow",
                   "value": ocf["value"] - capex["value"] if ocf["value"] is not None and capex["value"] is not None else None,
                   "provenance": "calculated", "source_tag": None,
                   "filed_at": max((r["filed_at"] for r in (ocf, capex) if r["filed_at"]), default=None),
                   "component_ids": [ocf["record_id"], capex["record_id"]],
                   "methodology_note": "Operating cash flow minus cash CapEx; common simplified FCF, not a GAAP line item",
                   "missing_reason": None if ocf["value"] is not None and capex["value"] is not None else "OCF or cash CapEx unavailable"}
            records.append(fcf)
    if not records:
        raise DataError(f"{issuer}: no quarterly history normalized")
    return records, list(all_sources.values()), warnings
