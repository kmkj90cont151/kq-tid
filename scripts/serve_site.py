from __future__ import annotations

import argparse
import functools
import json
import re
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse
from urllib.request import Request, build_opener, urlopen

from build_site import ROOT, build_site
from collect_odpt import NoRedirects, build_pages
from keikyu_local_core import (
    KEIKYU_LOCATION_TIMETABLE_ENDPOINT,
    KEIKYU_TIMETABLE_ROUTE_CODES,
    normalize_timetable_payload,
)

PUBLIC_KEIKYU_SNAPSHOT = "https://keikyu-proxy.takuma3017.workers.dev/api/odpt/keikyu/trains"

ALLOWED_PROXY_PREFIXES = (
    "https://app-kq.net/api/",
    "https://zaisen.tid-keisei.jp/data/",
    "https://zaisen.tid-keisei.jp/config/",
)


class LocalSiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, keikyu_timetable=False, export_keikyu_timetables=False, **kwargs):
        self.keikyu_timetable = keikyu_timetable
        self.export_keikyu_timetables = export_keikyu_timetables
        super().__init__(*args, **kwargs)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if self.keikyu_timetable and parsed.path == "/api/local/keikyu/timetable":
            self.handle_keikyu_timetable(parsed)
            return
        if self.keikyu_timetable and parsed.path == "/api/local/keikyu/snapshot":
            try:
                self.send_json(read_keikyu_json(PUBLIC_KEIKYU_SNAPSHOT), cors=False)
            except (OSError, ValueError):
                self.send_json({"error": "公開ODPTスナップショットを取得できませんでした。"}, 502, cors=False)
            return
        if parsed.path == "/proxy":
            self.handle_proxy(parsed)
            return
        super().do_GET()

    def handle_keikyu_timetable(self, parsed) -> None:
        params = parse_qs(parsed.query)
        train = params.get("train", [""])[0]
        line = params.get("line", [""])[0]
        direction_code = params.get("direction", [""])[0]
        route = KEIKYU_TIMETABLE_ROUTE_CODES.get(line)
        direction = {"1": "0", "2": "1"}.get(direction_code)
        if not route or direction is None or train == "0" or not re.fullmatch(r"[A-Za-z0-9]{1,16}", train):
            self.send_json({"error": "路線・方向・列車番号を確認してください。"}, 400, cors=False)
            return
        service_day = keikyu_service_day()
        if params.get("serviceDay", [""])[0] != service_day:
            self.send_json({"error": "現在の運行日以外の時刻表は取得できません。"}, 400, cors=False)
            return
        try:
            payload = read_keikyu_json(f"{KEIKYU_LOCATION_TIMETABLE_ENDPOINT}{route}-{direction}-{train}")
            stations = payload.get("stations") if isinstance(payload, dict) else None
            if not isinstance(stations, list) or not stations or not all(isinstance(row, dict) for row in stations):
                raise ValueError("Invalid timetable")
            detail = normalize_timetable_payload(payload)
            if not detail["detailRows"]:
                raise ValueError("Empty timetable")
        except HTTPError as exc:
            self.send_json({"error": f"該当する列車の時刻表を取得できませんでした（京急 HTTP {exc.code}）。"}, 502, cors=False)
            return
        except (OSError, TypeError, ValueError, AttributeError):
            self.send_json({"error": "京急の列車別時刻表を読み込めませんでした。"}, 502, cors=False)
            return
        detail["sourceTags"] = ["timetable"]
        if self.export_keikyu_timetables and keikyu_service_day() == service_day:
            published = {
                "serviceDay": service_day,
                "lineId": line,
                "direction": direction_code,
                "trainNumber": train,
                "originLabel": detail["originLabel"],
                "destinationLabel": detail["destinationLabel"],
                "detailRows": [
                    {field: row[field] for field in ("stationLabel", "arrivalTime", "departureTime", "stopType")}
                    for row in detail["detailRows"]
                ],
            }
            destination = ROOT / "web" / "data" / "keikyu-timetables" / service_day / line / direction_code / f"{train}.json"
            try:
                write_timetable_export(destination, published)
                self.log_message("Timetable exported: %s", destination.relative_to(ROOT))
            except OSError:
                self.log_error("Could not export timetable for %s", train)
                self.send_json({"error": "時刻表は取得できましたが、公開用JSONの保存に失敗しました。"}, 500, cors=False)
                return
        self.send_json(detail, cors=False)

    def handle_proxy(self, parsed) -> None:
        params = parse_qs(parsed.query)
        target_url = (params.get("url") or [""])[0]
        if not target_url or not any(target_url.startswith(prefix) for prefix in ALLOWED_PROXY_PREFIXES):
            self.send_json({"error": "forbidden"}, status=403)
            return

        request = Request(target_url, headers={"Accept": "application/json,text/plain,*/*"})
        try:
            with urlopen(request, timeout=25) as response:
                body = response.read()
                self.send_response(getattr(response, "status", 200))
                self.send_header("Content-Type", response.headers.get("Content-Type", "application/json; charset=utf-8"))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(body)
        except HTTPError as exc:
            body = exc.read() if hasattr(exc, "read") else b""
            self.send_response(exc.code)
            self.send_header("Content-Type", exc.headers.get("Content-Type", "application/json; charset=utf-8"))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body or json.dumps({"error": str(exc)}).encode("utf-8"))
        except URLError as exc:
            self.send_json({"error": str(exc)}, status=502)

    def send_json(self, payload: object, status: int = 200, *, cors: bool = True) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        if cors:
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


def keikyu_service_day():
    return (datetime.now(timezone.utc) + timedelta(hours=6)).date().isoformat()


def write_timetable_export(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix=".tmp", delete=False, mode="w", encoding="utf-8") as handle:
        temp_path = Path(handle.name)
        try:
            json.dump(payload, handle, ensure_ascii=False, indent=2)
        except BaseException:
            handle.close()
            temp_path.unlink(missing_ok=True)
            raise
    try:
        temp_path.replace(path)
    finally:
        temp_path.unlink(missing_ok=True)


def read_keikyu_json(url):
    with build_opener(NoRedirects()).open(Request(url, headers={"Accept": "application/json"}), timeout=8) as response:
        raw = response.read(2 * 1024 * 1024 + 1)
    if len(raw) > 2 * 1024 * 1024:
        raise ValueError("Response too large")
    for encoding in ("utf-8-sig", "cp932"):
        try:
            return json.loads(raw.decode(encoding))
        except ValueError:
            continue
    raise ValueError("Invalid JSON")


def main() -> int:
    parser = argparse.ArgumentParser(description="site/ をローカル配信し、京急API用の簡易プロキシも提供します。")
    parser.add_argument("--port", type=int, default=8000, help="待受ポート")
    parser.add_argument("--skip-build", action="store_true", help="既存の site/ をそのまま配信します。")
    parser.add_argument("--keikyu-timetable", action="store_true", help="京急の列車別時刻表をローカルで後読みします。")
    parser.add_argument("--export-keikyu-timetables", action="store_true",
                        help="取得した京急時刻表をweb/dataへ公開用JSONとして保存します。")
    parser.add_argument(
        "--include-keikyu-details",
        action="store_true",
        help="検証用に京急時刻表をビルド時に事前生成します（通常は不要）。",
    )
    parser.add_argument("--fixtures-dir", default="", help="ローカル fixture のディレクトリ")
    args = parser.parse_args()

    site_dir = ROOT / "site"
    if not args.skip_build and args.include_keikyu_details:
        fixtures_dir = Path(args.fixtures_dir).resolve() if args.fixtures_dir else None
        build_site(site_dir, fixtures_dir, skip_keikyu_details=False)
    elif not args.skip_build:
        build_pages(site_dir)

    handler = functools.partial(LocalSiteHandler, directory=str(site_dir),
                                keikyu_timetable=args.keikyu_timetable or args.export_keikyu_timetables,
                                export_keikyu_timetables=args.export_keikyu_timetables)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    print(f"ローカル配信中: {site_dir} -> http://127.0.0.1:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
