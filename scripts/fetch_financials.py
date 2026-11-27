"""SEC-only fetch adapter. Local raw cache includes retrieval times and hashes.

Network failures never silently fall back to cache. Use --offline explicitly.
"""
import hashlib
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def download_json(url, destination, user_agent=None):
    user_agent = user_agent or os.environ.get("SEC_USER_AGENT", "")
    if not re.search(r"[^\s@]+@[^\s@]+\.[^\s@]+", user_agent):
        raise ValueError("Configure SEC_USER_AGENT with project name and a genuine contact email; it is never exported.")
    if not url.startswith("https://data.sec.gov/"):
        raise ValueError("SEC adapter only accepts data.sec.gov endpoints")
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(3):
        try:
            time.sleep(0.55)  # <2 requests/sec, including across issuer requests
            with urlopen(Request(url, headers={"User-Agent": user_agent, "Accept-Encoding": "identity"}), timeout=45) as response:
                body = response.read()
            parsed = json.loads(body)
            if not isinstance(parsed, dict):
                raise ValueError("SEC response is not a JSON object")
            envelope = {"url": url, "retrieved_at": utc_now(), "sha256": hashlib.sha256(body).hexdigest(), "data": parsed}
            temporary = destination.with_suffix(".tmp")
            temporary.write_text(json.dumps(envelope), encoding="utf-8")
            temporary.replace(destination)
            return envelope
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise RuntimeError(f"SEC returned HTTP {error.code}; no dataset published") from error
        except (URLError, TimeoutError):
            if attempt == 2:
                raise RuntimeError("SEC connection failed; no dataset published")
        time.sleep(2 ** (attempt + 1))
    raise RuntimeError("Unreachable fetch state")


def load_cache(path):
    envelope = json.loads(Path(path).read_text(encoding="utf-8"))
    if not all(key in envelope for key in ("url", "retrieved_at", "sha256", "data")):
        raise ValueError(f"Incomplete raw cache: {path}")
    return envelope
