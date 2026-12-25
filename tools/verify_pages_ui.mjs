import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const controls = {
  timetableTitle: {}, timetableBody: {}, viewMode: { value: "list" },
  keiseiLines: { dataset: {} },
  keikyuLines: { dataset: {} },
  boardLine: { dataset: {} },
  boardLineLabel: {},
};
const context = vm.createContext({ document: {
  addEventListener() {},
  getElementById: (id) => controls[id],
} });
const source = await readFile(new URL("../web/assets/app.js", import.meta.url), "utf8");
vm.runInContext(source, context);
const result = vm.runInContext(`
  appState.activeNetworkId = "keisei";
  const train = {
    networkId: "keisei", lineId: "1", trainNumber: "19A17", directionCode: "1",
    serviceTypeLabel: "快速", destinationLabel: "京成高砂",
    detailAvailable: true, detailKey: "keisei:19A17",
    detailSummary: "公式列車別時刻表",
    detailRows: [{ stationLabel: "青砥", departureTime: "09:15" }],
  };
  const network = {
    id: "keisei", trains: [train, { ...train, lineId: "4" }],
    boardLines: [{ id: "1", label: "京成本線" }, { id: "4", label: "押上線" }],
  };
  appState.networksById.keisei = network;
  appState.boardLineByNetwork.keisei = "4";
  renderKeiseiLines(network);
  appState.timetableTrain = train;
  renderTimetableDialog();
  ({ card: renderTrainCard(train), count: getVisibleRouteTrains(network).length });
`, context);
assert.equal(result.count, 1);
assert.match(controls.keiseiLines.innerHTML, /data-line-id="4"\s+aria-pressed="true"/);
assert.match(controls.keiseiLines.innerHTML, /松戸線/);
assert.match(result.card, /aria-haspopup="dialog"/);
assert.doesNotMatch(result.card, /09:15/);
assert.equal(controls.timetableTitle.textContent, "快速 / 京成高砂 / 19A17");
assert.match(controls.timetableBody.innerHTML, /09:15/);
console.log("Keisei line tabs and timetable dialog verification passed");

vm.runInContext(await readFile(new URL("../web/assets/route-board.js", import.meta.url), "utf8"), context);
const keikyu = vm.runInContext(`
(() => {
  appState.activeNetworkId = "keikyu";
  const boardLines = [
    ["main", "本線"], ["airport", "空港線"], ["daishi", "大師線"],
    ["zushi", "逗子線"], ["kurihama", "久里浜線"],
  ].map(([id, label]) => ({ id, label }));
  const network = { id: "keikyu", boardLines, trains: boardLines.map(({ id }) => ({ lineId: id })) };
  const view = document.getElementById("viewMode");
  const initial = getVisibleRouteTrains(network).map(({ lineId }) => lineId).join(",");
  appState.boardLineByNetwork.keikyu = "airport";
  renderKeikyuLines(network);
  const list = getVisibleRouteTrains(network).map(({ lineId }) => lineId).join(",");
  view.value = "board";
  const board = syncRouteBoardSelector(network).id;
  return { initial, list, board };
})();
`, context);
assert.equal(keikyu.initial, "main");
assert.equal(keikyu.list, "airport");
assert.equal(keikyu.board, "airport");
assert.equal(controls.boardLine.hidden, true);
assert.equal((controls.keikyuLines.innerHTML.match(/data-line-id=/g) || []).length, 5);
assert.match(controls.keikyuLines.innerHTML, /data-line-id="airport"\s+aria-pressed="true"/);
console.log("Keikyu line selection persists across both views");
