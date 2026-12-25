const BOARD_BRANCHES = {
  keikyu: {
    品川: ["泉岳寺方面（ODPT対象外区間）"],
    京急蒲田: ["空港線"],
    京急川崎: ["大師線"],
    金沢八景: ["逗子線"],
    堀ノ内: ["久里浜線"],
  },
  toei: {
    押上: ["京成押上線"],
    泉岳寺: ["京急本線方面"],
  },
  keisei: {
    押上: ["都営浅草線"],
    青砥: ["京成本線・押上線"],
    京成高砂: ["成田スカイアクセス方面"],
    駒井野信号場: ["東成田線方面"],
    空港第2ビル: ["成田空港方面"],
    京成津田沼: ["松戸線"],
  },
  matsudo: { 京成津田沼: ["京成本線"] },
};

function syncRouteBoardSelector(network) {
  const select = document.getElementById("boardLine");
  const lines = document.getElementById("viewMode").value === "board"
    ? network?.boardLines || []
    : [];
  select.hidden = document.getElementById("boardLineLabel").hidden =
    lines.length < 2 || ["keikyu", "keisei"].includes(network?.id);
  const selected = lines.find(({ id }) => id === appState.boardLineByNetwork[network.id]) || lines[0];
  const options = lines.map(({ id, label }) =>
    `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`).join("");
  if (select.dataset.options !== options) {
    select.innerHTML = options;
    select.dataset.options = options;
  }
  select.value = selected?.id || "";
  return selected;
}

function boardDirections(networkId, lineId) {
  if (networkId === "toei") {
    return [["Northbound", "押上方面"], ["Southbound", "西馬込方面"]];
  }
  if (networkId !== "keikyu") {
    return [["0", "上り"], ["1", "下り"]];
  }
  const labels = {
    main: ["品川・泉岳寺方面", "浦賀・三崎口方面"],
    airport: ["京急蒲田方面", "羽田空港方面"],
    daishi: ["京急川崎方面", "小島新田方面"],
    zushi: ["金沢八景方面", "逗子・葉山方面"],
    kurihama: ["堀ノ内方面", "三崎口方面"],
  };
  return labels[lineId].map((label, index) => [index === 0 ? "2" : "1", label]);
}

function boardSectionKey(stations) {
  return JSON.stringify(stations.slice().sort());
}

function renderRouteBoard(network, line, trains) {
  const directions = boardDirections(network.id, line.id);
  const rows = [];
  const stationRows = new Map();
  const sectionRows = new Map();
  line.stations.forEach((station, index) => {
    if (index > 0) {
      const endpoints = [line.stations[index - 1], station];
      const row = { lanes: [[], []], label: endpoints.join(" – ") };
      sectionRows.set(boardSectionKey(endpoints), row);
      rows.push(row);
    }
    const row = { lanes: [[], []], station };
    stationRows.set(station, row);
    rows.push(row);
  });

  const unmapped = [];
  trains.forEach((train) => {
    if (train.lineId !== line.id) {
      if (!network.boardLines.some(({ id }) => id === train.lineId)) unmapped.push(train);
      return;
    }
    const lane = directions.findIndex(([code]) => code === getTrainDirectionCode(train));
    const label = String(train.locationLabel || "").trim();
    const row = train.locationType === "station"
      ? stationRows.get(label)
      : sectionRows.get(boardSectionKey(label.replace(/\s*間$/, "").split(/\s+-\s+/)));
    if (!row || lane < 0) {
      unmapped.push(train);
    } else {
      row.lanes[lane].push(train);
    }
  });

  return `<section class="route-board" aria-label="${escapeHtml(line.label)}の簡略配線図">
    <h2>${escapeHtml(line.label)}</h2>
    <p class="route-board__hint">駅・駅間単位の簡略図です。線路・番線の実配置は表していません。</p>
    <div class="route-board__head">
      <span>▲ ${escapeHtml(directions[0][1])}</span><span>駅・区間</span>
      <span>▼ ${escapeHtml(directions[1][1])}</span>
    </div>
    ${rows.map((row) => renderRouteBoardRow(network.id, row)).join("")}
    ${unmapped.length ? `<section class="route-board__unmapped"><h3>図に配置できない列車</h3>
      <div class="train-list">${unmapped.map(renderTrainCard).join("")}</div></section>` : ""}
  </section>`;
}

function renderRouteBoardRow(networkId, row) {
  const branches = BOARD_BRANCHES[networkId]?.[row.station] || [];
  const lane = (index) => `<div class="route-board__lane">${row.lanes[index].map(renderTrainCard).join("")}</div>`;
  return `<div class="route-board__row ${row.station ? "route-board__row--station" : ""}">
    ${lane(0)}
    <div class="route-board__point">
      <div class="route-board__rails" aria-hidden="true">
        <span>${row.lanes[0].length ? "▲" : ""}</span><span>${row.lanes[1].length ? "▼" : ""}</span>
      </div>
      ${row.station ? `<strong>${escapeHtml(row.station)}</strong>` : `<span class="route-board__interval">${escapeHtml(row.label)}</span>`}
      ${branches.map((branch) => `<small class="route-board__branch">↳ ${escapeHtml(branch)}</small>`).join("")}
    </div>
    ${lane(1)}
  </div>`;
}
