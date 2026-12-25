(function initLiveTrainData() {
  const LIVE_APP_VERSION = "github-pages-live-14";
  const ODPT_WORKER_BASE = "https://keikyu-proxy.takuma3017.workers.dev";
  const localKeikyuTimetable = ["127.0.0.1", "localhost"].includes(window.location?.hostname)
    && new URLSearchParams(window.location.search).get("keikyuTimetable") === "1";
  const NETWORK_IDS = ["keikyu", "toei", "keisei", "matsudo"];

  const ODPT_KEIKYU_CATALOG_URL = "https://ckan.odpt.org/dataset/keikyu__r_train_location";
  const TOEI_TRAIN_TIMETABLE_ENDPOINT = "https://api-public.odpt.org/api/v4/odpt:TrainTimetable";
  const TOEI_ASAKUSA_RAILWAY = "odpt.Railway:Toei.Asakusa";
  // Cabinet Office holidays, including substitute and citizens' holidays.
  const TOEI_PUBLIC_HOLIDAYS = {
    "2026": "01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23",
    "2027": "01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23",
  };
  const TOEI_TIMETABLE_ENDPOINTS = {
    sengakuji: "https://api-public.odpt.org/api/v4/odpt:StationTimetable?odpt:station=odpt.Station:Toei.Asakusa.Sengakuji",
    oshiage: "https://api-public.odpt.org/api/v4/odpt:StationTimetable?odpt:station=odpt.Station:Toei.Asakusa.Oshiage",
  };
  const KEISEI_ENDPOINTS = {
    traffic: "https://zaisen.tid-keisei.jp/data/traffic_info.json",
    diainfBase: "https://zaisen.tid-keisei.jp/data/diainf/",
    matsudoDiaBase: "https://zaisen.tid-keisei.jp/data/diainf_SK/",
    matsudoTrainInfo: "https://zaisen.tid-keisei.jp/data/matsudo_train_info.json",
    matsudoDate: "https://zaisen.tid-keisei.jp/data/matsudo_date.json",
    matsudoStatus: "https://zaisen.tid-keisei.jp/data/matsudo_status.json",
    syasyu: "https://zaisen.tid-keisei.jp/config/syasyu.json?ver=2.06",
    ikisaki: "https://zaisen.tid-keisei.jp/config/ikisaki.json?ver=2.06",
    station: "https://zaisen.tid-keisei.jp/config/station.json?ver=2.06",
    stop: "https://zaisen.tid-keisei.jp/config/stop.json?ver=2.06",
    rosen: "https://zaisen.tid-keisei.jp/config/rosen.json?ver=2.06",
    coordinate: "https://zaisen.tid-keisei.jp/config/coordinate.json?ver=2.06",
    matsudoId: "https://zaisen.tid-keisei.jp/config/matsudo_id.json?ver=2.06",
    ikMatsudo: "https://zaisen.tid-keisei.jp/config/ik_matsudo.json?ver=2.06",
  };

  const NETWORK_META = {
    keikyu: {
      id: "keikyu",
      label: "京急線",
      description: "公共交通オープンデータチャレンジ2026の京急列車ロケーション情報を表示します。",
      accentColor: "#d72731",
      sourceUrls: [
        { label: "ODPT京急データセット", url: ODPT_KEIKYU_CATALOG_URL },
        { label: "公式在線ページ", url: "https://app-kq.net/web/jp/html/zaisen.html" },
      ],
    },
    toei: {
      id: "toei",
      label: "都営浅草線",
      description: "ODPTの在線情報を表示し、列車カードから浅草線の予定時刻表を開けます。",
      accentColor: "#cb8c15",
      sourceUrls: [
        { label: "ODPT在線API", url: "https://api.odpt.org/api/v4/odpt:Train?odpt:railway=odpt.Railway:Toei.Asakusa" },
        { label: "泉岳寺駅時刻表", url: TOEI_TIMETABLE_ENDPOINTS.sengakuji },
        { label: "押上駅時刻表", url: TOEI_TIMETABLE_ENDPOINTS.oshiage },
        { label: "列車時刻表の出典（東京都交通局・公共交通オープンデータ協議会、CC BY 4.0）", url: "https://ckan.odpt.org/dataset/r_train_timetable-toei" },
      ],
    },
    keisei: {
      id: "keisei",
      label: "京成線",
      description: "京成公式JSONから在線を取得し、列車別時刻表は開いたときに表示します。",
      accentColor: "#0b5bd3",
      sourceUrls: [
        { label: "在線API", url: KEISEI_ENDPOINTS.traffic },
        { label: "公式在線ページ", url: "https://zaisen.tid-keisei.jp/html/zaisen.html?line=1" },
        { label: "種別辞書", url: KEISEI_ENDPOINTS.syasyu },
      ],
    },
    matsudo: {
      id: "matsudo",
      label: "松戸線",
      description: "京成公式JSONから在線と運用番号を表示し、列車別時刻表は開いたときに取得します。",
      accentColor: "#13866f",
      sourceUrls: [
        { label: "在線API", url: KEISEI_ENDPOINTS.matsudoTrainInfo },
        { label: "公式在線ページ", url: "https://zaisen.tid-keisei.jp/html/zaisen.html?line=7" },
        { label: "位置辞書", url: KEISEI_ENDPOINTS.matsudoId },
        { label: "列車別時刻表API例", url: `${KEISEI_ENDPOINTS.matsudoDiaBase}213.json` },
      ],
    },
  };

  const SERVICE_PALETTE = {
    local: { color: "#2f2f2f", textColor: "#ffffff" },
    express: { color: "#1358b8", textColor: "#ffffff" },
    limited: { color: "#7a3db8", textColor: "#ffffff" },
    special: { color: "#6b7280", textColor: "#ffffff" },
    unknown: { color: "#7c6755", textColor: "#ffffff" },
  };

  const KEIKYU_LINE_CONFIG = {
    main: {
      id: "main",
      name: "本線",
      directions: { "1": "浦賀・三崎口方面", "2": "品川・泉岳寺方面" },
    },
    airport: {
      id: "airport",
      name: "空港線",
      directions: { "1": "羽田空港方面", "2": "京急蒲田方面" },
    },
    daishi: {
      id: "daishi",
      name: "大師線",
      directions: { "1": "小島新田方面", "2": "京急川崎方面" },
    },
    zushi: {
      id: "zushi",
      name: "逗子線",
      directions: { "1": "逗子・葉山方面", "2": "金沢八景方面" },
    },
    kurihama: {
      id: "kurihama",
      name: "久里浜線",
      directions: { "1": "三崎口方面", "2": "堀ノ内方面" },
    },
  };

  const KEIKYU_STATION_SEQUENCES = {
    main: [
      [1, "品川"], [2, "北品川"], [3, "新馬場"], [4, "青物横丁"], [5, "鮫洲"], [6, "立会川"],
      [7, "大森海岸"], [8, "平和島"], [9, "大森町"], [10, "梅屋敷"], [11, "京急蒲田"],
      [18, "雑色"], [19, "六郷土手"], [20, "京急川崎"], [27, "八丁畷"], [28, "鶴見市場"],
      [29, "京急鶴見"], [30, "花月総持寺"], [31, "生麦"], [32, "京急新子安"], [33, "子安"],
      [34, "神奈川新町"], [35, "京急東神奈川"], [36, "神奈川"], [37, "横浜"], [38, "戸部"],
      [39, "日ノ出町"], [40, "黄金町"], [41, "南太田"], [42, "井土ヶ谷"], [43, "弘明寺"],
      [44, "上大岡"], [45, "屏風浦"], [46, "杉田"], [47, "京急富岡"], [48, "能見台"],
      [49, "金沢文庫"], [50, "金沢八景"], [54, "追浜"], [55, "京急田浦"], [56, "安針塚"],
      [57, "逸見"], [58, "汐入"], [59, "横須賀中央"], [60, "県立大学"], [61, "堀ノ内"],
      [62, "京急大津"], [63, "馬堀海岸"], [64, "浦賀"],
    ],
    airport: [
      [11, "京急蒲田"], [12, "糀谷"], [13, "大鳥居"], [14, "穴守稲荷"], [15, "天空橋"], [16, "羽田空港第3ターミナル"], [17, "羽田空港第1・第2ターミナル"],
    ],
    daishi: [
      [20, "京急川崎"], [21, "港町"], [22, "鈴木町"], [23, "川崎大師"], [24, "東門前"], [25, "大師橋"], [26, "小島新田"],
    ],
    zushi: [
      [50, "金沢八景"], [51, "六浦"], [52, "神武寺"], [53, "逗子・葉山"],
    ],
    kurihama: [
      [61, "堀ノ内"], [65, "新大津"], [66, "北久里浜"], [67, "京急久里浜"], [68, "YRP野比"], [69, "京急長沢"], [70, "津久井浜"], [71, "三浦海岸"], [72, "三崎口"],
    ],
  };

  const KEIKYU_EXACT_POSITION_META = {
    B033: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 33, neighborStationNumber: 34, neighborSide: "next", confidence: "high" },
    B049: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 49, neighborStationNumber: 50, neighborSide: "next", confidence: "high" },
    D020: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 20, neighborStationNumber: 19, neighborSide: "previous", confidence: "high" },
    D050: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 50, neighborStationNumber: 49, neighborSide: "previous", confidence: "high" },
    D061: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 61, neighborStationNumber: 60, neighborSide: "previous", confidence: "high" },
    E1011: { lineId: "main", sequenceId: "main", locationType: "station", stationNumber: 11, confidence: "high" },
    E4011: { lineId: "main", sequenceId: "main", locationType: "station", stationNumber: 11, confidence: "high" },
    E8050: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 50, neighborStationNumber: 54, neighborSide: "next", confidence: "high" },
    ED011: { lineId: "main", sequenceId: "main", locationType: "station", stationNumber: 11, confidence: "high" },
    ED020: { lineId: "main", sequenceId: "main", locationType: "station", stationNumber: 20, confidence: "high" },
    ED050: { lineId: "main", sequenceId: "main", locationType: "station", stationNumber: 50, confidence: "high" },
    ED061: { lineId: "main", sequenceId: "main", locationType: "station", stationNumber: 61, confidence: "high" },
    EU065: { lineId: "kurihama", sequenceId: "kurihama", locationType: "station", stationNumber: 61, label: "堀ノ内", confidence: "high" },
    N050: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 50, neighborStationNumber: 49, neighborSide: "previous", confidence: "high" },
    S011: { lineId: "airport", sequenceId: "airport", locationType: "section", stationNumber: 11, neighborStationNumber: 12, neighborSide: "next", confidence: "high" },
    S020: { lineId: "daishi", sequenceId: "daishi", locationType: "section", stationNumber: 20, neighborStationNumber: 21, neighborSide: "next", confidence: "high" },
    S050: { lineId: "zushi", sequenceId: "zushi", locationType: "section", stationNumber: 50, neighborStationNumber: 51, neighborSide: "next", confidence: "high" },
    S061: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 61, neighborStationNumber: 62, neighborSide: "next", confidence: "high" },
    SD020: { lineId: "daishi", sequenceId: "daishi", locationType: "station", stationNumber: 20, confidence: "high" },
    SU020: { lineId: "daishi", sequenceId: "daishi", locationType: "station", stationNumber: 20, confidence: "high" },
    U011: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 11, neighborStationNumber: 18, neighborSide: "next", confidence: "high" },
    U020: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 20, neighborStationNumber: 27, neighborSide: "next", confidence: "high" },
    U050: { lineId: "main", sequenceId: "main", locationType: "section", stationNumber: 50, neighborStationNumber: 54, neighborSide: "next", confidence: "high" },
    U061: { lineId: "kurihama", sequenceId: "kurihama", locationType: "section", stationNumber: 61, neighborStationNumber: 65, neighborSide: "next", confidence: "high" },
  };

  const KEIKYU_TRAIN_KIND_META = {
    "1": { label: "快特", color: "#009944", textColor: "#ffffff" },
    "2": { label: "特急", color: "#d23431", textColor: "#ffffff" },
    "3": { label: "急行", color: "#1358b8", textColor: "#ffffff" },
    "4": { label: "普通", color: "#2f2f2f", textColor: "#ffffff" },
    "6": { label: "エアポート快特", color: "#f39800", textColor: "#111111" },
    "12": { label: "ウィング", color: "#6a2fb5", textColor: "#ffffff" },
    unknown: { label: "不明", color: "#7c6755", textColor: "#ffffff" },
  };

  const KEIKYU_ODPT_TRAIN_TYPE_LABELS = {
    Local: "普通",
    Express: "急行",
    LimitedExpress: "特急",
    RapidLimitedExpress: "快特",
    AirportRapidLimitedExpress: "エアポート快特",
    MorningWing: "モーニング・ウィング",
    EveningWing: "イブニング・ウィング",
    Wing: "ウィング",
  };

  const KEIKYU_ODPT_LINE_IDS = {
    Main: "main",
    Airport: "airport",
    Kurihama: "kurihama",
    Daishi: "daishi",
    Zushi: "zushi",
  };

  const STATION_LABEL_REPLACEMENTS = {
    "羽田空港第1･第2ターミナル": "羽田空港第1・第2ターミナル",
    "羽田空港第1・第2ターミナル駅": "羽田空港第1・第2ターミナル",
    "羽田空港第3ターミナル駅": "羽田空港第3ターミナル",
    "YRP野比駅": "YRP野比",
    "逗子・葉山駅": "逗子・葉山",
  };

  const KEISEI_SPECIAL_STOP_META = {
    "43": [
      {
        label: "駒井野信号場",
        lineCode: "1",
        between: ["京成成田", "空港第2ビル"],
      },
      {
        label: "駒井野信号場",
        lineCode: "2",
        between: ["京成成田", "東成田"],
      },
    ],
    "147": [
      {
        label: "根古谷信号場",
        lineCode: "3",
        between: ["成田湯川", "空港第2ビル"],
      },
    ],
  };

  const KEISEI_POSITION_OVERRIDES = {
    "S010": {
      lineCode: "4",
      between: ["京成立石", "青砥"],
    },
    "D010": {
      lineCode: "1",
      between: ["お花茶屋", "青砥"],
    },
    "W011": {
      lineCode: "1",
      between: ["青砥", "京成高砂"],
    },
    "K011": {
      lineCode: "3",
      between: ["新柴又", "京成高砂"],
    },
    "D043": {
      lineCode: "1",
      between: ["京成成田", "駒井野信号場"],
    },
    "S044": {
      lineCode: "3",
      between: ["根古谷信号場", "空港第2ビル"],
    },
    "D046": {
      lineCode: "2",
      between: ["駒井野信号場", "東成田"],
    },
    "D147": {
      lineCode: "3",
      between: ["成田湯川", "根古谷信号場"],
    },
    "D252": {
      lineCode: "1",
      between: ["青砥", "京成高砂"],
    },
  };

  const TOEI_STATION_ORDER = [
    "西馬込", "馬込", "中延", "戸越", "五反田", "高輪台", "泉岳寺", "三田", "大門", "新橋",
    "東銀座", "宝町", "日本橋", "人形町", "東日本橋", "浅草橋", "蔵前", "浅草", "本所吾妻橋", "押上",
  ];

  const TOEI_DIRECTION_LABELS = { Northbound: "押上方面", Southbound: "西馬込方面" };

  const TOEI_TRAIN_TYPE_LABELS = {
    Local: "普通",
    Express: "急行",
    Rapid: "快速",
    LimitedExpress: "特急",
    RapidLimitedExpress: "快特",
    AirportRapidLimitedExpress: "エアポート快特",
    AccessExpress: "アクセス特急",
    CommuterLimitedExpress: "通勤特急",
  };

  const ODPT_LABELS = {
    Kitashinagawa: "北品川", Shimbamba: "新馬場", AomonoYokocho: "青物横丁", Samezu: "鮫洲",
    Tachiaigawa: "立会川", Omorikaigan: "大森海岸", Heiwajima: "平和島", Omorimachi: "大森町",
    Umeyashiki: "梅屋敷", KeikyuKamata: "京急蒲田", Zoshiki: "雑色", Rokugodote: "六郷土手",
    HatchoNawate: "八丁畷", TsurumiIchiba: "鶴見市場", KeikyuTsurumi: "京急鶴見",
    Kagetsusojiji: "花月総持寺", Namamugi: "生麦", KeikyuShinkoyasu: "京急新子安", Koyasu: "子安",
    KanagawaShimmachi: "神奈川新町", KeikyuHigashikanagawa: "京急東神奈川", Kanagawa: "神奈川",
    Yokohama: "横浜", Tobe: "戸部", Hinodecho: "日ノ出町", Koganecho: "黄金町",
    Minamiota: "南太田", Idogaya: "井土ヶ谷", Gumyoji: "弘明寺", Kamiooka: "上大岡",
    Byobugaura: "屏風浦", Sugita: "杉田", KeikyuTomioka: "京急富岡", Nokendai: "能見台",
    KanazawaHakkei: "金沢八景", Oppama: "追浜", KeikyuTaura: "京急田浦", Anjinzuka: "安針塚",
    Hemi: "逸見", Shioiri: "汐入", YokosukaChuo: "横須賀中央", Kenritsudaigaku: "県立大学",
    Horinouchi: "堀ノ内", KeikyuOtsu: "京急大津", Maborikaigan: "馬堀海岸",
    Kojiya: "糀谷", Otorii: "大鳥居", AnamoriInari: "穴守稲荷", Tenkubashi: "天空橋",
    Minatocho: "港町", Suzukicho: "鈴木町", Kawasakidaishi: "川崎大師", Higashimonzen: "東門前",
    Daishibashi: "大師橋", Kojimashinden: "小島新田", Mutsuura: "六浦", Jimmuji: "神武寺",
    ZushiHayama: "逗子・葉山", Shinotsu: "新大津", Kitakurihama: "北久里浜",
    YrpNobi: "YRP野比", KeikyuNagasawa: "京急長沢", Tsukuihama: "津久井浜",
    NishiMagome: "西馬込", Magome: "馬込", Nakanobu: "中延", Togoshi: "戸越", Gotanda: "五反田", Takanawadai: "高輪台",
    Sengakuji: "泉岳寺", Mita: "三田", Daimon: "大門", Shimbashi: "新橋", HigashiGinza: "東銀座", Takaracho: "宝町",
    Nihombashi: "日本橋", Ningyocho: "人形町", HigashiNihombashi: "東日本橋", Asakusabashi: "浅草橋", Kuramae: "蔵前",
    Asakusa: "浅草", HonjoAzumabashi: "本所吾妻橋", Oshiage: "押上", HanedaAirportTerminal1and2: "羽田空港第1・第2ターミナル",
    HanedaAirportTerminal3: "羽田空港第3ターミナル", Miurakaigan: "三浦海岸", Misakiguchi: "三崎口", KeiseiTakasago: "京成高砂",
    Aoto: "青砥", ImbaNihonIdai: "印旛日本医大", InzaiMakinohara: "印西牧の原", NishiShiroi: "西白井",
    NaritaAirportTerminal1: "成田空港第1ターミナル", NaritaAirportTerminal2and3: "成田空港第2・第3ターミナル",
    Shinagawa: "品川", KanazawaBunko: "金沢文庫", KeikyuKawasaki: "京急川崎", Uraga: "浦賀", KeikyuKurihama: "京急久里浜",
    KeiseiNakayama: "京成中山", KeiseiYawata: "京成八幡",
  };
  const ODPT_LABELS_BY_KEY = new Map(Object.entries(ODPT_LABELS).map(([key, label]) => [key.toLowerCase(), label]));

  const KEISEI_DIRECTION_LABELS = { "0": "上り", "1": "下り" };
  const MATSUDO_DIRECTION_LABELS = { "0": "上り", "1": "下り" };

  const LIVE_CACHE = new Map();

  function normalizeKeiseiDirectionCode(value) {
    const code = stringOrEmpty(value).trim();
    if (code === "0") {
      return "0";
    }
    if (code === "1") {
      return "1";
    }
    return code;
  }

  function stringOrEmpty(value) {
    return value == null ? "" : String(value);
  }

  function ensureArray(value) {
    if (value == null) {
      return [];
    }
    return Array.isArray(value) ? value : [value];
  }

  function toNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function firstNonEmpty(values) {
    for (const value of values || []) {
      const text = stringOrEmpty(value).trim();
      if (text) {
        return text;
      }
    }
    return "";
  }

  function uniqueStrings(values) {
    const seen = new Set();
    const result = [];
    (values || []).forEach((value) => {
      const text = stringOrEmpty(value);
      if (!text || seen.has(text)) {
        return;
      }
      seen.add(text);
      result.push(text);
    });
    return result;
  }

  function tokenTail(value) {
    const text = stringOrEmpty(value).trim();
    if (!text) {
      return "";
    }
    const parts = text.split(/[.:]/);
    return parts[parts.length - 1];
  }

  function localeCompareJa(left, right) {
    return stringOrEmpty(left).localeCompare(stringOrEmpty(right), "ja");
  }

  function buildUrl(base, params) {
    const url = new URL(base, window.location.href);
    Object.entries(params || {}).forEach(([key, value]) => {
      const text = stringOrEmpty(value);
      if (text) {
        url.searchParams.set(key, text);
      }
    });
    return url.toString();
  }

  function isoNow() {
    return new Date().toISOString();
  }

  function getJstServiceDay(now = new Date()) {
    const shifted = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    if (shifted.getUTCHours() < 3) {
      shifted.setUTCDate(shifted.getUTCDate() - 1);
    }
    return [
      shifted.getUTCFullYear(),
      String(shifted.getUTCMonth() + 1).padStart(2, "0"),
      String(shifted.getUTCDate()).padStart(2, "0"),
    ].join("-");
  }

  function normalizeEncoding(encoding) {
    const text = stringOrEmpty(encoding).toLowerCase();
    if (!text || text === "utf8") {
      return "utf-8";
    }
    if (text === "cp932" || text === "windows-31j" || text === "shift_jis") {
      return "shift_jis";
    }
    return text;
  }

  function getCacheEntry(key) {
    const cached = LIVE_CACHE.get(key);
    if (!cached || cached.expiresAt <= Date.now()) {
      LIVE_CACHE.delete(key);
      return null;
    }
    return cached.value;
  }

  async function getCachedObject(key, ttlSeconds, supplier) {
    const cached = getCacheEntry(key);
    if (cached !== null) {
      return cached;
    }
    const value = await supplier();
    LIVE_CACHE.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
    return value;
  }

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!response.ok) {
      if (options.readError) {
        const payload = await response.json().catch(() => null);
        if (payload?.error) throw new Error(payload.error);
      }
      throw new Error(`HTTP ${response.status} ${url}`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    let lastError = null;
    for (const encoding of options.encodings || ["utf-8"]) {
      try {
        const decoder = new TextDecoder(normalizeEncoding(encoding));
        return JSON.parse(decoder.decode(bytes));
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error(`JSON decode failed: ${url}`);
  }

  function getTokyoNowParts() {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = {};
    formatter.formatToParts(new Date()).forEach((part) => {
      if (part.type !== "literal") {
        parts[part.type] = part.value;
      }
    });
    return parts;
  }

  function getOperationalDate() {
    const parts = getTokyoNowParts();
    const date = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
    if (Number(parts.hour) < 4) {
      date.setUTCDate(date.getUTCDate() - 1);
    }
    return date;
  }

  function getOperationalDateString() {
    const date = getOperationalDate();
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  }

  function getOperationalDateCompact() {
    return getOperationalDateString().replaceAll("-", "");
  }

  function isHolidayServiceDay() {
    const weekday = getOperationalDate().getUTCDay();
    return weekday === 0 || weekday === 6;
  }

  function padNumber(value, size = 2) {
    return String(value).padStart(size, "0");
  }

  function toTokyoIso(year, month, day, hour = 0, minute = 0, second = 0) {
    const text = `${padNumber(year, 4)}-${padNumber(month)}-${padNumber(day)}T${padNumber(hour)}:${padNumber(minute)}:${padNumber(second)}+09:00`;
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? isoNow() : date.toISOString();
  }

  function buildManifestSummary(totalNetworks) {
    return { totalTrains: 0, delayedTrains: 0, researchTrains: 0, healthyNetworks: 0, loadedNetworks: 0, totalNetworks };
  }

  function buildNetworkShell(networkId) {
    const meta = NETWORK_META[networkId];
    return {
      id: networkId,
      label: meta.label,
      description: meta.description,
      accentColor: meta.accentColor,
      status: "idle",
      updatedAt: "",
      trains: [],
      warnings: [],
      error: "",
      sourceUrls: meta.sourceUrls,
      meta: {},
      loaded: false,
    };
  }

  function compareGenericTrain(left, right) {
    const lineCompare = localeCompareJa(left.lineLabel, right.lineLabel);
    if (lineCompare !== 0) {
      return lineCompare;
    }
    const directionCompare = localeCompareJa(left.directionLabel, right.directionLabel);
    if (directionCompare !== 0) {
      return directionCompare;
    }
    const positionCompare = toNumber(left.positionOrder, 999999) - toNumber(right.positionOrder, 999999);
    if (positionCompare !== 0) {
      return positionCompare;
    }
    return localeCompareJa(left.trainNumber, right.trainNumber);
  }

  function classifyServiceTone(label) {
    const text = stringOrEmpty(label);
    if (!text) {
      return "unknown";
    }
    if (text.includes("普通")) {
      return "local";
    }
    if (text.includes("ライナー") || text.includes("ウィング")) {
      return "limited";
    }
    if (["快特", "特急", "急行", "快速", "アクセス特急"].some((token) => text.includes(token))) {
      return "express";
    }
    if (["回送", "試運転", "臨時"].some((token) => text.includes(token))) {
      return "special";
    }
    return "unknown";
  }

  function pickPalette(label) {
    return SERVICE_PALETTE[classifyServiceTone(label)] || SERVICE_PALETTE.unknown;
  }

  function pickKeiseiPalette(serviceTypeCode, label) {
    const code = stringOrEmpty(serviceTypeCode).trim();
    const text = stringOrEmpty(label);

    if (["0", "1", "2", "16"].includes(code) || ["スカイライナー", "モーニングライナー", "臨時ライナー", "イブニングライナー", "シティライナー"].some((token) => text.includes(token))) {
      return { color: "#0b3b8c", textColor: "#ffffff" };
    }
    if (["17", "18"].includes(code) || text.includes("アクセス特急")) {
      return { color: "#f39800", textColor: "#111111" };
    }
    if (code === "3" || text.includes("通勤特急")) {
      return { color: "#69c7f0", textColor: "#0b2942" };
    }
    if (["13", "14", "15"].includes(code) || text.includes("快速特急")) {
      return { color: "#009944", textColor: "#ffffff" };
    }
    if (code === "4" || text.includes("特急")) {
      return { color: "#d23431", textColor: "#ffffff" };
    }
    if (["10", "11"].includes(code) || text.includes("快速")) {
      return { color: "#ff5fa2", textColor: "#ffffff" };
    }
    if (code === "6" || text.includes("普通")) {
      return { color: "#2f2f2f", textColor: "#ffffff" };
    }
    return pickPalette(label);
  }

  function inferOwnerLabelFromTrainNumber(trainNumber, networkId) {
    const text = stringOrEmpty(trainNumber);
    if (!text) {
      return "";
    }
    if (/H$/i.test(text)) {
      return "京急";
    }
    if (/T$/i.test(text)) {
      return "都営";
    }
    if (/N$/i.test(text)) {
      return "北総";
    }
    if (/K$/i.test(text) || /AE/i.test(text)) {
      return "京成";
    }
    if (/^\d+$/.test(text)) {
      return networkId === "keikyu" ? "京急" : "京成";
    }
    return "";
  }

  function decodeKeikyuStationLabel(value) {
    const text = stringOrEmpty(value).replaceAll("縲", " ").trim();
    return STATION_LABEL_REPLACEMENTS[text] || text;
  }

  function inferKeikyuLineId(stationNumber, positionCode) {
    if (stationNumber >= 12 && stationNumber <= 17) {
      return "airport";
    }
    if (stationNumber >= 21 && stationNumber <= 26) {
      return "daishi";
    }
    if (stationNumber >= 51 && stationNumber <= 53) {
      return "zushi";
    }
    if (stationNumber >= 65 && stationNumber <= 72) {
      return "kurihama";
    }
    return "main";
  }

  function findStationEntry(sequence, stationNumber) {
    return (sequence || []).find((entry) => entry[0] === stationNumber) || null;
  }

  function findStationIndex(sequence, stationNumber) {
    return (sequence || []).findIndex((entry) => entry[0] === stationNumber);
  }

  function buildKeikyuSectionLabel(stationEntry, neighborEntry) {
    if (!stationEntry) {
      return "";
    }
    if (!neighborEntry) {
      return stationEntry[1];
    }
    return `${neighborEntry[1]} - ${stationEntry[1]} 間`;
  }

  function finalizeKeikyuPosition(lineId, locationType, stationNumber, positionCode, forcedLabel, confidence, options = {}) {
    const sequenceId = stringOrEmpty(options.sequenceId) || lineId;
    const sequence = KEIKYU_STATION_SEQUENCES[sequenceId] || KEIKYU_STATION_SEQUENCES.main;
    const stationEntry = findStationEntry(sequence, stationNumber);
    const stationLabel = forcedLabel || (stationEntry ? stationEntry[1] : positionCode);
    let locationLabel = stationLabel;
    let positionOrder = 999999;

    if (stationEntry) {
      const index = findStationIndex(sequence, stationNumber);
      positionOrder = index * 10;
      if (locationType === "section") {
        const neighborEntry = options.neighborStationNumber
          ? findStationEntry(sequence, options.neighborStationNumber)
          : ((options.neighborSide === "previous" ? sequence[index - 1] : sequence[index + 1]) || sequence[index + 1] || sequence[index - 1] || stationEntry);
        const neighborSide = options.neighborSide === "previous" ? "previous" : "next";
        locationLabel = buildKeikyuSectionLabel(stationEntry, neighborEntry);
        positionOrder = index * 10 + (neighborSide === "previous" ? -5 : 5);
      }
    }

    return {
      lineId,
      locationLabel,
      locationType,
      positionOrder,
      confidence,
      stationLabel,
      stationNumber,
    };
  }

  function resolveKeikyuPosition(positionCode) {
    const exact = KEIKYU_EXACT_POSITION_META[positionCode];
    if (exact) {
      return finalizeKeikyuPosition(
        exact.lineId,
        exact.locationType,
        exact.stationNumber,
        positionCode,
        exact.label || "",
        exact.confidence || "high",
        exact
      );
    }

    let match = /^(EU|ED)(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(inferKeikyuLineId(Number(match[2]), positionCode), "station", Number(match[2]), positionCode, "", "high");
    }
    match = /^U(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(inferKeikyuLineId(Number(match[1]), positionCode), "section", Number(match[1]), positionCode, "", "high", { neighborSide: "next" });
    }
    match = /^D(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(inferKeikyuLineId(Number(match[1]), positionCode), "section", Number(match[1]), positionCode, "", "high", { neighborSide: "previous" });
    }
    match = /^S(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(inferKeikyuLineId(Number(match[1]), positionCode), "section", Number(match[1]), positionCode, "", "high", { neighborSide: "next" });
    }
    match = /^N(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(inferKeikyuLineId(Number(match[1]), positionCode), "section", Number(match[1]), positionCode, "", "high", { neighborSide: "previous" });
    }
    match = /^(SU|SD)(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(inferKeikyuLineId(Number(match[2]), positionCode), "station", Number(match[2]), positionCode, "", "high");
    }
    match = /(\d{3})$/.exec(positionCode);
    if (match) {
      return finalizeKeikyuPosition(
        inferKeikyuLineId(Number(match[1]), positionCode),
        positionCode.startsWith("E") ? "station" : "section",
        Number(match[1]),
        positionCode,
        "",
        "low",
        { neighborSide: "next" }
      );
    }

    return {
      lineId: "main",
      locationLabel: positionCode || "位置不明",
      locationType: "section",
      positionOrder: 999999,
      confidence: "low",
      stationLabel: "",
      stationNumber: 0,
    };
  }

  function normalizeKeikyuTimetableTime(value) {
    const text = stringOrEmpty(value).trim();
    return text && text !== "-" ? text : "";
  }

  function normalizeKeikyuTimetablePayload(payload) {
    const rows = [];
    const info = payload && typeof payload === "object" ? payload.info || {} : {};

    ensureArray(payload && payload.stations).forEach((row) => {
      const platform = firstNonEmpty([row.platform, row.platformNumber]);
      const arrivalTime = normalizeKeikyuTimetableTime(row.arrival || row.arrivalTime);
      const departureTime = normalizeKeikyuTimetableTime(row.departure || row.departureTime || row.time);
      const isSkip = stringOrEmpty(row.isSkip || row.isPass || row.pass) === "1";
      const stationLabel = decodeKeikyuStationLabel(firstNonEmpty([row.stationName, row.name]));
      if (!(stationLabel || arrivalTime || departureTime || platform)) {
        return;
      }
      rows.push({
        stationCode: stringOrEmpty(row.stationCode || row.code),
        stationLabel,
        arrivalTime,
        departureTime,
        stopType: isSkip ? "通過" : (platform ? `${platform}番線` : "停車"),
        platform,
        formation: stringOrEmpty(row.formation),
        numberOfCars: stringOrEmpty(row.numberOfCars),
      });
    });

    let vehicleLabel = firstNonEmpty([info.formation, info.numberOfCars]);
    if (vehicleLabel && /^\d+$/.test(vehicleLabel)) {
      vehicleLabel = `${vehicleLabel}両`;
    }
    if (!vehicleLabel) {
      vehicleLabel = firstNonEmpty(rows.map((row) => row.formation));
    }
    if (!vehicleLabel) {
      const cars = firstNonEmpty(rows.map((row) => row.numberOfCars));
      vehicleLabel = cars ? (cars.endsWith("両") ? cars : `${cars}両`) : "";
    }

    return {
      originLabel: firstNonEmpty([decodeKeikyuStationLabel(info.from), decodeKeikyuStationLabel(payload && payload.from)]),
      destinationLabel: firstNonEmpty([decodeKeikyuStationLabel(info.to), decodeKeikyuStationLabel(payload && payload.to)]),
      detailRows: rows,
      detailSummary: "京急列車別時刻表",
      vehicleLabel,
    };
  }

  function labelOdptToken(value) {
    const tail = tokenTail(value);
    if (!tail) {
      return "";
    }
    return ODPT_LABELS_BY_KEY.get(tail.toLowerCase()) || tail.replace(/([a-z])([A-Z])/g, "$1 $2");
  }

  function labelOdptList(value) {
    const items = ensureArray(value);
    return items.length > 0 ? labelOdptToken(items[0]) : "";
  }

  function labelOdptTitle(value) {
    if (Array.isArray(value)) {
      return value.length > 0 ? labelOdptTitle(value[0]) : "";
    }
    if (value && typeof value === "object") {
      return firstNonEmpty([value.ja, value["ja-Hrkt"], value.en]);
    }
    return stringOrEmpty(value).trim();
  }

  function labelOdptRecordValue(record, fieldName) {
    const stationId = ensureArray(record[fieldName])[0];
    return firstNonEmpty([
      ODPT_LABELS_BY_KEY.get(tokenTail(stationId).toLowerCase()),
      labelOdptTitle(record[`${fieldName}Title`]),
      labelOdptList(record[fieldName]),
    ]);
  }

  function resolveKeikyuOdptLine(railwayToken) {
    const lineId = KEIKYU_ODPT_LINE_IDS[tokenTail(railwayToken)] || "main";
    return {
      lineId,
      lineConfig: KEIKYU_LINE_CONFIG[lineId] || KEIKYU_LINE_CONFIG.main,
    };
  }

  function getKeikyuStationOrder(lineId, stationLabel) {
    const sequence = KEIKYU_STATION_SEQUENCES[lineId] || [];
    const index = sequence.findIndex((entry) => entry[1] === stationLabel);
    return index >= 0 ? index : 999999;
  }

  function resolveKeikyuOdptPosition(record, lineId) {
    const fromLabel = labelOdptRecordValue(record, "odpt:fromStation");
    const toLabel = labelOdptRecordValue(record, "odpt:toStation");
    const fromOrder = getKeikyuStationOrder(lineId, fromLabel);
    const toOrder = getKeikyuStationOrder(lineId, toLabel);
    const positionCode = [
      stringOrEmpty(record["odpt:fromStation"]),
      stringOrEmpty(record["odpt:toStation"]),
    ].filter(Boolean).join(" -> ");

    if (fromLabel && toLabel && fromLabel !== toLabel) {
      const knownOrders = [fromOrder, toOrder].filter((value) => value < 999999);
      return {
        positionCode,
        locationLabel: `${fromLabel} - ${toLabel}間`,
        locationType: "section",
        positionOrder: knownOrders.length > 0
          ? knownOrders.reduce((sum, value) => sum + value, 0) / knownOrders.length
          : 999999,
        confidence: knownOrders.length === 2 ? "high" : "medium",
      };
    }

    const stationLabel = fromLabel || toLabel;
    if (stationLabel) {
      const order = fromLabel ? fromOrder : toOrder;
      return {
        positionCode,
        locationLabel: stationLabel,
        locationType: "station",
        positionOrder: order,
        confidence: order < 999999 ? "high" : "medium",
      };
    }

    return {
      positionCode,
      locationLabel: "位置不明",
      locationType: "section",
      positionOrder: 999999,
      confidence: "low",
    };
  }

  function resolveKeikyuOdptDirection(record, lineConfig, destinationLabel) {
    const directionToken = tokenTail(record["odpt:railDirection"]);
    if (/^(Outbound|Southbound)$/i.test(directionToken)) {
      return { directionCode: "1", directionLabel: lineConfig.directions["1"] };
    }
    if (/^(Inbound|Northbound)$/i.test(directionToken)) {
      return { directionCode: "2", directionLabel: lineConfig.directions["2"] };
    }

    const outboundDestinations = [
      "浦賀", "三崎口", "三浦海岸", "京急久里浜", "羽田空港第1・第2ターミナル",
      "羽田空港第3ターミナル", "小島新田", "逗子・葉山",
    ];
    const inboundDestinations = ["品川", "泉岳寺", "西馬込", "押上", "京成上野", "成田空港第1ターミナル"];
    if (outboundDestinations.includes(destinationLabel)) {
      return { directionCode: "1", directionLabel: lineConfig.directions["1"] };
    }
    if (inboundDestinations.includes(destinationLabel)) {
      return { directionCode: "2", directionLabel: lineConfig.directions["2"] };
    }
    return {
      directionCode: directionToken || "unknown",
      directionLabel: labelOdptToken(record["odpt:railDirection"]) || "方向不明",
    };
  }

  function labelKeikyuOdptTrainType(record) {
    const typeToken = tokenTail(record["odpt:trainType"]);
    return firstNonEmpty([
      labelOdptTitle(record["odpt:trainTypeTitle"]),
      KEIKYU_ODPT_TRAIN_TYPE_LABELS[typeToken],
      labelOdptToken(record["odpt:trainType"]),
      "不明",
    ]);
  }

  function pickKeikyuServiceMeta(serviceTypeLabel) {
    if (serviceTypeLabel.includes("エアポート快特")) {
      return KEIKYU_TRAIN_KIND_META["6"];
    }
    if (serviceTypeLabel.includes("快特")) {
      return KEIKYU_TRAIN_KIND_META["1"];
    }
    if (serviceTypeLabel.includes("特急")) {
      return KEIKYU_TRAIN_KIND_META["2"];
    }
    if (serviceTypeLabel.includes("急行")) {
      return KEIKYU_TRAIN_KIND_META["3"];
    }
    if (serviceTypeLabel.includes("普通")) {
      return KEIKYU_TRAIN_KIND_META["4"];
    }
    if (serviceTypeLabel.includes("ウィング")) {
      return KEIKYU_TRAIN_KIND_META["12"];
    }
    return Object.assign({}, KEIKYU_TRAIN_KIND_META.unknown, { label: serviceTypeLabel || "不明" });
  }

  function normalizeKeikyuOdptTrain(record, fetchedAt) {
    const { lineId, lineConfig } = resolveKeikyuOdptLine(record["odpt:railway"]);
    const trainNumber = stringOrEmpty(record["odpt:trainNumber"]);
    const destinationLabel = firstNonEmpty([
      labelOdptRecordValue(record, "odpt:destinationStation"),
      labelOdptRecordValue(record, "odpt:terminalStation"),
    ]);
    const originLabel = firstNonEmpty([
      labelOdptRecordValue(record, "odpt:startingStation"),
      labelOdptRecordValue(record, "odpt:originStation"),
    ]);
    const direction = resolveKeikyuOdptDirection(record, lineConfig, destinationLabel);
    const positionInfo = resolveKeikyuOdptPosition(record, lineId);
    const serviceTypeLabel = labelKeikyuOdptTrainType(record);
    const serviceMeta = pickKeikyuServiceMeta(serviceTypeLabel);
    const carComposition = toNumber(record["odpt:carComposition"], 0);
    const snapshotDate = new Date(record["dc:date"] || fetchedAt);
    const serviceDay = Number.isFinite(snapshotDate.getTime()) ? getJstServiceDay(snapshotDate) : "";
    const detailAvailable = Boolean(serviceDay) && /^[A-Za-z0-9]{1,16}$/.test(trainNumber)
      && trainNumber !== "0" && ["1", "2"].includes(direction.directionCode)
      && Boolean(KEIKYU_ODPT_LINE_IDS[tokenTail(record["odpt:railway"])]);

    return {
      networkId: "keikyu",
      trainNumber: trainNumber || "(列番なし)",
      lineId,
      lineLabel: lineConfig.name,
      directionCode: direction.directionCode,
      directionLabel: direction.directionLabel,
      positionCode: positionInfo.positionCode,
      locationLabel: positionInfo.locationLabel,
      locationType: positionInfo.locationType,
      positionOrder: positionInfo.positionOrder,
      confidence: positionInfo.confidence,
      serviceTypeCode: tokenTail(record["odpt:trainType"]),
      serviceTypeLabel,
      serviceTone: classifyServiceTone(serviceTypeLabel),
      serviceColor: serviceMeta.color,
      serviceTextColor: serviceMeta.textColor,
      originLabel,
      destinationLabel,
      platform: stringOrEmpty(record["odpt:platformNumber"]),
      delayMinutes: normalizeToeiDelayMinutes(record["odpt:delay"]),
      ownerLabel: firstNonEmpty([
        labelOdptTitle(record["odpt:trainOwnerTitle"]),
        labelOdptToken(record["odpt:trainOwner"] || record["odpt:operator"]),
      ]),
      vehicleLabel: carComposition > 0 ? `${carComposition}両` : "",
      sourceTags: ["live"],
      researchCandidate: positionInfo.confidence !== "high" || !destinationLabel,
      note: "ODPT Challenge 2026",
      detailAvailable,
      detailKey: detailAvailable ? `keikyu:${serviceDay}:${lineId}:${direction.directionCode}:${trainNumber}` : "",
      detailRequest: detailAvailable ? { trainNumber, lineId, direction: direction.directionCode, serviceDay } : null,
      detailRows: [],
      detailSummary: detailAvailable ? "京急列車別時刻表" : "",
    };
  }

  async function fetchOdptSnapshot(networkId) {
    const isLocal = ["127.0.0.1", "localhost"].includes(window.location?.hostname);
    const endpoint = isLocal ? `./data/odpt/${networkId}.json`
      : `${ODPT_WORKER_BASE}/api/odpt/${networkId}/trains`;
    let snapshot = await fetchJson(endpoint, { readError: true }).catch((error) => {
      if (networkId === "keikyu" && localKeikyuTimetable) return null;
      throw error;
    });
    if (networkId === "keikyu" && localKeikyuTimetable && snapshot?.status !== "ok") {
      snapshot = await fetchJson("/api/local/keikyu/snapshot", { readError: true });
    }
    if (snapshot?.status === "not_configured") {
      throw new Error("ローカルのODPTキーが設定されていません。");
    }
    if (snapshot?.status !== "ok" || !Array.isArray(snapshot.trains) || !Number.isFinite(Date.parse(snapshot.fetchedAt))) {
      const status = Number(snapshot?.httpStatus);
      throw new Error(status ? `ODPTの取得に失敗しました（HTTP ${status}）。` : "ODPTの取得に失敗しました。");
    }
    return snapshot;
  }

  async function buildKeikyuSnapshot() {
    return getCachedObject("network:keikyu", 10, async () => {
      const { trains: payload, fetchedAt } = await fetchOdptSnapshot("keikyu");
      const trains = payload
        .filter((row) => row && typeof row === "object")
        .map((row) => normalizeKeikyuOdptTrain(row, fetchedAt));
      return {
        id: "keikyu",
        label: NETWORK_META.keikyu.label,
        description: NETWORK_META.keikyu.description,
        accentColor: NETWORK_META.keikyu.accentColor,
        status: "ok",
        updatedAt: firstNonEmpty([payload[0] && payload[0]["dc:date"]]),
        fetchedAt,
        trains: trains.sort(compareGenericTrain),
        boardLines: Object.entries(KEIKYU_STATION_SEQUENCES).map(([id, stations]) => ({
          id, label: KEIKYU_LINE_CONFIG[id].name, stations: stations.map(([, name]) => name),
        })),
        warnings: [
          "京急データは公共交通オープンデータチャレンジ2026の限定ライセンスに基づきます。",
          "ODPTの提供範囲上、品川 - 泉岳寺間は対象外です。",
          "列車別時刻表は保存済みデータがある列車で表示します。",
        ],
        error: "",
        sourceUrls: NETWORK_META.keikyu.sourceUrls,
        meta: {
          source: "ODPT Challenge 2026",
          detailMode: "保存済み列車別時刻表",
        },
        loaded: true,
      };
    });
  }

  function normalizeToeiDelayMinutes(value) {
    const seconds = toNumber(value, 0);
    if (seconds <= 0) {
      return 0;
    }
    return Number.isInteger(seconds / 60) ? seconds / 60 : Number((seconds / 60).toFixed(1));
  }

  function matchesToeiCalendar(calendarToken) {
    const tail = tokenTail(calendarToken);
    return isHolidayServiceDay() ? tail === "SaturdayHoliday" : tail === "Weekday";
  }

  function resolveToeiPosition(fromStation, toStation) {
    const fromLabel = labelOdptToken(fromStation);
    const toLabel = labelOdptToken(toStation);
    if (fromLabel && toLabel && fromLabel !== toLabel) {
      const fromOrder = TOEI_STATION_ORDER.indexOf(fromLabel);
      const toOrder = TOEI_STATION_ORDER.indexOf(toLabel);
      const known = fromOrder >= 0 && toOrder >= 0;
      return {
        locationLabel: `${fromLabel} - ${toLabel}間`,
        locationType: "section",
        positionOrder: known ? (fromOrder + toOrder) / 2 : 999999,
        confidence: known ? "high" : "medium",
      };
    }
    if (fromLabel || toLabel) {
      const label = fromLabel || toLabel;
      return {
        locationLabel: label,
        locationType: "station",
        positionOrder: TOEI_STATION_ORDER.indexOf(label) >= 0 ? TOEI_STATION_ORDER.indexOf(label) : 999999,
        confidence: "medium",
      };
    }
    return {
      locationLabel: "位置不明",
      locationType: "section",
      positionOrder: 999999,
      confidence: "low",
    };
  }

  function pickToeiSupplement(directionCode, supplementRows) {
    if (!supplementRows.length) {
      return null;
    }
    const preferredStation = directionCode === "Northbound" ? "泉岳寺" : directionCode === "Southbound" ? "押上" : "";
    return supplementRows.find((row) => row.stationLabel === preferredStation) || supplementRows[0];
  }

  function toeiCalendarForServiceDay(serviceDay) {
    const [year] = serviceDay.split("-");
    const weekday = new Date(`${serviceDay}T00:00:00Z`).getUTCDay();
    const holiday = TOEI_PUBLIC_HOLIDAYS[year]?.split(" ").includes(serviceDay.slice(5));
    return weekday === 0 || weekday === 6 || holiday ? "SaturdayHoliday" : "Weekday";
  }

  async function buildToeiTrainDetail({ trainNumber, direction, serviceDay, calendar }) {
    const url = buildUrl(TOEI_TRAIN_TIMETABLE_ENDPOINT, {
      "odpt:operator": "odpt.Operator:Toei",
      "odpt:railway": TOEI_ASAKUSA_RAILWAY,
      "odpt:calendar": `odpt.Calendar:${calendar}`,
      "odpt:railDirection": `odpt.RailDirection:${direction}`,
    });
    const tables = await getCachedObject(`toei:train-timetable:${serviceDay}:${direction}`, 600, async () => {
      const payload = await fetchJson(url);
      if (!Array.isArray(payload)) throw new Error("都営の時刻表データを読み込めませんでした。");
      return payload;
    });
    const matches = tables.filter((table) => table?.["odpt:railway"] === TOEI_ASAKUSA_RAILWAY
      && table["odpt:trainNumber"] === trainNumber
      && tokenTail(table["odpt:calendar"]) === calendar
      && tokenTail(table["odpt:railDirection"]) === direction);
    if (matches.length !== 1) {
      throw new Error(matches.length
        ? "同じ条件の時刻表が複数あるため、列車を特定できませんでした。"
        : "この列番・方向・運行日区分に一致する都営浅草線の時刻表はありません。");
    }
    const [table] = matches;
    const detailRows = ensureArray(table["odpt:trainTimetableObject"]).filter(Boolean).flatMap((row) => {
      const arrival = row["odpt:arrivalStation"];
      const departure = row["odpt:departureStation"];
      const station = arrival || departure;
      if (!station) return [];
      const platform = stringOrEmpty(row["odpt:platformNumber"]);
      return [{
        stationCode: tokenTail(station),
        stationLabel: labelOdptToken(station),
        arrivalTime: stringOrEmpty(row["odpt:arrivalTime"]),
        departureTime: stringOrEmpty(row["odpt:departureTime"]),
        stopType: platform ? `${platform}番線` : "",
      }];
    });
    if (!detailRows.length) throw new Error("この列車の駅別時刻は提供されていません。");
    return {
      detailRows,
      detailSummary: "都営浅草線 列車別時刻表",
      originLabel: labelOdptList(table["odpt:originStation"]),
      destinationLabel: labelOdptList(table["odpt:destinationStation"]),
      sourceTags: ["timetable"],
    };
  }

  function labelToeiTrainType(trainTypeToken) {
    const tail = tokenTail(trainTypeToken);
    return TOEI_TRAIN_TYPE_LABELS[tail] || labelOdptToken(trainTypeToken) || "不明";
  }

  async function buildToeiTimetableLookup() {
    return getCachedObject(`toei:timetable:${getOperationalDateString()}`, 600, async () => {
      const lookup = {};
      for (const url of Object.values(TOEI_TIMETABLE_ENDPOINTS)) {
        const payload = await fetchJson(url, { encodings: ["utf-8"] });
        ensureArray(payload).forEach((table) => {
          if (!table || typeof table !== "object" || !matchesToeiCalendar(table["odpt:calendar"])) {
            return;
          }
          const stationLabel = labelOdptToken(table["odpt:station"]);
          const stationCode = tokenTail(table["odpt:station"]);
          const directionCode = tokenTail(table["odpt:railDirection"]);
          ensureArray(table["odpt:stationTimetableObject"]).forEach((row) => {
            if (!row || typeof row !== "object") {
              return;
            }
            const trainNumber = stringOrEmpty(row["odpt:trainNumber"]);
            if (!trainNumber) {
              return;
            }
            lookup[trainNumber] = lookup[trainNumber] || [];
            lookup[trainNumber].push({
              stationCode,
              stationLabel,
              directionCode,
              departureTime: stringOrEmpty(row["odpt:departureTime"]),
              platform: stringOrEmpty(row["odpt:platformNumber"]),
              destinationLabel: labelOdptList(row["odpt:destinationStation"]),
            });
          });
        });
      }
      return lookup;
    });
  }

  function normalizeToeiTrain(record, timetableLookup, fetchedAt) {
    const trainNumber = stringOrEmpty(record["odpt:trainNumber"]);
    const directionToken = tokenTail(record["odpt:railDirection"]);
    const observedAt = new Date(record["dc:date"] || fetchedAt);
    const serviceDay = Number.isFinite(observedAt.getTime()) ? getJstServiceDay(observedAt) : "";
    const detailAvailable = Boolean(trainNumber && serviceDay && Object.hasOwn(TOEI_DIRECTION_LABELS, directionToken));
    const directionLabel = TOEI_DIRECTION_LABELS[directionToken] || labelOdptToken(record["odpt:railDirection"]) || "方向不明";
    const supplementRows = timetableLookup[trainNumber] || [];
    const supplement = pickToeiSupplement(directionToken, supplementRows);
    const positionInfo = resolveToeiPosition(record["odpt:fromStation"], record["odpt:toStation"]);
    const destinationLabel = firstNonEmpty([
      labelOdptList(record["odpt:destinationStation"]),
      supplement ? supplement.destinationLabel : "",
    ]);
    const serviceTypeLabel = labelToeiTrainType(record["odpt:trainType"]);
    const palette = pickPalette(serviceTypeLabel);
    const sourceTags = ["live"];
    if (supplement) {
      sourceTags.push("timetable");
    }

    return {
      networkId: "toei",
      trainNumber: trainNumber || "(列番なし)",
      lineId: "asakusa",
      lineLabel: "都営浅草線",
      directionCode: directionToken,
      directionLabel,
      positionCode: [stringOrEmpty(record["odpt:fromStation"]), stringOrEmpty(record["odpt:toStation"])].filter(Boolean).join(" -> "),
      locationLabel: positionInfo.locationLabel,
      locationType: positionInfo.locationType,
      positionOrder: positionInfo.positionOrder,
      confidence: positionInfo.confidence,
      serviceTypeCode: tokenTail(record["odpt:trainType"]),
      serviceTypeLabel,
      serviceTone: classifyServiceTone(serviceTypeLabel),
      serviceColor: palette.color,
      serviceTextColor: palette.textColor,
      originLabel: labelOdptList(record["odpt:originStation"]),
      destinationLabel,
      platform: firstNonEmpty([record["odpt:platformNumber"], supplement ? supplement.platform : ""]),
      delayMinutes: normalizeToeiDelayMinutes(record["odpt:delay"]),
      ownerLabel: labelOdptToken(record["odpt:trainOwner"] || record["odpt:operator"]),
      vehicleLabel: "",
      sourceTags,
      researchCandidate: positionInfo.confidence !== "high" || !destinationLabel,
      note: supplement ? "境界駅時刻表で行先または番線を補完" : "",
      detailRows: [],
      detailSummary: detailAvailable ? "都営浅草線 列車別時刻表" : "",
      detailAvailable,
      detailKey: detailAvailable ? `toei:${serviceDay}:${directionToken}:${trainNumber}` : "",
      detailRequest: detailAvailable ? {
        trainNumber, direction: directionToken, serviceDay, calendar: toeiCalendarForServiceDay(serviceDay),
      } : null,
    };
  }

  async function buildToeiSnapshot() {
    return getCachedObject("network:toei", 10, async () => {
      const { trains: payload, fetchedAt } = await fetchOdptSnapshot("toei");
      const timetableLookup = await buildToeiTimetableLookup().catch(() => null);
      return {
        id: "toei",
        label: NETWORK_META.toei.label,
        description: NETWORK_META.toei.description,
        accentColor: NETWORK_META.toei.accentColor,
        status: "ok",
        updatedAt: firstNonEmpty([payload[0] && payload[0]["dc:date"]]),
        fetchedAt,
        trains: payload.filter((row) => row && typeof row === "object")
          .map((row) => normalizeToeiTrain(row, timetableLookup || {}, fetchedAt)).sort(compareGenericTrain),
        boardLines: [{ id: "asakusa", label: "都営浅草線", stations: TOEI_STATION_ORDER.slice().reverse() }],
        warnings: [
          "fromStation / toStation を主情報として扱い、不足分だけ時刻表で補完します。",
          "直通先の表示は、辞書に無い場合は ODPT トークンを整形して使います。",
          ...(timetableLookup ? [] : ["駅時刻表の補完データを取得できませんでした。"]),
        ],
        error: "",
        sourceUrls: NETWORK_META.toei.sourceUrls,
        meta: {
          timetableStations: ["泉岳寺", "押上"],
          source: "ODPT",
        },
        loaded: true,
      };
    });
  }

  function normalizeRailwayName(value) {
    return stringOrEmpty(value)
      .replace(/空港第２ビル/g, "空港第2ビル")
      .replace(/千葉ﾆｭｰﾀｳﾝ中央/g, "千葉ニュータウン中央")
      .replace(/\s+/g, "");
  }

  function normalizeDisplayRailwayName(value) {
    return normalizeRailwayName(value);
  }

  function keiseiBoardLines(config, matsudo) {
    return Object.keys(config.rosenByCode)
      .filter((id) => (id === "7") === matsudo)
      .map((id) => ({
        id,
        label: matsudo ? "松戸線" : (config.rosenByCode[id]?.name || `路線 ${id}`),
        stations: uniqueStrings((config.lineStations[id] || []).map(({ name }) => name)),
      }));
  }

  function denormalizeRailwayName(value) {
    return stringOrEmpty(value);
  }

  function getKeiseiSpecialStopDefinitions(code) {
    const value = KEISEI_SPECIAL_STOP_META[stringOrEmpty(code)];
    if (!value) {
      return [];
    }
    return Array.isArray(value) ? value : [value];
  }

  function getKeiseiPositionOverride(positionCode) {
    return KEISEI_POSITION_OVERRIDES[stringOrEmpty(positionCode).trim()] || null;
  }

  function buildKeiseiSectionOverrideMeta(override, config) {
    if (!override || !Array.isArray(override.between) || override.between.length !== 2) {
      return null;
    }
    const lineCode = stringOrEmpty(override.lineCode);
    const leftName = normalizeRailwayName(override.between[0]);
    const rightName = normalizeRailwayName(override.between[1]);
    if (!leftName || !rightName) {
      return null;
    }
    const leftCoord = pickKeiseiCoordinate(leftName, lineCode, config);
    const rightCoord = pickKeiseiCoordinate(rightName, lineCode, config);
    if (!leftCoord || !rightCoord) {
      return {
        label: `${override.between[0]} - ${override.between[1]}間`,
        positionOrder: 999999,
      };
    }
    const left = leftCoord.y <= rightCoord.y
      ? { name: leftName, y: leftCoord.y }
      : { name: rightName, y: rightCoord.y };
    const right = leftCoord.y <= rightCoord.y
      ? { name: rightName, y: rightCoord.y }
      : { name: leftName, y: leftCoord.y };
    return {
      label: `${denormalizeRailwayName(left.name)} - ${denormalizeRailwayName(right.name)}間`,
      positionOrder: (left.y + right.y) / 2,
    };
  }

  async function getKeiseiConfigBundle() {
    return getCachedObject("keisei:config", 3600, async () => {
      const loaded = {};
      for (const [key, url] of Object.entries({
        syasyu: KEISEI_ENDPOINTS.syasyu,
        ikisaki: KEISEI_ENDPOINTS.ikisaki,
        station: KEISEI_ENDPOINTS.station,
        stop: KEISEI_ENDPOINTS.stop,
        rosen: KEISEI_ENDPOINTS.rosen,
        coordinate: KEISEI_ENDPOINTS.coordinate,
        matsudoId: KEISEI_ENDPOINTS.matsudoId,
        ikMatsudo: KEISEI_ENDPOINTS.ikMatsudo,
      })) {
        loaded[key] = await fetchJson(url, {
          encodings: ["utf-8", "cp932", "shift_jis"],
        });
      }

      const syasyu = ensureArray((loaded.syasyu || {}).syasyu);
      const ikisaki = ensureArray((loaded.ikisaki || {}).ikisaki);
      const station = ensureArray((loaded.station || {}).station);
      const stop = ensureArray((loaded.stop || {}).stop);
      const rosen = ensureArray((loaded.rosen || {}).rosen);
      const coordinate = ensureArray((loaded.coordinate || {}).coordinate);
      const matsudoId = ensureArray((loaded.matsudoId || {}).matsudo);
      const ikMatsudo = ensureArray((loaded.ikMatsudo || {}).ik_matsudo);

      const bundle = {
        syasyuByCode: Object.fromEntries(syasyu.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.code), row])),
        ikisakiByCode: Object.fromEntries(ikisaki.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.code), row])),
        stationById: Object.fromEntries(station.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.id), row])),
        stopByCode: Object.fromEntries(stop.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.code), row])),
        rosenByCode: Object.fromEntries(rosen.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.code), row])),
        matsudoIdBySection: Object.fromEntries(matsudoId.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.sectionid), row])),
        ikMatsudoByCode: Object.fromEntries(ikMatsudo.filter((row) => row && typeof row === "object").map((row) => [stringOrEmpty(row.code), row])),
        coordinateByName: {},
        lineStations: {},
        syasyuCount: syasyu.length,
        ikisakiCount: ikisaki.length,
        stationCount: station.length,
        stopCount: stop.length,
      };

      coordinate.forEach((row) => {
        if (!row || typeof row !== "object") {
          return;
        }
        const name = normalizeDisplayRailwayName(row.ifname);
        if (!name) {
          return;
        }
        const items = [];
        ensureArray(row.zh).forEach((item) => {
          if (!item || typeof item !== "object") {
            return;
          }
          const rs = stringOrEmpty(item.rs);
          const y = toNumber(item.y, -1);
          if (rs && y >= 0) {
            items.push({ rs, x: toNumber(item.x, 0), y });
          }
        });
        if (items.length > 0) {
          bundle.coordinateByName[name] = (bundle.coordinateByName[name] || []).concat(items);
        }
      });

      Object.entries(bundle.coordinateByName).forEach(([name, items]) => {
        items.forEach((item) => {
          bundle.lineStations[item.rs] = bundle.lineStations[item.rs] || [];
          bundle.lineStations[item.rs].push({ name, y: item.y });
        });
      });

      Object.keys(KEISEI_SPECIAL_STOP_META).forEach((code) => {
        getKeiseiSpecialStopDefinitions(code).forEach((special) => {
          const fromCoord = pickKeiseiCoordinate(special.between[0], special.lineCode, bundle);
          const toCoord = pickKeiseiCoordinate(special.between[1], special.lineCode, bundle);
          if (!fromCoord || !toCoord) {
            return;
          }

          const y = (fromCoord.y + toCoord.y) / 2;
          const name = normalizeRailwayName(special.label);
          bundle.coordinateByName[name] = (bundle.coordinateByName[name] || []).concat([{ rs: special.lineCode, x: 0, y }]);
          bundle.lineStations[special.lineCode] = bundle.lineStations[special.lineCode] || [];
          bundle.lineStations[special.lineCode].push({ name, y });
        });
      });

      Object.values(bundle.lineStations).forEach((stations) => {
        stations.sort((left, right) => left.y - right.y);
      });

      return bundle;
    });
  }

  function flattenKeiseiTraffic(trafficInfo) {
    const records = [];
    ["TS", "EK"].forEach((bucket) => {
      ensureArray((trafficInfo || {})[bucket]).forEach((entry) => {
        if (!entry || typeof entry !== "object") {
          return;
        }
        const positionCode = stringOrEmpty(entry.id);
        ensureArray(entry.tr).forEach((train, index) => {
          if (!train || typeof train !== "object") {
            return;
          }
          records.push({
            positionBucket: bucket,
            positionCode,
            trainNumber: stringOrEmpty(train.no),
            raw: {
              bs: stringOrEmpty(train.bs),
              sy: stringOrEmpty(train.sy),
              ik: stringOrEmpty(train.ik),
              dl: stringOrEmpty(train.dl),
              hk: stringOrEmpty(train.hk),
              sr: stringOrEmpty(train.sr),
              index,
            },
          });
        });
      });
    });
    return records;
  }

  function extractDigits(value) {
    const match = stringOrEmpty(value).match(/(\d+)$/);
    if (!match) {
      return "";
    }
    const number = Number(match[1]);
    return Number.isFinite(number) ? String(number) : match[1];
  }

  function lookupKeiseiStationName(code, config, isMatsudo) {
    if (!code) {
      return "";
    }
    const special = getKeiseiSpecialStopDefinitions(code)[0];
    if (special && special.label) {
      return special.label;
    }
    const stopEntry = config.stopByCode[code];
    const matsudoEntry = config.ikMatsudoByCode[code];
    if (isMatsudo && matsudoEntry) {
      return normalizeDisplayRailwayName(matsudoEntry.name);
    }
    if (stopEntry) {
      return normalizeDisplayRailwayName(stopEntry.name);
    }
    if (matsudoEntry) {
      return normalizeDisplayRailwayName(matsudoEntry.name);
    }
    return "";
  }

  function guessKeiseiLineFromDestinationCode(code) {
    const value = Number(code);
    if (!value) {
      return "";
    }
    if ((value >= 47 && value <= 51) || (value >= 90 && value <= 95)) {
      return "4";
    }
    if (value === 52 || value === 53) {
      return "5";
    }
    if ((value >= 54 && value <= 84) || value === 61 || value === 62) {
      return "6";
    }
    if (value === 46 || value === 130) {
      return "2";
    }
    if ((value >= 140 && value <= 149) || (value >= 211 && value <= 216)) {
      return "3";
    }
    if ((value >= 131 && value <= 136) || (value >= 221 && value <= 237)) {
      return "7";
    }
    return "1";
  }

  function guessKeiseiLineFromSr(sr) {
    if (sr === "8") {
      return "3";
    }
    if (sr === "4") {
      return "4";
    }
    if (sr === "6") {
      return "1";
    }
    return "";
  }

  function isKeiseiSubwayThrough(destinationCode) {
    const value = Number(destinationCode);
    return (value >= 90 && value <= 121) || value === 47;
  }

  function getKeiseiLineCandidates(stationLabel, config) {
    if (!stationLabel) {
      return [];
    }
    return uniqueStrings((config.coordinateByName[normalizeRailwayName(stationLabel)] || []).map((item) => stringOrEmpty(item.rs)).filter(Boolean));
  }

  function pickKeiseiCoordinate(stationLabel, lineCode, config) {
    const items = config.coordinateByName[normalizeRailwayName(stationLabel)] || [];
    if (!items.length) {
      return null;
    }
    return items.find((item) => stringOrEmpty(item.rs) === stringOrEmpty(lineCode)) || items[0];
  }

  function getKeiseiSpecialStopPosition(code, config, preferredLineCode = "") {
    const definitions = getKeiseiSpecialStopDefinitions(code);
    if (!definitions.length) {
      return null;
    }
    const special = definitions.find((item) => stringOrEmpty(item.lineCode) === stringOrEmpty(preferredLineCode)) || definitions[0];
    if (!special || !Array.isArray(special.between) || special.between.length !== 2) {
      return null;
    }

    const fromCoord = pickKeiseiCoordinate(special.between[0], special.lineCode, config);
    const toCoord = pickKeiseiCoordinate(special.between[1], special.lineCode, config);
    if (!fromCoord || !toCoord) {
      return null;
    }

    return {
      label: special.label,
      lineCode: special.lineCode,
      positionOrder: (fromCoord.y + toCoord.y) / 2,
      sectionLabel: special.sectionLabel || `${special.label}付近`,
    };
  }

  function buildKeiseiSectionMeta(positionCode, stationLabel, lineCode, config, directionCode) {
    if (!stationLabel) {
      return null;
    }
    const stations = config.lineStations[stringOrEmpty(lineCode)] || [];
    const normalized = normalizeRailwayName(stationLabel);
    const index = stations.findIndex((row) => row.name === normalized);
    if (index < 0) {
      return null;
    }
    const prefix = stringOrEmpty(positionCode).trim().charAt(0);
    const usePrevious = prefix === "D" || prefix === "S" || ((prefix === "" || prefix === "E") && String(directionCode) === "1");
    const neighbor = usePrevious
      ? (stations[index - 1] || stations[index + 1] || null)
      : (stations[index + 1] || stations[index - 1] || null);
    if (!neighbor) {
      return {
        label: `${stationLabel}付近`,
        positionOrder: stations[index].y,
      };
    }
    const current = stations[index];
    const left = neighbor.y <= current.y ? neighbor : current;
    const right = neighbor.y <= current.y ? current : neighbor;
    return {
      label: `${denormalizeRailwayName(left.name)} - ${denormalizeRailwayName(right.name)}間`,
      positionOrder: (left.y + right.y) / 2,
    };
  }

  function inferKeiseiLineCode(record, stationLabel, config, stationCode) {
    const override = getKeiseiPositionOverride(record.positionCode);
    if (override && override.lineCode) {
      return override.lineCode;
    }

    const specialDefinitions = getKeiseiSpecialStopDefinitions(stationCode);
    if (specialDefinitions.length === 1 && specialDefinitions[0].lineCode) {
      return specialDefinitions[0].lineCode;
    }

    const candidates = getKeiseiLineCandidates(stationLabel, config);
    if (candidates.length === 1) {
      return candidates[0];
    }

    const destinationLine = guessKeiseiLineFromDestinationCode(record.raw.ik);
    if (destinationLine && candidates.includes(destinationLine)) {
      return destinationLine;
    }

    const srHint = guessKeiseiLineFromSr(record.raw.sr);
    if (srHint && candidates.includes(srHint)) {
      return srHint;
    }

    if (stationLabel === "青砥") {
      const prefix = stringOrEmpty(record.positionCode).trim().charAt(0);
      if (prefix === "S") {
        return "4";
      }
      if (prefix === "D") {
        return "1";
      }
      return isKeiseiSubwayThrough(record.raw.ik) ? "4" : "1";
    }

    if (stationLabel === "京成高砂") {
      if (destinationLine === "5") {
        return "5";
      }
      if (destinationLine === "3") {
        return "3";
      }
      if (record.raw.sy === "17" || record.raw.sy === "18") {
        return "3";
      }
      return "1";
    }

    if (stationLabel === "京成津田沼") {
      if (destinationLine === "7") {
        return "7";
      }
      if (destinationLine === "6") {
        return "6";
      }
      return "1";
    }

    if (stationLabel === "京成成田") {
      return destinationLine === "2" ? "2" : "1";
    }

    if (stationLabel === "空港第2ビル") {
      const prefix = stringOrEmpty(record.positionCode).trim().charAt(0);
      if (prefix === "S") {
        return "3";
      }
      if (prefix === "D" && destinationLine !== "3") {
        return "1";
      }
      if (destinationLine === "3") {
        return "3";
      }
      if (["0", "1", "2", "16", "17", "18"].includes(stringOrEmpty(record.raw.sy))) {
        return "3";
      }
      return "1";
    }

    if (candidates.length > 0) {
      return candidates[0];
    }
    if (destinationLine) {
      return destinationLine;
    }
    if (stationCode && Number(stationCode) >= 131) {
      return "7";
    }
    return "1";
  }

  function resolveKeiseiPosition(record, config, forcedLineCode = "") {
    const positionOverride = getKeiseiPositionOverride(record.positionCode);
    const stationCode = extractDigits(record.positionCode || "");
    const stationLabel = lookupKeiseiStationName(stationCode, config, forcedLineCode === "7");
    const locationType = record.positionBucket === "TS" ? "station" : "section";
    const lineCode = forcedLineCode || (positionOverride && positionOverride.lineCode) || inferKeiseiLineCode(record, stationLabel, config, stationCode);
    const lineLabel = normalizeDisplayRailwayName((config.rosenByCode[lineCode] || {}).name) || "路線不明";
    const coord = pickKeiseiCoordinate(stationLabel, lineCode, config);
    const special = getKeiseiSpecialStopPosition(stationCode, config, lineCode);
    const overriddenSectionMeta = locationType === "section"
      ? buildKeiseiSectionOverrideMeta(positionOverride, config)
      : null;
    const sectionMeta = locationType === "section"
      ? buildKeiseiSectionMeta(record.positionCode || "", stationLabel, lineCode, config, record.raw && record.raw.hk)
      : null;
    const confidence = stationLabel && (coord || special) ? (coord ? "high" : "medium") : stationLabel ? "medium" : "low";
    let locationLabel = stationLabel || record.positionCode || "位置不明";
    let positionOrder = coord ? coord.y : (special ? special.positionOrder : 999999);

    if (locationType === "section") {
      locationLabel = (overriddenSectionMeta ? overriddenSectionMeta.label : "")
        || (sectionMeta ? sectionMeta.label : "")
        || (stationLabel ? `${stationLabel}付近` : (record.positionCode || "位置不明"));
      positionOrder = overriddenSectionMeta
        ? overriddenSectionMeta.positionOrder
        : sectionMeta
          ? sectionMeta.positionOrder
        : (coord ? coord.y + 0.5 : (special ? special.positionOrder : 999999));
    }

    return { lineCode, lineLabel, locationLabel, locationType, positionOrder, confidence };
  }

  function normalizeKeiseiTime(value) {
    const text = stringOrEmpty(value).trim();
    return text && text.includes(":") ? text : "";
  }

  function normalizeKeiseiDiaRows(payload, config) {
    const rows = [];
    ensureArray((payload || {}).dy).forEach((row) => {
      if (!row || typeof row !== "object") {
        return;
      }
      const stationCode = stringOrEmpty(row.st);
      rows.push({
        stationCode,
        stationLabel: lookupKeiseiStationName(stationCode, config, false),
        arrivalTime: normalizeKeiseiTime(row.tt),
        departureTime: normalizeKeiseiTime(row.ht),
        stopType: stringOrEmpty(row.pa) === "1" ? "--" : "停車",
      });
    });
    return rows;
  }

  function normalizeMatsudoDiaRows(payload, config) {
    const rows = [];
    ensureArray((payload || {}).dy).forEach((row) => {
      if (!row || typeof row !== "object") {
        return;
      }
      const stationCode = stringOrEmpty(row.st);
      rows.push({
        stationCode,
        stationLabel: lookupKeiseiStationName(stationCode, config, true) || lookupKeiseiStationName(stationCode, config, false),
        arrivalTime: normalizeKeiseiTime(row.tt),
        departureTime: normalizeKeiseiTime(row.ht),
        stopType: stringOrEmpty(row.pa) === "1" ? "--" : "停車",
      });
    });
    return rows;
  }

  async function fetchKeiseiDiaRows(trainNumber, config) {
    return getCachedObject(`keisei:diainf:${trainNumber}:${getOperationalDateCompact()}`, 60, async () => {
      const payload = await fetchJson(`${KEISEI_ENDPOINTS.diainfBase}${trainNumber}.json?ts=${getOperationalDateCompact()}`, {
        encodings: ["utf-8", "cp932", "shift_jis"],
      });
      return normalizeKeiseiDiaRows(payload, config);
    });
  }

  async function fetchMatsudoDiaRows(trainNumber, config) {
    return getCachedObject(`matsudo:diainf:${trainNumber}`, 60, async () => {
      const payload = await fetchJson(`${KEISEI_ENDPOINTS.matsudoDiaBase}${trainNumber}.json`, {
        encodings: ["utf-8", "cp932", "shift_jis"],
      });
      return normalizeMatsudoDiaRows(payload, config);
    });
  }

  function normalizeKeiseiTrain(record, config) {
    const positionInfo = resolveKeiseiPosition(record, config, "");
    const serviceEntry = config.syasyuByCode[record.raw.sy] || null;
    const destinationEntry = config.ikisakiByCode[record.raw.ik] || null;
    const serviceTypeLabel = stringOrEmpty(serviceEntry && serviceEntry.name) || "不明";
    const destinationLabel = stringOrEmpty(destinationEntry && destinationEntry.name);
    const directionCode = normalizeKeiseiDirectionCode(record.raw.hk);
    const carCount = toNumber(record.raw.sr, 0);
    const platform = stringOrEmpty(record.raw.bs).trim();
    const palette = pickKeiseiPalette(record.raw.sy, serviceTypeLabel);
    const trainNumber = record.trainNumber || "(列番なし)";

    return {
      networkId: "keisei",
      trainNumber,
      lineId: positionInfo.lineCode || "1",
      lineLabel: positionInfo.lineLabel || "路線不明",
      directionCode,
      directionLabel: KEISEI_DIRECTION_LABELS[directionCode] || `方向コード ${directionCode || "-"}`,
      positionCode: record.positionCode || "",
      locationLabel: positionInfo.locationLabel,
      locationType: positionInfo.locationType,
      positionOrder: positionInfo.positionOrder,
      confidence: positionInfo.confidence,
      serviceTypeCode: record.raw.sy || "",
      serviceTypeLabel,
      serviceTone: classifyServiceTone(serviceTypeLabel),
      serviceColor: palette.color,
      serviceTextColor: palette.textColor,
      originLabel: "",
      destinationLabel,
      platform: positionInfo.locationType === "station" && platform && platform !== "0" ? platform : "",
      delayMinutes: toNumber(record.raw.dl, 0),
      ownerLabel: "京成",
      vehicleLabel: carCount > 0 ? `${carCount}両` : "",
      sourceTags: ["live"],
      researchCandidate: positionInfo.confidence !== "high" || !serviceEntry || !destinationEntry || !positionInfo.lineCode,
      note: "",
      detailAvailable: Boolean(trainNumber && trainNumber !== "(列番なし)"),
      detailKey: trainNumber ? `keisei:${trainNumber}` : "",
      detailRequest: trainNumber ? { trainNumber } : null,
      detailRows: [],
      detailSummary: "公式列車別時刻表",
    };
  }

  function parseKeiseiUpdateTimestamp(payload) {
    const entry = Array.isArray((payload || {}).UP) ? payload.UP[0] : null;
    if (!entry || typeof entry !== "object") {
      return isoNow();
    }
    const dt = Array.isArray(entry.dt) ? entry.dt[0] : null;
    if (!dt || typeof dt !== "object") {
      return isoNow();
    }
    return toTokyoIso(dt.yy || 1970, dt.mt || 1, dt.dy || 1, dt.hh || 0, dt.mm || 0, dt.ss || 0);
  }

  async function buildKeiseiSnapshot() {
    return getCachedObject("network:keisei", 10, async () => {
      const [trafficInfo, config] = await Promise.all([
        fetchJson(KEISEI_ENDPOINTS.traffic, {
          encodings: ["utf-8", "cp932", "shift_jis"],
        }),
        getKeiseiConfigBundle(),
      ]);
      const records = flattenKeiseiTraffic(trafficInfo);
      return {
        id: "keisei",
        label: NETWORK_META.keisei.label,
        description: NETWORK_META.keisei.description,
        accentColor: NETWORK_META.keisei.accentColor,
        status: "ok",
        updatedAt: parseKeiseiUpdateTimestamp(trafficInfo),
        fetchedAt: isoNow(),
        trains: records.map((record) => normalizeKeiseiTrain(record, config)).sort(compareGenericTrain),
        boardLines: keiseiBoardLines(config, false),
        warnings: [
          "列車位置は stop.json / coordinate.json を使って可能な範囲で駅名に変換し、未解読コードは raw のまま残します。",
          "列車別時刻表 diainf は列車カードを開いたときだけ取得します。",
        ],
        error: "",
        sourceUrls: NETWORK_META.keisei.sourceUrls,
        meta: {
          configLoaded: {
            syasyu: config.syasyuCount,
            ikisaki: config.ikisakiCount,
            station: config.stationCount,
            stop: config.stopCount,
          },
          positionMappingMode: "旧GAS版相当の辞書補完",
        },
        loaded: true,
      };
    });
  }

  async function buildKeiseiTrainDetail(request) {
    const trainNumber = stringOrEmpty(request && request.trainNumber);
    const config = await getKeiseiConfigBundle();
    const detailRows = await fetchKeiseiDiaRows(trainNumber, config);
    return {
      detailKey: `keisei:${trainNumber}`,
      detailRows,
      detailSummary: "公式列車別時刻表",
      sourceTags: ["timetable"],
    };
  }

  function parseMatsudoUpdateTimestamp(payload) {
    const entry = ensureArray(payload)[0];
    const stamp = entry && typeof entry === "object" ? entry.trainPositionUpdatePK : null;
    if (!stamp || typeof stamp !== "object" || !stamp.currentdate || !stamp.currenttime) {
      return isoNow();
    }
    const dateText = String(stamp.currentdate);
    const timeText = String(stamp.currenttime).padStart(6, "0");
    return toTokyoIso(
      Number(dateText.slice(0, 4)),
      Number(dateText.slice(4, 6)),
      Number(dateText.slice(6, 8)),
      Number(timeText.slice(0, 2)),
      Number(timeText.slice(2, 4)),
      Number(timeText.slice(4, 6))
    );
  }

  function resolveMatsudoPosition(mapping, config) {
    if (!mapping) {
      return { locationLabel: "位置不明", locationType: "section", positionOrder: 999999, confidence: "low" };
    }

    const locationType = stringOrEmpty(mapping.id).startsWith("E") ? "station" : "section";
    const stationCode = extractDigits(mapping.id || "");
    const stationLabel = lookupKeiseiStationName(stationCode, config, true) || lookupKeiseiStationName(stationCode, config, false);
    const coord = pickKeiseiCoordinate(stationLabel, "7", config);
    const positionOrder = coord ? (locationType === "section" ? coord.y + 0.5 : coord.y) : 999999;
    const sectionMeta = locationType === "section"
      ? buildKeiseiSectionMeta(mapping.id || "", stationLabel, "7", config, stringOrEmpty(mapping.hk))
      : null;
    return {
      locationLabel: locationType === "section" ? ((sectionMeta && sectionMeta.label) || "位置不明") : (stationLabel || "位置不明"),
      locationType,
      positionOrder: sectionMeta ? sectionMeta.positionOrder : positionOrder,
      confidence: coord ? "high" : stationLabel ? "medium" : "low",
    };
  }

  function normalizeMatsudoTrain(record, config) {
    const trainInfoPk = record && typeof record === "object" && record.trainPositionInfoPK && typeof record.trainPositionInfoPK === "object"
      ? record.trainPositionInfoPK
      : {};
    const sectionId = stringOrEmpty(trainInfoPk.sectionid);
    const mapping = config.matsudoIdBySection[sectionId];
    const positionInfo = resolveMatsudoPosition(mapping, config);
    const directionCode = stringOrEmpty(mapping && mapping.hk);
    const orbitNumber = stringOrEmpty(trainInfoPk.orbitnumber);
    const rawTrainNumber = stringOrEmpty(record.trainno);
    const trainNumber = rawTrainNumber || orbitNumber || "(列番なし)";
    const palette = SERVICE_PALETTE.local;
    const noteParts = [];

    if (trainInfoPk.blockno) {
      noteParts.push(`block ${trainInfoPk.blockno}`);
    }
    if (orbitNumber) {
      noteParts.push(`運用 ${orbitNumber}`);
    }
    if (sectionId) {
      noteParts.push(`section ${sectionId}${trainInfoPk.sectionidSub ? `-${trainInfoPk.sectionidSub}` : ""}`);
    }
    if (trainInfoPk.stationid != null && stringOrEmpty(trainInfoPk.stationid) !== "") {
      noteParts.push(`station ${trainInfoPk.stationid}`);
    }

    return {
      networkId: "matsudo",
      trainNumber,
      lineId: "7",
      lineLabel: "松戸線",
      directionCode,
      directionLabel: MATSUDO_DIRECTION_LABELS[directionCode] || `方向コード ${directionCode || "-"}`,
      positionCode: stringOrEmpty(mapping && mapping.id) || `section:${sectionId}`,
      locationLabel: positionInfo.locationLabel,
      locationType: positionInfo.locationType,
      positionOrder: positionInfo.positionOrder,
      confidence: positionInfo.confidence,
      serviceTypeCode: "",
      serviceTypeLabel: "普通",
      serviceTone: "local",
      serviceColor: palette.color,
      serviceTextColor: palette.textColor,
      originLabel: "",
      destinationLabel: normalizeDisplayRailwayName(record.laststop),
      platform: "",
      delayMinutes: toNumber(record.delayminute, 0),
      ownerLabel: "京成",
      vehicleLabel: orbitNumber ? `運用 ${orbitNumber}` : "",
      sourceTags: ["live", "enrichment"],
      researchCandidate: positionInfo.confidence !== "high",
      note: noteParts.join(" / "),
      detailAvailable: Boolean(rawTrainNumber),
      detailKey: rawTrainNumber ? `matsudo:${rawTrainNumber}` : "",
      detailRequest: rawTrainNumber ? { trainNumber: rawTrainNumber } : null,
      detailRows: [],
      detailSummary: "公式列車別時刻表",
    };
  }

  async function buildMatsudoSnapshot() {
    return getCachedObject("network:matsudo", 10, async () => {
      const [config, trainPayload, datePayload, statusPayload] = await Promise.all([
        getKeiseiConfigBundle(),
        fetchJson(KEISEI_ENDPOINTS.matsudoTrainInfo, {
          encodings: ["utf-8", "cp932", "shift_jis"],
        }),
        fetchJson(KEISEI_ENDPOINTS.matsudoDate, {
          encodings: ["utf-8", "cp932", "shift_jis"],
        }),
        fetchJson(KEISEI_ENDPOINTS.matsudoStatus, {
          encodings: ["utf-8", "cp932", "shift_jis"],
        }),
      ]);

      const warnings = [];
      if (stringOrEmpty((statusPayload || {}).st) !== "0") {
        warnings.push("公式の松戸線ステータスが平常以外を示しています。");
      }
      warnings.push("松戸線は matsudo_id.json と座標辞書を使って位置を補完します。");
      warnings.push("列車番号 trainno を主表示にし、orbitnumber は運用メモとして併記しています。");

      return {
        id: "matsudo",
        label: NETWORK_META.matsudo.label,
        description: NETWORK_META.matsudo.description,
        accentColor: NETWORK_META.matsudo.accentColor,
        status: "ok",
        updatedAt: parseMatsudoUpdateTimestamp(datePayload),
        fetchedAt: isoNow(),
        trains: ensureArray(trainPayload).filter((row) => row && typeof row === "object").map((row) => normalizeMatsudoTrain(row, config)).sort(compareGenericTrain),
        boardLines: keiseiBoardLines(config, true),
        keiseiLines: keiseiBoardLines(config, false),
        warnings,
        error: "",
        sourceUrls: NETWORK_META.matsudo.sourceUrls,
        meta: {
          matsudoStatus: statusPayload,
          positionMappingMode: "matsudo_id と座標辞書で補完",
        },
        loaded: true,
      };
    });
  }

  async function buildMatsudoTrainDetail(request) {
    const trainNumber = stringOrEmpty(request && request.trainNumber);
    const config = await getKeiseiConfigBundle();
    const detailRows = await fetchMatsudoDiaRows(trainNumber, config);
    return {
      detailKey: `matsudo:${trainNumber}`,
      detailRows,
      detailSummary: "公式列車別時刻表",
      sourceTags: ["timetable"],
    };
  }

  async function getAppManifest() {
    return {
      appName: "在線位置情報ビューア",
      appVersion: LIVE_APP_VERSION,
      buildTimestamp: isoNow(),
      publishTarget: "github-pages",
      refreshPolicy: "京成・松戸線は15秒、京急・都営は約1分ごとに取得",
      networks: NETWORK_IDS.map((networkId) => buildNetworkShell(networkId)),
      summary: buildManifestSummary(NETWORK_IDS.length),
      notes: [
        "京急と都営浅草線はODPT専用Workerから取得します。",
        "京成線と松戸線は京成公式JSONを直接取得します。",
        "えるサイト連携は停止し、リンクのみを残しています。",
      ],
    };
  }

  async function getNetworkSnapshot(networkId) {
    if (networkId === "keikyu") {
      return buildKeikyuSnapshot();
    }
    if (networkId === "toei") {
      return buildToeiSnapshot();
    }
    if (networkId === "keisei") {
      return buildKeiseiSnapshot();
    }
    if (networkId === "matsudo") {
      return buildMatsudoSnapshot();
    }
    throw new Error(`未知の路線IDです: ${networkId}`);
  }

  async function getKeikyuSavedTimetable(request) {
    const { serviceDay, lineId, direction, trainNumber } = request;
    const path = `./data/keikyu-timetables/${serviceDay}/${lineId}/${direction}/${trainNumber}.json`;
    const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (response.status === 404) {
      if (localKeikyuTimetable && serviceDay === getJstServiceDay()) {
        const query = new URLSearchParams({ train: trainNumber, line: lineId, direction, serviceDay });
        return fetchJson(`/api/local/keikyu/timetable?${query}`, { readError: true });
      }
      throw new Error("この列車の保存済み時刻表はまだありません。");
    }
    if (!response.ok) throw new Error(`時刻表を取得できませんでした（HTTP ${response.status}）。`);
    const detail = await response.json();
    if (detail?.serviceDay !== serviceDay || detail.lineId !== lineId
      || detail.direction !== direction || detail.trainNumber !== trainNumber
      || !Array.isArray(detail.detailRows) || !detail.detailRows.length) {
      throw new Error("保存済み時刻表の列車情報が一致しません。");
    }
    return { ...detail, detailSummary: "京急列車別時刻表", sourceTags: ["timetable"] };
  }

  async function getTrainDetail(networkId, request) {
    if (networkId === "toei") {
      return buildToeiTrainDetail(request);
    }
    if (networkId === "keikyu") {
      return getKeikyuSavedTimetable(request);
    }
    if (networkId === "keisei") {
      return buildKeiseiTrainDetail(request);
    }
    if (networkId === "matsudo") {
      return buildMatsudoTrainDetail(request);
    }
    return { detailRows: [], detailSummary: "", sourceTags: [] };
  }

  window.LiveTrainData = {
    getAppManifest,
    getNetworkSnapshot,
    getTrainDetail,
  };
})();
