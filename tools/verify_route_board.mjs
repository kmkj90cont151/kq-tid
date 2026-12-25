import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const controls = {
  boardLine: { dataset: {} },
  boardLineLabel: {},
  viewMode: { value: "board" },
};
const context = vm.createContext({
  appState: { boardLineByNetwork: {} },
  document: { getElementById: (id) => controls[id] },
  escapeHtml: (value) => String(value).replaceAll("<", "&lt;"),
  getTrainDirectionCode: (train) => train.directionCode,
  renderTrainCard: (train) => `<article>${train.trainNumber}</article>`,
});
vm.runInContext(await readFile(new URL("../web/assets/route-board.js", import.meta.url), "utf8"), context);
const line = { id: "1", label: "京成本線", stations: ["京成上野", "日暮里"] };
const network = { id: "keisei", boardLines: [line, { id: "4", label: "押上線", stations: ["押上", "青砥"] }] };
assert.equal(context.syncRouteBoardSelector(null), undefined);
assert.equal(context.syncRouteBoardSelector(network), line);
context.appState.boardLineByNetwork.keisei = "4";
assert.equal(context.syncRouteBoardSelector(network).id, "4");

const result = context.renderRouteBoard(network, line, [
  { lineId: "1", directionCode: "0", locationType: "section", locationLabel: "日暮里 - 京成上野間", trainNumber: "604" },
  { lineId: "1", directionCode: "1", locationType: "section", locationLabel: "京成上野 - 日暮里間", trainNumber: "8AE31" },
  { lineId: "1", directionCode: "1", locationType: "section", locationLabel: "位置不明", trainNumber: "unknown-position" },
  { lineId: "4", directionCode: "1", locationType: "station", locationLabel: "押上", trainNumber: "other-line" },
]);
assert.match(result, /<article>604<\/article>[\s\S]*京成上野 – 日暮里[\s\S]*<article>8AE31<\/article>/);
assert.match(result, /図に配置できない列車[\s\S]*unknown-position/);
assert.doesNotMatch(result, /other-line/);
assert.equal(context.boardDirections("toei", "asakusa")[0][1], "押上方面");
controls.viewMode.value = "list";
assert.equal(context.syncRouteBoardSelector(network), undefined);
console.log("Route board verification passed");
