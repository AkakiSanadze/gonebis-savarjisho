(function (global) {
  "use strict";

  const {
    CATEGORY_IDS,
    loadState,
    saveState,
    createDefaultState,
    normalizeState,
    updateStreak,
    encodeBackupCode,
    decodeBackupCode
  } = global.GoniStorage;
  const AudioFX = global.GoniAudio;
  const Generators = global.GoniGenerators;

  const CATEGORIES = {
    math: {
      id: "math",
      name: "სწრაფი არითმეტიკა",
      short: "არითმეტიკა",
      desc: "გამოთვლები, პროცენტები და შედარება",
      icon: "🧮",
      color: "var(--cat-math)"
    },
    logic: {
      id: "logic",
      name: "ლოგიკა და კანონზომიერებები",
      short: "ლოგიკა",
      desc: "მიმდევრობები და დედუქციური ფაზლები",
      icon: "🧩",
      color: "var(--cat-logic)"
    },
    memory: {
      id: "memory",
      name: "ყურადღება და მეხსიერება",
      short: "მეხსიერება",
      desc: "მეხსიერების მატრიცა და სწრაფი ფოკუსი",
      icon: "👁️",
      color: "var(--cat-memory)"
    },
    verbal: {
      id: "verbal",
      name: "ქართული სიტყვიერი ლოგიკა",
      short: "სიტყვიერი",
      desc: "ანალოგიები, სილოგიზმები და ქვიზები",
      icon: "💬",
      color: "var(--cat-verbal)"
    }
  };

  const BADGES = [
    { id: "first_step", emoji: "🌱", name: "პირველი ნაბიჯი", desc: "დაასრულე პირველი რაუნდი" },
    { id: "diagnostic_pro", emoji: "🧭", name: "გზამკვლევი", desc: "გაიარე სადიაგნოსტიკო ტესტი" },
    { id: "streak_3", emoji: "🔥", name: "3-დღიანი სერია", desc: "ივარჯიშე 3 დღე ზედიზედ" },
    { id: "daily_hero", emoji: "☀️", name: "დღის გმირი", desc: "შეასრულე დღის 4-ვე რაუნდი" },
    { id: "level_5", emoji: "⭐", name: "მე-5 საფეხური", desc: "მიაღწიე მე-5 დონეს ნებისმიერ უნარში" },
    { id: "xp_500", emoji: "⚡", name: "500 XP ოსტატი", desc: "დააგროვე 500 ან მეტი XP" }
  ];

  let state = loadState();
  let currentView = "home";
  let session = null;
  let timerInterval = null;
  let toastTimeout = null;

  const $ = function (sel) { return document.querySelector(sel); };
  const $$ = function (sel) { return Array.from(document.querySelectorAll(sel)); };

  function showToast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () {
      el.classList.remove("show");
    }, 2600);
  }

  function applyTheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      if (state.settings.scheme === "light" || state.settings.scheme === "dark") {
        meta.content = state.settings.scheme;
      } else {
        meta.content = "light dark";
      }
    }
    document.documentElement.setAttribute("data-palette", state.settings.palette || "indigo");
  }

  function evaluateBadges() {
    const unlocked = new Set(state.badges || []);
    if (state.totalRounds >= 1) unlocked.add("first_step");
    if (state.diagnosticCompleted) unlocked.add("diagnostic_pro");
    if (state.streak >= 3) unlocked.add("streak_3");
    if (state.daily.completedRounds.length >= 4) unlocked.add("daily_hero");
    if (CATEGORY_IDS.some(function (id) { return state.categories[id].unlockedLevel >= 5; })) {
      unlocked.add("level_5");
    }
    if (state.xp >= 500) unlocked.add("xp_500");
    state.badges = Array.from(unlocked);
  }

  function getOrderedDailyCategories() {
    return CATEGORY_IDS.slice().sort(function (a, b) {
      return state.categories[a].unlockedLevel - state.categories[b].unlockedLevel;
    });
  }

  function renderAll() {
    applyTheme();
    evaluateBadges();
    renderHeaderStats();
    renderHome();
    renderCategoriesView();
    renderProgressView();
    renderSettingsView();
  }

  function renderHeaderStats() {
    $("#headerStreak").textContent = state.streak;
    $("#headerXp").textContent = state.xp;
    $("#desktopStreak").textContent = `${state.streak} დღე`;
    $("#desktopXp").textContent = `${state.xp} XP`;
  }

  function renderHome() {
    const greeting = state.profileName ? `გამარჯობა, ${state.profileName}!` : "გამარჯობა!";
    $("#homeGreeting").textContent = greeting;

    const banner = $("#diagnosticBanner");
    if (!state.diagnosticCompleted) {
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }

    const dailyOrder = getOrderedDailyCategories();
    const completed = state.daily.completedRounds || [];
    const doneCount = Math.min(4, completed.length);

    $("#dailyProgressLabel").textContent = `${doneCount}/4`;
    const circumference = 175.93;
    const offset = circumference - (doneCount / 4) * circumference;
    $("#dailyRingFill").style.strokeDashoffset = offset;

    const nextCatId = dailyOrder.find(function (id) { return !completed.includes(id); });
    const startBtn = $("#startDailyBtn");
    if (nextCatId) {
      $("#dailyFocusText").textContent = `შემდეგი რაუნდი: ${CATEGORIES[nextCatId].name} (დონე ${state.categories[nextCatId].unlockedLevel})`;
      startBtn.textContent = doneCount === 0 ? "დღის ვარჯიშის დაწყება" : "დღის ვარჯიშის გაგრძელება";
      startBtn.disabled = false;
    } else {
      $("#dailyFocusText").textContent = "დღევანდელი 4-ვე რაუნდი წარმატებით შესრულებულია!";
      startBtn.textContent = "დღის გეგმა შესრულებულია ✓";
      startBtn.disabled = false;
    }

    const strip = $("#dailyRoundsStrip");
    strip.innerHTML = dailyOrder.map(function (id) {
      const c = CATEGORIES[id];
      const isDone = completed.includes(id);
      const isCur = id === nextCatId;
      return `<div class="round-pill ${isDone ? "done" : isCur ? "current" : ""}">
        <span>${c.icon}</span>
        <span>${c.short}</span>
      </div>`;
    }).join("");

    const grid = $("#homeCategoriesGrid");
    grid.innerHTML = CATEGORY_IDS.map(function (id) {
      const c = CATEGORIES[id];
      const catState = state.categories[id];
      const pct = (catState.unlockedLevel / 10) * 100;
      return `<button type="button" class="card cat-card" data-quick-cat="${id}" style="--cat-color: ${c.color}">
        <div class="cat-card-head">
          <div class="cat-icon-box">${c.icon}</div>
          <div>
            <h3 class="cat-title">${c.name}</h3>
            <p class="cat-sub">${c.desc}</p>
          </div>
        </div>
        <div class="cat-level-bar"><div class="cat-level-fill" style="width:${pct}%"></div></div>
        <div class="cat-meta-row">
          <span>დონე ${catState.unlockedLevel} / 10</span>
          <span>თამაში →</span>
        </div>
      </button>`;
    }).join("");

    $$("[data-quick-cat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-quick-cat");
        AudioFX.playTap(state.settings.sound, state.settings.haptics);
        startCategoryRound(id, state.categories[id].unlockedLevel, false);
      });
    });
  }

  function renderCategoriesView() {
    const container = $("#categoriesListContainer");
    container.innerHTML = CATEGORY_IDS.map(function (id) {
      const c = CATEGORIES[id];
      const catState = state.categories[id];
      let tiles = "";
      for (let lvl = 1; lvl <= 10; lvl++) {
        const unlocked = lvl <= catState.unlockedLevel;
        const isCurrent = lvl === catState.unlockedLevel;
        const starsCount = catState.stars[lvl] || 0;
        const starsStr = unlocked ? ("★".repeat(starsCount) + "☆".repeat(3 - starsCount)) : "🔒";
        tiles += `<button type="button" class="level-tile ${isCurrent ? "current" : ""}" data-cat="${id}" data-lvl="${lvl}" ${unlocked ? "" : "disabled"}>
          <span>დონე ${lvl}</span>
          <span class="level-stars">${starsStr}</span>
        </button>`;
      }
      return `<div class="card cat-detail-card" style="--cat-color: ${c.color}">
        <div class="cat-card-head">
          <div class="cat-icon-box">${c.icon}</div>
          <div>
            <h2 class="cat-title">${c.name}</h2>
            <p class="cat-sub">${c.desc} • გახსნილია ${catState.unlockedLevel}/10 დონე</p>
          </div>
        </div>
        <div class="levels-grid">${tiles}</div>
      </div>`;
    }).join("");

    $$(".level-tile[data-cat]").forEach(function (tile) {
      tile.addEventListener("click", function () {
        const cat = tile.getAttribute("data-cat");
        const lvl = Number(tile.getAttribute("data-lvl"));
        AudioFX.playTap(state.settings.sound, state.settings.haptics);
        startCategoryRound(cat, lvl, false);
      });
    });
  }

  function renderRadarChart() {
    const wrap = $("#radarChartWrap");
    const cx = 180, cy = 145, maxR = 82;
    const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
    const labels = [
      { id: "math", text: "არითმეტიკა", x: 180, y: 36, anchor: "middle" },
      { id: "logic", text: "ლოგიკა", x: 274, y: 149, anchor: "start" },
      { id: "memory", text: "მეხსიერება", x: 180, y: 262, anchor: "middle" },
      { id: "verbal", text: "სიტყვიერი", x: 86, y: 149, anchor: "end" }
    ];

    let gridPolygons = "";
    [0.25, 0.5, 0.75, 1].forEach(function (scale) {
      const pts = angles.map(function (a) {
        return `${(cx + Math.cos(a) * maxR * scale).toFixed(1)},${(cy + Math.sin(a) * maxR * scale).toFixed(1)}`;
      }).join(" ");
      gridPolygons += `<polygon points="${pts}" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="1"/>`;
    });

    const axes = angles.map(function (a) {
      return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * maxR).toFixed(1)}" y2="${(cy + Math.sin(a) * maxR).toFixed(1)}" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"/>`;
    }).join("");

    const dataPts = labels.map(function (lbl, idx) {
      const lvl = state.categories[lbl.id].unlockedLevel;
      const r = (lvl / 10) * maxR;
      const a = angles[idx];
      return {
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r
      };
    });

    const polyPoints = dataPts.map(function (p) { return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ");
    const dots = dataPts.map(function (p) {
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="var(--accent)"/>`;
    }).join("");

    const labelEls = labels.map(function (lbl) {
      const lvl = state.categories[lbl.id].unlockedLevel;
      return `<text x="${lbl.x}" y="${lbl.y}" text-anchor="${lbl.anchor}" fill="currentColor" font-size="11.5" font-weight="700">${lbl.text} (${lvl})</text>`;
    }).join("");

    wrap.innerHTML = `<svg class="radar-svg" viewBox="0 0 360 290" role="img" aria-label="ტვინის რადარი">
      ${gridPolygons}
      ${axes}
      <polygon points="${polyPoints}" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2.5"/>
      ${dots}
      ${labelEls}
    </svg>`;
  }

  function renderProgressView() {
    renderRadarChart();
    const accuracy = state.totalAnswered > 0 ? Math.round((state.totalCorrect / state.totalAnswered) * 100) : 0;
    const avgLevel = (
      CATEGORY_IDS.reduce(function (sum, id) { return sum + state.categories[id].unlockedLevel; }, 0) / 4
    ).toFixed(1);

    $("#kpiGrid").innerHTML = `
      <div class="kpi-box"><div class="kpi-value">${state.xp}</div><div class="kpi-label">საერთო XP</div></div>
      <div class="kpi-box"><div class="kpi-value">${state.streak} დღე</div><div class="kpi-label">უწყვეტი სერია</div></div>
      <div class="kpi-box"><div class="kpi-value">${accuracy}%</div><div class="kpi-label">სიზუსტე (${state.totalCorrect}/${state.totalAnswered})</div></div>
      <div class="kpi-box"><div class="kpi-value">${avgLevel}</div><div class="kpi-label">საშუალო დონე</div></div>
    `;

    const unlockedSet = new Set(state.badges || []);
    $("#badgesGrid").innerHTML = BADGES.map(function (b) {
      const isUnlocked = unlockedSet.has(b.id);
      return `<div class="badge-card ${isUnlocked ? "unlocked" : ""}">
        <div class="badge-emoji">${b.emoji}</div>
        <div class="badge-name">${b.name}</div>
        <div class="badge-desc">${b.desc}</div>
      </div>`;
    }).join("");
  }

  function renderSettingsView() {
    $("#profileNameInput").value = state.profileName || "";
    $("#soundToggle").checked = Boolean(state.settings.sound);
    $("#hapticsToggle").checked = Boolean(state.settings.haptics);

    $$("#schemeControl .seg-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-scheme") === state.settings.scheme);
    });
    $$("#paletteControl .swatch-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-palette") === state.settings.palette);
    });
  }

  function switchView(viewName) {
    currentView = viewName;
    $$(".view").forEach(function (v) { v.classList.toggle("active", v.id === `view-${viewName}`); });
    $$("[data-view]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
    });
    if (viewName === "progress") renderProgressView();
  }

  // --- GAME ARENA LOGIC ---

  function startDiagnostic() {
    const questions = Generators.generateDiagnosticSet();
    session = {
      mode: "diagnostic",
      category: "diagnostic",
      level: 1,
      questions,
      index: 0,
      correctCount: 0,
      earnedXp: 0,
      diagScores: { math: 0, logic: 0, memory: 0, verbal: 0 },
      answered: false,
      numpadInput: "",
      memSelection: [],
      memPhase: "idle"
    };
    openArena();
  }

  function startCategoryRound(categoryId, level, isDaily) {
    const questions = Generators.generateRound(categoryId, level, 5);
    session = {
      mode: isDaily ? "daily" : "practice",
      category: categoryId,
      level,
      questions,
      index: 0,
      correctCount: 0,
      earnedXp: 0,
      answered: false,
      numpadInput: "",
      memSelection: [],
      memPhase: "idle"
    };
    openArena();
  }

  function openArena() {
    $("#gameArena").classList.remove("hidden");
    renderCurrentQuestion();
  }

  function closeArena() {
    clearInterval(timerInterval);
    $("#feedbackSheet").classList.add("hidden");
    $("#gameArena").classList.add("hidden");
    session = null;
    renderAll();
  }

  function startSmartTimer(limitSec) {
    clearInterval(timerInterval);
    const totalMs = (limitSec || 20) * 1000;
    const startAt = Date.now();
    const fill = $("#smartTimerFill");
    const badge = $("#arenaTimerBadge");
    fill.style.width = "100%";
    fill.style.backgroundColor = "var(--success)";

    timerInterval = setInterval(function () {
      if (!session || session.answered) {
        clearInterval(timerInterval);
        return;
      }
      const elapsed = Date.now() - startAt;
      const remaining = Math.max(0, totalMs - elapsed);
      const pct = (remaining / totalMs) * 100;
      fill.style.width = pct + "%";
      if (pct < 35) fill.style.backgroundColor = "var(--warning)";
      badge.textContent = `⏱ ${Math.ceil(remaining / 1000)}წმ`;
      session.remainingRatio = remaining / totalMs;
      if (remaining <= 0) {
        clearInterval(timerInterval);
        badge.textContent = "⏱ მშვიდი რეჟიმი";
      }
    }, 200);
  }

  function renderCurrentQuestion() {
    if (!session) return;
    const q = session.questions[session.index];
    const total = session.questions.length;

    session.answered = false;
    session.numpadInput = "";
    session.memSelection = [];
    session.remainingRatio = 1;

    $("#feedbackSheet").classList.add("hidden");
    $("#arenaCategoryLabel").textContent = session.mode === "diagnostic"
      ? `დიაგნოსტიკა • ${CATEGORIES[q.category].short}`
      : `${CATEGORIES[q.category].short} • დონე ${session.level}`;
    $("#arenaStepLabel").textContent = `${session.index + 1} / ${total}`;
    $("#arenaProgressFill").style.width = `${((session.index) / total) * 100}%`;

    const body = $("#arenaBody");
    if (q.type === "quiz" || q.type === "stroop") {
      renderQuizStage(q, body);
      startSmartTimer(q.timeLimit);
    } else if (q.type === "numpad") {
      renderNumpadStage(q, body);
      startSmartTimer(q.timeLimit);
    } else if (q.type === "memory_grid") {
      renderMemoryGridStage(q, body);
    } else if (q.type === "odd_symbol") {
      renderOddSymbolStage(q, body);
      startSmartTimer(q.timeLimit);
    }
  }

  function renderQuizStage(q, container) {
    const letters = ["A", "B", "C", "D"];
    let middleHtml = "";
    if (q.type === "stroop") {
      middleHtml = `<div class="stroop-word" style="color:${q.stroopColor}">${q.stroopText}</div>`;
    } else if (q.expression) {
      middleHtml = `<div class="question-expression">${q.expression}</div>`;
    }

    const optsHtml = q.options.map(function (opt, idx) {
      return `<button type="button" class="option-btn" data-opt="${idx}">
        <span class="option-letter">${letters[idx]}</span>
        <span>${opt}</span>
      </button>`;
    }).join("");

    container.innerHTML = `<div class="question-card">
      <div class="question-kicker">${q.kicker}</div>
      <p class="question-prompt">${q.prompt.replace(/\n/g, "<br>")}</p>
      ${middleHtml}
      <div class="options-list">${optsHtml}</div>
    </div>`;

    $$("[data-opt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (session.answered) return;
        const picked = Number(btn.getAttribute("data-opt"));
        const isCorrect = picked === q.answer;
        $$("[data-opt]").forEach(function (b, i) {
          b.disabled = true;
          if (i === q.answer) b.classList.add("correct");
          else if (i === picked && !isCorrect) b.classList.add("wrong");
        });
        submitAnswer(isCorrect, q);
      });
    });
  }

  function renderNumpadStage(q, container) {
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "შემოწმება"];
    const keysHtml = keys.map(function (k) {
      const cls = k === "შემოწმება" ? "num-btn num-btn-submit" : "num-btn";
      return `<button type="button" class="${cls}" data-num="${k}">${k}</button>`;
    }).join("");

    container.innerHTML = `<div class="question-card">
      <div class="question-kicker">${q.kicker}</div>
      <p class="question-prompt">${q.prompt}</p>
      <div class="question-expression">${q.expression}</div>
      <div class="numpad-display" id="numpadDisplay">?</div>
      <div class="numpad-grid">${keysHtml}</div>
    </div>`;

    $$("[data-num]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (session.answered) return;
        const val = btn.getAttribute("data-num");
        handleNumpadKey(val, q);
      });
    });
  }

  function handleNumpadKey(val, q) {
    if (val === "⌫") {
      session.numpadInput = session.numpadInput.slice(0, -1);
      AudioFX.playTap(state.settings.sound, state.settings.haptics);
    } else if (val === "შემოწმება" || val === "Enter") {
      if (session.numpadInput.length === 0) return;
      const numeric = Number(session.numpadInput);
      const isCorrect = numeric === q.answerValue;
      submitAnswer(isCorrect, q);
      return;
    } else if (/^\d$/.test(val) && session.numpadInput.length < 6) {
      session.numpadInput += val;
      AudioFX.playTap(state.settings.sound, state.settings.haptics);
    }
    const disp = $("#numpadDisplay");
    if (disp) disp.textContent = session.numpadInput || "?";
  }

  function renderMemoryGridStage(q, container) {
    const total = q.gridSize * q.gridSize;
    let cellsHtml = "";
    for (let i = 0; i < total; i++) {
      const isLit = q.targets.includes(i);
      cellsHtml += `<button type="button" class="mem-cell ${isLit ? "lit" : ""}" data-cell="${i}" disabled></button>`;
    }

    container.innerHTML = `<div class="question-card">
      <div class="question-kicker">${q.kicker}</div>
      <p class="question-prompt" id="memStatusPrompt">${q.prompt}</p>
      <div class="memory-grid" style="grid-template-columns: repeat(${q.gridSize}, 1fr)">
        ${cellsHtml}
      </div>
    </div>`;

    session.memPhase = "showing";
    setTimeout(function () {
      if (!session || session.answered) return;
      session.memPhase = "input";
      const promptEl = $("#memStatusPrompt");
      if (promptEl) promptEl.textContent = `ახლა მონიშნე იგივე ${q.targets.length} უჯრა!`;
      $$(".mem-cell").forEach(function (c) {
        c.classList.remove("lit");
        c.disabled = false;
      });
      startSmartTimer(q.timeLimit);
    }, q.showMs);

    $$(".mem-cell").forEach(function (cell) {
      cell.addEventListener("click", function () {
        if (!session || session.answered || session.memPhase !== "input") return;
        const idx = Number(cell.getAttribute("data-cell"));
        if (session.memSelection.includes(idx)) {
          session.memSelection = session.memSelection.filter(function (x) { return x !== idx; });
          cell.classList.remove("selected");
        } else {
          session.memSelection.push(idx);
          cell.classList.add("selected");
        }
        AudioFX.playTap(state.settings.sound, state.settings.haptics);

        if (session.memSelection.length === q.targets.length) {
          const allCorrect = q.targets.every(function (t) { return session.memSelection.includes(t); });
          $$(".mem-cell").forEach(function (c, i) {
            c.disabled = true;
            if (q.targets.includes(i)) c.classList.add("correct");
            else if (session.memSelection.includes(i)) c.classList.add("wrong");
          });
          submitAnswer(allCorrect, q);
        }
      });
    });
  }

  function renderOddSymbolStage(q, container) {
    const cellsHtml = q.cells.map(function (sym, idx) {
      return `<button type="button" class="symbol-cell" data-sym="${idx}">${sym}</button>`;
    }).join("");

    container.innerHTML = `<div class="question-card">
      <div class="question-kicker">${q.kicker}</div>
      <p class="question-prompt">${q.prompt}</p>
      <div class="symbol-grid" style="grid-template-columns: repeat(${q.gridSize}, 1fr)">
        ${cellsHtml}
      </div>
    </div>`;

    $$("[data-sym]").forEach(function (cell) {
      cell.addEventListener("click", function () {
        if (session.answered) return;
        const picked = Number(cell.getAttribute("data-sym"));
        const isCorrect = picked === q.oddIndex;
        $$("[data-sym]").forEach(function (c, i) {
          c.disabled = true;
          if (i === q.oddIndex) c.style.borderColor = "var(--success)";
          else if (i === picked && !isCorrect) c.style.borderColor = "var(--danger)";
        });
        submitAnswer(isCorrect, q);
      });
    });
  }

  function submitAnswer(isCorrect, q) {
    session.answered = true;
    clearInterval(timerInterval);

    state.totalAnswered += 1;
    let xpGain = 0;
    if (isCorrect) {
      state.totalCorrect += 1;
      session.correctCount += 1;
      const speedBonus = session.remainingRatio > 0.45 ? 10 : 0;
      xpGain = 15 + speedBonus;
      session.earnedXp += xpGain;
      if (session.mode === "diagnostic") {
        session.diagScores[q.category] = (session.diagScores[q.category] || 0) + 1;
      }
      AudioFX.playCorrect(state.settings.sound, state.settings.haptics);
    } else {
      AudioFX.playWrong(state.settings.sound, state.settings.haptics);
    }

    const sheet = $("#feedbackSheet");
    sheet.classList.remove("hidden", "is-correct", "is-wrong");
    sheet.classList.add(isCorrect ? "is-correct" : "is-wrong");
    $("#feedbackIcon").textContent = isCorrect ? "✓" : "✕";
    $("#feedbackTitle").textContent = isCorrect ? "სწორია!" : "სწორი პასუხი სხვა იყო";
    $("#feedbackXp").textContent = isCorrect ? `+${xpGain} XP` : "შემდეგზე გამოგივა!";
    $("#feedbackExplanation").textContent = q.explanation;

    const isLast = session.index === session.questions.length - 1;
    $("#nextQuestionBtn").textContent = isLast ? "შედეგის ნახვა →" : "შემდეგი →";
  }

  function finishSession() {
    clearInterval(timerInterval);
    AudioFX.playComplete(state.settings.sound, state.settings.haptics);

    const total = session.questions.length;
    const correct = session.correctCount;
    const ratio = correct / total;
    state.xp += session.earnedXp;
    state.totalRounds += 1;
    updateStreak(state);

    let stars = 1;
    if (ratio >= 0.95) stars = 3;
    else if (ratio >= 0.75) stars = 2;

    let subtitleText = "";
    if (session.mode === "diagnostic") {
      state.diagnosticCompleted = true;
      state.onboardingDone = true;
      CATEGORY_IDS.forEach(function (cat) {
        const score = session.diagScores[cat] || 0;
        const assigned = score === 2 ? 4 : score === 1 ? 2 : 1;
        state.categories[cat].unlockedLevel = Math.max(state.categories[cat].unlockedLevel, assigned);
      });
      subtitleText = "საწყისი დონეები განისაზღვრა შენი პასუხების მიხედვით! შეგიძლია დაიწყო დღის ვარჯიში.";
    } else {
      const cat = session.category;
      const lvl = session.level;
      const prevStars = state.categories[cat].stars[lvl] || 0;
      if (correct >= 3) {
        state.categories[cat].stars[lvl] = Math.max(prevStars, stars);
      }
      if (correct >= 4 && lvl === state.categories[cat].unlockedLevel && lvl < 10) {
        state.categories[cat].unlockedLevel = lvl + 1;
        subtitleText = `შესანიშნავია! გაიხსნა ${CATEGORIES[cat].short} — დონე ${lvl + 1}!`;
      } else {
        subtitleText = correct >= 4 ? "ბრწყინვალე შედეგია!" : "კარგი მცდელობაა, სცადე კიდევ ერთხელ!";
      }

      if (session.mode === "daily" && !state.daily.completedRounds.includes(cat)) {
        state.daily.completedRounds.push(cat);
      }
    }

    evaluateBadges();
    saveState(state);

    $("#summaryStars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    $("#summaryTitle").textContent = session.mode === "diagnostic" ? "დიაგნოსტიკა დასრულდა!" : "რაუნდი დასრულდა!";
    $("#summarySubtitle").textContent = subtitleText;
    $("#summaryStatsRow").innerHTML = `
      <div class="sum-stat"><strong>${correct}/${total}</strong><span>სწორი პასუხი</span></div>
      <div class="sum-stat"><strong>+${session.earnedXp}</strong><span>მოპოვებული XP</span></div>
      <div class="sum-stat"><strong>${state.streak} 🔥</strong><span>დღის სერია</span></div>
    `;

    $("#gameArena").classList.add("hidden");
    $("#feedbackSheet").classList.add("hidden");
    session = null;
    renderAll();
    $("#summaryDialog").showModal();
  }

  // --- EVENT WIRING ---

  function bindEvents() {
    $$("[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        AudioFX.playTap(state.settings.sound, state.settings.haptics);
        switchView(btn.getAttribute("data-view"));
      });
    });

    $("#seeAllCategoriesBtn").addEventListener("click", function () {
      switchView("categories");
    });

    $("#startDiagnosticFromBannerBtn").addEventListener("click", startDiagnostic);
    $("#retakeDiagnosticBtn").addEventListener("click", startDiagnostic);

    $("#startDailyBtn").addEventListener("click", function () {
      AudioFX.playTap(state.settings.sound, state.settings.haptics);
      const order = getOrderedDailyCategories();
      const nextCat = order.find(function (id) { return !state.daily.completedRounds.includes(id); }) || order[0];
      startCategoryRound(nextCat, state.categories[nextCat].unlockedLevel, true);
    });

    $("#exitGameBtn").addEventListener("click", closeArena);
    $("#nextQuestionBtn").addEventListener("click", function () {
      if (!session) return;
      if (session.index < session.questions.length - 1) {
        session.index += 1;
        renderCurrentQuestion();
      } else {
        finishSession();
      }
    });

    // Physical keyboard support for desktop
    document.addEventListener("keydown", function (e) {
      if (!session || session.answered) return;
      const q = session.questions[session.index];
      if (q.type === "numpad") {
        if (/^\d$/.test(e.key)) handleNumpadKey(e.key, q);
        else if (e.key === "Backspace") handleNumpadKey("⌫", q);
        else if (e.key === "Enter") handleNumpadKey("Enter", q);
      } else if ((q.type === "quiz" || q.type === "stroop") && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btn = document.querySelector(`[data-opt="${idx}"]`);
        if (btn) btn.click();
      }
    });

    // Welcome Dialog
    $("#welcomeStartDiagnosticBtn").addEventListener("click", function () {
      $("#welcomeDialog").close();
      state.onboardingDone = true;
      saveState(state);
      startDiagnostic();
    });

    $("#welcomeSkipBtn").addEventListener("click", function () {
      $("#welcomeDialog").close();
      state.onboardingDone = true;
      saveState(state);
      renderAll();
    });

    $("#summaryContinueBtn").addEventListener("click", function () {
      $("#summaryDialog").close();
    });

    // Settings
    $("#saveNameBtn").addEventListener("click", function () {
      state.profileName = $("#profileNameInput").value.trim();
      saveState(state);
      renderAll();
      showToast("სახელი შენახულია");
    });

    $$("#schemeControl .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.settings.scheme = btn.getAttribute("data-scheme");
        saveState(state);
        renderAll();
      });
    });

    $$("#paletteControl .swatch-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.settings.palette = btn.getAttribute("data-palette");
        saveState(state);
        renderAll();
      });
    });

    $("#soundToggle").addEventListener("change", function (e) {
      state.settings.sound = e.target.checked;
      saveState(state);
    });

    $("#hapticsToggle").addEventListener("change", function (e) {
      state.settings.haptics = e.target.checked;
      saveState(state);
    });

    // Export JSON file
    $("#exportJsonBtn").addEventListener("click", function () {
      const json = JSON.stringify(state, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `goni-backup-${global.GoniStorage.getTodayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("სარეზერვო ფაილი ჩამოიტვირთა");
    });

    // Import JSON file
    $("#importJsonBtn").addEventListener("click", function () {
      $("#importFileInput").click();
    });

    $("#importFileInput").addEventListener("change", function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !parsed.categories) throw new Error("Invalid");
          state = normalizeState(parsed);
          saveState(state);
          renderAll();
          showToast("პროგრესი წარმატებით აღდგა!");
        } catch (err) {
          showToast("ფაილი დაზიანებულია ან არასწორია");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // Backup code modal
    const codeDialog = $("#codeDialog");
    $("#openCodeModalBtn").addEventListener("click", function () {
      $("#backupCodeArea").value = encodeBackupCode(state);
      codeDialog.showModal();
    });
    $("#closeCodeDialogBtn").addEventListener("click", function () {
      codeDialog.close();
    });
    $("#copyCodeBtn").addEventListener("click", function () {
      const area = $("#backupCodeArea");
      area.select();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(area.value).then(function () {
          showToast("კოდი დაკოპირდა!");
        }).catch(function () {
          document.execCommand("copy");
          showToast("კოდი დაკოპირდა!");
        });
      } else {
        document.execCommand("copy");
        showToast("კოდი დაკოპირდა!");
      }
    });
    $("#applyCodeBtn").addEventListener("click", function () {
      try {
        const next = decodeBackupCode($("#backupCodeArea").value);
        state = next;
        saveState(state);
        renderAll();
        codeDialog.close();
        showToast("პროგრესი კოდით აღდგა!");
      } catch (err) {
        showToast("სარეზერვო კოდი არასწორია");
      }
    });

    // Light-dismiss fallback for <dialog closedby="any">
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = function (e, dialog) {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      $$('dialog[closedby="any"]').forEach(function (dialog) {
        let pressedOutside = false;
        dialog.addEventListener("pointerdown", function (e) { pressedOutside = outside(e, dialog); });
        dialog.addEventListener("pointerup", function (e) {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      });
    }

    // Reset Progress Dialog
    const resetDialog = $("#resetDialog");
    $("#resetProgressBtn").addEventListener("click", function () {
      resetDialog.showModal();
    });
    resetDialog.addEventListener("close", function () {
      const val = resetDialog.returnValue;
      resetDialog.returnValue = "";
      if (val === "confirm") {
        state = createDefaultState();
        state.onboardingDone = true;
        saveState(state);
        renderAll();
        showToast("პროგრესი განულდა");
      }
    });

    // Sync color scheme across tabs
    global.addEventListener("storage", function (e) {
      if (e.key === "goni_user_data_v1" || e.key === "goni_color_scheme" || e.key === "goni_palette") {
        state = loadState();
        renderAll();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    bindEvents();
    renderAll();
    if (!state.onboardingDone) {
      $("#welcomeDialog").showModal();
    }
  });
})(window);
