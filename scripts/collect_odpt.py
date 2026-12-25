"""Publish only the ODPT fields used by the static train viewer."""

import argparse
import json
import os
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener


ROOT = Path(__file__).resolve().parents[1]
ROUTES = {
    "keikyu": ("api-challenge.odpt.org", "odpt:operator", "odpt.Operator:Keikyu"),
    "toei": ("api.odpt.org", "odpt:railway", "odpt.Railway:Toei.Asakusa"),
}
FIELDS = {"dc:date"} | {
    f"odpt:{field}" for field in (
        "operator", "railway", "trainNumber", "trainType", "trainTypeTitle", "railDirection",
        "fromStation", "fromStationTitle", "toStation", "toStationTitle", "startingStation",
        "startingStationTitle", "originStation", "originStationTitle", "destinationStation",
        "destinationStationTitle", "terminalStation", "terminalStationTitle", "platformNumber",
        "delay", "trainOwner", "trainOwnerTitle", "carComposition",
    )
}
MAX_BYTES = 2 * 1024 * 1024


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def public_value(value, key):
    if isinstance(value, str):
        return value.replace(key, "[redacted]")
    if isinstance(value, list):
        return [public_value(item, key) for item in value]
    if isinstance(value, dict):
        return {lang: public_value(value[lang], key) for lang in ("ja", "ja-Hrkt", "en") if lang in value}
    return value


def collect(network, key, *, for_diagnostics=False):
    if not key:
        return {"status": "not_configured"}

    host, filter_name, filter_value = ROUTES[network]
    query = urlencode({filter_name: filter_value, "acl:consumerKey": key})
    request = Request(f"https://{host}/api/v4/odpt:Train?{query}", headers={"Accept": "application/json"})
    try:
        with build_opener(NoRedirects()).open(request, timeout=15) as response:
            data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            return {"status": "invalid_response"}
        records = json.loads(data)
        if not isinstance(records, list) or any(not isinstance(row, dict) or "odpt:trainNumber" not in row for row in records):
            return {"status": "invalid_response"}
    except HTTPError as exc:
        return {"status": "http_error", "httpStatus": exc.code}
    except (OSError, ValueError, RecursionError):
        return {"status": "unavailable"}

    return {
        "status": "ok",
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "trains": records if for_diagnostics else [
            {name: public_value(value, key) for name, value in row.items() if name in FIELDS}
            for row in records
        ],
    }


def build_pages(output):
    output = output.resolve()
    web = (ROOT / "web").resolve()
    if output == web or web in output.parents:
        raise ValueError("Use a separate output directory.")
    shutil.copytree(web, output, dirs_exist_ok=True)
    (output / ".nojekyll").touch()
    snapshot_dir = output / "data" / "odpt"
    snapshot_dir.mkdir(parents=True, exist_ok=True)
    for network in ROUTES:
        key = os.environ.get(f"ODPT_{network.upper()}_CONSUMER_KEY", "").strip()
        snapshot = collect(network, key)
        path = snapshot_dir / f"{network}.json"
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps(snapshot, ensure_ascii=False), encoding="utf-8")
        temporary.replace(path)
        print(f"{network}: {snapshot['status']}", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=ROOT / "site")
    build_pages(parser.parse_args().output)


if __name__ == "__main__":
    main()
