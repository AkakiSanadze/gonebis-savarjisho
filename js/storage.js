(function (global) {
  "use strict";

  const STORAGE_KEY = "goni_user_data_v1";
  const SCHEME_KEY = "goni_color_scheme";
  const PALETTE_KEY = "goni_palette";

  const CATEGORY_IDS = ["math", "logic", "memory", "verbal"];

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getYesterdayISO() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function createDefaultState() {
    return {
      version: 1,
      profileName: "",
      onboardingDone: false,
      diagnosticCompleted: false,
      xp: 0,
      streak: 0,
      lastPracticeDate: null,
      totalAnswered: 0,
      totalCorrect: 0,
      totalRounds: 0,
      settings: {
        scheme: "system", // system | light | dark
        palette: "indigo", // indigo | emerald | amber
        sound: true,
        haptics: true
      },
      categories: {
        math: { unlockedLevel: 1, stars: {} },
        logic: { unlockedLevel: 1, stars: {} },
        memory: { unlockedLevel: 1, stars: {} },
        verbal: { unlockedLevel: 1, stars: {} }
      },
      daily: {
        date: getTodayISO(),
        completedRounds: [] // e.g. ["math", "logic"]
      },
      badges: []
    };
  }

  function normalizeState(raw) {
    const def = createDefaultState();
    if (!raw || typeof raw !== "object") return def;

    const merged = {
      ...def,
      ...raw,
      settings: { ...def.settings, ...(raw.settings || {}) },
      categories: { ...def.categories },
      daily: { ...def.daily, ...(raw.daily || {}) },
      badges: Array.isArray(raw.badges) ? raw.badges : []
    };

    for (const cat of CATEGORY_IDS) {
      const c = raw.categories && raw.categories[cat] ? raw.categories[cat] : {};
      merged.categories[cat] = {
        unlockedLevel: Math.max(1, Math.min(10, Number(c.unlockedLevel) || 1)),
        stars: c.stars && typeof c.stars === "object" ? c.stars : {}
      };
    }

    const today = getTodayISO();
    if (merged.daily.date !== today) {
      merged.daily = { date: today, completedRounds: [] };
    }
    if (!Array.isArray(merged.daily.completedRounds)) {
      merged.daily.completedRounds = [];
    }

    return merged;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (state.settings.scheme === "light" || state.settings.scheme === "dark") {
        localStorage.setItem(SCHEME_KEY, state.settings.scheme);
      } else {
        localStorage.removeItem(SCHEME_KEY);
      }
      localStorage.setItem(PALETTE_KEY, state.settings.palette || "indigo");
    } catch (e) {
      // Ignore storage quota errors gracefully
    }
  }

  function updateStreak(state) {
    const today = getTodayISO();
    const yesterday = getYesterdayISO();
    if (state.lastPracticeDate === today) {
      return state.streak;
    }
    if (state.lastPracticeDate === yesterday) {
      state.streak = (state.streak || 0) + 1;
    } else {
      state.streak = 1;
    }
    state.lastPracticeDate = today;
    return state.streak;
  }

  function encodeBackupCode(state) {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return "GONI1:" + btoa(bin);
  }

  function decodeBackupCode(code) {
    const trimmed = String(code || "").trim();
    const payload = trimmed.startsWith("GONI1:") ? trimmed.slice(6) : trimmed;
    const bin = atob(payload);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || !parsed.categories) {
      throw new Error("არასწორი სარეზერვო კოდი");
    }
    return normalizeState(parsed);
  }

  global.GoniStorage = {
    CATEGORY_IDS,
    getTodayISO,
    createDefaultState,
    normalizeState,
    loadState,
    saveState,
    updateStreak,
    encodeBackupCode,
    decodeBackupCode
  };
})(window);
