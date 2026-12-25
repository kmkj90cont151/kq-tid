const REFRESH_INTERVAL_MS = 15000;
const ODPT_CHECK_INTERVAL_MS = 60000;
const ODPT_STALE_AFTER_MS = 15 * 60 * 1000;

const SOURCE_TAG_LABELS = {
  live: "",
  timetable: "時刻表補完",
  enrichment: "補完情報",
  "official-web": "公式補完",
};

const appState = {
  manifest: null,
  networksById: {},
  detailCache: {},
  detailRequests: {},
  timetableTrain: null,
  loadingNetworks: {},
  lastRequestAt: {},
  loadingDetails: {},
  error: "",
  activeNetworkId: "keikyu",
  boardLineByNetwork: {},
  filters: {
    query: "",
    inferredOnly: false,
    showRaw: true,
  },
};

document.addEventListener("DOMContentLoaded", async () => {
  setupControls();
  syncHeader();
  await requestManifest();
  window.setInterval(refreshActiveNetwork, REFRESH_INTERVAL_MS);
});

function setupControls() {
  const dialog = document.getElementById("timetableDialog");
  dialog.addEventListener("close", () => {
    const train = appState.timetableTrain;
    appState.timetableTrain = null;
    Array.from(document.querySelectorAll(".train-timetable-button"))
      .find((button) => button.dataset.detailKey === train?.detailKey)?.focus();
  });
  document.getElementById("listings").addEventListener("click", async (event) => {
    const button = event.target.closest(".train-timetable-button");
    if (!button) return;
    const { networkId, detailKey } = button.dataset;
    const train = findTrainByDetailKey(networkId, detailKey);
    if (!train) return;
    appState.timetableTrain = train;
    renderTimetableDialog();
    dialog.showModal();
    if (train.detailAvailable && !train.detailRows?.length) {
      await requestTrainDetail(networkId, detailKey);
    }
  });
  const keikyuLines = document.getElementById("keikyuLines");
  keikyuLines.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-line-id]");
    if (!button) return;
    appState.boardLineByNetwork.keikyu = button.dataset.lineId;
    render();
    keikyuLines.querySelector('[aria-pressed="true"]')?.focus();
  });
  document.getElementById("keiseiLines").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-line-id]");
    if (!button) return;
    if (button.dataset.lineId === "7") {
      document.querySelector('#tabBar [data-network-id="matsudo"]')?.click();
      return;
    }
    appState.boardLineByNetwork.keisei = button.dataset.lineId;
    if (appState.activeNetworkId === "matsudo") {
      document.querySelector('#tabBar [data-network-id="keisei"]')?.click();
      return;
    }
    render();
    document.querySelector('#keiseiLines [aria-pressed="true"]')?.focus();
  });
  document.getElementById("viewMode").addEventListener("change", render);
  document.getElementById("boardLine").addEventListener("change", (event) => {
    appState.boardLineByNetwork[appState.activeNetworkId] = event.target.value;
    render();
  });
  document.getElementById("refreshButton").addEventListener("click", async () => {
    if (appState.manifest) {
      await requestNetworkSnapshot(appState.activeNetworkId);
      return;
    }
    await requestManifest();
  });

  document.getElementById("searchInput").addEventListener("input", (event) => {
    appState.filters.query = String(event.target.value || "").trim();
    render();
  });

  document.getElementById("inferredOnlyToggle").addEventListener("change", (event) => {
    appState.filters.inferredOnly = Boolean(event.target.checked);
    render();
  });

  document.getElementById("showRawToggle").addEventListener("change", (event) => {
    appState.filters.showRaw = Boolean(event.target.checked);
    render();
  });
}

function syncHeader() {
  document.getElementById("refreshMeta").textContent = "京成・松戸線 15秒更新 / 京急・都営 約5分ごとに取得";
}

async function requestManifest() {
  try {
    const manifest = await window.LiveTrainData.getAppManifest();
    appState.manifest = manifest;
    appState.error = "";

    if (!findNetwork(appState.activeNetworkId) && Array.isArray(manifest.networks) && manifest.networks.length > 0) {
      appState.activeNetworkId = manifest.networks[0].id;
    }

    document.getElementById("buildVersion").textContent = `バージョン: ${manifest.appVersion || "-"}`;
    document.getElementById("buildTimestamp").textContent = `初回読込: ${formatTimestamp(manifest.buildTimestamp)}`;

    render();
    await requestNetworkSnapshot(appState.activeNetworkId);
  } catch (error) {
    appState.error = error?.message || String(error);
    render();
  }
}

async function refreshActiveNetwork() {
  if (!appState.manifest || !appState.activeNetworkId) {
    return;
  }
  const id = appState.activeNetworkId;
  if (isOdptSnapshot(id) && Date.now() - (appState.lastRequestAt[id] || 0) < ODPT_CHECK_INTERVAL_MS) return;
  await requestNetworkSnapshot(id);
}

function isOdptSnapshot(id) {
  return id === "keikyu" || id === "toei";
}

async function requestNetworkSnapshot(networkId) {
  if (!networkId || appState.loadingNetworks[networkId]) {
    return;
  }

  appState.loadingNetworks[networkId] = true;
  appState.lastRequestAt[networkId] = Date.now();
  renderStatus();
  renderInfoPanel();
  renderListings();

  try {
    const network = await window.LiveTrainData.getNetworkSnapshot(networkId);
    appState.networksById[networkId] = hydrateNetworkSnapshot(network);
  } catch (error) {
    const previous = appState.networksById[networkId];
    const meta = getNetworkMeta(networkId);
    appState.networksById[networkId] = hydrateNetworkSnapshot({
      ...previous,
      id: networkId,
      label: meta?.label || networkId,
      description: meta?.description || "",
      accentColor: meta?.accentColor || "#333333",
      status: "error",
      updatedAt: previous?.updatedAt || "",
      trains: previous?.trains || [],
      warnings: [previous?.fetchedAt ? "再取得に失敗したため、前回取得したデータを表示しています。" : "データ取得に失敗しました。"],
      error: error?.message || String(error),
      sourceUrls: Array.isArray(meta?.sourceUrls) ? meta.sourceUrls : [],
      meta: {},
      loaded: true,
    });
  } finally {
    delete appState.loadingNetworks[networkId];
    render();
  }
}

async function requestTrainDetail(networkId, detailKey) {
  if (!networkId || !detailKey || appState.loadingDetails[detailKey]) {
    return;
  }

  const request = appState.detailRequests[detailKey];
  if (!request) {
    return;
  }

  appState.loadingDetails[detailKey] = true;
  renderTimetableDialog();

  try {
    const detail = await window.LiveTrainData.getTrainDetail(networkId, request);
    const normalized = Object.assign({}, detail, { detailLoaded: true, error: "" });
    appState.detailCache[detailKey] = normalized;
    mergeDetailIntoNetworks(detailKey, normalized);
  } catch (error) {
    const normalized = {
      detailRows: [],
      detailSummary: "列車別時刻表",
      detailLoaded: true,
      error: error?.message || String(error),
    };
    appState.detailCache[detailKey] = normalized;
    mergeDetailIntoNetworks(detailKey, normalized);
  } finally {
    delete appState.loadingDetails[detailKey];
    render();
  }
}

function hydrateNetworkSnapshot(network) {
  const hydrated = Object.assign({}, network, { loaded: true });
  hydrated.trains = (Array.isArray(network.trains) ? network.trains : []).map((train) => hydrateTrain(network.id, train));
  return hydrated;
}

function hydrateTrain(networkId, train) {
  const hydrated = normalizeTrainForDisplay(networkId, Object.assign({}, train, { networkId }));
  const detailKey = hydrated.detailKey || (hydrated.detailAvailable ? buildFallbackDetailKey(networkId, hydrated) : "");

  if (detailKey) {
    hydrated.detailKey = detailKey;
    if (hydrated.detailRequest) {
      appState.detailRequests[detailKey] = Object.assign({ networkId }, hydrated.detailRequest);
    }
    if (appState.detailCache[detailKey]) {
      return mergeTrainDetail(hydrated, appState.detailCache[detailKey]);
    }
  }

  return hydrated;
}

function buildFallbackDetailKey(networkId, train) {
  return [networkId, train.lineId || "", train.trainNumber || ""].join(":");
}

function normalizePlatformValue(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text || text === "0" || text === "-") {
    return "";
  }
  return text;
}

function mergeTrainDetail(train, detail) {
  const merged = Object.assign({}, train);

  if (detail.originLabel) {
    merged.originLabel = detail.originLabel;
  }
  if (detail.destinationLabel) {
    merged.destinationLabel = detail.destinationLabel;
  }
  if (detail.platform) {
    merged.detailPlatform = detail.platform;
  }
  if (detail.vehicleLabel) {
    merged.vehicleLabel = detail.vehicleLabel;
  }
  if (detail.detailSummary) {
    merged.detailSummary = detail.detailSummary;
  }
  if (Array.isArray(detail.detailRows)) {
    merged.detailRows = detail.detailRows;
  }
  if (Array.isArray(detail.sourceTags)) {
    merged.sourceTags = uniqueStringsJs([...(merged.sourceTags || []), ...detail.sourceTags]);
  }

  merged.detailLoaded = Boolean(detail.detailLoaded);
  merged.detailError = detail.error || "";
  return normalizeTrainForDisplay(merged.networkId, merged);
}

function mergeDetailIntoNetworks(detailKey, detail) {
  Object.keys(appState.networksById).forEach((networkId) => {
    const network = appState.networksById[networkId];
    network.trains = (network.trains || []).map((train) => {
      if (train.detailKey !== detailKey) {
        return train;
      }
      return mergeTrainDetail(train, detail);
    });
  });
}

function render() {
  renderTabs();
  renderStatus();
  renderInfoPanel();
  renderListings();
  renderTimetableDialog();
}

function renderTabs() {
  const container = document.getElementById("tabBar");
  const networks = getNetworkList();

  if (networks.length === 0) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = networks.map((network) => {
    const isActive = appState.activeNetworkId === network.id;
    const isLoading = Boolean(appState.loadingNetworks[network.id]);
    const countLabel = Array.isArray(network.trains) && network.loaded ? String(network.trains.length) : "…";
    return `
      <button type="button" class="tab-button ${isActive ? "is-active" : ""}" data-network-id="${escapeHtml(network.id)}">
        <span>${escapeHtml(network.label)}</span>
        <span class="tab-button__count">${escapeHtml(isLoading ? "..." : countLabel)}</span>
      </button>
    `;
  }).join("");

  container.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", async () => {
      appState.activeNetworkId = button.dataset.networkId;
      render();
      await requestNetworkSnapshot(button.dataset.networkId);
    });
  });
}

function renderStatus() {
  const container = document.getElementById("statusBar");
  const active = findNetwork(appState.activeNetworkId);
  const activeLoaded = appState.networksById[appState.activeNetworkId] || null;
  const trains = activeLoaded ? getVisibleRouteTrains(activeLoaded) : [];
  const summary = buildLoadedSummary();
  const isLoading = Boolean(appState.loadingNetworks[appState.activeNetworkId]);
  const isStale = isOdptSnapshot(appState.activeNetworkId) && activeLoaded?.fetchedAt
    && Date.now() - Date.parse(activeLoaded.fetchedAt) > ODPT_STALE_AFTER_MS;

  const cards = [
    statusCard(
      "表示列車",
      activeLoaded ? String(trains.length) : "-",
      active ? `${active.label} の現在表示件数` : "路線タブを選択してください"
    ),
    statusCard(
      "遅延列車",
      activeLoaded ? String(trains.filter((train) => Number(train.delayMinutes || 0) > 0).length) : "-",
      "遅延表示あり"
    ),
    statusCard(
      "補完・推定",
      activeLoaded ? String(trains.filter((train) => isInferred(train)).length) : "-",
      "時刻表補完や推定位置を含む列車"
    ),
    statusCard(
      "更新状態",
      isLoading ? "更新中" : activeLoaded?.error ? "取得失敗" : isStale ? "更新遅延" : activeLoaded ? "読込済み" : "未取得",
      activeLoaded?.fetchedAt ? `最終取得 ${formatTimestamp(activeLoaded.fetchedAt)}` : "最終取得なし"
    ),
    statusCard(
      "読込状況",
      `${summary.loadedNetworks}/${summary.totalNetworks} 路線`,
      summary.loadedNetworks > 0 ? `${summary.totalTrains} 本を読込済み` : "まだ取得していません",
      true
    ),
  ];

  const error = activeLoaded?.error || appState.error;
  if (error) {
    cards.push(`
      <article class="status-card status-card--wide status-card--error">
        <div class="status-card__label">エラー</div>
        <div class="status-card__value">取得失敗</div>
        <div class="status-card__hint">${escapeHtml(error)}</div>
      </article>
    `);
  }

  container.innerHTML = cards.join("");
}

function renderInfoPanel() {
  const container = document.getElementById("networkMeta");
  const active = findNetwork(appState.activeNetworkId);
  const isLoading = Boolean(appState.loadingNetworks[appState.activeNetworkId]);

  if (!active) {
    container.innerHTML = `<div class="empty-state">路線情報を読み込んでいます。</div>`;
    return;
  }

  const warnings = Array.isArray(active.warnings) ? active.warnings.slice() : [];
  if (active.error) {
    warnings.unshift(`取得失敗: ${active.error}`);
  }

  const sourceLinks = Array.isArray(active.sourceUrls)
    ? active.sourceUrls.map((item) => (
      `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`
    )).join("")
    : "";

  const statusLabel = isLoading
    ? "更新中"
    : active.status === "ok"
      ? "正常"
      : active.status === "error"
        ? "取得失敗"
        : active.loaded
          ? "読込済み"
          : "未取得";

  container.innerHTML = `
    <div class="info-panel__header">
      <div>
        <h2>${escapeHtml(active.label)}</h2>
        <p>${escapeHtml(active.description || "")}</p>
      </div>
      <div class="network-pill" style="--accent:${escapeHtml(active.accentColor || "#333333")}">
        ${escapeHtml(statusLabel)}
      </div>
    </div>
    ${warnings.length > 0 ? `<div class="warning-list">${warnings.map((warning) => `<p>${escapeHtml(warning)}</p>`).join("")}</div>` : ""}
    <div class="source-links">${sourceLinks}</div>
  `;
}

function renderListings() {
  const container = document.getElementById("listings");
  const active = appState.networksById[appState.activeNetworkId] || null;
  const isLoading = Boolean(appState.loadingNetworks[appState.activeNetworkId]);
  renderKeiseiLines(active);
  renderKeikyuLines(active);
  const boardLine = syncRouteBoardSelector(active);

  if (!appState.manifest && !appState.error) {
    container.innerHTML = `<div class="empty-state">路線一覧を読み込んでいます。</div>`;
    return;
  }

  if (!active) {
    container.innerHTML = `<div class="empty-state">${isLoading ? "この路線のデータを取得しています。" : "タブを選ぶとその路線のデータを取得します。"}</div>`;
    return;
  }

  const trains = getVisibleRouteTrains(active);
  if (boardLine) {
    container.innerHTML = renderRouteBoard(active, boardLine, trains);
    return;
  }
  if (trains.length === 0) {
    container.innerHTML = `<div class="empty-state">現在の条件に一致する列車はありません。</div>`;
    return;
  }

  const lineGroups = groupBy(trains, (train) => `${train.lineId}__${train.lineLabel}`);
  const panels = Array.from(lineGroups.values())
    .sort((left, right) => String(left.items[0].lineLabel || "").localeCompare(String(right.items[0].lineLabel || ""), "ja"))
    .map((group) => renderLinePanel(active, group.items[0].lineLabel, group.items));

  container.innerHTML = panels.join("");
}

function getVisibleRouteTrains(network) {
  const trains = getFilteredTrains(network);
  if (network.id === "keikyu") {
    const selected = selectedKeikyuLine(network);
    const lineIds = new Set((network.boardLines || []).map(({ id }) => id));
    const isBoard = document.getElementById("viewMode").value === "board";
    return trains.filter((train) => train.lineId === selected || (isBoard && !lineIds.has(train.lineId)));
  }
  if (network.id !== "keisei") return trains;
  const isBoard = document.getElementById("viewMode").value === "board";
  const selected = appState.boardLineByNetwork.keisei || (isBoard ? network.boardLines?.[0]?.id : "");
  if (!selected || selected === "all") return trains;
  return trains.filter((train) => train.lineId === selected);
}

function selectedKeikyuLine(network) {
  const lines = network?.boardLines || [];
  return lines.find(({ id }) => id === appState.boardLineByNetwork.keikyu)?.id || lines[0]?.id;
}

function renderKeikyuLines(network) {
  const nav = document.getElementById("keikyuLines");
  const lines = network?.id === "keikyu" ? network.boardLines || [] : [];
  nav.hidden = lines.length === 0;
  const selected = selectedKeikyuLine(network);
  renderLineButtons(nav, lines, (id) => id === selected);
}

function renderKeiseiLines(network) {
  const nav = document.getElementById("keiseiLines");
  nav.hidden = !["keisei", "matsudo"].includes(appState.activeNetworkId);
  if (nav.hidden) return;
  const lines = appState.networksById.keisei?.boardLines || network?.keiseiLines || [];
  const isBoard = document.getElementById("viewMode").value === "board";
  const selected = appState.activeNetworkId === "matsudo" ? "7"
    : appState.boardLineByNetwork.keisei || (isBoard ? lines[0]?.id : "all");
  const entries = [...(!isBoard ? [{ id: "all", label: "京成全線" }] : []), ...lines, { id: "7", label: "松戸線" }];
  renderLineButtons(nav, entries, (id) => id === selected || (isBoard && selected === "all" && id === lines[0]?.id));
}

function renderLineButtons(nav, entries, isSelected) {
  const html = entries.map(({ id, label }) => `<button type="button" data-line-id="${escapeHtml(id)}"
    aria-pressed="${isSelected(id)}">${escapeHtml(label)}</button>`).join("");
  if (nav.dataset.markup !== html) {
    nav.innerHTML = html;
    nav.dataset.markup = html;
  }
}

function renderLinePanel(network, lineLabel, trains) {
  const directions = groupBy(trains, (train) => getDirectionGroupKey(network, train));
  const directionPanels = Array.from(directions.values())
    .sort((left, right) => compareDirectionLabelForNetwork(network, getDisplayDirectionLabel(left.items[0]), getDisplayDirectionLabel(right.items[0])))
    .map((group) => renderDirectionPanel(network, getDisplayDirectionLabel(group.items[0]), group.items));

  return `
    <section class="line-panel" style="--accent:${escapeHtml(network.accentColor || "#333333")}">
      <div class="line-panel__header">
        <div>
          <h2>${escapeHtml(lineLabel)}</h2>
          <p>${trains.length} 本</p>
        </div>
        <div class="line-panel__badge">${escapeHtml(network.label)}</div>
      </div>
      <div class="line-panel__columns">${directionPanels.join("")}</div>
    </section>
  `;
}

function renderDirectionPanel(network, directionLabel, trains) {
  const positionGroups = groupBy(trains, (train) => `${train.positionCode}__${train.locationLabel}`);
  const positions = Array.from(positionGroups.values())
    .sort((left, right) => comparePositionGroupForNetwork(network, directionLabel, left.items[0], right.items[0]))
    .map((group) => renderPositionGroup(group.items[0], group.items));

  return `
    <section class="direction-panel">
      <div class="direction-panel__heading">
        <h3>${escapeHtml(directionLabel || "方向未設定")}</h3>
        <div class="direction-panel__count">${trains.length} 本</div>
      </div>
      <div class="position-groups">${positions.join("")}</div>
    </section>
  `;
}

function renderPositionGroup(sample, trains) {
  return `
    <article class="position-group">
      <div class="position-group__header">
        <div>
          <div class="position-group__title">${escapeHtml(sample.locationLabel)}</div>
          <div class="position-group__sub">${escapeHtml(locationTypeLabel(sample.locationType))} / ${escapeHtml(confidenceLabel(sample.confidence))}</div>
        </div>
        ${appState.filters.showRaw ? `<div class="position-group__raw">${escapeHtml(sample.positionCode || "-")}</div>` : ""}
      </div>
      <div class="train-list">${trains.map(renderTrainCard).join("")}</div>
    </article>
  `;
}

function renderTrainCard(train) {
  const displayDirectionLabel = getDisplayDirectionLabel(train);
  const directionCode = getTrainDirectionCode(train);
  const originDestinationLabel = [train.originLabel, train.destinationLabel].filter(Boolean).join(" → ");
  const secondaryLabel = originDestinationLabel || (
    train.networkId === "keikyu" && train.detailAvailable
      ? "時刻表情報を順次取得中"
      : "始発・行先情報なし"
  );
  const livePlatform = normalizePlatformValue(train.platform);
  const sourceChips = Array.isArray(train.sourceTags)
    ? train.sourceTags.map((tag) => labelSourceTag(tag)).filter(Boolean).map((label) => chip(label, "source")).join("")
    : "";
  const chips = [
    train.destinationLabel ? chip(train.destinationLabel, "default") : "",
    livePlatform ? chip(`${livePlatform} 番線`, "default") : "",
    Number(train.delayMinutes || 0) > 0 ? chip(`${formatDelayMinutes(train.delayMinutes)} 分遅れ`, "delay") : "",
    train.ownerLabel ? chip(train.ownerLabel, "owner") : "",
    train.vehicleLabel ? chip(train.vehicleLabel, "default") : "",
    sourceChips,
    train.researchCandidate ? chip("要確認", "research") : "",
    appState.filters.showRaw ? chip(`種別:${train.serviceTypeCode || "-"}`, "raw") : "",
    appState.filters.showRaw ? chip(`方向:${directionCode || "-"}`, "raw") : "",
  ].filter(Boolean).join("");

  const badgeStyle = train.serviceColor
    ? ` style="background:${escapeHtml(train.serviceColor)};color:${escapeHtml(train.serviceTextColor || "#ffffff")}"`
    : "";

  return `
    <article class="train-card ${train.researchCandidate ? "is-research" : ""}">
      <div class="train-card__top">
        <div class="train-card__identity">
          <span class="train-no">${escapeHtml(train.trainNumber || "(列番なし)")}</span>
          <span class="service-badge"${badgeStyle}>${escapeHtml(train.serviceTypeLabel || "不明")}</span>
        </div>
        <div class="train-card__direction">${escapeHtml(displayDirectionLabel)}</div>
      </div>
      <div class="train-card__location">${escapeHtml(train.locationLabel || "")}</div>
      <div class="train-card__secondary">${escapeHtml(secondaryLabel)}</div>
      <div class="train-card__meta">${chips}</div>
      ${train.note ? `<div class="train-card__note">${escapeHtml(train.note)}</div>` : ""}
      ${train.detailKey && (train.detailAvailable || train.detailRows?.length) ? `
        <button type="button" class="train-timetable-button" aria-haspopup="dialog"
          data-network-id="${escapeHtml(train.networkId)}" data-detail-key="${escapeHtml(train.detailKey)}">
          ${escapeHtml(train.detailSummary || "列車別時刻表")}
        </button>` : ""}
    </article>
  `;
}

function renderTimetableDialog() {
  const original = appState.timetableTrain;
  if (!original) return;
  const cached = appState.detailCache[original.detailKey];
  const train = cached ? mergeTrainDetail(original, cached) : original;
  document.getElementById("timetableTitle").textContent = [train.serviceTypeLabel, train.destinationLabel, train.trainNumber].filter(Boolean).join(" / ");
  const body = document.getElementById("timetableBody");
  const detailRows = train.detailRows || [];
  if (detailRows.length) {
    const markup = `
        <div class="timetable-list">
          <div class="timetable-row timetable-row--header">
            <span class="timetable-row__station">駅</span>
            <span class="timetable-row__time">着</span>
            <span class="timetable-row__time">発</span>
            <span class="timetable-row__type">扱い</span>
          </div>
          ${detailRows.map((row) => `
            <div class="timetable-row">
              <span class="timetable-row__station">${escapeHtml(row.stationLabel || row.stationCode || "")}</span>
              <span class="timetable-row__time">${escapeHtml(row.arrivalTime || "-")}</span>
              <span class="timetable-row__time">${escapeHtml(row.departureTime || "-")}</span>
              <span class="timetable-row__type">${escapeHtml(row.stopType || "")}</span>
            </div>
          `).join("")}
        </div>
      `;
    if (body.innerHTML !== markup) body.innerHTML = markup;
  } else {
    body.textContent = appState.loadingDetails[original.detailKey] ? "列車別時刻表を読み込んでいます。"
      : train.detailError || (cached ? "表示できる時刻表がありません。" : "列車別時刻表を読み込んでいます。");
  }
}

function findTrainByDetailKey(networkId, detailKey) {
  const network = appState.networksById[networkId];
  if (!network || !Array.isArray(network.trains)) {
    return null;
  }
  return network.trains.find((train) => train.detailKey === detailKey) || null;
}

function getFilteredTrains(network) {
  const trains = Array.isArray(network.trains) ? network.trains : [];
  return trains.filter((train) => {
    if (appState.filters.inferredOnly && !isInferred(train)) {
      return false;
    }
    if (!appState.filters.query) {
      return true;
    }
    const haystack = [
      train.trainNumber,
      train.lineLabel,
      train.locationLabel,
      train.serviceTypeLabel,
      train.destinationLabel,
      train.originLabel,
      train.ownerLabel,
      train.positionCode,
      train.note,
      train.detailSummary,
    ].join(" ").toLowerCase();
    return haystack.includes(appState.filters.query.toLowerCase());
  });
}

function getNetworkList() {
  if (appState.manifest && Array.isArray(appState.manifest.networks)) {
    return appState.manifest.networks.map((network) => appState.networksById[network.id] || network);
  }
  return Object.values(appState.networksById);
}

function findNetwork(networkId) {
  return getNetworkList().find((network) => network.id === networkId) || null;
}

function getNetworkMeta(networkId) {
  if (!appState.manifest || !Array.isArray(appState.manifest.networks)) {
    return null;
  }
  return appState.manifest.networks.find((network) => network.id === networkId) || null;
}

function buildLoadedSummary() {
  const loadedNetworks = Object.values(appState.networksById);
  let totalTrains = 0;
  let delayedTrains = 0;
  let researchTrains = 0;
  let healthyNetworks = 0;

  loadedNetworks.forEach((network) => {
    if (network.status === "ok") {
      healthyNetworks += 1;
    }
    (network.trains || []).forEach((train) => {
      totalTrains += 1;
      if (Number(train.delayMinutes || 0) > 0) {
        delayedTrains += 1;
      }
      if (train.researchCandidate) {
        researchTrains += 1;
      }
    });
  });

  return {
    totalTrains,
    delayedTrains,
    researchTrains,
    healthyNetworks,
    loadedNetworks: loadedNetworks.length,
    totalNetworks: appState.manifest?.summary?.totalNetworks || loadedNetworks.length,
  };
}

function isInferred(train) {
  const tags = Array.isArray(train.sourceTags) ? train.sourceTags : [];
  return train.researchCandidate || tags.includes("timetable") || tags.includes("enrichment") || train.confidence !== "high";
}

function groupBy(items, keyFn) {
  const map = new Map();
  items.forEach((item) => {
    const key = keyFn(item);
    if (!map.has(key)) {
      map.set(key, { key, items: [] });
    }
    map.get(key).items.push(item);
  });
  return map;
}

function getTrainDirectionCode(train) {
  if (!train || !Object.prototype.hasOwnProperty.call(train, "directionCode")) {
    return "";
  }
  return String(train.directionCode == null ? "" : train.directionCode).trim();
}

function normalizeBinaryDirectionCode(value) {
  const code = String(value == null ? "" : value).trim();
  if (code === "0") {
    return "0";
  }
  if (code === "1") {
    return "1";
  }
  return code;
}

function getBinaryDirectionLabel(directionCode) {
  if (directionCode === "0") {
    return "上り";
  }
  if (directionCode === "1") {
    return "下り";
  }
  return "";
}

function resolveKeiseiServiceBadge(train) {
  const code = String(train && train.serviceTypeCode == null ? "" : train.serviceTypeCode || "").trim();
  const label = String((train && train.serviceTypeLabel) || "").trim();

  if (["0", "1", "2", "16"].includes(code) || /(スカイライナー|モーニングライナー|臨時ライナー|イブニングライナー|シティライナー)/.test(label)) {
    return { color: "#0b3b8c", textColor: "#ffffff" };
  }
  if (["17", "18"].includes(code) || label.includes("アクセス特急")) {
    return { color: "#f39800", textColor: "#1f2937" };
  }
  if (code === "3" || label.includes("通勤特急")) {
    return { color: "#69c7f0", textColor: "#083344" };
  }
  if (["13", "14", "15"].includes(code) || label.includes("快速特急")) {
    return { color: "#009944", textColor: "#ffffff" };
  }
  if (code === "4" || label === "特急" || /(^|[^通])特急/.test(label)) {
    return { color: "#d23431", textColor: "#ffffff" };
  }
  if (["10", "11"].includes(code) || label === "快速") {
    return { color: "#ff5fa2", textColor: "#ffffff" };
  }
  if (code === "6" || label === "普通") {
    return { color: "#2f2f2f", textColor: "#ffffff" };
  }
  return {
    color: String((train && train.serviceColor) || "").trim(),
    textColor: String((train && train.serviceTextColor) || "").trim() || "#ffffff",
  };
}

function normalizeTrainForDisplay(networkId, train) {
  if (!train) {
    return train;
  }

  const normalized = Object.assign({}, train);

  if (networkId === "keisei" || networkId === "matsudo") {
    const directionCode = normalizeBinaryDirectionCode(getTrainDirectionCode(train));
    normalized.directionCode = directionCode;
    const directionLabel = getBinaryDirectionLabel(directionCode);
    if (directionLabel) {
      normalized.directionLabel = directionLabel;
    }
  }

  if (networkId === "keisei") {
    const badge = resolveKeiseiServiceBadge(normalized);
    if (badge.color) {
      normalized.serviceColor = badge.color;
      normalized.serviceTextColor = badge.textColor;
    }
  } else if (networkId === "matsudo" && String(normalized.serviceTypeLabel || "").trim() === "普通") {
    normalized.serviceColor = "#2f2f2f";
    normalized.serviceTextColor = "#ffffff";
  }

  return normalized;
}

function getDirectionGroupKey(network, train) {
  if (network && (network.id === "keisei" || network.id === "matsudo")) {
    const directionCode = normalizeBinaryDirectionCode(getTrainDirectionCode(train));
    if (directionCode === "0" || directionCode === "1") {
      return directionCode;
    }
  }

  return getTrainDirectionCode(train) || getDisplayDirectionLabel(train) || "";
}

function getDisplayDirectionLabel(train) {
  const networkId = String((train && train.networkId) || "").trim();
  const directionCode = networkId === "keisei" || networkId === "matsudo"
    ? normalizeBinaryDirectionCode(getTrainDirectionCode(train))
    : getTrainDirectionCode(train);
  if (networkId === "keisei" || networkId === "matsudo") {
    const directionLabel = getBinaryDirectionLabel(directionCode);
    if (directionLabel) {
      return directionLabel;
    }
  }
  return String((train && train.directionLabel) || "");
}

function compareDirectionLabel(left, right) {
  const order = [
    "品川・泉岳寺方面",
    "京急蒲田方面",
    "京急川崎方面",
    "金沢八景方面",
    "堀ノ内方面",
    "西馬込方面",
    "上り",
    "松戸方面",
    "浦賀・三崎口方面",
    "羽田空港方面",
    "小島新田方面",
    "逗子・葉山方面",
    "三崎口方面",
    "押上方面",
    "下り",
    "京成上野方面",
  ];
  const leftIndex = order.indexOf(left);
  const rightIndex = order.indexOf(right);
  if (leftIndex >= 0 || rightIndex >= 0) {
    return (leftIndex >= 0 ? leftIndex : 999) - (rightIndex >= 0 ? rightIndex : 999);
  }
  return String(left).localeCompare(String(right), "ja");
}

function compareDirectionLabelForNetwork(network, left, right) {
  if (network && network.id === "toei") {
    const toeiOrder = ["押上方面", "西馬込方面"];
    const leftIndex = toeiOrder.indexOf(left);
    const rightIndex = toeiOrder.indexOf(right);
    if (leftIndex >= 0 || rightIndex >= 0) {
      return (leftIndex >= 0 ? leftIndex : 999) - (rightIndex >= 0 ? rightIndex : 999);
    }
  }
  if (network && network.id === "keisei") {
    const keiseiOrder = ["上り", "下り"];
    const leftIndex = keiseiOrder.indexOf(left);
    const rightIndex = keiseiOrder.indexOf(right);
    if (leftIndex >= 0 || rightIndex >= 0) {
      return (leftIndex >= 0 ? leftIndex : 999) - (rightIndex >= 0 ? rightIndex : 999);
    }
  }
  if (network && network.id === "matsudo") {
    const matsudoOrder = ["上り", "下り"];
    const leftIndex = matsudoOrder.indexOf(left);
    const rightIndex = matsudoOrder.indexOf(right);
    if (leftIndex >= 0 || rightIndex >= 0) {
      return (leftIndex >= 0 ? leftIndex : 999) - (rightIndex >= 0 ? rightIndex : 999);
    }
  }
  return compareDirectionLabel(left, right);
}

function comparePositionGroupForNetwork(network, directionLabel, left, right) {
  const leftOrder = Number(left.positionOrder || 0);
  const rightOrder = Number(right.positionOrder || 0);
  if (network && network.id === "toei") {
    return rightOrder - leftOrder;
  }
  return leftOrder - rightOrder;
}

function statusCard(label, value, hint, isWide = false) {
  return `
    <article class="status-card ${isWide ? "status-card--wide" : ""}">
      <div class="status-card__label">${escapeHtml(label)}</div>
      <div class="status-card__value">${escapeHtml(value)}</div>
      <div class="status-card__hint">${escapeHtml(hint)}</div>
    </article>
  `;
}

function chip(text, tone) {
  return `<span class="chip chip--${escapeHtml(tone)}">${escapeHtml(text)}</span>`;
}

function labelSourceTag(tag) {
  return SOURCE_TAG_LABELS[tag] || tag;
}

function locationTypeLabel(value) {
  if (value === "station") {
    return "駅";
  }
  if (value === "section") {
    return "区間";
  }
  return value || "";
}

function confidenceLabel(value) {
  if (value === "high") {
    return "高";
  }
  if (value === "medium") {
    return "中";
  }
  if (value === "low") {
    return "低";
  }
  return value || "";
}

function formatDelayMinutes(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return "0";
  }
  return Number.isInteger(number) ? String(number) : number.toFixed(1).replace(/\.0$/, "");
}

function formatTimestamp(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

function uniqueStringsJs(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}
