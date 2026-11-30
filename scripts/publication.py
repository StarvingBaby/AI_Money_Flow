"""Small release helpers: public run reference, fast-forward commit, live audit."""
import argparse
import base64
import hashlib
import json
import os
import re
import subprocess
import time
from pathlib import Path
from urllib.request import urlopen

from scripts.refresh_data import encode

DATA_FILES = ("financials.json", "rates.json", "status.json")


def stamp():
    # This is NOT a guessed deployment timestamp. The frontend obtains the
    # actual successful workflow completion from GitHub's public Actions API.
    repo, run = os.getenv("GITHUB_REPOSITORY"), os.getenv("GITHUB_RUN_ID")
    receipt = {"schema_version": 1, "repository": repo, "run_id": run,
               "hashes": {name: hashlib.sha256((Path("public/data") / name).read_bytes()).hexdigest() for name in DATA_FILES}}
    (Path("dist/data") / "publication.json").write_bytes(encode(receipt))


def git(*args, **kwargs):
    return subprocess.check_output(["git", *args], text=True, **kwargs).strip()


def commit():
    if os.getenv("REFRESH_DATA") == "true":
        git("add", "--", *(f"public/data/{name}" for name in DATA_FILES))
        if subprocess.run(["git", "diff", "--cached", "--quiet"]).returncode:
            git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", "commit", "-m", "data: refresh validated SEC and FRED snapshots")
    # Normal code pushes also assert branch freshness before deploying.
    revision = git("rev-parse", "HEAD")
    env = os.environ.copy()
    token = env.pop("GH_RELEASE_TOKEN", "")
    if not token:
        raise ValueError("Missing workflow release token")
    auth = base64.b64encode(f"x-access-token:{token}".encode()).decode()
    env.update(GIT_CONFIG_COUNT="1", GIT_CONFIG_KEY_0="http.https://github.com/.extraheader", GIT_CONFIG_VALUE_0=f"AUTHORIZATION: basic {auth}")
    # No retry/rebase/force: a human update during validation aborts this release.
    subprocess.run(["git", "push", "origin", "HEAD:refs/heads/master"], env=env, check=True, capture_output=True)
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
        stream.write(f"revision={revision}\n")


def verify():
    url = os.environ["PAGE_URL"].rstrip("/") + "/"
    if not url.startswith("https://"):
        raise ValueError("Expected HTTPS Pages URL")
    for attempt in range(6):
        try:
            receipt = json.load(urlopen(url + "data/publication.json", timeout=20))
            if receipt["run_id"] != os.environ["GITHUB_RUN_ID"]:
                raise ValueError("Pages still serves an earlier run")
            for name in DATA_FILES:
                body = urlopen(url + "data/" + name, timeout=20).read()
                if hashlib.sha256(body).hexdigest() != receipt["hashes"][name] or json.loads(body) != json.loads((Path("public/data") / name).read_bytes()):
                    raise ValueError("Published dataset mismatch")
            html = urlopen(url, timeout=20).read().decode()
            assets = re.findall(r'(?:src|href)="([^" ]+/assets/[^" ]+)"', html)
            if not assets:
                raise ValueError("No repository assets found")
            from urllib.parse import urljoin
            for asset in assets:
                with urlopen(urljoin(url, asset), timeout=20) as response:
                    if response.status != 200 or "text/html" in response.headers.get("Content-Type", ""):
                        raise ValueError("Broken published asset")
            print("Verified public datasets, release run and JS/CSS assets")
            return
        except (OSError, ValueError, KeyError):
            if attempt == 5:
                raise RuntimeError("Pages publication could not be verified") from None
            time.sleep(10)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("stamp", "commit", "verify"))
    args = parser.parse_args()
    try:
        {"stamp": stamp, "commit": commit, "verify": verify}[args.command]()
    except subprocess.CalledProcessError:
        raise SystemExit("Release push rejected; no force/rebase performed and this run will not deploy.") from None
