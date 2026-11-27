"""Reproduce Capital Flow JSON. python -m scripts.refresh_financials --help"""
import argparse
import csv
import hashlib
import json
import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from scripts.fetch_financials import download_json, load_cache, utc_now
from scripts.normalize_financials import DataError, normalize_issuer
from scripts.validate_data import validate_dataset

ROOT = Path(__file__).resolve().parents[1]


def attach_data_center(records, path, as_of):
    with Path(path).open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream))
    manual = {}
    for item in rows:
        if item["period_end"] > as_of or item["published_at"] > as_of:
            continue
        key = int(item["fiscal_year"]), item["fiscal_quarter"]
        if key in manual:
            raise DataError("Duplicate manual Data Center period")
        if item["unit"] != "USD_millions" or not item["source_url"].startswith("https://") or not item["verified_at"]:
            raise DataError("Manual source missing unit, URL or verification time")
        manual[key] = item
    result = []
    if len({item["definition_version"] for item in manual.values()}) > 1 or any(not item["definition_version"].strip() for item in manual.values()):
        raise DataError("Incompatible Data Center definition versions; reconcile the full series before publication")
    bases = [row for row in records if row["issuer"] == "NVDA" and row["metric"] == "revenue"]
    matched = {(r["fiscal_year"], r["fiscal_quarter"]) for r in bases}
    for key, item in manual.items():
        if key not in matched:
            bases.append({**bases[-1], "period_start": item["period_start"], "period_end": item["period_end"], "fiscal_year": key[0], "fiscal_quarter": key[1]})
    for revenue in bases:
        item = manual.get((revenue["fiscal_year"], revenue["fiscal_quarter"]))
        if item and (item["period_start"], item["period_end"]) != (revenue["period_start"], revenue["period_end"]):
            raise DataError("Manual disclosure fiscal dates do not match normalized SEC dates")
        result.append({**revenue, "record_id": f'NVDA:data_center_revenue:{revenue["period_end"]}',
            "metric": "data_center_revenue", "value": int(item["value"]) * 1_000_000 if item else None,
            "provenance": "reported", "component_ids": [], "filed_at": None,
            "source_tag": "official_market_platform:Data Center" if item else None,
            "source_url": item["source_url"] if item else "https://investor.nvidia.com/financial-info/quarterly-results/default.aspx",
            "source_document": item["source_document"] if item else None,
            "methodology_note": item["definition_note"] + "; dates matched to SEC fiscal calendar or official latest-quarter release" if item else "No independently verified Data Center disclosure entered for this quarter",
            "missing_reason": None if item else "Manual disclosure coverage not yet verified",
            "manual_verified_at": item["verified_at"] if item else None,
            "source_locator": item["source_locator"] if item else None,
            "published_at": item["published_at"] if item else None,
            "period_source_url": item["period_source_url"] if item else None,
            "original_reported_value": int(item["value"]) if item else None,
            "original_reported_unit": item["unit"] if item else None,
            "definition_version": item["definition_version"] if item else None,
            "retrieved_at": item["verified_at"] if item else revenue["retrieved_at"],
        })
    return result


def publish(dataset, output, now=None, allow_stale=False):
    # No output mutation occurs before every quality check passes.
    validate_dataset(dataset, now=now, allow_stale=allow_stale)
    content = json.dumps(dataset, ensure_ascii=False, allow_nan=False, indent=2).encode("utf-8")
    output = Path(output)
    if output.exists():
        previous = json.loads(output.read_text(encoding="utf-8"))
        validate_dataset(previous, now=now, allow_stale=True)
        candidates = {(r["issuer"], r["metric"], r["period_end"]): r for r in dataset["records"]}
        for row in previous["records"]:
            # Only observations before the new coverage window may roll off.
            if row["value"] is None or row["period_end"] < dataset["coverage"][row["issuer"]]["from"]:
                continue
            candidate = candidates.get((row["issuer"], row["metric"], row["period_end"]))
            if candidate is None or candidate["value"] is None:
                raise DataError(f'Previously verified observation lost: {row["record_id"]}; source review required')
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".json.tmp")
    try:
        temporary.write_bytes(content)
        os.replace(temporary, output)
    finally:
        if temporary.exists():
            temporary.unlink()


def build_dataset(envelopes, configs, manual_path, reconciliation_path, start_date, as_of):
    records, sources, warnings, coverage = [], [], [], {}
    for issuer, config in configs.items():
        normalized, source_rows, notes = normalize_issuer(envelopes[issuer], issuer, config, start_date, as_of)
        records.extend(normalized)
        sources.extend(source_rows)
        warnings.extend(notes)
        ends = sorted({row["period_end"] for row in normalized})
        coverage[issuer] = {"from": ends[0], "through": ends[-1], "quarters": len(ends),
                            "concepts": {metric: sorted({r["source_tag"] for r in normalized if r["metric"] == metric and r["source_tag"]}) for metric in config["metrics"]},
                            "capex_note": config["capex_note"]}
        if (date.fromisoformat(as_of) - date.fromisoformat(ends[-1])).days > 150:
            warnings.append(f"{issuer}: latest reported quarter ended {ends[-1]}, more than 150 days before the requested as-of date")
    records.extend(attach_data_center(records, manual_path, as_of))
    dc_ends = [r["period_end"] for r in records if r["metric"] == "data_center_revenue" and r["value"] is not None]
    if dc_ends and max(dc_ends) > coverage["NVDA"]["through"]:
        warnings.append("NVIDIA Data Center disclosure is newer than consolidated Company Facts coverage; the series have different as-of periods")
    extraction_times = [envelope["retrieved_at"] for envelope in envelopes.values()]
    dataset = {"schema_version": 1, "dataset_version": "", "as_of": as_of,
        "last_successful_update": min(extraction_times), "generated_at": utc_now(),
        "coverage": coverage, "warnings": warnings,
        "source_snapshots": [{"issuer": issuer, **{key: envelope[key] for key in ("url", "retrieved_at", "sha256")}} for issuer, envelope in envelopes.items()],
        "reconciliations": json.loads(Path(reconciliation_path).read_text(encoding="utf-8")),
        "records": sorted(records, key=lambda r: (r["issuer"], r["period_end"], r["metric"])),
        "source_observations": sorted(sources, key=lambda r: r["record_id"]),
    }
    dataset["dataset_version"] = hashlib.sha256(json.dumps({"records": dataset["records"], "source_observations": dataset["source_observations"]}, sort_keys=True).encode()).hexdigest()[:16]
    return dataset


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Use explicitly cached SEC responses, retaining original retrieval timestamps")
    parser.add_argument("--as-of", default=datetime.now(timezone.utc).date().isoformat())
    parser.add_argument("--start", help="First included period end; default five years before as-of")
    parser.add_argument("--cache-dir", type=Path, default=ROOT / ".data-cache")
    parser.add_argument("--output", type=Path, default=ROOT / "public/data/financials.json")
    args = parser.parse_args()
    configs = json.loads((ROOT / "scripts/config/issuers.json").read_text(encoding="utf-8"))
    start = args.start or (date.fromisoformat(args.as_of) - timedelta(days=5 * 365 + 2)).isoformat()
    envelopes = {}
    for issuer, config in configs.items():
        path = args.cache_dir / f"{issuer}.json"
        envelopes[issuer] = load_cache(path) if args.offline else download_json(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{config["cik"]}.json', path)
        print(f"{issuer}: {'cached' if args.offline else 'fetched'}")
    dataset = build_dataset(envelopes, configs, ROOT / "data/manual/nvidia_data_center.csv", ROOT / "data/manual/reconciliations.json", start, args.as_of)
    publish(dataset, args.output)
    print(json.dumps({"version": dataset["dataset_version"], "coverage": dataset["coverage"], "warnings": len(dataset["warnings"])}, indent=2))


if __name__ == "__main__":
    main()
