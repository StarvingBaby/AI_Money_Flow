"""Standalone release gate: python -m scripts.validate_data [path]."""
import argparse
import json
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from scripts.normalize_financials import DataError, days

CORE = {"revenue", "operating_cash_flow", "cash_capex", "free_cash_flow"}
ISSUERS = {"NVDA", "MSFT", "GOOGL", "META"}


def validate_metadata(dataset):
    """Validate consumed metadata before indexing, comparing or rendering it."""
    def text(value):
        return isinstance(value, str) and bool(value.strip())

    def iso_date(value):
        if not text(value) or date.fromisoformat(value).isoformat() != value:
            raise DataError("Invalid date metadata")

    def timestamp(value):
        if not text(value) or datetime.fromisoformat(value).tzinfo is None:
            raise DataError("Invalid timestamp metadata")

    def strings(row, required, nullable=()):
        if not isinstance(row, dict):
            raise DataError("Invalid metadata object")
        for key in required:
            if not text(row.get(key)):
                raise DataError(f"Invalid metadata: {key}")
        for key in nullable:
            if row.get(key) is not None and not text(row[key]):
                raise DataError(f"Invalid metadata: {key}")

    try:
        strings(dataset, ("dataset_version", "as_of", "generated_at", "last_successful_update"))
        iso_date(dataset["as_of"])
        for key in ("generated_at", "last_successful_update"):
            timestamp(dataset[key])
        if not isinstance(dataset.get("warnings"), list) or not all(text(v) for v in dataset["warnings"]):
            raise DataError("Invalid warnings metadata")
        for issuer in ISSUERS:
            coverage = dataset["coverage"][issuer]
            strings(coverage, ("from", "through", "capex_note"))
            iso_date(coverage["from"])
            iso_date(coverage["through"])
            if type(coverage["quarters"]) is not int or not isinstance(coverage["concepts"], dict) or any(not isinstance(v, list) or not all(text(tag) for tag in v) for v in coverage["concepts"].values()):
                raise DataError("Invalid coverage metadata")
        for row in dataset["records"]:
            strings(row, ("record_id", "issuer", "metric", "period_end", "fiscal_quarter", "source_url", "provenance", "methodology_note", "retrieved_at"),
                    ("source_tag", "source_document", "missing_reason", "definition_version", "source_locator"))
            if row["metric"] not in CORE | {"data_center_revenue"} or row["provenance"] not in ("reported", "calculated") or type(row["fiscal_year"]) is not int or row["fiscal_quarter"] not in ("Q1", "Q2", "Q3", "Q4"):
                raise DataError("Invalid record metadata")
            iso_date(row["period_end"])
            for key in ("period_start", "filed_at", "published_at"):
                if row.get(key) is not None:
                    iso_date(row[key])
            timestamp(row["retrieved_at"])
            if row.get("manual_verified_at") is not None:
                timestamp(row["manual_verified_at"])
            if row.get("period_source_url") is not None and (not text(row["period_source_url"]) or not row["period_source_url"].startswith("https://")):
                raise DataError("Invalid period source URL")
            if not isinstance(row["component_ids"], list) or not all(text(v) for v in row["component_ids"]):
                raise DataError("Invalid component metadata")
        for source in dataset["source_observations"]:
            strings(source, ("record_id", "issuer", "metric", "source_tag", "source_label", "filed_at", "accession", "form", "source_url", "retrieved_at"))
            if source["issuer"] not in ISSUERS or source["metric"] not in CORE - {"free_cash_flow"} or type(source["value"]) is not int or not source["source_url"].startswith("https://www.sec.gov/Archives/"):
                raise DataError("Invalid source metadata")
            for key in ("period_start", "period_end", "filed_at"):
                iso_date(source[key])
            timestamp(source["retrieved_at"])
            if not isinstance(source["original"], dict) or type(source["original"].get("val")) is not int or (source["original"].get("start"), source["original"].get("end")) != (source["period_start"], source["period_end"]):
                raise DataError("Invalid original source metadata")
    except (KeyError, TypeError, ValueError) as error:
        raise DataError(f"Financial metadata failed validation: {error}") from error


def validate_dataset(dataset, now=None, allow_stale=False, min_quarters=12):
    now = now or datetime.now(timezone.utc)
    validate_metadata(dataset)
    if dataset.get("schema_version") != 1 or not dataset.get("records"):
        raise DataError("Missing or unsupported financial dataset")
    retrieved = datetime.fromisoformat(dataset["last_successful_update"])
    if retrieved.tzinfo is None or retrieved > now + timedelta(minutes=5):
        raise DataError("Invalid extraction timestamp")
    if now - retrieved > timedelta(hours=72) and not allow_stale:
        raise DataError("Source snapshot is stale (>72 hours); refresh or explicitly validate an archived snapshot")
    records = dataset["records"]
    lookup = {}
    economic_keys = set()
    periods = defaultdict(dict)
    source_lookup = {source["record_id"]: source for source in dataset["source_observations"]}
    if len(source_lookup) != len(dataset["source_observations"]):
        raise DataError("Duplicate source observation IDs")
    for source in source_lookup.values():
        if source["unit"] != "USD" or source["value"] != source["original"]["val"]:
            raise DataError("Original source amount/unit mismatch")
        age = now - datetime.fromisoformat(source["retrieved_at"])
        if age > timedelta(hours=72) and not allow_stale:
            raise DataError("A source cache is stale; cached retrieval times must not be relabeled as fresh")
    for row in records:
        if row["record_id"] in lookup:
            raise DataError("Duplicate normalized record")
        lookup[row["record_id"]] = row
        economic_key = row["issuer"], row["metric"], row["period_end"]
        if economic_key in economic_keys:
            raise DataError("Duplicate issuer/metric/quarter, even with different record IDs")
        economic_keys.add(economic_key)
        if row["issuer"] not in ISSUERS or row["currency"] != "USD" or row["scale"] != "raw_usd":
            raise DataError("Invalid issuer, currency or scale")
        if row["period_type"] != "quarter" or not row["source_url"].startswith("https://"):
            raise DataError("Missing period/source provenance")
        if row["period_end"] > dataset["as_of"] or (row.get("filed_at") and row["filed_at"] > dataset["as_of"]) or (row.get("published_at") and row["published_at"] > dataset["as_of"]):
            raise DataError("Observation is later than the declared as-of cutoff")
        value = row["value"]
        if value is None:
            if not row.get("missing_reason"):
                raise DataError("Null without a missing-data explanation")
        elif not isinstance(value, int) or isinstance(value, bool):
            raise DataError("Money must be finite integer USD")
        if row["period_start"] and not 70 <= days(row["period_start"], row["period_end"]) <= 110:
            raise DataError("Not a standalone quarterly period")
        if value is not None and not row["period_start"]:
            raise DataError("Known amount without exact period start")
        if row["metric"] == "cash_capex" and value is not None and value < 0:
            raise DataError("Negative spending")
        if row["metric"] == "data_center_revenue" and value is not None:
            if row["issuer"] != "NVDA" or row["provenance"] != "reported" or row.get("original_reported_unit") != "USD_millions" or row.get("original_reported_value", -1) * 1_000_000 != value or not row.get("manual_verified_at") or not row.get("source_locator"):
                raise DataError("Invalid manual Data Center provenance/units")
            if not row.get("definition_version"):
                raise DataError("Missing Data Center definition version")
        if row["metric"] in CORE:
            periods[row["issuer"]].setdefault(row["period_end"], {})[row["metric"]] = row
    if set(periods) != ISSUERS:
        raise DataError("Missing issuer series")
    if set(lookup) & set(source_lookup):
        raise DataError("Source and normalized IDs must be disjoint")
    definitions = {r["definition_version"] for r in records if r["metric"] == "data_center_revenue" and r["value"] is not None}
    if len(definitions) > 1:
        raise DataError("Incompatible Data Center definition versions")
    for issuer, by_end in periods.items():
        declared = dataset.get("coverage", {}).get(issuer, {})
        if (declared.get("quarters"), declared.get("from"), declared.get("through")) != (len(by_end), min(by_end), max(by_end)):
            raise DataError(f"{issuer}: declared coverage does not match actual periods")
        if len(by_end) < min_quarters:
            raise DataError(f"{issuer}: fewer than {min_quarters} verified quarter periods")
        previous = None
        valid_quarters = 0
        for end, metrics in sorted(by_end.items()):
            if set(metrics) != CORE:
                raise DataError(f"{issuer} {end}: missing metric record (use explicit null for known gaps)")
            revenue = metrics["revenue"]
            if any((r["period_start"], r["period_end"], r["fiscal_year"], r["fiscal_quarter"]) != (revenue["period_start"], revenue["period_end"], revenue["fiscal_year"], revenue["fiscal_quarter"]) for r in metrics.values()):
                raise DataError("Quarterly metric periods/fiscal labels disagree")
            sequence = revenue["fiscal_year"] * 4 + int(revenue["fiscal_quarter"][1])
            if previous:
                prev_sequence, prev_end = previous
                if sequence != prev_sequence + 1:
                    raise DataError(f"{issuer}: missing or misordered fiscal quarter")
                if revenue["period_start"] != (date.fromisoformat(prev_end) + timedelta(days=1)).isoformat():
                    raise DataError(f"{issuer}: quarter gap or overlap")
            previous = sequence, end
            if all(row["value"] is not None for row in metrics.values()):
                valid_quarters += 1
            ocf, capex, fcf = [metrics[key] for key in ("operating_cash_flow", "cash_capex", "free_cash_flow")]
            expected = ocf["value"] - capex["value"] if ocf["value"] is not None and capex["value"] is not None else None
            if fcf["value"] != expected or fcf["provenance"] != "calculated":
                raise DataError(f"{issuer}: invalid FCF arithmetic/provenance")
        if valid_quarters < min_quarters:
            raise DataError(f"{issuer}: insufficient complete quarters")
    for row in records:
        components = row.get("component_ids", [])
        if row["metric"] == "free_cash_flow":
            if len(components) != 2 or len(set(components)) != 2 or row["record_id"] in components or not all(key in lookup for key in components):
                raise DataError("Broken FCF lineage")
            if [lookup[key]["metric"] for key in components] != ["operating_cash_flow", "cash_capex"]:
                raise DataError("FCF parents must be OCF then cash CapEx")
            if any((lookup[key]["issuer"], lookup[key]["period_start"], lookup[key]["period_end"]) != (row["issuer"], row["period_start"], row["period_end"]) for key in components):
                raise DataError("FCF components have incompatible periods")
        elif row["metric"] != "data_center_revenue":
            if row["value"] is None:
                continue
            if not components or not all(key in source_lookup for key in components):
                raise DataError("Broken raw-source lineage")
            sources = [source_lookup[key] for key in components]
            if any((s["issuer"], s["metric"], s["unit"]) != (row["issuer"], row["metric"], "USD") for s in sources):
                raise DataError("Source lineage belongs to a different issuer/metric/unit")
            if len(sources) == 1:
                source = sources[0]
                if row["provenance"] != "reported" or (row["value"], row["period_start"], row["period_end"]) != (source["value"], source["period_start"], source["period_end"]):
                    raise DataError("Reported quarter does not match its source duration/value")
            elif len(sources) == 2:
                current, prior = sources
                if row["provenance"] != "calculated" or current["value"] - prior["value"] != row["value"]:
                    raise DataError("Invalid cumulative subtraction")
                if current["period_start"] != prior["period_start"] or current["source_tag"] != prior["source_tag"] or current["period_end"] != row["period_end"]:
                    raise DataError("Incompatible cumulative source periods/concepts")
                if (date.fromisoformat(prior["period_end"]) + timedelta(days=1)).isoformat() != row["period_start"]:
                    raise DataError("YTD used as a standalone quarter")
            else:
                raise DataError("Unexpected source-component count")
    for check in dataset.get("reconciliations", []):
        if not check.get("source_url", "").startswith("https://") or not check.get("verified_at"):
            raise DataError("Independent reconciliation lacks evidence")
        for metric, expected in check["expected_usd"].items():
            key = f'{check["issuer"]}:{metric}:{check["period_end"]}'
            if key not in lookup or lookup[key]["value"] != expected:
                raise DataError(f"Independent reconciliation failed: {key}")
    if {r["issuer"] for r in dataset.get("reconciliations", [])} != ISSUERS:
        raise DataError("At least one independently reconciled period per issuer is required")
    return {issuer: {"quarters": len(rows), "from": min(rows), "through": max(rows)} for issuer, rows in sorted(periods.items())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", default="public/data/financials.json")
    parser.add_argument("--allow-stale", action="store_true", help="Validate an archived snapshot without claiming current freshness")
    args = parser.parse_args()
    data = json.loads(Path(args.path).read_text(encoding="utf-8"))
    print(json.dumps(validate_dataset(data, allow_stale=args.allow_stale), indent=2))


if __name__ == "__main__":
    main()
