"""Fetch official FRED DGS3MO, validate, then atomically publish static JSON."""
import argparse
import hashlib
import json
import os
import subprocess
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from scripts.normalize_financials import DataError
from scripts.rates import build_rates, iso_date, timestamp, validate_rates

ROOT = Path(__file__).resolve().parents[1]


def source_url(start, end, transport):
    if transport == "api":
        return "https://api.stlouisfed.org/fred/series/observations?" + urlencode({"series_id": "DGS3MO", "file_type": "json", "observation_start": start, "observation_end": end, "limit": 100000, "sort_order": "asc"})
    if transport != "csv":
        raise DataError("Unsupported transport")
    return "https://fred.stlouisfed.org/graph/fredgraph.csv?" + urlencode({"id": "DGS3MO", "cosd": start, "coed": end})


def fetch_rates(start, end, transport="csv", http_client="urllib"):
    url = source_url(start, end, transport)
    request_url = url
    if transport == "api":
        if http_client != "urllib":
            raise DataError("API transport requires urllib so credentials never enter a subprocess command line")
        key = os.environ.get("FRED_API_KEY", "")
        if not key:
            raise DataError("Set FRED_API_KEY in the process environment or an Actions secret for API transport")
        request_url += "&" + urlencode({"api_key": key})
    # Never persist/log the authenticated URL or raw exception (which can contain it).
    failure = "connection failure"
    for attempt in range(3):
        retry = True
        try:
            if http_client == "curl":
                response = subprocess.run(["curl", "--fail", "--silent", "--show-error", "--max-time", "20", "--write-out", "\n%{http_code}", "--user-agent", "AI-Money-Flow-university-research/1.0", request_url], capture_output=True, timeout=25)
                body, _, status = response.stdout.rpartition(b"\n")
                if response.returncode:
                    failure = f"curl exit {response.returncode}, HTTP {status.decode('ascii', errors='ignore')[:3]}"
                    raise OSError("CSV transfer failed")
            elif http_client == "urllib":
                with urlopen(Request(request_url, headers={"User-Agent": "AI-Money-Flow-university-research/1.0", "Accept-Encoding": "identity"}), timeout=20) as response:
                    body = response.read(5_000_001)
            else:
                raise DataError("Unsupported HTTP client")
            if len(body) > 5_000_000:
                raise DataError("FRED response too large")
            return {"url": url, "transport": transport, "retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "sha256": hashlib.sha256(body).hexdigest(), "body": body.decode("utf-8")}
        except HTTPError as error:
            failure = f"HTTP {error.code}"
            retry = error.code in (429, 500, 502, 503, 504)
        except (URLError, TimeoutError, OSError, subprocess.TimeoutExpired):
            pass
        if not retry or attempt == 2:
            raise DataError(f"FRED request failed ({failure}); no rates dataset published (credentials/URLs suppressed)") from None
        time.sleep(2 ** attempt)
    raise DataError("FRED fetch failed")


def publish_rates(dataset, output, now=None):
    validate_rates(dataset, now=now)
    output = Path(output)
    if output.exists():
        previous = json.loads(output.read_text(encoding="utf-8"))
        validate_rates(previous, now=now, allow_stale=True)
        if timestamp(dataset["source"]["retrieved_at"]) < timestamp(previous["source"]["retrieved_at"]) or dataset["requested_end"] < previous["requested_end"]:
            raise DataError("Refusing rates snapshot rollback")
        lookup = {r["observation_date"]: r for r in dataset["observations"]}
        for row in previous["observations"]:
            if row["yield_percent"] is not None and row["observation_date"] >= dataset["requested_start"] and lookup.get(row["observation_date"], {}).get("yield_percent") is None:
                raise DataError("Previously verified rate lost; previous snapshot preserved")
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".json.tmp")
    try:
        temporary.write_text(json.dumps(dataset, ensure_ascii=False, allow_nan=False, indent=2) + "\n", encoding="utf-8")
        os.replace(temporary, output)
    finally:
        if temporary.exists():
            temporary.unlink()


def main():
    now = datetime.now(timezone.utc)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", help="Default: three years plus seven calendar days")
    parser.add_argument("--end", default=now.date().isoformat())
    parser.add_argument("--transport", choices=("csv", "api"), default="csv")
    parser.add_argument("--http-client", choices=("urllib", "curl"), default="urllib", help="curl supports keyless CSV only; useful with the local MinGW TLS runtime")
    parser.add_argument("--offline", action="store_true", help="Use exact cached source with original timestamps; never silently falls back")
    parser.add_argument("--cache", type=Path, default=ROOT / ".data-cache/fred_DGS3MO.json")
    parser.add_argument("--output", type=Path, default=ROOT / "public/data/rates.json")
    args = parser.parse_args()
    start = args.start or (iso_date(args.end) - timedelta(days=3 * 365 + 8)).isoformat()
    envelope = json.loads(args.cache.read_text(encoding="utf-8")) if args.offline else fetch_rates(start, args.end, args.transport, args.http_client)
    if envelope["url"] != source_url(start, args.end, envelope["transport"]):
        raise DataError("Cache request window does not match CLI window")
    dataset = build_rates(envelope, start, args.end, now=now)
    publish_rates(dataset, args.output, now=now)
    if not args.offline:
        args.cache.parent.mkdir(parents=True, exist_ok=True)
        args.cache.write_text(json.dumps(envelope, allow_nan=False), encoding="utf-8")
    print(json.dumps(validate_rates(dataset, now=now)))


if __name__ == "__main__":
    try:
        main()
    except (DataError, OSError, ValueError) as error:
        raise SystemExit(f"Rates refresh aborted: {error}") from None
