import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

globalThis.window = {
  location: {
    hostname: "127.0.0.1",
    href: "https://kmkj90cont151.github.io/kq-tid/",
  },
};

const fixture = [{
  "dc:date": "2026-10-14T08:00:00+09:00",
  "odpt:operator": "odpt.Operator:Keikyu",
  "odpt:railway": "odpt.Railway:Keikyu.Main",
  "odpt:trainNumber": "1001A",
  "odpt:trainType": "odpt.TrainType:Keikyu.RapidLimitedExpress",
  "odpt:trainTypeTitle": { ja: "快特", en: "Rapid Limited Express" },
  "odpt:railDirection": "odpt.RailDirection:Outbound",
  "odpt:fromStation": "odpt.Station:Keikyu.Main.Shinagawa",
  "odpt:toStation": "odpt.Station:Keikyu.Main.Kitashinagawa",
  "odpt:toStationTitle": { en: "Kita-shinagawa" },
  "odpt:startingStation": "odpt.Station:Keikyu.Main.Sengakuji",
  "odpt:startingStationTitle": { ja: "泉岳寺" },
  "odpt:destinationStation": ["odpt.Station:Keikyu.Kurihama.Misakiguchi"],
  "odpt:destinationStationTitle": [{ ja: "三崎口" }],
  "odpt:delay": 120,
  "odpt:carComposition": 8,
}];

const toeiFixture = [{
  "odpt:trainNumber": "1991T",
  "odpt:railDirection": "odpt.RailDirection:Northbound",
  "odpt:fromStation": "odpt.Station:Toei.Asakusa.Shimbashi",
  "odpt:toStation": "odpt.Station:Toei.Asakusa.HigashiGinza",
}];

globalThis.fetch = async (url) => {
  const payloads = {
    "./data/odpt/keikyu.json": { status: "ok", fetchedAt: "2026-10-14T00:00:03Z", trains: fixture },
    "./data/odpt/toei.json": { status: "ok", fetchedAt: "2026-10-14T00:00:03Z", trains: toeiFixture },
  };
  const payload = payloads[url] ?? [];
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

const source = await readFile(new URL("../web/assets/live-data.js", import.meta.url), "utf8");
vm.runInThisContext(source, { filename: "live-data.js" });

const snapshot = await window.LiveTrainData.getNetworkSnapshot("keikyu");
assert.equal(snapshot.status, "ok");
assert.equal(snapshot.fetchedAt, "2026-10-14T00:00:03Z");
assert.equal(snapshot.trains.length, 1);

const train = snapshot.trains[0];
assert.equal(train.lineId, "main");
assert.equal(train.lineLabel, "本線");
assert.equal(train.locationLabel, "品川 - 北品川間");
assert.equal(train.locationType, "section");
assert.equal(train.directionCode, "1");
assert.equal(train.directionLabel, "浦賀・三崎口方面");
assert.equal(train.serviceTypeLabel, "快特");
assert.equal(train.originLabel, "泉岳寺");
assert.equal(train.destinationLabel, "三崎口");
assert.equal(train.delayMinutes, 2);
assert.equal(train.vehicleLabel, "8両");
assert.equal(train.detailAvailable, true);
assert.equal(train.detailKey, "keikyu:2026-10-14:main:1:1001A");

const snapshotFetch = globalThis.fetch;
const detailPath = "./data/keikyu-timetables/2026-10-14/main/1/1001A.json";
const detailFixture = {
  ...train.detailRequest, destinationLabel: "三崎口", detailRows: [{ stationLabel: "品川" }],
};
globalThis.fetch = async (url) => {
  assert.equal(url, detailPath);
  return Response.json(detailFixture);
};
assert.equal((await window.LiveTrainData.getTrainDetail("keikyu", train.detailRequest)).destinationLabel, "三崎口");
globalThis.fetch = async () => Response.json({ ...detailFixture, trainNumber: "1002A" });
await assert.rejects(window.LiveTrainData.getTrainDetail("keikyu", train.detailRequest), /一致しません/);
globalThis.fetch = async () => new Response(null, { status: 404 });
await assert.rejects(window.LiveTrainData.getTrainDetail("keikyu", train.detailRequest), /まだありません/);
globalThis.fetch = snapshotFetch;

const toei = await window.LiveTrainData.getNetworkSnapshot("toei");
assert.equal(toei.trains[0].locationLabel, "新橋 - 東銀座間");
assert.equal(toei.trains[0].locationType, "section");

const board = vm.createContext({
  escapeHtml: String,
  getTrainDirectionCode: (row) => row.directionCode,
  renderTrainCard: (row) => `<article>${row.trainNumber}</article>`,
});
vm.runInContext(await readFile(new URL("../web/assets/route-board.js", import.meta.url), "utf8"), board);
const keikyuBoard = board.renderRouteBoard(snapshot, snapshot.boardLines[0], snapshot.trains);
assert.match(keikyuBoard, /品川 – 北品川[\s\S]*<article>1001A<\/article>/);
assert.doesNotMatch(keikyuBoard, /図に配置できない列車/);
const toeiBoard = board.renderRouteBoard(toei, toei.boardLines[0], toei.trains);
assert.match(toeiBoard, /<article>1991T<\/article>[\s\S]*東銀座 – 新橋/);
assert.doesNotMatch(toeiBoard, /図に配置できない列車/);

console.log("ODPT Keikyu and Toei board placement verified");
