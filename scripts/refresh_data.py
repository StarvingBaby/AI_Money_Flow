"""All-or-nothing SEC/FRED release, reusing the independently validated adapters.

No offline/network fallback. Run candidates in memory; replace files only after
both sources, regression gates and status serialization pass. Git/Pages are a
separate workflow transaction; a rejected push/build never deploys this release.
"""
import argparse
import copy
import hashlib
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from scripts.fetch_financials import download_json
from scripts.normalize_financials import DataError
from scripts.refresh_financials import ROOT, build_dataset, publish
from scripts.refresh_rates import fetch_rates, publish_rates
from scripts.rates import build_rates, version as rates_version
from scripts.validate_data import validate_dataset
from scripts.rates import validate_rates


def encode(value):
    return (json.dumps(value, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode()


def safe_error(error):
    message = str(error)
    for key in ("SEC_USER_AGENT", "FRED_API_KEY", "GITHUB_TOKEN", "GH_RELEASE_TOKEN"):
        secret = os.environ.get(key)
        if secret:
            message = message.replace(secret, "[redacted]")
    message = re.sub(r"[^\s@]+@[^\s@]+\.[^\s@]+", "[contact redacted]", message)
    message = re.sub(r"(?i)(api_key|token|password)=([^&\s]+)", r"\1=[redacted]", message)
    return f"{type(error).__name__}: {message[:400]}"


def fingerprint(row):
    return {k: v for k, v in row.items() if k != "retrieved_at"}


def financial_version(data):
    return hashlib.sha256(json.dumps({k: data[k] for k in ("records", "source_observations")}, sort_keys=True).encode()).hexdigest()[:16]


def reconcile_financials(old, new, checked_at):
    """Keep first-observed lineage; accept only newer compatible SEC revisions."""
    prior = {r["record_id"]: r for r in old["records"]}
    fresh = {r["record_id"]: r for r in new["records"]}
    revisions = []
    if any(key not in fresh or fresh[key]["value"] is None for key, r in prior.items() if r["value"] is not None):
        raise DataError("Previously verified financial observation lost; no automatic history truncation")
    for row in new["records"]:
        previous = prior.get(row["record_id"])
        if not previous:
            continue
        if previous["value"] != row["value"] and previous["value"] is not None:
            if row["metric"] == "data_center_revenue":
                raise DataError("Manual Data Center correction requires a separate reviewed update")
            if (row["period_start"], row["source_tag"]) != (previous["period_start"], previous["source_tag"]) or not row["filed_at"] or not previous["filed_at"] or row["filed_at"] <= previous["filed_at"]:
                raise DataError("Financial revision needs a newer compatible filing; review required")
            revisions.append({"source": "SEC", "record_id": row["record_id"], "old_value": previous["value"], "new_value": row["value"], "previous_filed_at": previous["filed_at"], "filed_at": row["filed_at"], "previous_source_url": previous["source_url"], "source_url": row["source_url"], "previous_component_ids": previous["component_ids"], "component_ids": row["component_ids"], "checked_at": checked_at})
        if fingerprint(row) == fingerprint(previous):
            row["retrieved_at"] = previous["retrieved_at"]
    # Retain source evidence superseded by a legitimate filing revision.
    sources = {r["record_id"]: copy.deepcopy(r) for r in old["source_observations"]}
    for row in new["source_observations"]:
        previous = sources.get(row["record_id"])
        if previous and fingerprint(previous) != fingerprint(row):
            raise DataError("Stable source ID changed its evidence; review required")
        sources.setdefault(row["record_id"], row)
    new["source_observations"] = sorted(sources.values(), key=lambda r: r["record_id"])
    if new["records"] == old["records"] and new["source_observations"] == old["source_observations"]:
        return copy.deepcopy(old), revisions
    new["dataset_version"] = financial_version(new)
    return new, revisions


def reconcile_rates(old, new, checked_at):
    previous = {r["observation_date"]: r for r in old["observations"]}
    current = {r["observation_date"]: r for r in new["observations"]}
    revisions = []
    for day, row in previous.items():
        candidate = current.get(day)
        if row["yield_percent"] is not None:
            if candidate is None or candidate["yield_percent"] is None:
                raise DataError("Previously verified rate lost; previous release retained")
            if row != candidate:
                revisions.append({"source": "FRED", "observation_date": day, "previous": row, "current": candidate, "source_url": new["source"]["source_url"], "previous_retrieved_at": old["source"]["retrieved_at"], "checked_at": checked_at})
    # An empty weekend extension is not new financial data. Keep its original
    # requested window/hash/timestamps and expose the successful poll in status.
    meaningful = any(r["original_value"] is not None and r != previous.get(day) for day, r in current.items())
    if not meaningful and all(current.get(day) == r for day, r in previous.items()):
        return copy.deepcopy(old), revisions
    new["dataset_version"] = rates_version(new)
    return new, revisions


def make_status(financials, rates, checked_at, previous=None, revisions=(), hashes=None):
    return {"schema_version": 1, "last_successful_source_check": checked_at,
            "sec": {"checked_at": checked_at, "latest_periods": {k: v["through"] for k, v in financials["coverage"].items()}, "dataset_version": financials["dataset_version"]},
            "fred": {"checked_at": checked_at, "latest_observation_date": rates["latest_observation_date"], "dataset_version": rates["dataset_version"]},
            "nvidia_data_center": {"manual_verified_at": max(r["manual_verified_at"] for r in financials["records"] if r.get("manual_verified_at")), "latest_period": max(r["period_end"] for r in financials["records"] if r["metric"] == "data_center_revenue" and r["value"] is not None)},
            "last_checked_source_hashes": hashes or {},
            "revisions": [*(previous or {}).get("revisions", []), *revisions]}


def commit_files(files):
    """Local rollback across all files; Git is the atomic public release boundary."""
    originals = {p: p.read_bytes() if p.exists() else None for p in files}
    try:
        for path, body in files.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_suffix(".json.tmp")
            temporary.write_bytes(body)
            os.replace(temporary, path)
    except BaseException:
        for path, original in originals.items():
            if original is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(original)
        raise
    finally:
        for path in files:
            path.with_suffix(".json.tmp").unlink(missing_ok=True)


def refresh(output=ROOT / "public/data", now=None):
    now = now or datetime.now(timezone.utc)
    checked = now.isoformat(timespec="seconds")
    output = Path(output)
    old_financials = json.loads((output / "financials.json").read_text(encoding="utf-8"))
    old_rates = json.loads((output / "rates.json").read_text(encoding="utf-8"))
    validate_dataset(old_financials, now=now, allow_stale=True)
    validate_rates(old_rates, now=now, allow_stale=True)
    status_path = output / "status.json"
    previous_status = json.loads(status_path.read_text(encoding="utf-8")) if status_path.exists() else None
    configs = json.loads((ROOT / "scripts/config/issuers.json").read_text(encoding="utf-8"))
    # Fixed historical start preserves independent reconciliations and all
    # approved observations instead of allowing a daily rolling cutoff.
    envelopes = {}
    for issuer, config in configs.items():
        print(f"Checking SEC Company Facts: {issuer}", flush=True)
        envelopes[issuer] = download_json(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{config["cik"]}.json', ROOT / ".data-cache" / f"{issuer}.json")
    as_of = now.date().isoformat()
    print("Normalizing and validating fresh SEC evidence", flush=True)
    candidate = build_dataset(envelopes, configs, ROOT / "data/manual/nvidia_data_center.csv", ROOT / "data/manual/reconciliations.json", min(c["from"] for c in old_financials["coverage"].values()), as_of)
    validate_dataset(candidate, now=now)  # Fresh network inputs, before retaining historical retrieval times.
    print("Checking official FRED DGS3MO CSV", flush=True)
    rate_envelope = fetch_rates(old_rates["requested_start"], as_of, "csv", "urllib")
    rate_candidate = build_rates(rate_envelope, old_rates["requested_start"], as_of, now=now)
    financials, financial_revisions = reconcile_financials(old_financials, candidate, checked)
    rates, rate_revisions = reconcile_rates(old_rates, rate_candidate, checked)
    validate_dataset(financials, now=now, allow_stale=True)
    validate_rates(rates, now=now, allow_stale=True)
    status = make_status(financials, rates, checked, previous_status, [*financial_revisions, *rate_revisions], {**{k: e["sha256"] for k, e in envelopes.items()}, "DGS3MO": rate_envelope["sha256"]})
    # Reuse the existing publication gates in a scratch area before mutation.
    import tempfile
    with tempfile.TemporaryDirectory() as folder:
        temp = Path(folder) / "financials.json"
        temp.write_bytes(encode(old_financials))
        publish(financials, temp, now=now, allow_stale=True)
        # Rates freshness was validated on the fresh candidate above; the old
        # byte-identical dataset may intentionally remain an archive on weekends.
        if rates != old_rates:
            rate_temp = Path(folder) / "rates.json"
            rate_temp.write_bytes(encode(old_rates))
            publish_rates(rates, rate_temp, now=now)
    files = {status_path: encode(status)}
    for name, data, previous in (("financials", financials, old_financials), ("rates", rates, old_rates)):
        if data != previous:
            files[output / f"{name}.json"] = encode(data)
    commit_files(files)
    return {"changed_datasets": [p.name for p in files if p != status_path], "revisions": len(financial_revisions) + len(rate_revisions), "source_check": checked}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "public/data")
    args = parser.parse_args()
    try:
        print(json.dumps(refresh(args.output)))
    except (ValueError, KeyError, TypeError, OSError, RuntimeError) as error:
        # Source exceptions may contain request headers or contact information.
        raise SystemExit(f"Refresh rejected; prior release retained. {safe_error(error)}") from None


if __name__ == "__main__":
    main()
