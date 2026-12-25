"""Compare a small ODPT station timetable sample with Keikyu train locations."""

import json
import os
from collections import Counter, defaultdict
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, build_opener

from collect_odpt import NoRedirects, collect


STATIONS = (
    "Main.Shinagawa",
    "Airport.HanedaAirportTerminal1and2",
    "Daishi.Kojimashinden",
    "Zushi.Mutsuura",
    "Kurihama.KeikyuKurihama",
)


def tail(value):
    return value.rsplit(".", 1)[-1].rsplit(":", 1)[-1].lower() if isinstance(value, str) else ""


def destinations(value):
    if isinstance(value, str):
        value = [value]
    return tuple(sorted({item for item in value if isinstance(item, str) and item})) if isinstance(value, list) else ()


def summarize(station_id, tables, trains):
    # Include every calendar separately so holidays and overnight service are not guessed.
    groups = defaultdict(lambda: [Counter(), defaultdict(set), set(), set()])
    for table in tables:
        calendar = tail(table.get("odpt:calendar")) or "unknown"
        direction = tail(table.get("odpt:railDirection"))
        stats, by_direction, numbers, directed_numbers = groups[calendar]
        for row in table.get("odpt:stationTimetableObject", []):
            number = row.get("odpt:trainNumber")
            places = destinations(row.get("odpt:destinationStation"))
            stats["departures"] += 1
            if number:
                stats["withTrainNumber"] += 1
                numbers.add(number)
            if places:
                stats["withDestination"] += 1
            if number and direction:
                directed_numbers.add((number, direction))
            if number and places and direction:
                by_direction[number, direction].update(places)
    local = [train for train in trains if station_id in (train.get("odpt:fromStation"), train.get("odpt:toStation"))]
    result = {}
    for calendar, (stats, by_direction, numbers, directed_numbers) in sorted(groups.items()):
        stats["liveAtStationOrAdjacent"] = len(local)
        for train in local:
            number = train.get("odpt:trainNumber")
            direction = tail(train.get("odpt:railDirection"))
            if number in numbers:
                stats["liveTrainNumberMatches"] += 1
            if (number, direction) in directed_numbers:
                stats["liveDirectionMatches"] += 1
            places = by_direction.get((number, direction), set())
            if len(places) == 1:
                stats["liveUniqueDestinationMatches"] += 1
            elif places:
                stats["liveConflictingDestinations"] += 1
        result[calendar] = {name: stats[name] for name in (
            "departures", "withTrainNumber", "withDestination", "liveAtStationOrAdjacent",
            "liveTrainNumberMatches", "liveDirectionMatches", "liveUniqueDestinationMatches",
            "liveConflictingDestinations",
        )}
    return result


def fetch_station(station_id, key):
    query = urlencode({
        "odpt:operator": "odpt.Operator:Keikyu",
        "odpt:station": station_id,
        "acl:consumerKey": key,
    })
    request = Request(f"https://api-challenge.odpt.org/api/v4/odpt:StationTimetable?{query}",
                      headers={"Accept": "application/json"})
    with build_opener(NoRedirects()).open(request, timeout=15) as response:
        tables = json.load(response)
    if not isinstance(tables, list):
        raise ValueError("Expected a timetable array.")
    return [table for table in tables if isinstance(table, dict) and table.get("odpt:station") == station_id]


def main():
    key = os.environ.get("ODPT_KEIKYU_CONSUMER_KEY", "").strip()
    if not key:
        print("Set ODPT_KEIKYU_CONSUMER_KEY before running this check.")
        return 1
    snapshot = collect("keikyu", key)
    if snapshot["status"] != "ok":
        print(json.dumps(snapshot))
        return 1
    print(f"Live snapshot {snapshot['fetchedAt']}: {len(snapshot['trains'])} trains", flush=True)
    success = False
    for station in STATIONS:
        station_id = f"odpt.Station:Keikyu.{station}"
        try:
            tables = fetch_station(station_id, key)
            report = summarize(station_id, tables, snapshot["trains"])
            print(json.dumps({"station": station, "calendars": report}), flush=True)
            success |= bool(report)
        except HTTPError as exc:
            print(f"{station}: HTTP {exc.code}", flush=True)
        except (OSError, ValueError, TypeError, AttributeError):
            print(f"{station}: request failed or response format was unexpected", flush=True)
    return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
