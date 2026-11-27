"""Validate a rates snapshot without fetching data or changing freshness."""
import argparse
import json
from pathlib import Path
from scripts.rates import validate_rates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", default="public/data/rates.json")
    parser.add_argument("--allow-stale", action="store_true")
    args = parser.parse_args()
    print(json.dumps(validate_rates(json.loads(Path(args.path).read_text(encoding="utf-8")), allow_stale=args.allow_stale), indent=2))


if __name__ == "__main__":
    main()
