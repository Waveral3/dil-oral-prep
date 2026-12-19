// Progress store backed by localStorage (prefix: dilOral.v1.)
// Includes Leitner 5-box SRS (intervals: 0, 1, 2, 4, 8 days) & JSON import/export.
(function (global) {
  const PREFIX = "dilOral.v1.";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const LEITNER_DAYS = [0, 1, 2, 4, 8];

  const DEFAULT_STATE = {
    version: 1,
    savedAt: 0,
    theme: "auto", // auto | light | dark
    levelsDone: {}, // { l1: true }
    srs: {}, // { "ui:c1r1": { box: 1..5, due: ms, reviews: n, last: ms } }
    questions: {}, // { q1: { attempts, lastScore, bestScore, lastRating, wrong, lastAt } }
    mockHistory: [], // [{ id, sheetId, sheetName, mode, ts, scores, weightedPct, notes, missed }]
    streak: { count: 0, lastDate: "" },
    uiPrefs: { fiveSec: false, vocabDir: "en2zh", mockRole: "self", ttsRate: 1 },
  };

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function yesterdayStr() {
    const d = new Date(Date.now() - DAY_MS);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadRaw(key, fallback) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      if (v === null) return fallback;
      return JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }

  function saveRaw(key, val) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  let state = clone(DEFAULT_STATE);
  (function init() {
    const saved = loadRaw("state", null);
    if (saved && typeof saved === "object") {
      state = Object.assign(clone(DEFAULT_STATE), saved);
      state.levelsDone = saved.levelsDone || {};
      state.srs = saved.srs || {};
      state.questions = saved.questions || {};
      state.mockHistory = Array.isArray(saved.mockHistory) ? saved.mockHistory : [];
      state.streak = saved.streak || { count: 0, lastDate: "" };
      state.uiPrefs = Object.assign(clone(DEFAULT_STATE.uiPrefs), saved.uiPrefs || {});
    }
  })();

  let pushTimer = null;

  function mergeIncoming(incoming) {
    state = Object.assign(clone(DEFAULT_STATE), incoming);
    state.levelsDone = incoming.levelsDone || {};
    state.srs = incoming.srs || {};
    state.questions = incoming.questions || {};
    state.mockHistory = Array.isArray(incoming.mockHistory) ? incoming.mockHistory : [];
    state.streak = incoming.streak || { count: 0, lastDate: "" };
    state.uiPrefs = Object.assign(clone(DEFAULT_STATE.uiPrefs), incoming.uiPrefs || {});
    state.savedAt = Number(incoming.savedAt) || 0;
  }

  function schedulePushToServer() {
    if (!global.DIL_SIDECAR) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      pushTimer = null;
      if (!global.DIL_SIDECAR) return;
      try {
        fetch("api/state", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-sidecar-token": global.DIL_SIDECAR.token || "",
          },
          body: JSON.stringify(state),
        }).catch(function () {});
      } catch (e) {}
    }, 800);
  }

  function syncFromServer() {
    if (!global.DIL_SIDECAR) {
      return Promise.resolve(false);
    }
    try {
      return fetch("api/state", { cache: "no-store" })
        .then(function (resp) {
          if (!resp.ok) return false;
          return resp.json();
        })
        .then(function (data) {
          if (!data || typeof data !== "object") return false;
          const serverTs = Number(data.savedAt) || 0;
          const localTs = Number(state.savedAt) || 0;
          if (serverTs > localTs) {
            mergeIncoming(data);
            saveRaw("state", state); // do not POST back
            return true;
          }
          return false;
        })
        .catch(function () {
          return false;
        });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function persist() {
    state.savedAt = Date.now();
    saveRaw("state", state);
    schedulePushToServer();
  }

  function touchStreak() {
    const t = todayStr();
    if (state.streak.lastDate === t) return;
    if (state.streak.lastDate === yesterdayStr()) {
      state.streak.count = (state.streak.count || 0) + 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastDate = t;
  }

  function getStreak() {
    const t = todayStr();
    const y = yesterdayStr();
    if (state.streak.lastDate === t || state.streak.lastDate === y) {
      return state.streak.count || 0;
    }
    return 0;
  }

  function rateSrs(key, rating) {
    // rating: again | hard | good | easy
    const now = Date.now();
    const cur = state.srs[key] || { box: 1, due: 0, reviews: 0, last: 0 };
    let box = cur.box || 1;
    if (rating === "again") {
      box = 1;
    } else if (rating === "hard") {
      box = Math.max(1, box);
    } else if (rating === "good") {
      box = Math.min(5, box + 1);
    } else if (rating === "easy") {
      box = Math.min(5, box + 2);
    }
    let due;
    if (rating === "again") {
      due = now + 60 * 1000;
    } else if (rating === "hard" && box === 1) {
      // Defer 10 minutes so dueOnly mode immediately moves to the next card
      due = now + 10 * 60 * 1000;
    } else {
      const days = LEITNER_DAYS[box - 1];
      due = now + days * DAY_MS;
    }
    state.srs[key] = {
      box: box,
      due: due,
      reviews: (cur.reviews || 0) + 1,
      last: now,
    };
    touchStreak();
    persist();
    return state.srs[key];
  }

  function isDue(key) {
    const entry = state.srs[key];
    if (!entry) return true;
    return (entry.due || 0) <= Date.now();
  }

  function isMastered(key) {
    const entry = state.srs[key];
    return Boolean(entry && entry.box >= 3);
  }

  function recordQuestion(qid, pct, rating, touchedKw) {
    // rating: miss | fuzzy | solid
    const cur = state.questions[qid] || {
      attempts: 0,
      lastScore: 0,
      bestScore: 0,
      lastRating: "",
      wrong: false,
      lastAt: 0,
    };
    let effectivePct = pct;
    if (rating === "solid" && !touchedKw) {
      effectivePct = Math.max(pct, 80);
    }
    cur.attempts += 1;
    cur.lastScore = effectivePct;
    cur.bestScore = Math.max(cur.bestScore || 0, effectivePct);
    cur.lastRating = rating;
    cur.lastAt = Date.now();
    // Respect explicit "solid" self-rating; only auto-flag wrong when miss or (<60% and not solid)
    if (rating === "miss" || (effectivePct < 60 && rating !== "solid")) {
      cur.wrong = true;
    } else if (rating === "solid") {
      cur.wrong = false;
    }
    state.questions[qid] = cur;
    touchStreak();
    persist();
    return cur;
  }

  function markWrongBatch(qids) {
    let added = 0;
    (qids || []).forEach(function (qid) {
      const cur = state.questions[qid] || {
        attempts: 0,
        lastScore: 0,
        bestScore: 0,
        lastRating: "",
        wrong: false,
        lastAt: 0,
      };
      if (!cur.wrong) {
        cur.wrong = true;
        added++;
      }
      state.questions[qid] = cur;
    });
    if (added > 0) {
      touchStreak();
      persist();
    }
    return added;
  }

  function toggleWrong(qid, flag) {
    const cur = state.questions[qid] || {
      attempts: 0,
      lastScore: 0,
      bestScore: 0,
      lastRating: "",
      wrong: false,
      lastAt: 0,
    };
    cur.wrong = typeof flag === "boolean" ? flag : !cur.wrong;
    state.questions[qid] = cur;
    persist();
    return cur.wrong;
  }

  function toggleLevel(levelId, done) {
    if (done) {
      state.levelsDone[levelId] = true;
      touchStreak();
    } else {
      delete state.levelsDone[levelId];
    }
    persist();
  }

  function addMockRecord(rec) {
    const idx = state.mockHistory.findIndex(function (h) { return h && h.id === rec.id; });
    if (idx !== -1) {
      state.mockHistory[idx] = rec;
    } else {
      state.mockHistory.unshift(rec);
    }
    if (state.mockHistory.length > 40) state.mockHistory.length = 40;
    touchStreak();
    persist();
  }

  function deleteMockRecord(id) {
    state.mockHistory = state.mockHistory.filter(function (h) { return !h || h.id !== id; });
    persist();
  }

  function setTheme(theme) {
    state.theme = theme;
    persist();
  }

  function setPref(k, v) {
    state.uiPrefs[k] = v;
    persist();
  }

  function exportJson() {
    return JSON.stringify(
      {
        app: "DIL_Oral_App",
        exportedAt: new Date().toISOString(),
        state: state,
      },
      null,
      2
    );
  }

  function importJson(text) {
    const parsed = JSON.parse(text);
    const incoming = parsed && parsed.state ? parsed.state : parsed;
    if (!incoming || typeof incoming !== "object") {
      throw new Error("无效的进度 JSON 格式");
    }
    mergeIncoming(incoming);
    persist();
    return state;
  }

  const RATING_TO_IDX = { "": 0, miss: 1, fuzzy: 2, solid: 3 };
  const IDX_TO_RATING = ["", "miss", "fuzzy", "solid"];

  function utf8ToB64Url(str) {
    let bytes;
    if (typeof TextEncoder !== "undefined") {
      bytes = new TextEncoder().encode(str);
    } else {
      const binStr = unescape(encodeURIComponent(str));
      bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    }
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64UrlToUtf8(b64u) {
    let b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(bytes);
    }
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  function exportSyncCode() {
    const s = {};
    Object.keys(state.srs || {}).forEach(function (k) {
      const e = state.srs[k];
      if (!e) return;
      s[k] = [e.box || 1, Math.floor((e.due || 0) / 60000), e.reviews || 0];
    });
    const q = {};
    Object.keys(state.questions || {}).forEach(function (qid) {
      const r = state.questions[qid];
      if (!r) return;
      q[qid] = [
        r.attempts || 0,
        r.lastScore || 0,
        r.bestScore || 0,
        RATING_TO_IDX[r.lastRating || ""] || 0,
        r.wrong ? 1 : 0,
      ];
    });
    const compact = {
      v: 1,
      t: state.savedAt || Date.now(),
      l: Object.keys(state.levelsDone || {}).filter(function (k) { return state.levelsDone[k]; }),
      s: s,
      q: q,
      m: (state.mockHistory || []).slice(0, 15),
      k: [state.streak.count || 0, state.streak.lastDate || ""],
      p: [
        state.theme || "auto",
        state.uiPrefs.fiveSec ? 1 : 0,
        state.uiPrefs.vocabDir || "en2zh",
        state.uiPrefs.mockRole || "self",
        state.uiPrefs.ttsRate || 1,
      ],
    };
    return "DIL1." + utf8ToB64Url(JSON.stringify(compact));
  }

  function importSyncCode(raw) {
    const txt = String(raw || "").replace(/[\s\u200B-\u200D\uFEFF]+/g, "");
    if (!txt) throw new Error("同步码为空");
    if (/^dil1[:.~#]/i.test(txt)) {
      const jsonStr = b64UrlToUtf8(txt.slice(5));
      const c = JSON.parse(jsonStr);
      if (!c || c.v !== 1) throw new Error("不支持的同步码版本");
      const levelsDone = {};
      (c.l || []).forEach(function (lid) { levelsDone[lid] = true; });
      const srs = {};
      Object.keys(c.s || {}).forEach(function (k) {
        const a = c.s[k];
        if (!Array.isArray(a)) return;
        srs[k] = {
          box: Number(a[0]) || 1,
          due: (Number(a[1]) || 0) * 60000,
          reviews: Number(a[2]) || 0,
          last: (Number(a[1]) || 0) * 60000,
        };
      });
      const questions = {};
      Object.keys(c.q || {}).forEach(function (qid) {
        const a = c.q[qid];
        if (!Array.isArray(a)) return;
        questions[qid] = {
          attempts: Number(a[0]) || 0,
          lastScore: Number(a[1]) || 0,
          bestScore: Number(a[2]) || 0,
          lastRating: IDX_TO_RATING[Number(a[3]) || 0] || "",
          wrong: Boolean(a[4]),
          lastAt: Number(c.t) || Date.now(),
        };
      });
      const p = Array.isArray(c.p) ? c.p : [];
      const incoming = {
        version: 1,
        savedAt: Number(c.t) || Date.now(),
        theme: p[0] || "auto",
        levelsDone: levelsDone,
        srs: srs,
        questions: questions,
        mockHistory: Array.isArray(c.m) ? c.m : [],
        streak: Array.isArray(c.k) ? { count: Number(c.k[0]) || 0, lastDate: c.k[1] || "" } : { count: 0, lastDate: "" },
        uiPrefs: {
          fiveSec: Boolean(p[1]),
          vocabDir: p[2] || "en2zh",
          mockRole: p[3] || "self",
          ttsRate: Number(p[4]) || 1,
        },
      };
      mergeIncoming(incoming);
      persist();
      return state;
    }
    return importJson(raw);
  }

  function resetAll() {
    state = clone(DEFAULT_STATE);
    persist();
  }

  global.DIL_STORE = {
    getState: function () { return state; },
    getStreak: getStreak,
    rateSrs: rateSrs,
    isDue: isDue,
    isMastered: isMastered,
    recordQuestion: recordQuestion,
    toggleWrong: toggleWrong,
    markWrongBatch: markWrongBatch,
    toggleLevel: toggleLevel,
    addMockRecord: addMockRecord,
    deleteMockRecord: deleteMockRecord,
    setTheme: setTheme,
    setPref: setPref,
    exportJson: exportJson,
    importJson: importJson,
    exportSyncCode: exportSyncCode,
    importSyncCode: importSyncCode,
    resetAll: resetAll,
    syncFromServer: syncFromServer,
    LEITNER_DAYS: LEITNER_DAYS,
  };
})(window);
