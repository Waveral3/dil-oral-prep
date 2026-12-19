// DIL Oral App — Main SPA (plain JS, file:// safe, hash routing)
(function () {
  "use strict";

  const DATA = window.DIL_DATA;
  const MD = window.DIL_MD;
  const STORE = window.DIL_STORE;
  const VIEW = document.getElementById("view");
  const TOAST = document.getElementById("toast");

  const SEC_SHORT = {
    general: "General 20%",
    software: "Software 40%",
    research: "Research 40%",
  };

  let activeCleanups = [];
  function registerCleanup(fn) {
    activeCleanups.push(fn);
  }
  function runCleanups() {
    while (activeCleanups.length) {
      const fn = activeCleanups.pop();
      try { fn(); } catch (e) {}
    }
    stopSpeaking();
  }

  let toastTimer = null;
  function showToast(msg) {
    TOAST.textContent = msg;
    TOAST.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      TOAST.classList.remove("show");
    }, 2200);
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    } else {
      root.removeAttribute("data-theme");
    }
  }

  // ==========================================================
  // TTS (British English speechSynthesis — offline friendly)
  // ==========================================================
  const HAS_TTS = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

  function stopSpeaking() {
    if (!HAS_TTS) return;
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }

  function cleanForSpeech(raw) {
    return String(raw || "")
      .replace(/[*_`]/g, "")
      .replace(/\s*→\s*/g, ", then ")
      .replace(/\bvs\.?\b/gi, "versus")
      .replace(/\bet al\./gi, "et al")
      .replace(/\bn\.d\./gi, "n d")
      .replace(/&/g, " and ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function speakEn(rawText, rateOverride) {
    if (!HAS_TTS) {
      showToast("当前浏览器不支持语音朗读");
      return;
    }
    const text = cleanForSpeech(rawText);
    if (!text) return;
    stopSpeaking();
    const utt = new SpeechSynthesisUtterance(text);
    const rate = rateOverride || (STORE.getState().uiPrefs.ttsRate || 1);
    utt.lang = "en-GB";
    utt.rate = rate;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      const gb = voices.find(function (v) { return /^en[-_]GB/i.test(v.lang); });
      const en = voices.find(function (v) { return /^en/i.test(v.lang); });
      if (gb) utt.voice = gb;
      else if (en) utt.voice = en;
    } catch (e) {}
    window.speechSynthesis.speak(utt);
  }

  function ttsButtonHtml(id, label) {
    if (!HAS_TTS) return "";
    return '<button type="button" class="tts-btn" id="' + id + '">' + (label || "🔊 朗读") + "</button>";
  }

  // ==========================================================
  // Clipboard & Formatting Helpers
  // ==========================================================
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () { showToast("已复制到剪贴板"); },
        function () { fallbackCopy(text); }
      );
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("已复制到剪贴板");
    } catch (e) {
      showToast("复制失败，请手动选中复制");
    }
    document.body.removeChild(ta);
  }

  function fmtTime(sec) {
    const neg = sec < 0;
    const s = Math.abs(Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return (neg ? "-" : "") + String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function getQuestionById(qid) {
    return DATA.questions.find(function (q) { return q.id === qid; }) || null;
  }

  // ==========================================================
  // Spoken-Friendly Keyword Matcher (for Web Speech API)
  // ==========================================================
  const KW_STOP = new Set([
    "a", "an", "the", "of", "to", "in", "on", "for", "and", "or", "is", "are",
    "be", "do", "does", "you", "your", "with", "from", "by", "as", "at", "it",
    "its", "not", "just", "such", "that", "this", "more", "than", "when", "if",
    "all", "every", "must", "can", "into", "use", "using", "used", "right",
    "left", "no", "etc", "range", "then",
  ]);
  const NUM_WORDS = {
    one: "1", two: "2", three: "3", four: "4", five: "5",
    six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  };

  function normSpeechText(text) {
    let s = String(text || "").toLowerCase();
    s = s.replace(/[*_`“”"']/g, " ");
    s = s.replace(/(\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b)/g, function (m) {
      return NUM_WORDS[m] || m;
    });
    s = s.replace(/\+/g, " plus ");
    // Normalize common UK/US spelling variants so en-GB ASR matches US Office UI labels
    s = s
      .replace(/\bfavourites\b/g, "favorites")
      .replace(/\bfavourite\b/g, "favorite")
      .replace(/\bcolour(s?)\b/g, "color$1")
      .replace(/\bcentre(d?)\b/g, "center$1")
      .replace(/\borganis(e|ed|es|ing|ation|ations)\b/g, "organiz$1")
      .replace(/\bsummaris(e|ed|es|ing)\b/g, "summariz$1")
      .replace(/\banalys(e|ed|es|ing)\b/g, "analyz$1")
      .replace(/\bminimis(e|ed|es|ing)\b/g, "minimiz$1")
      .replace(/\bmaximis(e|ed|es|ing)\b/g, "maximiz$1");
    s = s.replace(/[→=(),.:;!?[\]{}\-–—/\\]/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }

  function extractCoreTokens(branch) {
    // Special Excel formulas like =SUM(range), =AVERAGE(range), =IF(condition, ...)
    const eq = branch.match(/^=\s*([a-z]+)\s*\(/i);
    if (eq) {
      const fnName = eq[1].toLowerCase();
      if (fnName === "if") return ["if"];
      return [fnName];
    }
    const cleaned = normSpeechText(branch.replace(/^\d+\.\s*/, ""));
    return cleaned.split(" ").filter(function (w) {
      if (!w) return false;
      if (/^\d+$/.test(w)) return true;
      return w.length >= 2 && !KW_STOP.has(w);
    });
  }

  function keywordMatchedInText(kw, text) {
    if (!text || !kw) return false;
    const normT = normSpeechText(text);
    const wordSet = new Set(normT.split(" "));

    // Direct formula match helper (e.g., =SUM(range))
    const rawTrim = String(kw).trim();
    if (/^=\s*([a-z]+)\s*\(/i.test(rawTrim)) {
      const fn = rawTrim.match(/^=\s*([a-z]+)\s*\(/i)[1].toLowerCase();
      if (fn === "if") {
        return wordSet.has("if") && (normT.indexOf("function") !== -1 || normT.indexOf("condition") !== -1 || normT.indexOf("formula") !== -1 || normT.indexOf("equals") !== -1 || normT.indexOf("true") !== -1 || normT.indexOf("over budget") !== -1);
      }
      return wordSet.has(fn);
    }

    // Split synonym branches by "/" (any branch matching counts)
    const stripped = rawTrim.replace(/^\d+\.\s*/, "");
    const branches = stripped.split("/").map(function (b) { return b.trim(); }).filter(Boolean);
    if (!branches.length) return false;

    return branches.some(function (branch) {
      // Remove arrow symbols before extracting core words, treat entire chain as one branch
      const normB = normSpeechText(branch);
      if (!normB) return false;
      // Fast exact normalized substring hit
      if (normB.length >= 2 && normT.indexOf(normB) !== -1) return true;

      // Token-based overlap for spoken answers with arrows/descriptions
      const tokens = extractCoreTokens(branch);
      if (!tokens.length) return false;
      let hit = 0;
      tokens.forEach(function (tok) {
        if (wordSet.has(tok) || (tok.length >= 4 && normT.indexOf(tok) !== -1)) {
          hit++;
        }
      });
      if (tokens.length <= 2) return hit === tokens.length;
      return hit >= Math.max(2, Math.ceil(tokens.length * 0.5));
    });
  }

  // Expose matcher for optional automated sanity tests
  window.__DIL_TEST_MATCH = keywordMatchedInText;

  function bandById(id) {
    return DATA.rubric.bands.find(function (b) { return b.id === id; }) || DATA.rubric.bands[0];
  }

  function suggestBandId(pct) {
    if (pct >= 85) return "outstanding";
    if (pct >= 70) return "excellent";
    if (pct >= 60) return "very_good";
    if (pct >= 50) return "good";
    if (pct >= 40) return "threshold_pass";
    if (pct >= 30) return "marginal_refer";
    return "refer";
  }

  function flattenUiRows() {
    const list = [];
    DATA.cards.forEach(function (c) {
      c.rows.forEach(function (r) {
        list.push({
          key: "ui:" + r.id,
          cardId: c.id,
          cardNum: c.num,
          cardTitle: c.title,
          section: c.section,
          zh: r.zh,
          en: r.en,
          note: r.note,
        });
      });
    });
    return list;
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function computeDimProgress() {
    const st = STORE.getState();
    const out = {};
    ["general", "software", "research"].forEach(function (sec) {
      const qs = DATA.questions.filter(function (q) { return q.section === sec; });
      const practiced = qs.filter(function (q) { return st.questions[q.id] && st.questions[q.id].attempts > 0; }).length;
      const solid = qs.filter(function (q) {
        const rec = st.questions[q.id];
        return rec && !rec.wrong && (rec.bestScore >= 70 || rec.lastRating === "solid");
      }).length;
      const pct = qs.length ? Math.round((solid / qs.length) * 100) : 0;
      out[sec] = { total: qs.length, practiced: practiced, solid: solid, pct: pct };
    });
    return out;
  }

  function bindFlashcardKeys(isFlipped, onFlip, onRate) {
    function handler(e) {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!isFlipped()) onFlip();
        return;
      }
      if (isFlipped() && ["1", "2", "3", "4"].indexOf(e.key) !== -1) {
        onRate(e.key);
      }
    }
    window.addEventListener("keydown", handler);
    registerCleanup(function () { window.removeEventListener("keydown", handler); });
  }

  function setActiveNav(routeKey) {
    document.querySelectorAll(".main-nav a").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-route") === routeKey);
    });
  }

  // Filter states shared with Home level launcher
  let uiFilter = { section: "all", card: "all", cards: null, levelLabel: "", dueOnly: false };
  let uiIdx = 0;
  let uiFlipped = false;

  let vocabFilter = { week: "all", dueOnly: false };
  let vocabIdx = 0;
  let vocabFlipped = false;

  let bankFilter = { section: "all", type: "all", special: "all", search: "", qids: null, levelLabel: "", expandSolutions: false };

  function launchLevel(lv) {
    const tgt = lv.target || {};
    if (tgt.cards && tgt.cards.length) {
      uiFilter = { section: "all", card: "all", cards: tgt.cards.slice(), levelLabel: "关 " + lv.num, dueOnly: false };
      uiIdx = 0;
      uiFlipped = false;
      location.hash = "#/ui";
      return;
    }
    if (tgt.qids && tgt.qids.length) {
      bankFilter = { section: "all", type: "all", special: "all", search: "", qids: tgt.qids.slice(), levelLabel: "关 " + lv.num };
      location.hash = "#/bank";
      return;
    }
    location.hash = tgt.route || "#/bank";
  }

  // ==========================================================
  // VIEW 1: HOME (#/)
  // ==========================================================
  function renderHome() {
    setActiveNav("home");
    const st = STORE.getState();
    const prog = computeDimProgress();
    const doneLevels = DATA.levels.filter(function (l) { return st.levelsDone[l.id]; }).length;
    const dueUi = flattenUiRows().filter(function (r) { return STORE.isDue(r.key); }).length;
    const dueVocab = DATA.vocab.filter(function (v) { return STORE.isDue("v:" + v.id); }).length;
    const wrongCount = DATA.questions.filter(function (q) { return st.questions[q.id] && st.questions[q.id].wrong; }).length;
    const streak = STORE.getStreak();

    const stages = [];
    DATA.levels.forEach(function (lv) {
      let s = stages.find(function (x) { return x.name === lv.stage; });
      if (!s) {
        s = { name: lv.stage, items: [] };
        stages.push(s);
      }
      s.items.push(lv);
    });

    let html = "";
    html += '<section class="card">';
    html += '  <div class="grid-3">';
    html += '    <div><div class="small muted">连续学习</div><div class="stat-num">' + streak + ' <span class="small muted">天</span></div></div>';
    html += '    <div><div class="small muted">微关卡进度</div><div class="stat-num">' + doneLevels + ' <span class="small muted">/ ' + DATA.levels.length + '</span></div></div>';
    html += '    <div><div class="small muted">待刷 / 错题</div><div class="stat-num">' + (dueUi + dueVocab) + ' <span class="small muted">卡 · ' + wrongCount + ' 错</span></div></div>';
    html += "  </div>";
    html += "</section>";

    html += '<section class="card">';
    html += '  <div class="card-title"><span>三大维度达标进度</span><span class="badge ok">目标 Excellent 70%+</span></div>';
    html += '  <div class="stack">';
    ["general", "software", "research"].forEach(function (sec) {
      const p = prog[sec];
      html += "<div>";
      html += '  <div class="row-between small"><span><span class="badge ' + sec + '">' + SEC_SHORT[sec] + '</span></span><span>已稳固 ' + p.solid + "/" + p.total + " 题（练过 " + p.practiced + "）· <strong>" + p.pct + "%</strong></span></div>";
      html += '  <div class="progress-track"><div class="progress-fill ' + sec + '" style="width:' + p.pct + '%"></div></div>';
      html += "</div>";
    });
    html += "  </div>";
    html += "</section>";

    html += '<section class="card">';
    html += '  <div class="card-title"><span>碎片化快速冲刺</span><span class="small muted">自动抽低盒到期卡 + 错题</span></div>';
    html += '  <div class="grid-3">';
    html += '    <button class="btn primary" data-sprint="5">⚡ 5 分钟冲刺</button>';
    html += '    <button class="btn primary" data-sprint="10">🔥 10 分钟冲刺</button>';
    html += '    <button class="btn primary" data-sprint="15">🚀 15 分钟冲刺</button>';
    html += "  </div>";
    html += '  <div class="quick-links">';
    html += '    <a href="#/docs">📚 全资料库</a>';
    html += '    <a href="#/blitz">⏱️ 15题5秒盲测</a>';
    html += '    <a href="#/ui">UI 反射 (' + dueUi + ' 待刷)</a>';
    html += '    <a href="#/vocab">词表 (' + dueVocab + ' 待刷)</a>';
    html += '    <a href="#/bank">题库 (32 题)</a>';
    html += '    <a href="#/mock">模拟考官 (10 min)</a>';
    html += "  </div>";
    html += "</section>";

    html += '<section class="card">';
    html += '  <div class="card-title"><span>Phase 1：18 个碎片化微关卡</span><span class="badge accent">' + doneLevels + "/" + DATA.levels.length + "</span></div>";
    stages.forEach(function (stObj) {
      html += '<div class="stage-heading">' + MD.escape(stObj.name) + "</div>";
      stObj.items.forEach(function (lv) {
        const checked = Boolean(st.levelsDone[lv.id]);
        html += '<div class="level-item' + (checked ? " done" : "") + '">';
        html += '  <input type="checkbox" data-level="' + lv.id + '"' + (checked ? " checked" : "") + " />";
        html += '  <div class="level-body">';
        html += '    <a class="level-title-link" href="#/level/' + lv.id + '">';
        html += '      <div class="level-meta"><strong>关 ' + lv.num + '</strong><span class="badge">' + lv.minutes + " min</span></div>";
        html += '      <div class="small">' + MD.inline(lv.text) + "</div>";
        html += "    </a>";
        html += "  </div>";
        html += '  <div class="level-actions">';
        html += '    <a class="btn sm primary" href="#/level/' + lv.id + '">看内容</a>';
        html += '    <button type="button" class="btn sm" data-launch="' + lv.id + '">去练</button>';
        html += "  </div>";
        html += "</div>";
      });
    });
    html += "</section>";

    VIEW.innerHTML = html;

    VIEW.querySelectorAll("[data-level]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        STORE.toggleLevel(cb.getAttribute("data-level"), cb.checked);
        renderHome();
      });
    });
    VIEW.querySelectorAll("[data-launch]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-launch");
        const lv = DATA.levels.find(function (x) { return x.id === id; });
        if (lv) launchLevel(lv);
      });
    });
    VIEW.querySelectorAll("[data-sprint]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        startSprint(Number(btn.getAttribute("data-sprint")));
      });
    });
  }

  // ==========================================================
  // SPRINT MODE (#/sprint)
  // ==========================================================
  let sprintQueue = [];
  let sprintIdx = 0;
  let sprintMins = 5;
  let sprintLeft = 300;
  let sprintFlipped = false;

  function sortByBoxDue(items, keyFn) {
    const srs = STORE.getState().srs;
    return shuffle(items).sort(function (a, b) {
      const ka = keyFn(a);
      const kb = keyFn(b);
      const da = STORE.isDue(ka) ? 0 : 1;
      const db = STORE.isDue(kb) ? 0 : 1;
      if (da !== db) return da - db;
      const ba = srs[ka] ? srs[ka].box : 0;
      const bb = srs[kb] ? srs[kb].box : 0;
      return ba - bb;
    });
  }

  function startSprint(mins) {
    sprintMins = mins;
    sprintLeft = mins * 60;
    const uiCount = mins === 5 ? 6 : mins === 10 ? 10 : 14;
    const vocabCount = mins === 5 ? 4 : mins === 10 ? 8 : 12;
    const qCount = mins === 5 ? 1 : mins === 10 ? 2 : 3;

    const uiPool = sortByBoxDue(flattenUiRows(), function (r) { return r.key; }).slice(0, uiCount);
    const vPool = sortByBoxDue(DATA.vocab, function (v) { return "v:" + v.id; }).slice(0, vocabCount);

    const st = STORE.getState();
    const wrongQs = shuffle(DATA.questions.filter(function (q) { return st.questions[q.id] && st.questions[q.id].wrong; }));
    const freshQs = shuffle(DATA.questions.filter(function (q) { return !st.questions[q.id] || !st.questions[q.id].attempts; }));
    const restQs = shuffle(DATA.questions);
    const seen = {};
    const qPool = [];
    wrongQs.concat(freshQs, restQs).forEach(function (q) {
      if (qPool.length < qCount && !seen[q.id]) {
        seen[q.id] = true;
        qPool.push(q);
      }
    });

    sprintQueue = [];
    uiPool.forEach(function (u) { sprintQueue.push({ kind: "ui", item: u }); });
    vPool.forEach(function (v) { sprintQueue.push({ kind: "vocab", item: v }); });
    qPool.forEach(function (q) { sprintQueue.push({ kind: "q", item: q }); });

    sprintIdx = 0;
    sprintFlipped = false;
    location.hash = "#/sprint";
  }

  function renderSprint() {
    setActiveNav("home");
    if (!sprintQueue.length) {
      VIEW.innerHTML = '<div class="card empty-state">还没有生成冲刺队列。<br><br><a class="btn primary" href="#/">回首页选择 5/10/15 分钟冲刺</a></div>';
      return;
    }
    if (sprintIdx >= sprintQueue.length) {
      VIEW.innerHTML =
        '<div class="card" style="text-align:center;">' +
        "  <h2>🎉 " + sprintMins + " 分钟冲刺完成！</h2>" +
        '  <p class="muted">已完成全部 ' + sprintQueue.length + " 项练习。</p>" +
        '  <div class="row" style="justify-content:center;">' +
        '    <a class="btn primary" href="#/">回首页</a>' +
        '    <a class="btn" href="#/mock">来一场模拟考</a>' +
        "  </div>" +
        "</div>";
      return;
    }

    const cur = sprintQueue[sprintIdx];
    const pct = Math.round((sprintIdx / sprintQueue.length) * 100);
    let html = '<div class="card">';
    html += '  <div class="row-between"><span class="badge accent">' + sprintMins + " 分钟冲刺 · " + (sprintIdx + 1) + "/" + sprintQueue.length + '</span><span class="countdown-ring' + (sprintLeft <= 30 ? " urgent" : "") + '" id="spTimer">' + fmtTime(sprintLeft) + '</span><a class="btn sm" href="#/">退出</a></div>';
    html += '  <div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>';
    html += "</div>";

    if (cur.kind === "q") {
      const q = cur.item;
      html += '<div class="card stack">';
      html += '  <div class="row"><span class="badge ' + q.section + '">' + SEC_SHORT[q.section] + '</span><span class="badge">口试题 Q' + q.num + "</span>" + ttsButtonHtml("spTtsQ", "🔊 听题") + "</div>";
      html += '  <div style="font-size:16px;font-weight:700;">' + MD.escape(q.text) + "</div>";
      if (!sprintFlipped) {
        html += '  <button class="btn primary block" id="spFlip">口述完后查看关键词与示范</button>';
      } else {
        html += '  <div class="kw-list">' + q.keywords.map(function (k) { return '<span class="kw-chip hit">' + MD.inline(k) + "</span>"; }).join("") + "</div>";
        html += '  <div class="model-box">' + MD.inline(q.modelAnswer) + "</div>";
        html += '  <div class="row">' + ttsButtonHtml("spTtsA", "🔊 朗读示范") + "</div>";
        html += '  <div class="row">';
        html += '    <button class="btn bad" style="flex:1" data-qrate="miss">不会（入错题）</button>';
        html += '    <button class="btn warn" style="flex:1" data-qrate="fuzzy">模糊</button>';
        html += '    <button class="btn ok" style="flex:1" data-qrate="solid">稳过</button>';
        html += "  </div>";
      }
      html += '  <div class="small muted"><a href="#/q/' + q.id + '">前往完整练习页（带录音/计时/识别）</a></div>';
      html += "</div>";
    } else {
      const isUi = cur.kind === "ui";
      const front = isUi ? cur.item.zh : cur.item.word + " (" + cur.item.pos + ")";
      const back = isUi ? cur.item.en : cur.item.zh;
      const note = isUi ? cur.item.note : "Week " + cur.item.week + " · " + (cur.item.lesson || "");
      html += '<div class="card flashcard' + (sprintFlipped ? " flipped" : "") + '" id="spCard">';
      html += '  <span class="badge ' + (isUi ? cur.item.section : "accent") + '">' + (isUi ? "UI 反射 Card " + cur.item.cardNum : "官方词表 W" + cur.item.week) + "</span>";
      html += '  <div class="fc-prompt">' + MD.inline(front) + "</div>";
      if (sprintFlipped) {
        html += '  <div class="fc-answer">' + MD.inline(back) + "</div>";
        html += ttsButtonHtml("spTtsEn", "🔊 朗读英文");
        if (note) html += '  <div class="fc-note">' + MD.inline(note) + "</div>";
      } else {
        html += '  <div class="small muted">点击卡片或按空格翻面看答案</div>';
      }
      html += "</div>";
      if (sprintFlipped) {
        html += '<div class="srs-bar">';
        html += '  <button class="btn bad" data-srate="again">重来</button>';
        html += '  <button class="btn warn" data-srate="hard">困难</button>';
        html += '  <button class="btn primary" data-srate="good">记得</button>';
        html += '  <button class="btn ok" data-srate="easy">简单</button>';
        html += "</div>";
      }
    }

    VIEW.innerHTML = html;

    const iv = setInterval(function () {
      sprintLeft -= 1;
      const el = document.getElementById("spTimer");
      if (el) {
        el.textContent = fmtTime(sprintLeft);
        el.classList.toggle("urgent", sprintLeft <= 30);
      }
    }, 1000);
    registerCleanup(function () { clearInterval(iv); });

    const ttsQ = document.getElementById("spTtsQ");
    if (ttsQ) ttsQ.addEventListener("click", function (e) { e.stopPropagation(); speakEn(cur.item.text); });
    const ttsA = document.getElementById("spTtsA");
    if (ttsA) ttsA.addEventListener("click", function (e) { e.stopPropagation(); speakEn(cur.item.modelAnswer); });
    const ttsEn = document.getElementById("spTtsEn");
    if (ttsEn) ttsEn.addEventListener("click", function (e) {
      e.stopPropagation();
      speakEn(cur.kind === "ui" ? cur.item.en : cur.item.word);
    });

    const flipBtn = document.getElementById("spFlip");
    if (flipBtn) flipBtn.addEventListener("click", function () { sprintFlipped = true; renderSprint(); });
    const cardEl = document.getElementById("spCard");
    if (cardEl && !sprintFlipped) cardEl.addEventListener("click", function () { sprintFlipped = true; renderSprint(); });

    VIEW.querySelectorAll("[data-srate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const key = cur.kind === "ui" ? cur.item.key : "v:" + cur.item.id;
        STORE.rateSrs(key, btn.getAttribute("data-srate"));
        sprintIdx++;
        sprintFlipped = false;
        renderSprint();
      });
    });
    VIEW.querySelectorAll("[data-qrate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const r = btn.getAttribute("data-qrate");
        STORE.recordQuestion(cur.item.id, r === "solid" ? 85 : r === "fuzzy" ? 60 : 30, r, false);
        sprintIdx++;
        sprintFlipped = false;
        renderSprint();
      });
    });
  }

  // ==========================================================
  // VIEW 2: UI REFLECTION FLASHCARDS (#/ui)
  // ==========================================================
  function renderUi() {
    setActiveNav("ui");
    const st = STORE.getState();
    const fiveSec = Boolean(st.uiPrefs.fiveSec);
    const all = flattenUiRows();
    const filtered = all.filter(function (r) {
      if (uiFilter.cards && uiFilter.cards.length && uiFilter.cards.indexOf(r.cardId) === -1) return false;
      if (uiFilter.section !== "all" && r.section !== uiFilter.section) return false;
      if (uiFilter.card !== "all" && r.cardId !== uiFilter.card) return false;
      if (uiFilter.dueOnly && !STORE.isDue(r.key)) return false;
      return true;
    });

    if (uiIdx >= filtered.length) uiIdx = 0;
    const item = filtered[uiIdx] || null;
    const masteredCount = all.filter(function (r) { return STORE.isMastered(r.key); }).length;

    let html = '<section class="card stack">';
    html += '  <div class="row-between"><strong>UI 反射闪卡（中文菜单 → 5 秒英文）</strong><span class="badge accent">已掌握 ' + masteredCount + "/" + all.length + "</span></div>";
    if (uiFilter.cards && uiFilter.cards.length) {
      html += '  <div class="row-between small" style="background:var(--accent-soft);padding:5px 9px;border-radius:6px;">';
      html += '    <span>当前关卡筛选：<strong>' + MD.escape(uiFilter.levelLabel || "") + "</strong>（" + uiFilter.cards.map(function (c) { return "Card " + c.slice(1); }).join(" + ") + "）</span>";
      html += '    <button class="btn sm" id="uiClearLv">查看全部</button>';
      html += "  </div>";
    }
    html += '  <div class="filter-bar">';
    html += '    <select id="uiSec">';
    html += '      <option value="all"' + (uiFilter.section === "all" ? " selected" : "") + ">全部维度</option>";
    html += '      <option value="general"' + (uiFilter.section === "general" ? " selected" : "") + ">General (20%)</option>";
    html += '      <option value="software"' + (uiFilter.section === "software" ? " selected" : "") + ">Software (40%)</option>";
    html += '      <option value="research"' + (uiFilter.section === "research" ? " selected" : "") + ">Research (40%)</option>";
    html += "    </select>";
    html += '    <select id="uiCard">';
    html += '      <option value="all"' + (uiFilter.card === "all" ? " selected" : "") + ">全部卡片 (1–9)</option>";
    DATA.cards.forEach(function (c) {
      html += '<option value="' + c.id + '"' + (uiFilter.card === c.id ? " selected" : "") + ">Card " + c.num + ": " + MD.escape(c.title.replace(/[（(].*?[）)]/g, "")) + "</option>";
    });
    html += "    </select>";
    html += "  </div>";
    html += '  <div class="row-between">';
    html += '    <label class="toggle-label"><input type="checkbox" id="uiDue"' + (uiFilter.dueOnly ? " checked" : "") + "> 仅看到期 (" + all.filter(function (r) { return STORE.isDue(r.key); }).length + ")</label>";
    html += '    <label class="toggle-label"><input type="checkbox" id="uiFive"' + (fiveSec ? " checked" : "") + "> ⚡ 5 秒限时</label>";
    html += '    <a class="btn sm" href="#/blitz">15题盲测</a>';
    html += "  </div>";
    html += "</section>";

    if (!item) {
      html += '<div class="card empty-state">当前筛选下没有待刷卡片 🎉<br><br><button class="btn primary" id="uiResetFilter">查看全部卡片</button></div>';
      VIEW.innerHTML = html;
      bindUiFilters();
      const rf = document.getElementById("uiResetFilter");
      if (rf) rf.addEventListener("click", function () { uiFilter = { section: "all", card: "all", cards: null, levelLabel: "", dueOnly: false }; renderUi(); });
      return;
    }

    const srs = st.srs[item.key];
    const boxLabel = srs ? "Box " + srs.box + "/5" : "新卡";

    html += '<section class="card flashcard' + (uiFlipped ? " flipped" : "") + '" id="uiFlash">';
    html += '  <div class="row" style="justify-content:center;">';
    html += '    <span class="badge ' + item.section + '">Card ' + item.cardNum + "</span>";
    html += '    <span class="badge">' + (uiIdx + 1) + " / " + filtered.length + " · " + boxLabel + "</span>";
    if (fiveSec && !uiFlipped) {
      html += '    <span class="countdown-ring urgent" id="uiTimer">5s</span>';
    }
    html += "  </div>";
    html += '  <div class="fc-prompt">' + MD.inline(item.zh) + "</div>";
    if (uiFlipped) {
      html += '  <div class="fc-answer">' + MD.inline(item.en) + "</div>";
      html += ttsButtonHtml("uiTts", "🔊 朗读英文");
      if (item.note) html += '  <div class="fc-note">💡 ' + MD.inline(item.note) + "</div>";
    } else {
      html += '  <div class="small muted">先大声说出英文菜单路径，再点击翻面核对</div>';
    }
    html += "</section>";

    if (uiFlipped) {
      html += '<div class="srs-bar">';
      html += '  <button class="btn bad" data-rate="again">重来<br><span class="small">Box 1</span></button>';
      html += '  <button class="btn warn" data-rate="hard">困难<br><span class="small">保留</span></button>';
      html += '  <button class="btn primary" data-rate="good">记得<br><span class="small">+1 盒</span></button>';
      html += '  <button class="btn ok" data-rate="easy">简单<br><span class="small">+2 盒</span></button>';
      html += "</div>";
      html += '<div class="kbd-hint">快捷键：1 重来 · 2 困难 · 3 记得 · 4 简单</div>';
    } else {
      html += '<div class="row-between">';
      html += '  <button class="btn sm" id="uiPrev">← 上一张</button>';
      html += '  <button class="btn primary" id="uiFlipBtn" style="flex:1">翻面看英文</button>';
      html += '  <button class="btn sm" id="uiNext">跳过 →</button>';
      html += "</div>";
      html += '<div class="kbd-hint">快捷键：Space 翻面</div>';
    }

    VIEW.innerHTML = html;
    bindUiFilters();

    function doRate(rating) {
      const res = STORE.rateSrs(item.key, rating);
      showToast("已记录 · Box " + res.box + "/5");
      uiFlipped = false;
      if (!uiFilter.dueOnly) uiIdx = (uiIdx + 1) % filtered.length;
      renderUi();
    }

    if (fiveSec && !uiFlipped) {
      let left = 5;
      const tEl = document.getElementById("uiTimer");
      const iv = setInterval(function () {
        left -= 1;
        if (left <= 0) {
          clearInterval(iv);
          uiFlipped = true;
          renderUi();
        } else if (tEl) {
          tEl.textContent = left + "s";
        }
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });
    }

    const fc = document.getElementById("uiFlash");
    if (fc) fc.addEventListener("click", function () { uiFlipped = !uiFlipped; renderUi(); });
    const ttsBtn = document.getElementById("uiTts");
    if (ttsBtn) ttsBtn.addEventListener("click", function (e) { e.stopPropagation(); speakEn(item.en); });
    const fb = document.getElementById("uiFlipBtn");
    if (fb) fb.addEventListener("click", function () { uiFlipped = true; renderUi(); });
    const pv = document.getElementById("uiPrev");
    if (pv) pv.addEventListener("click", function () { uiIdx = (uiIdx - 1 + filtered.length) % filtered.length; uiFlipped = false; renderUi(); });
    const nx = document.getElementById("uiNext");
    if (nx) nx.addEventListener("click", function () { uiIdx = (uiIdx + 1) % filtered.length; uiFlipped = false; renderUi(); });

    VIEW.querySelectorAll("[data-rate]").forEach(function (btn) {
      btn.addEventListener("click", function () { doRate(btn.getAttribute("data-rate")); });
    });

    bindFlashcardKeys(
      function () { return uiFlipped; },
      function () { uiFlipped = true; renderUi(); },
      function (k) {
        const map = { "1": "again", "2": "hard", "3": "good", "4": "easy" };
        doRate(map[k]);
      }
    );

    function bindUiFilters() {
      const clr = document.getElementById("uiClearLv");
      if (clr) clr.addEventListener("click", function () { uiFilter.cards = null; uiFilter.levelLabel = ""; uiIdx = 0; uiFlipped = false; renderUi(); });
      document.getElementById("uiSec").addEventListener("change", function (e) { uiFilter.section = e.target.value; uiFilter.cards = null; uiIdx = 0; uiFlipped = false; renderUi(); });
      document.getElementById("uiCard").addEventListener("change", function (e) { uiFilter.card = e.target.value; uiFilter.cards = null; uiIdx = 0; uiFlipped = false; renderUi(); });
      document.getElementById("uiDue").addEventListener("change", function (e) { uiFilter.dueOnly = e.target.checked; uiIdx = 0; uiFlipped = false; renderUi(); });
      document.getElementById("uiFive").addEventListener("change", function (e) { STORE.setPref("fiveSec", e.target.checked); renderUi(); });
    }
  }

  // ==========================================================
  // VIEW 2b: 15-QUESTION 5-SECOND UI BLIND DRILL (#/blitz)
  // ==========================================================
  let blitzState = null;

  function startBlitz(poolItems) {
    let chosen;
    if (poolItems && poolItems.length) {
      chosen = shuffle(poolItems);
    } else {
      // Sample 15 across all 9 cards for balanced coverage
      chosen = [];
      const seen = {};
      shuffle(DATA.cards).forEach(function (c) {
        const rows = shuffle(c.rows);
        if (rows.length) {
          const r = rows[0];
          const obj = { key: "ui:" + r.id, cardNum: c.num, section: c.section, zh: r.zh, en: r.en, note: r.note };
          seen[obj.key] = true;
          chosen.push(obj);
        }
      });
      const rest = shuffle(flattenUiRows()).filter(function (r) { return !seen[r.key]; });
      while (chosen.length < 15 && rest.length) {
        chosen.push(rest.shift());
      }
      chosen = shuffle(chosen);
    }
    blitzState = {
      items: chosen,
      idx: 0,
      flipped: false,
      timedOut: false,
      correct: 0,
      missed: [],
    };
    renderBlitz();
  }

  function renderBlitz() {
    setActiveNav("ui");
    if (!blitzState) {
      let intro = '<section class="card stack" style="text-align:center;">';
      intro += '  <h2 style="margin:4px 0;">⚡ 15 题中英按钮极速盲测（关 17）</h2>';
      intro += '  <p class="small muted">从 9 张速查卡中随机抽取 15 个高频菜单/术语。<br>每题 <strong>5 秒倒计时</strong>自动翻面，达标线：<strong>≥ 13 / 15</strong>。</p>';
      intro += '  <button class="btn primary block" id="blStart">开始 15 题盲测</button>';
      intro += '  <a class="btn sm" href="#/ui">返回 UI 反射闪卡</a>';
      intro += "</section>";
      VIEW.innerHTML = intro;
      document.getElementById("blStart").addEventListener("click", function () { startBlitz(); });
      return;
    }

    const bs = blitzState;
    if (bs.idx >= bs.items.length) {
      const total = bs.items.length;
      const pass = bs.correct >= Math.min(13, total);
      let html = '<section class="card stack" style="text-align:center;">';
      html += '  <h2 style="margin:4px 0;">' + (pass ? "🎉 盲测通关！" : "💪 继续巩固！") + "</h2>";
      html += '  <div style="font-size:32px;font-weight:800;">' + bs.correct + " / " + total + "</div>";
      html += '  <div class="small muted">通关达标线：≥ 13 / 15（或 ≥ 87%）</div>';
      html += '  <div class="row" style="justify-content:center;">';
      if (pass && total >= 15) {
        html += '    <button class="btn ok" id="blMarkDone">✓ 标记关 17 完成</button>';
      }
      if (bs.missed.length) {
        html += '    <button class="btn warn" id="blRetryMiss">只重测错题 (' + bs.missed.length + ")</button>";
      }
      html += '    <button class="btn primary" id="blRestart">再来 15 题</button>';
      html += "  </div>";
      html += "</section>";

      if (bs.missed.length) {
        html += '<section class="card stack">';
        html += '  <div class="card-title"><span>本次卡壳 / 超时题目</span><span class="badge bad">' + bs.missed.length + "</span></div>";
        bs.missed.forEach(function (m) {
          html += '<div class="row-between small" style="padding:6px 0;border-bottom:1px solid var(--border);">';
          html += "  <div><strong>" + MD.inline(m.zh) + '</strong><div class="muted">' + MD.inline(m.en) + "</div></div>";
          if (HAS_TTS) html += '<button class="tts-btn" data-mtts="' + MD.escape(m.en) + '">🔊</button>';
          html += "</div>";
        });
        html += "</section>";
      }
      VIEW.innerHTML = html;
      const mdBtn = document.getElementById("blMarkDone");
      if (mdBtn) mdBtn.addEventListener("click", function () {
        STORE.toggleLevel("l17", true);
        mdBtn.textContent = "已标记完成 ✓";
        mdBtn.disabled = true;
        showToast("关 17 已标记完成！");
      });
      const rmBtn = document.getElementById("blRetryMiss");
      if (rmBtn) rmBtn.addEventListener("click", function () { startBlitz(bs.missed); });
      document.getElementById("blRestart").addEventListener("click", function () { startBlitz(); });
      VIEW.querySelectorAll("[data-mtts]").forEach(function (b) {
        b.addEventListener("click", function () { speakEn(b.getAttribute("data-mtts")); });
      });
      return;
    }

    const cur = bs.items[bs.idx];
    const pct = Math.round((bs.idx / bs.items.length) * 100);
    let html = '<section class="card stack">';
    html += '  <div class="row-between"><span class="badge accent">盲测 ' + (bs.idx + 1) + "/" + bs.items.length + '</span><span class="badge ok">已对 ' + bs.correct + '</span><button class="btn sm" id="blQuit">退出</button></div>';
    html += '  <div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>';
    html += "</section>";

    html += '<section class="card flashcard' + (bs.flipped ? " flipped" : "") + '" id="blCard">';
    html += '  <div class="row" style="justify-content:center;">';
    html += '    <span class="badge ' + cur.section + '">Card ' + cur.cardNum + "</span>";
    if (!bs.flipped) {
      html += '    <span class="countdown-ring urgent" id="blTimer">5s</span>';
    } else if (bs.timedOut) {
      html += '    <span class="badge bad">已超时</span>';
    }
    html += "  </div>";
    html += '  <div class="fc-prompt">' + MD.inline(cur.zh) + "</div>";
    if (bs.flipped) {
      html += '  <div class="fc-answer">' + MD.inline(cur.en) + "</div>";
      html += ttsButtonHtml("blTts", "🔊 朗读英文");
      if (cur.note) html += '  <div class="fc-note">💡 ' + MD.inline(cur.note) + "</div>";
    } else {
      html += '  <div class="small muted">5 秒内说出英文！想到后点击立即翻面</div>';
    }
    html += "</section>";

    if (bs.flipped) {
      html += '<div class="grid-2">';
      html += '  <button class="btn bad" id="blWrong">✗ 超时 / 答错</button>';
      html += '  <button class="btn ok" id="blRight">✓ 5 秒内答对</button>';
      html += "</div>";
      html += '<div class="kbd-hint">快捷键：1 答错 · 2 答对</div>';
    } else {
      html += '<button class="btn primary block" id="blFlip">我已说出，翻面核对</button>';
      html += '<div class="kbd-hint">快捷键：Space 翻面</div>';
    }

    VIEW.innerHTML = html;

    if (!bs.flipped) {
      let left = 5;
      const tEl = document.getElementById("blTimer");
      const iv = setInterval(function () {
        left -= 1;
        if (left <= 0) {
          clearInterval(iv);
          bs.flipped = true;
          bs.timedOut = true;
          renderBlitz();
        } else if (tEl) {
          tEl.textContent = left + "s";
        }
      }, 1000);
      registerCleanup(function () { clearInterval(iv); });
    }

    function answer(isRight) {
      if (isRight) {
        bs.correct++;
        STORE.rateSrs(cur.key, "good");
      } else {
        bs.missed.push(cur);
        STORE.rateSrs(cur.key, "again");
      }
      bs.idx++;
      bs.flipped = false;
      bs.timedOut = false;
      renderBlitz();
    }

    document.getElementById("blQuit").addEventListener("click", function () { blitzState = null; renderBlitz(); });
    const fb = document.getElementById("blFlip");
    if (fb) fb.addEventListener("click", function () { bs.flipped = true; renderBlitz(); });
    const fc = document.getElementById("blCard");
    if (fc && !bs.flipped) fc.addEventListener("click", function () { bs.flipped = true; renderBlitz(); });
    const tb = document.getElementById("blTts");
    if (tb) tb.addEventListener("click", function (e) { e.stopPropagation(); speakEn(cur.en); });
    const wb = document.getElementById("blWrong");
    if (wb) wb.addEventListener("click", function () { answer(false); });
    const rb = document.getElementById("blRight");
    if (rb) rb.addEventListener("click", function () { answer(true); });

    bindFlashcardKeys(
      function () { return bs.flipped; },
      function () { bs.flipped = true; renderBlitz(); },
      function (k) {
        if (k === "1") answer(false);
        else if (k === "2") answer(true);
      }
    );
  }

  // ==========================================================
  // VIEW 3: VOCAB FLASHCARDS (#/vocab)
  // ==========================================================
  function renderVocab() {
    setActiveNav("vocab");
    const st = STORE.getState();
    const dir = st.uiPrefs.vocabDir || "en2zh";
    const filtered = DATA.vocab.filter(function (v) {
      if (vocabFilter.week !== "all") {
        const wk = Number(vocabFilter.week);
        const weeks = v.weeks || [v.week];
        if (weeks.indexOf(wk) === -1) return false;
      }
      if (vocabFilter.dueOnly && !STORE.isDue("v:" + v.id)) return false;
      return true;
    });
    if (vocabIdx >= filtered.length) vocabIdx = 0;
    const item = filtered[vocabIdx] || null;
    const mastered = DATA.vocab.filter(function (v) { return STORE.isMastered("v:" + v.id); }).length;

    let html = '<section class="card stack">';
    html += '  <div class="row-between"><strong>Week 1–7 官方词表闪卡</strong><span class="badge accent">已掌握 ' + mastered + "/" + DATA.vocab.length + "</span></div>";
    html += '  <div class="filter-bar">';
    html += '    <select id="vWeek">';
    html += '      <option value="all"' + (vocabFilter.week === "all" ? " selected" : "") + ">全部周次 (W1–W7)</option>";
    for (let w = 1; w <= 7; w++) {
      html += '<option value="' + w + '"' + (String(vocabFilter.week) === String(w) ? " selected" : "") + ">Week " + w + "</option>";
    }
    html += "    </select>";
    html += '    <select id="vDir">';
    html += '      <option value="en2zh"' + (dir === "en2zh" ? " selected" : "") + ">英 → 中</option>";
    html += '      <option value="zh2en"' + (dir === "zh2en" ? " selected" : "") + ">中 → 英</option>";
    html += "    </select>";
    html += "  </div>";
    html += '  <div class="row-between">';
    html += '    <label class="toggle-label"><input type="checkbox" id="vDue"' + (vocabFilter.dueOnly ? " checked" : "") + "> 仅看到期 (" + DATA.vocab.filter(function (v) { return STORE.isDue("v:" + v.id); }).length + ")</label>";
    html += '    <span class="small muted">中文释义为辅助理解自动补充</span>';
    html += "  </div>";
    html += "</section>";

    if (!item) {
      html += '<div class="card empty-state">当前筛选下没有待刷单词。<br><br><button class="btn primary" id="vReset">查看全部</button></div>';
      VIEW.innerHTML = html;
      bindV();
      document.getElementById("vReset").addEventListener("click", function () { vocabFilter = { week: "all", dueOnly: false }; renderVocab(); });
      return;
    }

    const srs = st.srs["v:" + item.id];
    const boxLabel = srs ? "Box " + srs.box + "/5" : "新词";
    const front = dir === "en2zh" ? item.word : item.zh;
    const back = dir === "en2zh" ? item.zh : item.word;
    const weekBadge = (item.weeks || [item.week]).map(function (w) { return "W" + w; }).join("·");

    html += '<section class="card flashcard' + (vocabFlipped ? " flipped" : "") + '" id="vCard">';
    html += '  <div class="row" style="justify-content:center;">';
    html += '    <span class="badge accent">' + weekBadge + "</span>";
    html += '    <span class="badge">' + MD.escape(item.pos) + "</span>";
    html += '    <span class="badge">' + (vocabIdx + 1) + "/" + filtered.length + " · " + boxLabel + "</span>";
    html += "  </div>";
    html += '  <div class="fc-prompt">' + MD.escape(front) + "</div>";
    if (dir === "en2zh" || vocabFlipped) {
      html += ttsButtonHtml("vTts", "🔊 发音");
    }
    if (vocabFlipped) {
      html += '  <div class="fc-answer">' + MD.escape(back) + "</div>";
      if (item.lesson) html += '  <div class="fc-note">' + MD.escape(item.lesson) + "</div>";
    } else {
      html += '  <div class="small muted">点击翻面查看释义</div>';
    }
    html += "</section>";

    if (vocabFlipped) {
      html += '<div class="srs-bar">';
      html += '  <button class="btn bad" data-vrate="again">重来</button>';
      html += '  <button class="btn warn" data-vrate="hard">困难</button>';
      html += '  <button class="btn primary" data-vrate="good">记得</button>';
      html += '  <button class="btn ok" data-vrate="easy">简单</button>';
      html += "</div>";
      html += '<div class="kbd-hint">快捷键：1 重来 · 2 困难 · 3 记得 · 4 简单</div>';
    } else {
      html += '<div class="row-between">';
      html += '  <button class="btn sm" id="vPrev">← 上一个</button>';
      html += '  <button class="btn primary" id="vFlip" style="flex:1">翻面</button>';
      html += '  <button class="btn sm" id="vNext">下一个 →</button>';
      html += "</div>";
      html += '<div class="kbd-hint">快捷键：Space 翻面</div>';
    }

    VIEW.innerHTML = html;
    bindV();

    function doRate(rating) {
      const res = STORE.rateSrs("v:" + item.id, rating);
      showToast("已记录 · Box " + res.box + "/5");
      vocabFlipped = false;
      if (!vocabFilter.dueOnly) vocabIdx = (vocabIdx + 1) % filtered.length;
      renderVocab();
    }

    document.getElementById("vCard").addEventListener("click", function () { vocabFlipped = !vocabFlipped; renderVocab(); });
    const ttsBtn = document.getElementById("vTts");
    if (ttsBtn) ttsBtn.addEventListener("click", function (e) { e.stopPropagation(); speakEn(item.word); });
    const fb = document.getElementById("vFlip");
    if (fb) fb.addEventListener("click", function () { vocabFlipped = true; renderVocab(); });
    const pv = document.getElementById("vPrev");
    if (pv) pv.addEventListener("click", function () { vocabIdx = (vocabIdx - 1 + filtered.length) % filtered.length; vocabFlipped = false; renderVocab(); });
    const nx = document.getElementById("vNext");
    if (nx) nx.addEventListener("click", function () { vocabIdx = (vocabIdx + 1) % filtered.length; vocabFlipped = false; renderVocab(); });

    VIEW.querySelectorAll("[data-vrate]").forEach(function (btn) {
      btn.addEventListener("click", function () { doRate(btn.getAttribute("data-vrate")); });
    });

    bindFlashcardKeys(
      function () { return vocabFlipped; },
      function () { vocabFlipped = true; renderVocab(); },
      function (k) {
        const map = { "1": "again", "2": "hard", "3": "good", "4": "easy" };
        doRate(map[k]);
      }
    );

    function bindV() {
      document.getElementById("vWeek").addEventListener("change", function (e) { vocabFilter.week = e.target.value; vocabIdx = 0; vocabFlipped = false; renderVocab(); });
      document.getElementById("vDir").addEventListener("change", function (e) { STORE.setPref("vocabDir", e.target.value); vocabFlipped = false; renderVocab(); });
      document.getElementById("vDue").addEventListener("change", function (e) { vocabFilter.dueOnly = e.target.checked; vocabIdx = 0; vocabFlipped = false; renderVocab(); });
    }
  }

  // ==========================================================
  // VIEW 4: QUESTION BANK (#/bank)
  // ==========================================================
  function renderBank() {
    setActiveNav("bank");
    const st = STORE.getState();
    const list = DATA.questions.filter(function (q) {
      if (bankFilter.qids && bankFilter.qids.length && bankFilter.qids.indexOf(q.id) === -1) return false;
      if (bankFilter.section !== "all" && q.section !== bankFilter.section) return false;
      if (bankFilter.type !== "all" && q.type !== bankFilter.type) return false;
      if (bankFilter.special === "projected" && !q.projected) return false;
      if (bankFilter.special === "wrong" && !(st.questions[q.id] && st.questions[q.id].wrong)) return false;
      if (bankFilter.search) {
        const s = bankFilter.search.toLowerCase();
        const hay = (q.text + " " + q.topic + " " + q.keywords.join(" ")).toLowerCase();
        if (hay.indexOf(s) === -1) return false;
      }
      return true;
    });

    let html = '<section class="card stack">';
    html += '  <div class="row-between"><strong>高频真题库</strong><span class="badge accent">' + list.length + " / " + DATA.questions.length + " 题</span></div>";
    if (bankFilter.qids && bankFilter.qids.length) {
      html += '  <div class="row-between small" style="background:var(--accent-soft);padding:5px 9px;border-radius:6px;">';
      html += "    <span>当前关卡：<strong>" + MD.escape(bankFilter.levelLabel || "") + "</strong>（" + bankFilter.qids.map(function (id) { return id.toUpperCase(); }).join(" / ") + "）</span>";
      html += '    <button class="btn sm" id="bClearLv">显示全部 32 题</button>';
      html += "  </div>";
    }
    html += '  <div class="filter-bar">';
    html += '    <select id="bSec">';
    html += '      <option value="all"' + (bankFilter.section === "all" ? " selected" : "") + ">全部维度</option>";
    html += '      <option value="general"' + (bankFilter.section === "general" ? " selected" : "") + ">General (20%)</option>";
    html += '      <option value="software"' + (bankFilter.section === "software" ? " selected" : "") + ">Software (40%)</option>";
    html += '      <option value="research"' + (bankFilter.section === "research" ? " selected" : "") + ">Research (40%)</option>";
    html += "    </select>";
    html += '    <select id="bType">';
    html += '      <option value="all"' + (bankFilter.type === "all" ? " selected" : "") + ">全部题型</option>";
    html += '      <option value="procedural"' + (bankFilter.type === "procedural" ? " selected" : "") + ">操作步骤题</option>";
    html += '      <option value="conceptual"' + (bankFilter.type === "conceptual" ? " selected" : "") + ">概念/看图题</option>";
    html += "    </select>";
    html += '    <select id="bSpec">';
    html += '      <option value="all"' + (bankFilter.special === "all" ? " selected" : "") + ">全部标记</option>";
    html += '      <option value="projected"' + (bankFilter.special === "projected" ? " selected" : "") + ">🎯 投影真题方向</option>";
    html += '      <option value="wrong"' + (bankFilter.special === "wrong" ? " selected" : "") + ">📕 错题本</option>";
    html += "    </select>";
    html += '    <input type="search" id="bSearch" placeholder="搜索关键词或题目…" value="' + MD.escape(bankFilter.search) + '" />';
    html += "  </div>";
    html += '  <div class="row-between">';
    html += '    <label class="toggle-label"><input type="checkbox" id="bExpand"' + (bankFilter.expandSolutions ? " checked" : "") + "> 📖 直接展开题解（关键词 + 示范 + 避坑）</label>";
    html += '    <a class="small" href="#/docs">全资料库 →</a>';
    html += "  </div>";
    html += "</section>";

    if (!list.length) {
      html += '<div class="card empty-state">没有匹配的题目。</div>';
    } else if (bankFilter.expandSolutions) {
      html += '<div class="stack">';
      list.forEach(function (q) {
        html += renderSolutionCardHtml(q, true, "bank");
      });
      html += "</div>";
    } else {
      html += '<div class="stack">';
      list.forEach(function (q) {
        const rec = st.questions[q.id];
        html += '<a class="q-list-item" href="#/q/' + q.id + '">';
        html += '  <div class="row">';
        html += '    <span class="badge ' + q.section + '">Q' + q.num + " · " + SEC_SHORT[q.section] + "</span>";
        html += '    <span class="badge">' + (q.type === "procedural" ? "操作题" : "概念题") + "</span>";
        if (q.topic) html += '<span class="badge">' + MD.escape(q.topic) + "</span>";
        if (q.projected) html += '<span class="badge warn">🎯 投影真题</span>';
        if (rec && rec.wrong) html += '<span class="badge bad">错题</span>';
        else if (rec && (rec.bestScore >= 70 || rec.lastRating === "solid")) html += '<span class="badge ok">最佳 ' + rec.bestScore + "%</span>";
        html += "  </div>";
        html += '  <div class="q-title">' + MD.escape(q.text) + "</div>";
        html += "</a>";
      });
      html += "</div>";
    }

    VIEW.innerHTML = html;

    if (bankFilter.expandSolutions) bindSolutionActions(VIEW);
    const be = document.getElementById("bExpand");
    if (be) be.addEventListener("change", function (e) { bankFilter.expandSolutions = e.target.checked; renderBank(); });

    const clr = document.getElementById("bClearLv");
    if (clr) clr.addEventListener("click", function () { bankFilter.qids = null; bankFilter.levelLabel = ""; renderBank(); });
    document.getElementById("bSec").addEventListener("change", function (e) { bankFilter.section = e.target.value; bankFilter.qids = null; renderBank(); });
    document.getElementById("bType").addEventListener("change", function (e) { bankFilter.type = e.target.value; bankFilter.qids = null; renderBank(); });
    document.getElementById("bSpec").addEventListener("change", function (e) { bankFilter.special = e.target.value; bankFilter.qids = null; renderBank(); });
    document.getElementById("bSearch").addEventListener("input", function (e) {
      bankFilter.search = e.target.value;
      const val = e.target.value;
      renderBank();
      const inp = document.getElementById("bSearch");
      if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
    });
  }

  // ==========================================================
  // Q22 Embedded SVG Chart Renderer (Task 2 Monthly Spending)
  // ==========================================================
  function buildTask2ChartHtml(mode) {
    const ch = DATA.task2Chart;
    if (!ch) return "";
    const totals = ch.months.map(function (_, mi) {
      return ch.series.reduce(function (acc, s) { return acc + s.values[mi]; }, 0);
    });
    const over = ch.months.filter(function (_, mi) { return totals[mi] > ch.budgetLine; });
    const under = ch.months.filter(function (_, mi) { return totals[mi] <= ch.budgetLine; });

    let html = '<div class="chart-box">';
    html += '  <div class="row-between" style="margin-bottom:6px;">';
    html += '    <strong class="small">' + MD.escape(ch.title) + "</strong>";
    html += '    <div class="row">';
    html += '      <button type="button" class="btn sm' + (mode === "line" ? " primary" : "") + '" data-cmode="line">折线图</button>';
    html += '      <button type="button" class="btn sm' + (mode === "bar" ? " primary" : "") + '" data-cmode="bar">柱状图</button>';
    html += '      <button type="button" class="btn sm' + (mode === "table" ? " primary" : "") + '" data-cmode="table">数据表</button>';
    html += "    </div>";
    html += "  </div>";

    if (mode === "table") {
      html += '<table class="chart-table"><thead><tr><th>Category</th>' + ch.months.map(function (m) { return "<th>" + m + "</th>"; }).join("") + "<th>Avg</th></tr></thead><tbody>";
      ch.series.forEach(function (s) {
        const avg = Math.round(s.values.reduce(function (a, b) { return a + b; }, 0) / s.values.length);
        html += "<tr><td><strong>" + MD.escape(s.name) + "</strong></td>" + s.values.map(function (v) { return "<td>" + v.toLocaleString() + "</td>"; }).join("") + "<td>" + avg.toLocaleString() + "</td></tr>";
      });
      html += "<tr><td><strong>Total</strong></td>" + totals.map(function (t) {
        return '<td style="color:' + (t > ch.budgetLine ? "var(--bad)" : "var(--ok)") + ';font-weight:700;">' + t.toLocaleString() + "</td>";
      }).join("") + "<td>-</td></tr>";
      html += "</tbody></table>";
    } else {
      const W = 380, H = 200, PL = 42, PR = 12, PT = 14, PB = 26;
      const PW = W - PL - PR, PH = H - PT - PB;
      const maxVal = 32000;
      const xAt = function (i) { return PL + (PW * (i + 0.5)) / ch.months.length; };
      const yAt = function (v) { return PT + PH - (v / maxVal) * PH; };

      let svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Task 2 Monthly Spending Chart">';
      [0, 10000, 20000, 30000].forEach(function (tick) {
        const y = yAt(tick);
        svg += '<line x1="' + PL + '" y1="' + y + '" x2="' + (W - PR) + '" y2="' + y + '" stroke="currentColor" stroke-opacity="0.14" stroke-width="1"/>';
        svg += '<text x="' + (PL - 5) + '" y="' + (y + 3) + '" text-anchor="end" font-size="9" fill="currentColor" opacity="0.65">' + (tick === 0 ? "0" : tick / 1000 + "k") + "</text>";
      });
      ch.months.forEach(function (m, i) {
        svg += '<text x="' + xAt(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.8">' + m + "</text>";
      });

      if (mode === "line") {
        ch.series.forEach(function (s) {
          const pts = s.values.map(function (v, i) { return xAt(i) + "," + yAt(v); }).join(" ");
          svg += '<polyline fill="none" stroke="' + s.color + '" stroke-width="2.2" points="' + pts + '"/>';
          s.values.forEach(function (v, i) {
            svg += '<circle cx="' + xAt(i) + '" cy="' + yAt(v) + '" r="3" fill="' + s.color + '"><title>' + s.name + " " + ch.months[i] + ": " + v.toLocaleString() + " RMB</title></circle>";
          });
        });
      } else {
        const grpW = (PW / ch.months.length) * 0.78;
        const barW = grpW / ch.series.length;
        ch.months.forEach(function (_, mi) {
          const gx = PL + (PW * mi) / ch.months.length + ((PW / ch.months.length) - grpW) / 2;
          ch.series.forEach(function (s, si) {
            const v = s.values[mi];
            const y = yAt(v);
            const h = PT + PH - y;
            svg += '<rect x="' + (gx + si * barW) + '" y="' + y + '" width="' + Math.max(barW - 1, 2) + '" height="' + h + '" rx="1" fill="' + s.color + '"><title>' + s.name + " " + ch.months[mi] + ": " + v.toLocaleString() + " RMB</title></rect>";
          });
        });
      }
      svg += "</svg>";
      html += svg;
      html += '<div class="chart-legend">' + ch.series.map(function (s) {
        return '<span class="chart-legend-item"><span class="chart-dot" style="background:' + s.color + '"></span>' + MD.escape(s.name) + "</span>";
      }).join("") + "</div>";
    }

    html += '<div class="small muted" style="margin-top:6px;">月度总支出预算线 <strong>50,000 RMB</strong>：<span style="color:var(--ok);">Under</span> = ' + under.join("/") + '；<span style="color:var(--bad);">Over</span> = ' + over.join("/") + "</div>";
    html += "</div>";
    return html;
  }

  // ==========================================================
  // VIEW 4b: SINGLE QUESTION PRACTICE (#/q/:id)
  // ==========================================================
  function renderQuestion(qid) {
    setActiveNav("bank");
    const q = getQuestionById(qid);
    if (!q) {
      VIEW.innerHTML = '<div class="card empty-state">未找到该题目。<br><br><a class="btn primary" href="#/bank">返回题库</a></div>';
      return;
    }
    const idx = DATA.questions.indexOf(q);
    const prevQ = DATA.questions[(idx - 1 + DATA.questions.length) % DATA.questions.length];
    const nextQ = DATA.questions[(idx + 1) % DATA.questions.length];
    const rec = STORE.getState().questions[q.id] || {};
    const tpl = q.type === "procedural" ? DATA.templates.A : DATA.templates.B;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    const hasMedia = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

    const kwChecked = {};
    let touchedKw = false;
    q.keywords.forEach(function (_, i) { kwChecked[i] = false; });

    let chartMode = "line";
    let timeLeft = 90;
    let timerId = null;
    let mediaRec = null;
    let recChunks = [];
    let audioUrl = null;
    let recog = null;
    let transcriptText = "";

    let html = "";
    html += '<section class="card stack">';
    html += '  <div class="row-between">';
    html += '    <a class="btn sm" href="#/bank">← 题库</a>';
    html += '    <div class="row">';
    html += '      <span class="badge ' + q.section + '">' + SEC_SHORT[q.section] + "</span>";
    html += '      <span class="badge">' + (q.type === "procedural" ? "操作步骤题" : "概念/看图题") + "</span>";
    if (q.projected) html += '<span class="badge warn">🎯 投影真题</span>';
    html += '      <span class="badge ' + (rec.wrong ? "bad" : "") + '" id="qWrongBadge">' + (rec.wrong ? "错题本" : "Q" + q.num) + "</span>";
    html += "    </div>";
    html += "  </div>";
    html += '  <div class="row-between" style="align-items:flex-start;">';
    html += '    <h2 style="margin:4px 0;font-size:17px;line-height:1.4;flex:1;">Q' + q.num + ". " + MD.escape(q.text) + "</h2>";
    html += ttsButtonHtml("qTtsQ", "🔊 听题");
    html += "  </div>";
    if (rec.attempts) {
      const rLabel = rec.lastRating === "solid" ? "稳过" : rec.lastRating === "fuzzy" ? "模糊" : rec.lastRating === "miss" ? "不会" : "-";
      html += '  <div class="small muted">历史练习：练过 ' + rec.attempts + " 次 · 最高 " + (rec.bestScore || 0) + "% · 上次自评：" + rLabel + "</div>";
    }
    html += '  <details><summary>💡 查看' + MD.inline(tpl.name) + '（防卡壳提示）</summary><div class="model-box" style="margin-top:6px;">' + MD.inline(tpl.text) + "</div></details>";
    html += "</section>";

    // Embedded SVG chart for Q22 (Data Interpretation)
    if (q.id === "q22" && DATA.task2Chart) {
      html += '<section class="card stack" id="qChartHost">' + buildTask2ChartHtml(chartMode) + "</section>";
    }

    // Timer & audio tools
    html += '<section class="card stack">';
    html += '  <div class="row-between">';
    html += '    <div class="row"><span class="countdown-ring" id="qTimer">01:30</span><button class="btn sm primary" id="qTimerBtn">开始计时</button><button class="btn sm" id="qTimerReset">重置</button></div>';
    html += '    <button class="btn sm" id="qToggleWrong">' + (rec.wrong ? "移出错题本" : "加入错题本") + "</button>";
    html += "  </div>";
    html += '  <div class="row">';
    if (hasMedia) {
      html += '    <button class="btn sm" id="qRecBtn">🎙️ 开始录音</button>';
    }
    if (SpeechRec) {
      html += '    <button class="btn sm" id="qAsrBtn">🗣️ 语音识别 (en-GB)</button>';
    } else {
      html += '    <span class="small muted">语音识别不可用（可用 Edge/Chrome 打开启用）</span>';
    }
    html += "  </div>";
    html += '  <div id="qAudioWrap" style="display:none;"><audio id="qAudio" controls style="width:100%;height:36px;"></audio></div>';
    if (SpeechRec) {
      html += '  <div id="qTranscript" class="transcript-box muted">点击“语音识别”开始英语口述，结束后会自动按口语核心词点亮关键词。</div>';
    }
    html += "</section>";

    // Keywords checklist
    html += '<section class="card stack">';
    html += '  <div class="row-between"><strong>考官勾分关键词自查</strong><span class="badge accent" id="qHitPct">0% (0/' + q.keywords.length + ")</span></div>";
    html += '  <div class="kw-list" id="qKwList">';
    q.keywords.forEach(function (kw, i) {
      html += '<label class="kw-chip" data-kwi="' + i + '"><input type="checkbox" data-kwcb="' + i + '" /><span>' + MD.inline(kw) + "</span></label>";
    });
    html += "  </div>";
    html += "</section>";

    // Model answer
    html += '<section class="card stack">';
    html += '  <button class="btn primary block" id="qShowModel">显示满分口述示范与避坑</button>';
    html += '  <div id="qModelWrap" style="display:none;" class="stack">';
    html += '    <div class="model-box"><div class="row-between" style="margin-bottom:4px;"><strong>满分示范：</strong>' + ttsButtonHtml("qTtsA", "🔊 朗读示范") + "</div>" + MD.inline(q.modelAnswer) + "</div>";
    if (q.pitfall) {
      html += '    <div class="pitfall-box"><strong>⚠️ 避坑提醒：</strong>' + MD.inline(q.pitfall) + "</div>";
    }
    if (q.officialNote) {
      html += '    <div class="official-note"><strong>📌 官方细则核对：</strong>' + MD.inline(q.officialNote) + "</div>";
    }
    if (q.extraMd) {
      html += '    <div class="md-content">' + MD.render(q.extraMd) + "</div>";
    }
    html += "  </div>";
    html += "</section>";

    // Self rating
    html += '<section class="card stack">';
    html += '  <div class="small muted">作答后自评（未勾关键词直接点“稳过”按 80% 记为已掌握）：</div>';
    html += '  <div class="grid-3">';
    html += '    <button class="btn bad" data-qself="miss">不会（入错题）</button>';
    html += '    <button class="btn warn" data-qself="fuzzy">模糊（再练）</button>';
    html += '    <button class="btn ok" data-qself="solid">稳过（Excellent+）</button>';
    html += "  </div>";
    html += '  <div class="row-between" style="margin-top:4px;">';
    html += '    <a class="btn sm" href="#/q/' + prevQ.id + '">← Q' + prevQ.num + "</a>";
    html += '    <a class="btn sm" href="#/q/' + nextQ.id + '">Q' + nextQ.num + " →</a>";
    html += "  </div>";
    html += "</section>";

    VIEW.innerHTML = html;

    function bindChartToggle() {
      const host = document.getElementById("qChartHost");
      if (!host) return;
      host.querySelectorAll("[data-cmode]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          chartMode = btn.getAttribute("data-cmode");
          host.innerHTML = buildTask2ChartHtml(chartMode);
          bindChartToggle();
        });
      });
    }
    bindChartToggle();

    const ttsQ = document.getElementById("qTtsQ");
    if (ttsQ) ttsQ.addEventListener("click", function () { speakEn(q.text); });
    const ttsA = document.getElementById("qTtsA");
    if (ttsA) ttsA.addEventListener("click", function () { speakEn(q.modelAnswer); });

    function updateHitUi() {
      let hit = 0;
      q.keywords.forEach(function (_, i) {
        const chip = VIEW.querySelector('[data-kwi="' + i + '"]');
        const cb = VIEW.querySelector('[data-kwcb="' + i + '"]');
        if (cb) cb.checked = Boolean(kwChecked[i]);
        if (chip) chip.classList.toggle("hit", Boolean(kwChecked[i]));
        if (kwChecked[i]) hit++;
      });
      const pct = Math.round((hit / q.keywords.length) * 100);
      const badge = document.getElementById("qHitPct");
      if (badge) badge.textContent = pct + "% (" + hit + "/" + q.keywords.length + ")";
      return pct;
    }

    function syncWrongUi(isWrong) {
      const wb = document.getElementById("qWrongBadge");
      const tw = document.getElementById("qToggleWrong");
      if (wb) {
        wb.textContent = isWrong ? "错题本" : "Q" + q.num;
        wb.classList.toggle("bad", isWrong);
      }
      if (tw) tw.textContent = isWrong ? "移出错题本" : "加入错题本";
    }

    VIEW.querySelectorAll("[data-kwcb]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        touchedKw = true;
        kwChecked[Number(cb.getAttribute("data-kwcb"))] = cb.checked;
        updateHitUi();
      });
    });

    // Countdown timer
    const timerEl = document.getElementById("qTimer");
    const timerBtn = document.getElementById("qTimerBtn");
    function renderTimer() {
      timerEl.textContent = fmtTime(timeLeft);
      timerEl.classList.toggle("urgent", timeLeft <= 15);
      timerEl.classList.toggle("warn", timeLeft > 15 && timeLeft <= 30);
    }
    timerBtn.addEventListener("click", function () {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
        timerBtn.textContent = "继续计时";
      } else {
        timerBtn.textContent = "暂停";
        timerId = setInterval(function () {
          timeLeft -= 1;
          renderTimer();
          if (timeLeft <= 0) {
            clearInterval(timerId);
            timerId = null;
            timerBtn.textContent = "已到 90s";
          }
        }, 1000);
      }
    });
    document.getElementById("qTimerReset").addEventListener("click", function () {
      if (timerId) { clearInterval(timerId); timerId = null; }
      timeLeft = 90;
      timerBtn.textContent = "开始计时";
      renderTimer();
    });
    registerCleanup(function () { if (timerId) clearInterval(timerId); });

    document.getElementById("qToggleWrong").addEventListener("click", function () {
      const nowWrong = STORE.toggleWrong(q.id);
      syncWrongUi(nowWrong);
      showToast(nowWrong ? "已加入错题本" : "已移出错题本");
    });

    // MediaRecorder
    const recBtn = document.getElementById("qRecBtn");
    if (recBtn) {
      let recording = false;
      recBtn.addEventListener("click", function () {
        if (!recording) {
          navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
            recChunks = [];
            mediaRec = new MediaRecorder(stream);
            mediaRec.ondataavailable = function (ev) { if (ev.data.size > 0) recChunks.push(ev.data); };
            mediaRec.onstop = function () {
              stream.getTracks().forEach(function (t) { t.stop(); });
              const blob = new Blob(recChunks, { type: "audio/webm" });
              if (audioUrl) URL.revokeObjectURL(audioUrl);
              audioUrl = URL.createObjectURL(blob);
              const wrap = document.getElementById("qAudioWrap");
              const audio = document.getElementById("qAudio");
              if (wrap && audio) {
                audio.src = audioUrl;
                wrap.style.display = "block";
              }
            };
            mediaRec.start();
            recording = true;
            recBtn.textContent = "⏹️ 停止录音";
            recBtn.classList.add("bad");
          }).catch(function () {
            showToast("无法访问麦克风，请检查浏览器权限");
          });
        } else {
          if (mediaRec && mediaRec.state !== "inactive") mediaRec.stop();
          recording = false;
          recBtn.textContent = "🎙️ 重新录音";
          recBtn.classList.remove("bad");
        }
      });
      registerCleanup(function () {
        try { if (mediaRec && mediaRec.state !== "inactive") mediaRec.stop(); } catch (e) {}
        if (audioUrl) URL.revokeObjectURL(audioUrl);
      });
    }

    // Speech Recognition (en-GB)
    const asrBtn = document.getElementById("qAsrBtn");
    const trEl = document.getElementById("qTranscript");
    if (asrBtn && SpeechRec) {
      let listening = false;
      asrBtn.addEventListener("click", function () {
        if (!listening) {
          try {
            recog = new SpeechRec();
            recog.lang = "en-GB";
            recog.continuous = true;
            recog.interimResults = true;
            transcriptText = "";
            recog.onresult = function (ev) {
              let full = "";
              for (let i = 0; i < ev.results.length; i++) {
                full += ev.results[i][0].transcript + " ";
              }
              transcriptText = full.trim();
              if (trEl) {
                trEl.classList.remove("muted");
                trEl.textContent = transcriptText;
              }
              touchedKw = true;
              q.keywords.forEach(function (kw, idxKw) {
                if (keywordMatchedInText(kw, transcriptText)) {
                  kwChecked[idxKw] = true;
                }
              });
              updateHitUi();
            };
            recog.onerror = function (ev) {
              showToast("语音识别中断：" + (ev.error || "请检查网络或麦克风"));
            };
            recog.onend = function () {
              listening = false;
              asrBtn.textContent = "🗣️ 开始识别 (en-GB)";
              asrBtn.classList.remove("primary");
            };
            recog.start();
            listening = true;
            asrBtn.textContent = "⏹️ 停止识别";
            asrBtn.classList.add("primary");
          } catch (e) {
            showToast("启动语音识别失败");
          }
        } else {
          try { recog.stop(); } catch (e) {}
          listening = false;
          asrBtn.textContent = "🗣️ 开始识别 (en-GB)";
          asrBtn.classList.remove("primary");
        }
      });
      registerCleanup(function () {
        try { if (recog) recog.stop(); } catch (e) {}
      });
    }

    document.getElementById("qShowModel").addEventListener("click", function (e) {
      const wrap = document.getElementById("qModelWrap");
      const open = wrap.style.display === "none";
      wrap.style.display = open ? "flex" : "none";
      e.target.textContent = open ? "隐藏满分示范" : "显示满分口述示范与避坑";
    });

    VIEW.querySelectorAll("[data-qself]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const rating = btn.getAttribute("data-qself");
        const pct = updateHitUi();
        const saved = STORE.recordQuestion(q.id, pct, rating, touchedKw);
        syncWrongUi(saved.wrong);
        showToast("已保存（得分 " + saved.lastScore + "%" + (saved.wrong ? "，已入错题本" : "") + "）");
      });
    });
  }

  // ==========================================================
  // VIEW 5: MOCK EXAMINER & RUBRIC (#/mock)
  // ==========================================================
  let mockState = null;

  function buildRandomMockSet() {
    const items = [];
    const usedIds = {};
    ["general", "software", "research"].forEach(function (sec) {
      const pool = DATA.questions.filter(function (q) { return q.section === sec; });
      const procs = shuffle(pool.filter(function (q) { return q.type === "procedural"; }));
      const concs = shuffle(pool.filter(function (q) { return q.type === "conceptual"; }));
      const chosen = [];
      if (procs.length) chosen.push(procs[0]);
      if (concs.length) chosen.push(concs[0]);
      if (chosen.length < 2) {
        shuffle(pool).forEach(function (q) {
          if (chosen.length < 2 && chosen.indexOf(q) === -1) chosen.push(q);
        });
      }
      chosen.forEach(function (q) {
        usedIds[q.id] = true;
        items.push({ section: q.section, text: q.text, qid: q.id, isBonus: false });
      });
    });
    const rest = DATA.questions.filter(function (q) { return !usedIds[q.id]; });
    const bonusQ = rest[Math.floor(Math.random() * rest.length)];
    items.push({ section: bonusQ.section, text: bonusQ.text, qid: bonusQ.id, isBonus: true });
    return { id: "R", name: "随机组卷（6+1）", items: items };
  }

  function buildSheetMockSet(sheetId) {
    const sh = DATA.mockSheets.find(function (s) { return s.id === sheetId; });
    const items = sh.items.map(function (it) {
      return { section: it.section, text: it.text, qid: it.qid, isBonus: false };
    });
    if (sh.bonus) {
      const bq = sh.bonus.qid ? getQuestionById(sh.bonus.qid) : null;
      items.push({
        section: bq ? bq.section : "general",
        text: sh.bonus.text,
        qid: sh.bonus.qid,
        isBonus: true,
      });
    }
    return { id: sh.id, name: sh.name, items: items };
  }

  function startMockSession(sid, mode) {
    STORE.setPref("mockRole", mode);
    const set = sid === "RANDOM" ? buildRandomMockSet() : buildSheetMockSet(sid);
    mockState = {
      recordId: "m_" + Date.now(),
      phase: "run",
      sheetId: set.id,
      sheetName: set.name,
      mode: mode,
      items: set.items,
      curIdx: 0,
      totalLeft: 600,
      paused: false,
      qElapsedMap: {},
      kwHits: {},
      rubric: {},
      notes: "",
      saved: false,
    };
    set.items.forEach(function (_, i) {
      mockState.kwHits[i] = {};
      mockState.qElapsedMap[i] = 0;
    });
    if (location.hash !== "#/mock") {
      location.hash = "#/mock";
    } else {
      renderMock();
    }
  }

  function renderMock() {
    setActiveNav("mock");
    if (!mockState) return renderMockSetup();
    if (mockState.phase === "run") return renderMockRun();
    if (mockState.phase === "selfcheck") return renderMockSelfCheck();
    return renderMockRubric();
  }

  function formatRecordFeedback(h) {
    const b = bandById(suggestBandId(h.weightedPct));
    const lines = [
      "INFO3999 DIL Oral Mock Feedback — " + h.sheetName,
      "Mode: " + (h.mode === "teach" ? "Tutor / Examiner" : "Self-Test"),
      "Weighted Score: " + h.weightedPct.toFixed(1) + "% (" + b.label + ")",
      "",
    ];
    DATA.rubric.dimensions.forEach(function (d) {
      const sc = h.scores && h.scores[d.id] ? h.scores[d.id] : { accuracy: "good", clarity: "good" };
      const a = bandById(sc.accuracy);
      const c = bandById(sc.clarity);
      lines.push("- " + d.label + " (" + d.weightPct + "%): Accuracy=" + a.label + " (" + a.min + "-" + a.max + "%), Clarity=" + c.label + " (" + c.min + "-" + c.max + "%)");
    });
    if (h.missed && h.missed.length) {
      lines.push("", "Missed Keywords:", h.missed.join("; "));
    }
    if (h.notes && h.notes.trim()) {
      lines.push("", "Notes:", h.notes.trim());
    }
    return lines.join("\n");
  }

  function renderMockSetup() {
    const st = STORE.getState();
    const role = st.uiPrefs.mockRole || "self";
    const hist = st.mockHistory || [];

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>10 分钟全真模拟考官</span><span class="badge accent">6 主考 + 1 加试</span></div>';
    html += '  <div class="small muted">官方开场白：<em>"' + MD.escape(DATA.meta.openingScript) + '"</em></div>';
    html += '  <div class="row">';
    html += '    <label class="toggle-label"><input type="radio" name="mockRole" value="self"' + (role === "self" ? " checked" : "") + " /> 考生自测模式（考后自查再打分）</label>";
    html += '    <label class="toggle-label"><input type="radio" name="mockRole" value="teach"' + (role === "teach" ? " checked" : "") + " /> 考官带教模式（实时勾分+示范）</label>";
    html += "  </div>";
    html += '  <div class="grid-2">';
    DATA.mockSheets.forEach(function (sh) {
      html += '<button class="btn primary" data-sheet="' + sh.id + '">▶ ' + MD.escape(sh.name) + "</button>";
    });
    html += '    <button class="btn" data-sheet="RANDOM">🎲 随机组卷（每维 1 操作 + 1 概念）</button>';
    html += "  </div>";
    html += "</section>";

    if (hist.length) {
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>最近模考记录（点击展开详情）</span><span class="badge">' + hist.length + " 次</span></div>";
      html += '  <div class="stack">';
      hist.forEach(function (h) {
        const dt = new Date(h.ts).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
        const b = bandById(suggestBandId(h.weightedPct));
        html += '<details class="hist-item">';
        html += '  <summary class="small">';
        html += "    <span><strong>" + MD.escape(h.sheetName) + '</strong> <span class="muted">· ' + (h.mode === "teach" ? "带教" : "自测") + " · " + dt + "</span></span>";
        html += '    <span class="badge ' + (h.weightedPct >= 70 ? "ok" : h.weightedPct >= 50 ? "warn" : "bad") + '">' + h.weightedPct.toFixed(1) + "% (" + b.label + ")</span>";
        html += "  </summary>";
        html += '  <div class="hist-body small">';
        DATA.rubric.dimensions.forEach(function (d) {
          const sc = h.scores && h.scores[d.id] ? h.scores[d.id] : { accuracy: "good", clarity: "good" };
          html += "<div><strong>" + d.label + " (" + d.weightPct + "%)</strong>：准确度 " + bandById(sc.accuracy).label + " · 清晰度 " + bandById(sc.clarity).label + "</div>";
        });
        if (h.missed && h.missed.length) {
          html += '<div class="muted"><strong>漏词：</strong>' + h.missed.map(MD.inline).join(" · ") + "</div>";
        }
        if (h.notes && h.notes.trim()) {
          html += '<div class="pitfall-box">' + MD.escape(h.notes) + "</div>";
        }
        html += '    <div class="row">';
        html += '      <button type="button" class="btn sm" data-hcopy="' + MD.escape(h.id) + '">复制反馈</button>';
        html += '      <button type="button" class="btn sm bad" data-hdel="' + MD.escape(h.id) + '">删除记录</button>';
        html += "    </div>";
        html += "  </div>";
        html += "</details>";
      });
      html += "  </div>";
      html += "</section>";
    }

    VIEW.innerHTML = html;

    VIEW.querySelectorAll('input[name="mockRole"]').forEach(function (r) {
      r.addEventListener("change", function () {
        if (r.checked) STORE.setPref("mockRole", r.value);
      });
    });

    VIEW.querySelectorAll("[data-sheet]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const sid = btn.getAttribute("data-sheet");
        const roleEl = document.querySelector('input[name="mockRole"]:checked');
        startMockSession(sid, roleEl ? roleEl.value : "self");
      });
    });

    VIEW.querySelectorAll("[data-hcopy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-hcopy");
        const rec = (STORE.getState().mockHistory || []).find(function (x) { return x && x.id === id; });
        if (rec) copyText(formatRecordFeedback(rec));
      });
    });

    VIEW.querySelectorAll("[data-hdel]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-hdel");
        if (confirm("确定删除这条模考记录吗？")) {
          STORE.deleteMockRecord(id);
          renderMockSetup();
        }
      });
    });
  }

  function renderMockRun() {
    const ms = mockState;
    const item = ms.items[ms.curIdx];
    const q = item.qid ? getQuestionById(item.qid) : null;
    const hits = ms.kwHits[ms.curIdx] || {};
    const qElapsed = ms.qElapsedMap[ms.curIdx] || 0;
    const hasMedia = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

    let html = '<section class="card stack">';
    html += '  <div class="mock-timer-bar">';
    html += '    <div class="row"><span class="small muted">总倒计时</span> <span class="countdown-ring' + (ms.totalLeft <= 60 ? " urgent" : ms.totalLeft <= 120 ? " warn" : "") + '" id="mTotal">' + fmtTime(ms.totalLeft) + '</span><button class="btn sm" id="mPause">' + (ms.paused ? "▶ 继续" : "⏸ 暂停") + "</button></div>";
    html += '    <div class="row"><span class="small muted">本题</span> <span class="countdown-ring' + (qElapsed >= 90 ? " urgent" : qElapsed >= 75 ? " warn" : "") + '" id="mQ">' + fmtTime(qElapsed) + ' / 01:30</span><button class="btn sm" id="mAbort">退出</button></div>';
    html += "  </div>";
    html += '  <div class="row-between">';
    html += '    <div class="row"><span class="badge ' + item.section + '">' + SEC_SHORT[item.section] + '</span><span class="badge accent">' + (item.isBonus ? "If time remains 加试题" : "主考题 " + (ms.curIdx + 1) + "/6") + '</span><span class="badge">' + (ms.mode === "teach" ? "考官带教" : "考生自测") + "</span></div>";
    html += '    <span class="small muted">' + MD.escape(ms.sheetName) + "</span>";
    html += "  </div>";
    if (ms.curIdx === 0) {
      html += '  <div class="pitfall-box small"><div class="row-between"><strong>开场白：</strong>' + ttsButtonHtml("mTtsOpen", "🔊 听开场白") + "</div>" + MD.escape(DATA.meta.openingScript) + "</div>";
    }
    html += '  <div class="row-between" style="align-items:flex-start;">';
    html += '    <h2 style="margin:6px 0;font-size:17px;line-height:1.45;flex:1;">' + MD.inline(item.text) + "</h2>";
    html += ttsButtonHtml("mTtsQ", "🔊 读题");
    html += "  </div>";

    if (ms.mode === "self" && hasMedia) {
      html += '  <div class="row"><button class="btn sm" id="mRecBtn">🎙️ 录制本题回答（可选）</button></div>';
      html += '  <div id="mAudioWrap" style="display:none;"><audio id="mAudio" controls style="width:100%;height:34px;"></audio></div>';
    }

    if (ms.mode === "teach" && q) {
      html += '  <div class="small muted"><strong>考官勾分关键词（勾选考生说到的）：</strong></div>';
      html += '  <div class="kw-list">';
      q.keywords.forEach(function (kw, i) {
        const ck = Boolean(hits[i]);
        html += '<label class="kw-chip' + (ck ? " hit" : "") + '" data-mkwi="' + i + '"><input type="checkbox" data-mkwcb="' + i + '"' + (ck ? " checked" : "") + " /><span>" + MD.inline(kw) + "</span></label>";
      });
      html += "  </div>";
      html += '  <details><summary>展开满分口述示范与避坑</summary><div class="model-box" style="margin-top:6px;">' + MD.inline(q.modelAnswer) + "</div>" + (q.pitfall ? '<div class="pitfall-box" style="margin-top:6px;"><strong>避坑：</strong>' + MD.inline(q.pitfall) + "</div>" : "") + "</details>";
    } else if (ms.mode === "self") {
      html += '  <div class="small muted">自测模式已隐藏关键词与示范。作答完点“结束”后会进入<strong>考后关键词自查页</strong>，再生成真实 Rubric 分数。</div>';
    }

    html += '  <div class="row" style="margin-top:8px;">';
    html += '    <button class="btn sm" id="mPrev"' + (ms.curIdx === 0 ? " disabled" : "") + ">← 上一题</button>";
    if (ms.curIdx < ms.items.length - 1) {
      html += '    <button class="btn primary" id="mNext" style="flex:1">下一题 →</button>';
    }
    html += '    <button class="btn ok" id="mFinish" style="flex:1">' + (ms.mode === "self" ? "结束并考后自查" : "结束并 Rubric 打分") + "</button>";
    html += "  </div>";
    html += "</section>";

    VIEW.innerHTML = html;

    const iv = setInterval(function () {
      if (ms.paused) return;
      ms.totalLeft -= 1;
      ms.qElapsedMap[ms.curIdx] = (ms.qElapsedMap[ms.curIdx] || 0) + 1;
      const qe = ms.qElapsedMap[ms.curIdx];
      const mt = document.getElementById("mTotal");
      const mq = document.getElementById("mQ");
      if (mt) {
        mt.textContent = fmtTime(ms.totalLeft);
        mt.classList.toggle("urgent", ms.totalLeft <= 60);
        mt.classList.toggle("warn", ms.totalLeft > 60 && ms.totalLeft <= 120);
      }
      if (mq) {
        mq.textContent = fmtTime(qe) + " / 01:30";
        mq.classList.toggle("urgent", qe >= 90);
        mq.classList.toggle("warn", qe >= 75 && qe < 90);
      }
    }, 1000);
    registerCleanup(function () { clearInterval(iv); });

    const ttsOpen = document.getElementById("mTtsOpen");
    if (ttsOpen) ttsOpen.addEventListener("click", function () { speakEn(DATA.meta.openingScript); });
    const ttsQ = document.getElementById("mTtsQ");
    if (ttsQ) ttsQ.addEventListener("click", function () { speakEn(item.text); });

    document.getElementById("mPause").addEventListener("click", function (e) {
      ms.paused = !ms.paused;
      e.target.textContent = ms.paused ? "▶ 继续" : "⏸ 暂停";
    });

    // Optional self-mode recording
    const recBtn = document.getElementById("mRecBtn");
    if (recBtn) {
      let recording = false;
      let mr = null;
      let chunks = [];
      let aUrl = null;
      recBtn.addEventListener("click", function () {
        if (!recording) {
          navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
            chunks = [];
            mr = new MediaRecorder(stream);
            mr.ondataavailable = function (ev) { if (ev.data.size > 0) chunks.push(ev.data); };
            mr.onstop = function () {
              stream.getTracks().forEach(function (t) { t.stop(); });
              const blob = new Blob(chunks, { type: "audio/webm" });
              if (aUrl) URL.revokeObjectURL(aUrl);
              aUrl = URL.createObjectURL(blob);
              const w = document.getElementById("mAudioWrap");
              const a = document.getElementById("mAudio");
              if (w && a) { a.src = aUrl; w.style.display = "block"; }
            };
            mr.start();
            recording = true;
            recBtn.textContent = "⏹️ 停止录音";
            recBtn.classList.add("bad");
          }).catch(function () { showToast("无法访问麦克风"); });
        } else {
          if (mr && mr.state !== "inactive") mr.stop();
          recording = false;
          recBtn.textContent = "🎙️ 重录本题";
          recBtn.classList.remove("bad");
        }
      });
      registerCleanup(function () {
        try { if (mr && mr.state !== "inactive") mr.stop(); } catch (e) {}
        if (aUrl) URL.revokeObjectURL(aUrl);
      });
    }

    VIEW.querySelectorAll("[data-mkwcb]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const i = Number(cb.getAttribute("data-mkwcb"));
        ms.kwHits[ms.curIdx][i] = cb.checked;
        const chip = VIEW.querySelector('[data-mkwi="' + i + '"]');
        if (chip) chip.classList.toggle("hit", cb.checked);
      });
    });

    document.getElementById("mPrev").addEventListener("click", function () {
      if (ms.curIdx > 0) { ms.curIdx--; renderMockRun(); }
    });
    const nxt = document.getElementById("mNext");
    if (nxt) nxt.addEventListener("click", function () { ms.curIdx++; renderMockRun(); });
    document.getElementById("mFinish").addEventListener("click", function () {
      if (ms.mode === "self") {
        ms.phase = "selfcheck";
      } else {
        initRubricSuggestions();
        ms.phase = "rubric";
      }
      renderMock();
    });
    document.getElementById("mAbort").addEventListener("click", function () {
      mockState = null;
      renderMock();
    });
  }

  function renderMockSelfCheck() {
    const ms = mockState;
    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>考后关键词自查（自测闭环）</span><span class="badge accent">' + MD.escape(ms.sheetName) + "</span></div>";
    html += '  <div class="small muted">对照刚才的口述，勾选你<strong>确实说出来</strong>的关键词，系统会据此计算真实准确度建议档位。</div>';
    html += "</section>";

    ms.items.forEach(function (it, idx) {
      const q = it.qid ? getQuestionById(it.qid) : null;
      if (!q) return;
      const hits = ms.kwHits[idx] || {};
      html += '<section class="card stack">';
      html += '  <div class="row"><span class="badge ' + q.section + '">' + (it.isBonus ? "加试" : "#" + (idx + 1)) + " · Q" + q.num + "</span></div>";
      html += '  <div class="small"><strong>' + MD.inline(it.text) + "</strong></div>";
      html += '  <div class="kw-list">';
      q.keywords.forEach(function (kw, kIdx) {
        const ck = Boolean(hits[kIdx]);
        html += '<label class="kw-chip' + (ck ? " hit" : "") + '" data-sc="' + idx + "_" + kIdx + '"><input type="checkbox" data-scb="' + idx + "_" + kIdx + '"' + (ck ? " checked" : "") + " /><span>" + MD.inline(kw) + "</span></label>";
      });
      html += "  </div>";
      html += '  <details class="small"><summary>参考满分示范</summary><div class="model-box" style="margin-top:4px;">' + MD.inline(q.modelAnswer) + "</div></details>";
      html += "</section>";
    });

    html += '<div class="row">';
    html += '  <button class="btn sm" id="scBack">← 返回题目</button>';
    html += '  <button class="btn primary" id="scDone" style="flex:1">根据自查生成 Rubric 打分 →</button>';
    html += "</div>";

    VIEW.innerHTML = html;

    VIEW.querySelectorAll("[data-scb]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const parts = cb.getAttribute("data-scb").split("_");
        const i = Number(parts[0]);
        const k = Number(parts[1]);
        ms.kwHits[i][k] = cb.checked;
        const chip = VIEW.querySelector('[data-sc="' + i + "_" + k + '"]');
        if (chip) chip.classList.toggle("hit", cb.checked);
      });
    });

    document.getElementById("scBack").addEventListener("click", function () {
      ms.phase = "run";
      renderMock();
    });
    document.getElementById("scDone").addEventListener("click", function () {
      ms.rubric = {};
      initRubricSuggestions();
      ms.phase = "rubric";
      renderMock();
    });
  }

  function computeMissedByDim() {
    const ms = mockState;
    const stats = {};
    ["general", "software", "research"].forEach(function (s) {
      stats[s] = { hit: 0, total: 0, missed: [] };
    });
    const lowQids = [];
    ms.items.forEach(function (it, idx) {
      const q = it.qid ? getQuestionById(it.qid) : null;
      if (!q) return;
      const hits = ms.kwHits[idx] || {};
      const st = stats[q.section];
      let qHit = 0;
      q.keywords.forEach(function (kw, kIdx) {
        st.total += 1;
        if (hits[kIdx]) {
          st.hit += 1;
          qHit += 1;
        } else {
          st.missed.push("Q" + q.num + ": " + kw);
        }
      });
      if (q.keywords.length && Math.round((qHit / q.keywords.length) * 100) < 60) {
        lowQids.push(q.id);
      }
    });
    return { byDim: stats, lowQids: lowQids };
  }

  function initRubricSuggestions() {
    const ms = mockState;
    const res = computeMissedByDim();
    DATA.rubric.dimensions.forEach(function (d) {
      const st = res.byDim[d.id];
      const pct = st.total > 0 ? Math.round((st.hit / st.total) * 100) : 0;
      const sug = st.total > 0 ? suggestBandId(pct) : "threshold_pass";
      if (!ms.rubric[d.id]) {
        ms.rubric[d.id] = { accuracy: sug, clarity: "good" };
      }
    });
  }

  function calcWeightedScore(rubricObj) {
    let total = 0;
    DATA.rubric.dimensions.forEach(function (d) {
      const r = rubricObj[d.id] || { accuracy: "good", clarity: "good" };
      const aMid = bandById(r.accuracy).mid;
      const cMid = bandById(r.clarity).mid;
      total += ((aMid + cMid) / 2) * d.weight;
    });
    return total;
  }

  function renderMockRubric() {
    const ms = mockState;
    const res = computeMissedByDim();
    const stats = res.byDim;
    const lowQids = res.lowQids;
    const weighted = calcWeightedScore(ms.rubric);
    const overallBand = bandById(suggestBandId(weighted));
    const allMissed = [].concat(stats.general.missed, stats.software.missed, stats.research.missed);

    let html = '<section class="card stack">';
    html += '  <div class="score-banner">';
    html += '    <div><div class="small muted">' + MD.escape(ms.sheetName) + ' · 官方 Rubric 加权总分</div><div style="font-size:26px;font-weight:800;">' + weighted.toFixed(1) + '% <span class="badge accent">' + overallBand.label + " (" + overallBand.labelZh + ")</span></div></div>";
    html += '    <div class="row no-print">';
    html += '      <button class="btn sm primary" id="mSave">' + (ms.saved ? "已保存 ✓（可更新）" : "保存到历史") + "</button>";
    html += '      <button class="btn sm" id="mCopy">复制反馈</button>';
    html += '      <button class="btn sm" id="mPrint">打印</button>';
    html += '      <button class="btn sm" id="mNew">新模拟</button>';
    html += "    </div>";
    html += "  </div>";
    html += '  <div class="small muted">计分公式：每维度取「准确度」与「清晰度」所选档位中点的平均值，再按 20% / 40% / 40% 加权。目标：三项均达到 <strong>Excellent (70–84%)</strong> 以上。</div>';
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>官方 7 档 Rubric 打分表（Handbook p. 21）</span></div>';
    DATA.rubric.dimensions.forEach(function (d) {
      const st = stats[d.id];
      const hitPct = st.total > 0 ? Math.round((st.hit / st.total) * 100) : null;
      d.criteria.forEach(function (crit) {
        const curBand = ms.rubric[d.id][crit.id];
        const desc = (crit.descriptors && crit.descriptors[curBand]) || "";
        html += '<div class="rubric-row">';
        html += '  <div class="row-between">';
        html += '    <span><span class="badge ' + d.id + '">' + d.label + " (" + d.weightPct + "%)</span> <strong>" + crit.labelZh + "</strong></span>";
        if (crit.id === "accuracy" && hitPct !== null) {
          html += '    <span class="small muted">关键词 ' + st.hit + "/" + st.total + " (" + hitPct + "%)</span>";
        }
        html += "  </div>";
        html += '  <div class="rubric-bands">';
        DATA.rubric.bands.forEach(function (b) {
          html += '<button type="button" class="band-btn' + (curBand === b.id ? " selected" : "") + '" data-dim="' + d.id + '" data-crit="' + crit.id + '" data-band="' + b.id + '">' + b.label + "<br>" + b.min + "–" + b.max + "%</button>";
        });
        html += "  </div>";
        if (desc) {
          html += '  <div class="rubric-desc"><strong>' + bandById(curBand).label + ":</strong> " + MD.escape(desc) + "</div>";
        }
        if (crit.descriptors) {
          html += '  <details class="small no-print"><summary>查看该项全部 7 档官方英文细则</summary>';
          html += '    <div class="stack" style="gap:4px;margin-top:4px;">';
          DATA.rubric.bands.forEach(function (b) {
            html += "<div><strong>" + b.label + " (" + b.min + "–" + b.max + "%):</strong> " + MD.escape(crit.descriptors[b.id] || "") + "</div>";
          });
          html += "    </div>";
          html += "  </details>";
        }
        html += "</div>";
      });
    });
    html += "</section>";

    if (allMissed.length) {
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>漏掉的关键词汇总</span><span class="badge warn">' + allMissed.length + " 个</span></div>";
      html += '  <div class="small muted" style="line-height:1.7;">' + allMissed.map(function (m) { return MD.inline(m); }).join(" · ") + "</div>";
      if (lowQids.length) {
        html += '  <button type="button" class="btn sm warn no-print" id="mAddWrong">📕 把命中率 &lt;60% 的 ' + lowQids.length + " 道题批量加入错题本</button>";
      }
      html += "</section>";
    }

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>Live Feedback / 考官备注</span></div>';
    html += '  <textarea id="mNotes" placeholder="记录流利度、发音问题、漏说的英文菜单名或下一步改进重点…">' + MD.escape(ms.notes) + "</textarea>";
    html += "</section>";

    html += '<section class="card stack no-print">';
    html += '  <div class="card-title"><span>本套考题快速回看</span></div>';
    ms.items.forEach(function (it, i) {
      html += '<div class="row-between small" style="padding:5px 0;border-bottom:1px solid var(--border);">';
      html += "  <span><strong>" + (it.isBonus ? "加试" : "#" + (i + 1)) + "</strong> " + MD.inline(it.text) + "</span>";
      if (it.qid) html += '<a class="btn sm" href="#/q/' + it.qid + '">复盘</a>';
      html += "</div>";
    });
    html += "</section>";

    VIEW.innerHTML = html;

    VIEW.querySelectorAll(".band-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const dim = btn.getAttribute("data-dim");
        const crit = btn.getAttribute("data-crit");
        const band = btn.getAttribute("data-band");
        ms.rubric[dim][crit] = band;
        ms.saved = false;
        renderMockRubric();
      });
    });

    document.getElementById("mNotes").addEventListener("input", function (e) {
      ms.notes = e.target.value;
      ms.saved = false;
    });

    const awBtn = document.getElementById("mAddWrong");
    if (awBtn) awBtn.addEventListener("click", function () {
      const added = STORE.markWrongBatch(lowQids);
      awBtn.disabled = true;
      awBtn.textContent = "已处理（新加入 " + added + " 题到错题本）";
      showToast("已加入错题本（新增 " + added + " 题）");
    });

    function currentRecord() {
      return {
        id: ms.recordId,
        sheetId: ms.sheetId,
        sheetName: ms.sheetName,
        mode: ms.mode,
        ts: Date.now(),
        scores: JSON.parse(JSON.stringify(ms.rubric)),
        weightedPct: Number(weighted.toFixed(1)),
        notes: ms.notes,
        missed: allMissed,
      };
    }

    document.getElementById("mSave").addEventListener("click", function () {
      STORE.addMockRecord(currentRecord());
      ms.saved = true;
      const sb = document.getElementById("mSave");
      if (sb) sb.textContent = "已保存 ✓（可更新）";
      showToast("已保存到模考历史（不会重复）");
    });

    document.getElementById("mCopy").addEventListener("click", function () {
      copyText(formatRecordFeedback(currentRecord()));
    });
    document.getElementById("mPrint").addEventListener("click", function () {
      window.print();
    });
    document.getElementById("mNew").addEventListener("click", function () {
      mockState = null;
      renderMock();
    });
  }

  // ==========================================================
  // VIEW 6: TEMPLATES & RESCUE PHRASES (#/templates)
  // ==========================================================
  function renderTemplates() {
    setActiveNav("templates");
    const t = DATA.templates;
    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>' + MD.inline(t.A.name) + '</span><div class="row">' + ttsButtonHtml("tTtsA", "🔊") + '<button class="btn sm" data-cp="A">复制</button></div></div>';
    html += '  <div class="model-box">' + MD.inline(t.A.text) + "</div>";
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>' + MD.inline(t.B.name) + '</span><div class="row">' + ttsButtonHtml("tTtsB", "🔊") + '<button class="btn sm" data-cp="B">复制</button></div></div>';
    html += '  <div class="model-box">' + MD.inline(t.B.text) + "</div>";
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>4 句防卡壳救场句（绝对不要冷场！）</span></div>';
    html += '  <div class="stack">';
    t.rescue.forEach(function (r, idx) {
      html += '<div class="row-between" style="padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);">';
      html += '  <div style="flex:1;"><strong>"' + MD.escape(r.en) + '"</strong><div class="small muted">' + MD.escape(r.zh) + "</div></div>";
      html += '  <div class="row">' + (HAS_TTS ? '<button class="tts-btn" data-rtts="' + idx + '">🔊</button>' : "") + '<button class="btn sm" data-cpr="' + idx + '">复制</button></div>';
      html += "</div>";
    });
    html += "  </div>";
    html += "</section>";

    VIEW.innerHTML = html;

    const ta = document.getElementById("tTtsA");
    if (ta) ta.addEventListener("click", function () { speakEn(t.A.text); });
    const tb = document.getElementById("tTtsB");
    if (tb) tb.addEventListener("click", function () { speakEn(t.B.text); });
    VIEW.querySelectorAll("[data-cp]").forEach(function (btn) {
      btn.addEventListener("click", function () { copyText(t[btn.getAttribute("data-cp")].text); });
    });
    VIEW.querySelectorAll("[data-cpr]").forEach(function (btn) {
      btn.addEventListener("click", function () { copyText(t.rescue[Number(btn.getAttribute("data-cpr"))].en); });
    });
    VIEW.querySelectorAll("[data-rtts]").forEach(function (btn) {
      btn.addEventListener("click", function () { speakEn(t.rescue[Number(btn.getAttribute("data-rtts"))].en); });
    });
  }

  // ==========================================================
  // VIEW 7: TEACHING PLAYBOOK (#/teach)
  // ==========================================================
  function renderTeach() {
    setActiveNav("teach");
    let html = '<section class="card stack">';
    html += '  <div class="row-between"><strong>Phase 2：出师后带教同学剧本</strong><a class="btn sm primary" href="#/mock">模拟考官</a></div>';
    html += '  <div class="md-content">' + MD.render(DATA.teachingMd) + "</div>";
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>一键启动考官带教模式（Mock Exam Prompt Sheets）</span></div>';
    html += '  <div class="grid-3">';
    DATA.mockSheets.forEach(function (sh) {
      html += '<button class="btn primary" data-teachsheet="' + sh.id + '">🎓 ' + MD.escape(sh.name) + "</button>";
    });
    html += "  </div>";
    html += "</section>";

    VIEW.innerHTML = html;

    VIEW.querySelectorAll("[data-teachsheet]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        startMockSession(btn.getAttribute("data-teachsheet"), "teach");
      });
    });
  }

  // ==========================================================
  // VIEW 8: SETTINGS & SYNC (#/settings)
  // ==========================================================
  function renderSettings() {
    setActiveNav("");
    const st = STORE.getState();
    const isSidecar = Boolean(window.DIL_SIDECAR);
    const ttsRate = st.uiPrefs.ttsRate || 1;

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>外观与朗读设置</span></div>';
    html += '  <div class="row-between"><span>主题外观</span>';
    html += '    <select id="setTheme">';
    html += '      <option value="auto"' + (st.theme === "auto" ? " selected" : "") + ">跟随系统</option>";
    html += '      <option value="light"' + (st.theme === "light" ? " selected" : "") + ">浅色模式</option>";
    html += '      <option value="dark"' + (st.theme === "dark" ? " selected" : "") + ">深色模式</option>";
    html += "    </select>";
    html += "  </div>";
    if (HAS_TTS) {
      html += '  <div class="row-between"><span>英式朗读语速（TTS）</span>';
      html += '    <select id="setTtsRate">';
      html += '      <option value="1"' + (ttsRate === 1 ? " selected" : "") + ">正常 1.0x</option>";
      html += '      <option value="0.85"' + (ttsRate === 0.85 ? " selected" : "") + ">慢速跟读 0.85x</option>";
      html += "    </select>";
      html += "  </div>";
    }
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>📱 手机 ↔ 电脑一键同步码</span></div>';
    html += '  <div class="small muted">';
    if (isSidecar) {
      const modeName = window.DIL_SIDECAR.mode === "lan" ? "局域网手机实时同步" : "Antigravity 侧边栏插件";
      html += "当前运行在 <strong>" + modeName + "</strong> 模式：进度已自动保存到共享 <code>user_data/state.json</code>（与电脑插件/手机局域网端实时互通）。";
    } else {
      html += "当前运行在 <strong>离线网页 / 单文件手机版</strong> 模式：进度保存在浏览器 <code>localStorage</code>。点击下方按钮生成 <code>DIL1:...</code> 短同步码，通过微信文件传输助手粘贴到另一台设备即可秒同步！";
    }
    html += "  </div>";
    html += '  <div class="row">';
    html += '    <button class="btn primary" id="setGenCode">生成并复制同步码</button>';
    if (isSidecar) {
      html += '    <button class="btn" id="setPullNow">🔄 立即拉取服务端进度</button>';
    }
    html += "  </div>";
    html += '  <textarea id="setJsonBox" placeholder="粘贴 DIL1:... 短同步码或完整 JSON 到这里…"></textarea>';
    html += '  <button class="btn ok" id="setImportText">应用同步码 / JSON 恢复进度</button>';
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>JSON 文件备份</span></div>';
    html += '  <div class="row">';
    html += '    <button class="btn" id="setExportFile">导出 JSON 文件</button>';
    html += '    <button class="btn" id="setExportCopy">复制完整 JSON</button>';
    html += '    <label class="btn" style="cursor:pointer;">导入 JSON 文件<input type="file" id="setImportFile" accept=".json,application/json" style="display:none;" /></label>';
    html += "  </div>";
    html += "</section>";

    html += '<section class="card stack">';
    html += '  <div class="card-title"><span>课程信息与说明书</span></div>';
    html += '  <div class="small muted">' + MD.escape(DATA.meta.course) + " · " + MD.escape(DATA.meta.institution) + " · " + MD.escape(DATA.meta.year) + "<br>Module Leader: " + MD.escape(DATA.meta.moduleLeader) + "<br>CDUT 官方引用指南：" + MD.escape(DATA.meta.citationGuideUrl) + "</div>";
    html += '  <button type="button" class="btn primary" id="setOpenManual">📖 查看软件使用说明书</button>';
    html += '  <button class="btn bad" id="setReset">重置全部学习进度</button>';
    html += "</section>";

    VIEW.innerHTML = html;

    document.getElementById("setTheme").addEventListener("change", function (e) {
      STORE.setTheme(e.target.value);
      applyTheme(e.target.value);
      showToast("已切换主题");
    });

    const tr = document.getElementById("setTtsRate");
    if (tr) tr.addEventListener("change", function (e) {
      STORE.setPref("ttsRate", Number(e.target.value));
      showToast("已更新朗读语速");
    });

    document.getElementById("setExportFile").addEventListener("click", function () {
      const json = STORE.exportJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "dil_oral_progress_" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("已导出 JSON 文件");
    });

    document.getElementById("setExportCopy").addEventListener("click", function () {
      const json = STORE.exportJson();
      document.getElementById("setJsonBox").value = json;
      copyText(json);
    });

    document.getElementById("setImportFile").addEventListener("change", function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          STORE.importJson(String(reader.result));
          applyTheme(STORE.getState().theme);
          showToast("进度导入成功");
          renderSettings();
        } catch (err) {
          showToast("导入失败：" + err.message);
        }
      };
      reader.readAsText(file, "utf-8");
    });

    document.getElementById("setGenCode").addEventListener("click", function () {
      const code = STORE.exportSyncCode();
      document.getElementById("setJsonBox").value = code;
      copyText(code);
      showToast("已生成并复制同步码（" + code.length + " 字符）");
    });

    const pullBtn = document.getElementById("setPullNow");
    if (pullBtn) pullBtn.addEventListener("click", function () {
      STORE.syncFromServer().then(function (changed) {
        if (changed) {
          applyTheme(STORE.getState().theme);
          showToast("已拉取最新服务端进度");
          renderSettings();
        } else {
          showToast("当前已是最新进度");
        }
      });
    });

    document.getElementById("setImportText").addEventListener("click", function () {
      const txt = document.getElementById("setJsonBox").value.trim();
      if (!txt) { showToast("请先粘贴同步码或 JSON 内容"); return; }
      try {
        STORE.importSyncCode(txt);
        applyTheme(STORE.getState().theme);
        showToast("进度恢复成功！");
        renderSettings();
      } catch (err) {
        showToast("导入失败：" + err.message);
      }
    });

    const omBtn = document.getElementById("setOpenManual");
    if (omBtn) omBtn.addEventListener("click", function () {
      docsTab = "raw";
      docsRawId = "d0";
      docsQuery = "";
      location.hash = "#/docs";
    });

    document.getElementById("setReset").addEventListener("click", function () {
      if (confirm("确定清空所有微关卡、闪卡 SRS、错题本与模考历史吗？此操作不可撤销。")) {
        STORE.resetAll();
        applyTheme("auto");
        showToast("已重置全部进度");
        location.hash = "#/";
      }
    });
  }

  // ==========================================================
  // SHARED RENDERERS: CHEAT CARDS & SOLUTION CARDS
  // ==========================================================
  function renderCheatCardHtml(c, maskEn) {
    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>Card ' + c.num + "：" + MD.escape(c.title) + '</span><span class="badge ' + c.section + '">' + c.rows.length + " 条</span></div>";
    if (c.subtitle) {
      html += '  <div class="small muted">' + MD.inline(c.subtitle) + "</div>";
    }
    html += '  <div class="table-wrap' + (maskEn ? " mask-en" : "") + '">';
    html += '    <table class="cheat-table"><thead><tr><th>中文操作 / 概念</th><th>考场必说英文</th><th>追问 / 提醒</th></tr></thead><tbody>';
    c.rows.forEach(function (r) {
      html += '<tr class="mask-row">';
      html += "  <td>" + MD.inline(r.zh) + "</td>";
      html += '  <td class="en-cell"><span class="en-inner">' + MD.inline(r.en) + "</span>" + (HAS_TTS ? ' <button type="button" class="tts-btn" data-stts="' + MD.escape(r.en) + '" title="朗读英文">🔊</button>' : "") + "</td>";
      html += '  <td class="small muted">' + MD.inline(r.note || "") + "</td>";
      html += "</tr>";
    });
    html += "    </tbody></table>";
    html += "  </div>";
    html += "</section>";
    return html;
  }

  function bindCheatInteractions(container) {
    container.querySelectorAll(".mask-row").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target && e.target.closest && e.target.closest("button")) return;
        const cell = tr.querySelector(".en-cell");
        if (cell) cell.classList.toggle("peek");
      });
    });
    container.querySelectorAll("[data-stts]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        speakEn(btn.getAttribute("data-stts"));
      });
    });
  }

  function renderSolutionCardHtml(q, showAnswer, prefix) {
    const rec = STORE.getState().questions[q.id] || {};
    let html = '<article class="sol-card">';
    html += '  <div class="row-between">';
    html += '    <div class="row">';
    html += '      <span class="badge ' + q.section + '">Q' + q.num + " · " + SEC_SHORT[q.section] + "</span>";
    html += '      <span class="badge">' + (q.type === "procedural" ? "操作题" : "概念题") + "</span>";
    if (q.topic) html += '<span class="badge">' + MD.escape(q.topic) + "</span>";
    if (q.projected) html += '<span class="badge warn">🎯 投影真题</span>';
    if (rec.wrong) html += '<span class="badge bad">错题</span>';
    else if (rec.bestScore >= 70 || rec.lastRating === "solid") html += '<span class="badge ok">已稳固</span>';
    html += "    </div>";
    html += '    <a class="btn sm" href="#/q/' + q.id + '">精练 →</a>';
    html += "  </div>";
    html += '  <div class="row-between" style="align-items:flex-start;">';
    html += '    <div style="font-weight:700;font-size:14.5px;flex:1;">Q' + q.num + ". " + MD.escape(q.text) + "</div>";
    if (HAS_TTS) html += '<button type="button" class="tts-btn" data-stts="' + MD.escape(q.text) + '">🔊 题</button>';
    html += "  </div>";
    if (showAnswer) {
      html += '  <div class="kw-list">' + q.keywords.map(function (k) { return '<span class="kw-chip hit">' + MD.inline(k) + "</span>"; }).join("") + "</div>";
      html += '  <div class="model-box"><div class="row-between" style="margin-bottom:3px;"><strong class="small">满分口述示范</strong>' + (HAS_TTS ? '<button type="button" class="tts-btn" data-stts="' + MD.escape(q.modelAnswer) + '">🔊 朗读</button>' : "") + "</div>" + MD.inline(q.modelAnswer) + "</div>";
      if (q.pitfall) {
        html += '  <div class="pitfall-box"><strong>⚠️ 避坑：</strong>' + MD.inline(q.pitfall) + "</div>";
      }
      if (q.officialNote) {
        html += '  <div class="official-note"><strong>📌 官方细则核对：</strong>' + MD.inline(q.officialNote) + "</div>";
      }
      if (q.extraMd) {
        html += '  <div class="md-content">' + MD.render(q.extraMd) + "</div>";
      }
    } else {
      html += '  <details class="small"><summary>展开关键词与满分题解</summary>';
      html += '    <div class="stack" style="margin-top:6px;">';
      html += '      <div class="kw-list">' + q.keywords.map(function (k) { return '<span class="kw-chip hit">' + MD.inline(k) + "</span>"; }).join("") + "</div>";
      html += '      <div class="model-box">' + MD.inline(q.modelAnswer) + "</div>";
      if (q.pitfall) html += '      <div class="pitfall-box"><strong>⚠️ 避坑：</strong>' + MD.inline(q.pitfall) + "</div>";
      if (q.officialNote) html += '      <div class="official-note"><strong>📌 官方细则：</strong>' + MD.inline(q.officialNote) + "</div>";
      html += "    </div>";
      html += "  </details>";
    }
    html += "</article>";
    return html;
  }

  function bindSolutionActions(container) {
    container.querySelectorAll("[data-stts]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        speakEn(btn.getAttribute("data-stts"));
      });
    });
  }

  // ==========================================================
  // VIEW 9: LEVEL DETAIL READER (#/level/:id)
  // ==========================================================
  let levelMaskEn = false;
  let levelShowSol = true;
  let levelChartMode = "line";

  function renderLevelDetail(lid) {
    setActiveNav("home");
    const lv = DATA.levels.find(function (x) { return x.id === lid; });
    if (!lv) {
      VIEW.innerHTML = '<div class="card empty-state">未找到该关卡。<br><br><a class="btn primary" href="#/">返回首页</a></div>';
      return;
    }
    const idx = DATA.levels.indexOf(lv);
    const prevLv = idx > 0 ? DATA.levels[idx - 1] : null;
    const nextLv = idx < DATA.levels.length - 1 ? DATA.levels[idx + 1] : null;
    const checked = Boolean(STORE.getState().levelsDone[lv.id]);
    const tgt = lv.target || {};

    let html = '<section class="card stack">';
    html += '  <div class="row-between">';
    html += '    <a class="btn sm" href="#/">← 首页</a>';
    html += '    <label class="toggle-label"><input type="checkbox" id="lvDoneCb"' + (checked ? " checked" : "") + "> <strong>标记关 " + lv.num + " 已完成</strong></label>";
    html += "  </div>";
    html += '  <div class="row"><span class="badge accent">关 ' + lv.num + " / 18</span><span class=\"badge\">" + lv.minutes + ' min</span><span class="small muted">' + MD.escape(lv.stage) + "</span></div>";
    html += '  <div style="font-size:15px;font-weight:700;">' + MD.inline(lv.text) + "</div>";
    html += '  <div class="row">';
    html += '    <button type="button" class="btn primary" id="lvPractice" style="flex:1">⚡ 进入本关互动练习</button>';
    if (tgt.cards) {
      html += '    <label class="toggle-label"><input type="checkbox" id="lvMask"' + (levelMaskEn ? " checked" : "") + "> 🙈 遮住英文列</label>";
    } else if (tgt.qids) {
      html += '    <label class="toggle-label"><input type="checkbox" id="lvShowSol"' + (levelShowSol ? " checked" : "") + "> 👀 展开全部题解</label>";
    }
    html += "  </div>";
    html += "</section>";

    if (tgt.cards && tgt.cards.length) {
      tgt.cards.forEach(function (cid) {
        const card = DATA.cards.find(function (c) { return c.id === cid; });
        if (card) html += renderCheatCardHtml(card, levelMaskEn);
      });
    } else if (lv.num === 6) {
      const t = DATA.templates;
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>' + MD.inline(t.A.name) + "</span>" + (HAS_TTS ? '<button class="tts-btn" data-stts="' + MD.escape(t.A.text) + '">🔊</button>' : "") + "</div>";
      html += '  <div class="model-box">' + MD.inline(t.A.text) + "</div>";
      html += "</section>";
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>' + MD.inline(t.B.name) + "</span>" + (HAS_TTS ? '<button class="tts-btn" data-stts="' + MD.escape(t.B.text) + '">🔊</button>' : "") + "</div>";
      html += '  <div class="model-box">' + MD.inline(t.B.text) + "</div>";
      html += "</section>";
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>4 句防卡壳救场句</span></div>';
      t.rescue.forEach(function (r) {
        html += '<div class="row-between small" style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);">';
        html += '  <div style="flex:1;"><strong>"' + MD.escape(r.en) + '"</strong><div class="muted">' + MD.escape(r.zh) + "</div></div>";
        if (HAS_TTS) html += '<button class="tts-btn" data-stts="' + MD.escape(r.en) + '">🔊</button>';
        html += "</div>";
      });
      html += "</section>";
    } else if (tgt.qids && tgt.qids.length) {
      tgt.qids.forEach(function (qid) {
        const q = getQuestionById(qid);
        if (!q) return;
        if (q.id === "q22" && DATA.task2Chart) {
          html += '<section class="card stack" id="lvChartHost">' + buildTask2ChartHtml(levelChartMode) + "</section>";
        }
        html += renderSolutionCardHtml(q, levelShowSol, "lv");
      });
    } else if (lv.num === 17) {
      const traps = [
        ["Edge 浏览器收藏夹", "Favorites（绝对不要说 Bookmarks）"],
        ["Word 自动目录", "Home → Styles → Heading 1，然后 References → Table of Contents → Update Table"],
        ["首页不同页眉页脚", "Header & Footer → Different First Page"],
        ["Excel 图表独立页", "Chart Design → Move Chart → New sheet"],
        ["Excel 单元格双居中", "Home → Alignment → Center + Middle Align"],
        ["PPT 粘贴 Excel 图表", "Paste Options → Use Destination Theme"],
        ["CDUT 图片引用格式", "不写 [Online image]，标题斜体，(Accessed: 5 December 2026). 句点在括号外"],
      ];
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>关 17 必背高频易错对照（达标线 ≥13/15）</span></div>';
      html += '  <div class="table-wrap"><table class="cheat-table"><thead><tr><th>中文场景</th><th>考场必说英文 / 避坑</th></tr></thead><tbody>';
      traps.forEach(function (tp) {
        html += "<tr><td><strong>" + MD.escape(tp[0]) + "</strong></td><td>" + MD.escape(tp[1]) + "</td></tr>";
      });
      html += "  </tbody></table></div>";
      html += '  <a class="btn primary block" href="#/blitz">⏱️ 立即开始 15 题 5 秒极速盲测</a>';
      html += "</section>";
    } else if (lv.num === 18) {
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>验收出师标准（Handbook p. 21）</span></div>';
      html += '  <div class="official-note">完成 2 轮 10 分钟全真模拟口试，三项维度均进入 <strong>Excellent (70–84%)</strong> 以上即具备完全带教资格，可进入 Phase 2！</div>';
      html += "</section>";
      DATA.mockSheets.forEach(function (sh) {
        html += '<section class="card stack">';
        html += '  <div class="row-between"><strong>' + MD.escape(sh.name) + '</strong><button class="btn sm primary" data-lvsheet="' + sh.id + '">启动此卷</button></div>';
        sh.items.forEach(function (it, i) {
          html += '<div class="row-between small" style="padding:5px 0;border-bottom:1px solid var(--border);">';
          html += "  <span><span class=\"badge " + it.section + "\">#" + (i + 1) + "</span> " + MD.inline(it.text) + "</span>";
          if (it.qid) html += '<a class="btn sm" href="#/q/' + it.qid + '">看题解</a>';
          html += "</div>";
        });
        if (sh.bonus) {
          html += '<div class="row-between small" style="padding:5px 0;">';
          html += '  <span><span class="badge warn">加试</span> ' + MD.inline(sh.bonus.text) + "</span>";
          if (sh.bonus.qid) html += '<a class="btn sm" href="#/q/' + sh.bonus.qid + '">看题解</a>';
          html += "</div>";
        }
        html += "</section>";
      });
    }

    html += '<section class="card">';
    html += '  <div class="row-between">';
    html += prevLv ? '<a class="btn sm" href="#/level/' + prevLv.id + '">← 关 ' + prevLv.num + "</a>" : "<span></span>";
    html += nextLv ? '<a class="btn sm primary" href="#/level/' + nextLv.id + '">关 ' + nextLv.num + " →</a>" : '<a class="btn sm ok" href="#/teach">进入 Phase 2 带教 →</a>';
    html += "  </div>";
    html += "</section>";

    VIEW.innerHTML = html;
    bindCheatInteractions(VIEW);
    bindSolutionActions(VIEW);

    const chHost = document.getElementById("lvChartHost");
    if (chHost) {
      const bindLvChart = function () {
        chHost.querySelectorAll("[data-cmode]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            levelChartMode = btn.getAttribute("data-cmode");
            chHost.innerHTML = buildTask2ChartHtml(levelChartMode);
            bindLvChart();
          });
        });
      };
      bindLvChart();
    }

    document.getElementById("lvDoneCb").addEventListener("change", function (e) {
      STORE.toggleLevel(lv.id, e.target.checked);
      showToast(e.target.checked ? "关 " + lv.num + " 已标记完成" : "已取消完成标记");
    });
    document.getElementById("lvPractice").addEventListener("click", function () { launchLevel(lv); });
    const mk = document.getElementById("lvMask");
    if (mk) mk.addEventListener("change", function (e) { levelMaskEn = e.target.checked; renderLevelDetail(lid); });
    const ss = document.getElementById("lvShowSol");
    if (ss) ss.addEventListener("change", function (e) { levelShowSol = e.target.checked; renderLevelDetail(lid); });
    VIEW.querySelectorAll("[data-lvsheet]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        startMockSession(btn.getAttribute("data-lvsheet"), "self");
      });
    });
  }

  // ==========================================================
  // VIEW 10: FULL MATERIALS LIBRARY (#/docs)
  // ==========================================================
  let docsTab = "ui"; // ui | qbank | vocab | handbook | raw
  let docsQuery = "";
  let docsUiSec = "all";
  let docsMaskEn = false;
  let docsQSec = "all";
  let docsQShow = true;
  let docsVWeek = "all";
  let docsRawId = "d0";

  function renderDocs() {
    setActiveNav("docs");
    const q = docsQuery.trim().toLowerCase();

    let html = '<section class="card stack">';
    html += '  <div class="card-title"><span>📚 全资料库总览（100% 离线同步）</span><span class="badge accent">9卡·32题·174词·4原档</span></div>';
    html += '  <input type="search" id="dSearch" placeholder="全站搜索：中文菜单、英文术语、题号、题解、词表…" value="' + MD.escape(docsQuery) + '" />';
    if (!q) {
      html += '  <div class="subtabs">';
      [
        ["ui", "UI 速查总表"],
        ["qbank", "题库全题解 (32)"],
        ["vocab", "官方词表 (174)"],
        ["handbook", "手册与评分规范"],
        ["raw", "说明书与原档 (" + (DATA.rawDocs ? DATA.rawDocs.length : 0) + ")"],
      ].forEach(function (tb) {
        html += '<button type="button" class="subtab-btn' + (docsTab === tb[0] ? " active" : "") + '" data-dtab="' + tb[0] + '">' + tb[1] + "</button>";
      });
      html += "  </div>";
    }
    html += "</section>";

    if (q) {
      const uiHits = flattenUiRows().filter(function (r) {
        return (r.zh + " " + r.en + " " + r.note).toLowerCase().indexOf(q) !== -1;
      });
      const qHits = DATA.questions.filter(function (it) {
        return ("q" + it.num + " " + it.text + " " + it.keywords.join(" ") + " " + it.modelAnswer + " " + (it.pitfall || "") + " " + (it.officialNote || "")).toLowerCase().indexOf(q) !== -1;
      });
      const vHits = DATA.vocab.filter(function (v) {
        return (v.word + " " + v.zh + " " + (v.lesson || "")).toLowerCase().indexOf(q) !== -1;
      });

      html += '<section class="card stack"><div class="small muted">搜索 "<strong>' + MD.escape(docsQuery) + '</strong>"：命中 UI <strong>' + uiHits.length + "</strong> · 题解 <strong>" + qHits.length + "</strong> · 词表 <strong>" + vHits.length + "</strong></div></section>";

      if (qHits.length) {
        html += '<section class="card stack"><div class="card-title"><span>真题与题解匹配</span><span class="badge accent">' + qHits.length + "</span></div>";
        qHits.forEach(function (it) { html += renderSolutionCardHtml(it, true, "ds"); });
        html += "</section>";
      }
      if (uiHits.length) {
        html += '<section class="card stack"><div class="card-title"><span>UI 速查匹配</span><span class="badge accent">' + uiHits.length + '</span></div><div class="table-wrap"><table class="cheat-table"><thead><tr><th>中文</th><th>英文</th><th>卡片</th></tr></thead><tbody>';
        uiHits.slice(0, 40).forEach(function (r) {
          html += "<tr><td>" + MD.inline(r.zh) + "</td><td>" + MD.inline(r.en) + (HAS_TTS ? ' <button class="tts-btn" data-stts="' + MD.escape(r.en) + '">🔊</button>' : "") + '</td><td class="small muted">C' + r.cardNum + "</td></tr>";
        });
        html += "</tbody></table></div></section>";
      }
      if (vHits.length) {
        html += '<section class="card stack"><div class="card-title"><span>官方词表匹配</span><span class="badge accent">' + vHits.length + '</span></div><div class="table-wrap"><table class="cheat-table"><thead><tr><th>英文</th><th>词性</th><th>中文</th><th>周</th></tr></thead><tbody>';
        vHits.slice(0, 50).forEach(function (v) {
          html += "<tr><td><strong>" + MD.escape(v.word) + "</strong>" + (HAS_TTS ? ' <button class="tts-btn" data-stts="' + MD.escape(v.word) + '">🔊</button>' : "") + "</td><td>" + MD.escape(v.pos) + "</td><td>" + MD.escape(v.zh) + '</td><td class="small muted">W' + (v.weeks || [v.week]).join("/") + "</td></tr>";
        });
        html += "</tbody></table></div></section>";
      }
      if (!uiHits.length && !qHits.length && !vHits.length) {
        html += '<div class="card empty-state">未找到匹配内容。</div>';
      }
    } else if (docsTab === "ui") {
      html += '<section class="card row-between">';
      html += '  <select id="dUiSec"><option value="all"' + (docsUiSec === "all" ? " selected" : "") + '>全部维度 (9 卡 / 84 条)</option><option value="general"' + (docsUiSec === "general" ? " selected" : "") + '>General (Card 1–3)</option><option value="software"' + (docsUiSec === "software" ? " selected" : "") + '>Software (Card 6–9)</option><option value="research"' + (docsUiSec === "research" ? " selected" : "") + ">Research (Card 4–5)</option></select>";
      html += '  <label class="toggle-label"><input type="checkbox" id="dMask"' + (docsMaskEn ? " checked" : "") + "> 🙈 遮住英文列</label>";
      html += "</section>";
      DATA.cards.forEach(function (c) {
        if (docsUiSec !== "all" && c.section !== docsUiSec) return;
        html += renderCheatCardHtml(c, docsMaskEn);
      });
    } else if (docsTab === "qbank") {
      html += '<section class="card row-between">';
      html += '  <select id="dQSec"><option value="all"' + (docsQSec === "all" ? " selected" : "") + '>全部 32 题</option><option value="general"' + (docsQSec === "general" ? " selected" : "") + '>Part A: General (8)</option><option value="software"' + (docsQSec === "software" ? " selected" : "") + '>Part B: Software (14)</option><option value="research"' + (docsQSec === "research" ? " selected" : "") + ">Part C: Research (10)</option></select>";
      html += '  <label class="toggle-label"><input type="checkbox" id="dQShow"' + (docsQShow ? " checked" : "") + "> 👀 展开全部示范</label>";
      html += "</section>";
      DATA.questions.forEach(function (it) {
        if (docsQSec !== "all" && it.section !== docsQSec) return;
        html += renderSolutionCardHtml(it, docsQShow, "dq");
      });
    } else if (docsTab === "vocab") {
      const vList = DATA.vocab.filter(function (v) {
        if (docsVWeek === "all") return true;
        return (v.weeks || [v.week]).indexOf(Number(docsVWeek)) !== -1;
      });
      html += '<section class="card row-between">';
      html += '  <select id="dVWeek"><option value="all"' + (docsVWeek === "all" ? " selected" : "") + ">全部周次 (W1–W7 · 174 词)</option>";
      for (let w = 1; w <= 7; w++) {
        html += '<option value="' + w + '"' + (String(docsVWeek) === String(w) ? " selected" : "") + ">Week " + w + "</option>";
      }
      html += "</select>";
      html += '  <span class="badge accent">' + vList.length + " 词</span>";
      html += "</section>";
      html += '<section class="card"><div class="table-wrap"><table class="cheat-table"><thead><tr><th>英文词条</th><th>词性</th><th>中文释义（辅助）</th><th>周次 / 课时</th></tr></thead><tbody>';
      vList.forEach(function (v) {
        html += "<tr><td><strong>" + MD.escape(v.word) + "</strong>" + (HAS_TTS ? ' <button class="tts-btn" data-stts="' + MD.escape(v.word) + '">🔊</button>' : "") + "</td><td>" + MD.escape(v.pos) + "</td><td>" + MD.escape(v.zh) + '</td><td class="small muted">W' + (v.weeks || [v.week]).join("·") + "<br>" + MD.escape((v.lesson || "").split("–")[0].trim()) + "</td></tr>";
      });
      html += "</tbody></table></div></section>";
    } else if (docsTab === "handbook") {
      const hb = DATA.handbookRef;
      if (hb && hb.oralBrief) {
        html += '<section class="card stack">';
        html += '  <div class="card-title"><span>Oral Assessment 官方概要（Handbook pp. 19–20）</span></div>';
        html += '  <div class="small"><strong>权重：</strong>' + MD.escape(hb.oralBrief.weight) + "<br><strong>时长：</strong>" + MD.escape(hb.oralBrief.duration) + "<br><strong>时间：</strong>" + MD.escape(hb.oralBrief.schedule) + "<br><strong>建议准备：</strong>" + MD.escape(hb.oralBrief.recommendedPrepHours) + "<br><strong>评分方式：</strong>" + MD.escape(hb.oralBrief.markingProcess) + "</div>";
        html += '  <div class="small"><strong>官方 10 大考核范围：</strong><ul style="margin:4px 0;padding-left:18px;">' + hb.oralBrief.topics.map(function (t) { return "<li>" + MD.escape(t) + "</li>"; }).join("") + "</ul></div>";
        html += "</section>";
      }
      html += '<section class="card stack">';
      html += '  <div class="card-title"><span>官方 7 档 Rubric 完整细则对照表（Handbook p. 21）</span></div>';
      html += '  <div class="table-wrap"><table class="cheat-table"><thead><tr><th>维度 / 层面</th>' + DATA.rubric.bands.map(function (b) { return "<th>" + b.label + "<br>" + b.min + "–" + b.max + "%</th>"; }).join("") + "</tr></thead><tbody>";
      DATA.rubric.dimensions.forEach(function (d) {
        d.criteria.forEach(function (crit) {
          html += "<tr><td><strong>" + d.label + " (" + d.weightPct + "%)</strong><br>" + crit.labelZh + "</td>";
          DATA.rubric.bands.forEach(function (b) {
            html += '<td class="small">' + MD.escape((crit.descriptors && crit.descriptors[b.id]) || "") + "</td>";
          });
          html += "</tr>";
        });
      });
      html += "  </tbody></table></div>";
      html += "</section>";
      if (hb && hb.harvardRules) {
        html += '<section class="card stack">';
        html += '  <div class="card-title"><span>CDUT 官方 Harvard 引用规范核对</span></div>';
        html += '  <div class="small muted">官方指南：' + MD.escape(hb.harvardRules.guideUrl) + "</div>";
        html += '  <div class="official-note"><strong>网络图片精准规则：</strong><ul style="margin:4px 0;padding-left:18px;">' + hb.harvardRules.imageRules.map(function (x) { return "<li>" + MD.inline(x) + "</li>"; }).join("") + "</ul></div>";
        html += '  <div class="small"><strong>通用引用铁律：</strong><ul style="margin:4px 0;padding-left:18px;">' + hb.harvardRules.generalRules.map(function (x) { return "<li>" + MD.inline(x) + "</li>"; }).join("") + "</ul></div>";
        html += "</section>";
      }
      if (hb && hb.syllabus) {
        html += '<section class="card stack">';
        html += '  <div class="card-title"><span>Week 1–12 官方课程大纲（Handbook pp. 10–11）</span></div>';
        html += '  <div class="table-wrap"><table class="cheat-table"><thead><tr><th>Week</th><th>Seminar 1</th><th>Seminar 2</th><th>重点活动 / 节点</th></tr></thead><tbody>';
        hb.syllabus.forEach(function (s) {
          html += "<tr><td><strong>W" + s.week + "</strong></td><td>" + MD.escape(s.seminar1) + "</td><td>" + MD.escape(s.seminar2) + '</td><td class="small">' + MD.escape(s.activities) + (s.milestone ? '<br><span class="badge warn">' + MD.escape(s.milestone) + "</span>" : "") + "</td></tr>";
        });
        html += "  </tbody></table></div>";
        html += "</section>";
      }
      if (hb && hb.taskChecklists) {
        ["task1", "task2"].forEach(function (tk) {
          const obj = hb.taskChecklists[tk];
          if (!obj) return;
          html += '<section class="card stack">';
          html += '  <div class="card-title"><span>' + MD.escape(obj.title) + "</span></div>";
          html += '  <div class="small muted">' + MD.escape(obj.deadline) + " · " + MD.escape(obj.namingRule) + "</div>";
          obj.sections.forEach(function (sec) {
            html += '<details class="small"><summary><strong>' + MD.escape(sec.name) + '</strong></summary><ul style="margin:4px 0;padding-left:18px;">' + sec.items.map(function (it) { return "<li>" + MD.escape(it) + "</li>"; }).join("") + "</ul></details>";
          });
          html += "</section>";
        });
      }
    } else if (docsTab === "raw") {
      const rDocs = DATA.rawDocs || [];
      const curDoc = rDocs.find(function (d) { return d.id === docsRawId; }) || rDocs[0];
      html += '<section class="card stack">';
      html += '  <select id="dRawSel">';
      rDocs.forEach(function (d) {
        html += '<option value="' + d.id + '"' + (curDoc && d.id === curDoc.id ? " selected" : "") + ">" + MD.escape(d.title) + " (" + MD.escape(d.filename) + ")</option>";
      });
      html += "  </select>";
      if (curDoc) {
        html += '  <div class="md-content">' + MD.render(curDoc.md) + "</div>";
      }
      html += "</section>";
    }

    VIEW.innerHTML = html;
    bindCheatInteractions(VIEW);
    bindSolutionActions(VIEW);

    const ds = document.getElementById("dSearch");
    if (ds) ds.addEventListener("input", function (e) {
      docsQuery = e.target.value;
      const val = e.target.value;
      renderDocs();
      const inp = document.getElementById("dSearch");
      if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
    });
    VIEW.querySelectorAll("[data-dtab]").forEach(function (btn) {
      btn.addEventListener("click", function () { docsTab = btn.getAttribute("data-dtab"); renderDocs(); });
    });
    const dus = document.getElementById("dUiSec");
    if (dus) dus.addEventListener("change", function (e) { docsUiSec = e.target.value; renderDocs(); });
    const dm = document.getElementById("dMask");
    if (dm) dm.addEventListener("change", function (e) { docsMaskEn = e.target.checked; renderDocs(); });
    const dqs = document.getElementById("dQSec");
    if (dqs) dqs.addEventListener("change", function (e) { docsQSec = e.target.value; renderDocs(); });
    const dqsh = document.getElementById("dQShow");
    if (dqsh) dqsh.addEventListener("change", function (e) { docsQShow = e.target.checked; renderDocs(); });
    const dvw = document.getElementById("dVWeek");
    if (dvw) dvw.addEventListener("change", function (e) { docsVWeek = e.target.value; renderDocs(); });
    const drs = document.getElementById("dRawSel");
    if (drs) drs.addEventListener("change", function (e) { docsRawId = e.target.value; renderDocs(); });
  }

  // ==========================================================
  // ROUTER
  // ==========================================================
  function route() {
    runCleanups();
    const raw = (location.hash || "#/").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    const head = parts[0] || "";
    if (!head) return renderHome();
    if (head === "docs") return renderDocs();
    if (head === "level" && parts[1]) return renderLevelDetail(parts[1]);
    if (head === "sprint") return renderSprint();
    if (head === "blitz") return renderBlitz();
    if (head === "ui") return renderUi();
    if (head === "vocab") return renderVocab();
    if (head === "bank") return renderBank();
    if (head === "q" && parts[1]) return renderQuestion(parts[1]);
    if (head === "mock") return renderMock();
    if (head === "templates") return renderTemplates();
    if (head === "teach") return renderTeach();
    if (head === "settings") return renderSettings();
    return renderHome();
  }

  document.getElementById("themeToggle").addEventListener("click", function () {
    const cur = STORE.getState().theme;
    const isDark = cur === "dark" || (cur === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const next = isDark ? "light" : "dark";
    STORE.setTheme(next);
    applyTheme(next);
    showToast(next === "dark" ? "已切换深色模式" : "已切换浅色模式");
  });

  applyTheme(STORE.getState().theme);
  window.addEventListener("hashchange", route);
  route();
  STORE.syncFromServer().then(function (c) {
    if (c) {
      applyTheme(STORE.getState().theme);
      route();
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && window.DIL_SIDECAR) {
      STORE.syncFromServer().then(function (c) {
        if (c) {
          applyTheme(STORE.getState().theme);
          route();
          showToast("已从服务端同步最新进度");
        }
      });
    }
  });
  if ("serviceWorker" in navigator && location.protocol === "https:" && !window.DIL_SIDECAR) {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }
})();
