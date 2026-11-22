(function (global) {
  "use strict";

  const SEEN_STORAGE_KEY = "goni_seen_questions_v1";

  function loadSeenSet() {
    try {
      if (typeof localStorage === "undefined") return new Set();
      const raw = localStorage.getItem(SEEN_STORAGE_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch (e) {
      return new Set();
    }
  }

  function saveSeenSet(set) {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(set)));
    } catch (e) {
      // Ignore storage quota errors gracefully
    }
  }

  function getQuestionKey(q) {
    if (!q) return "";
    return q.prompt + (Array.isArray(q.options) ? "||" + q.options.join("|") : "");
  }

  function pickFromBank(bank, level, usedPrompts, spread, fallbackToAll) {
    if (!Array.isArray(bank) || bank.length === 0) return null;
    const lvl = Math.max(1, Math.min(10, level));
    const maxSpread = typeof spread === "number" ? spread : 2;
    const seen = loadSeenSet();

    let levelPool = bank.filter(function (q) {
      return Math.abs(q.level - lvl) <= maxSpread;
    });
    if (levelPool.length === 0 && fallbackToAll) {
      levelPool = bank.slice();
    }
    if (levelPool.length === 0) return null;

    // 1. Prefer questions not used in current round AND not seen in previous rounds
    let pool = levelPool.filter(function (q) {
      const key = getQuestionKey(q);
      return (!usedPrompts || !usedPrompts.has(key)) && !seen.has(key);
    });

    // 2. If all levelPool questions were seen before, reset seen history for this pool
    if (pool.length === 0) {
      levelPool.forEach(function (q) { seen.delete(getQuestionKey(q)); });
      pool = levelPool.filter(function (q) {
        const key = getQuestionKey(q);
        return !usedPrompts || !usedPrompts.has(key);
      });
    }

    // 3. Fallback if current round already exhausted levelPool
    if (pool.length === 0 && fallbackToAll) {
      pool = bank.filter(function (q) {
        const key = getQuestionKey(q);
        return !usedPrompts || !usedPrompts.has(key);
      });
    }
    if (pool.length === 0) {
      if (!fallbackToAll) return null;
      pool = levelPool;
    }

    const pick = pool[randInt(0, pool.length - 1)];
    const pickKey = getQuestionKey(pick);
    if (usedPrompts) usedPrompts.add(pickKey);
    seen.add(pickKey);
    saveSeenSet(seen);
    return pick;
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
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

  function makeNumericOptions(correctVal, spread) {
    const set = new Set([correctVal]);
    const s = spread || Math.max(3, Math.round(Math.abs(correctVal) * 0.25) + 2);
    let attempts = 0;
    while (set.size < 4 && attempts < 40) {
      attempts++;
      const offset = randInt(1, s) * (Math.random() < 0.5 ? -1 : 1);
      const candidate = correctVal + offset;
      if (candidate >= 0 || correctVal < 0) {
        set.add(candidate);
      }
    }
    while (set.size < 4) {
      set.add(correctVal + set.size + 1);
    }
    const list = shuffle(Array.from(set));
    return {
      options: list.map(String),
      answer: list.indexOf(correctVal)
    };
  }

  function generateMathQuestion(level, usedPrompts) {
    const lvl = Math.max(1, Math.min(10, level));
    const mathWordBank = global.GoniQuestionsData ? global.GoniQuestionsData.MATH_WORD_BANK : [];
    if (mathWordBank && mathWordBank.length > 0 && Math.random() < 0.3) {
      const pick = pickFromBank(mathWordBank, lvl, usedPrompts, 1, false);
      if (pick) {
        return {
          category: "math",
          type: "quiz",
          level: lvl,
          kicker: pick.kicker,
          prompt: pick.prompt,
          options: pick.options,
          answer: pick.answer,
          explanation: pick.explanation,
          timeLimit: 28
        };
      }
    }
    const useNumpad = Math.random() < 0.65;

    if (lvl <= 2) {
      const a = randInt(7, 25 * lvl);
      const b = randInt(5, 20 * lvl);
      const isAdd = Math.random() < 0.55;
      const big = Math.max(a, b) + 10;
      const small = Math.min(a, b);
      if (isAdd) {
        const ans = a + b;
        return buildMathObj(lvl, "სწრაფი შეკრება", `${a} + ${b} = ?`, ans, `${a} + ${b} = ${ans}.`, useNumpad, 18);
      } else {
        const ans = big - small;
        return buildMathObj(lvl, "სწრაფი გამოკლება", `${big} − ${small} = ?`, ans, `${big} − ${small} = ${ans}.`, useNumpad, 18);
      }
    }

    if (lvl <= 4) {
      const mode = randInt(1, 3);
      if (mode === 1) {
        const a = randInt(12, 55);
        const ans = randInt(8, 35);
        const total = a + ans;
        return buildMathObj(lvl, "გამოტოვებული რიცხვი", `${a} + ? = ${total}`, ans, `${total} − ${a} = ${ans}.`, useNumpad, 20);
      }
      if (mode === 2) {
        const a = randInt(3, 12);
        const b = randInt(4, 12);
        const ans = a * b;
        return buildMathObj(lvl, "გამრავლება", `${a} × ${b} = ?`, ans, `${a} × ${b} = ${ans}.`, useNumpad, 18);
      }
      const b = randInt(3, 11);
      const ans = randInt(4, 15);
      const total = b * ans;
      return buildMathObj(lvl, "გაყოფა", `${total} ÷ ${b} = ?`, ans, `${total} ÷ ${b} = ${ans}, რადგან ${b} × ${ans} = ${total}.`, useNumpad, 20);
    }

    if (lvl <= 7) {
      const mode = randInt(1, 3);
      if (mode === 1) {
        const a = randInt(4, 14);
        const b = randInt(3, 12);
        const c = randInt(10, 45);
        const ans = a * b + c;
        return buildMathObj(lvl, "მოქმედებათა რიგი", `${a} × ${b} + ${c} = ?`, ans, `ჯერ გამრავლება: ${a} × ${b} = ${a * b}, შემდეგ + ${c} = ${ans}.`, useNumpad, 22);
      }
      if (mode === 2) {
        const pctChoices = [10, 20, 25, 50];
        const pct = pctChoices[randInt(0, pctChoices.length - 1)];
        const base = randInt(2, 16) * 20;
        const ans = (pct * base) / 100;
        return buildMathObj(lvl, "პროცენტის გამოთვლა", `${base}-ის ${pct}% = ?`, ans, `${base} × ${pct} / 100 = ${ans}.`, useNumpad, 22);
      }
      // Compare two expressions (quiz only)
      const x1 = randInt(6, 15), y1 = randInt(4, 12);
      const x2 = randInt(6, 15), y2 = randInt(4, 12);
      const v1 = x1 * y1;
      const v2 = x2 * y2;
      if (v1 === v2) return generateMathQuestion(lvl);
      const prompt = `რომელი გამოსახულებაა უფრო დიდი?\nA: ${x1} × ${y1}   თუ   B: ${x2} × ${y2}`;
      const options = [`A (${x1} × ${y1})`, `B (${x2} × ${y2})`];
      const answer = v1 > v2 ? 0 : 1;
      return {
        category: "math",
        type: "quiz",
        level: lvl,
        kicker: "სწრაფი შედარება",
        prompt,
        options,
        answer,
        explanation: `${x1} × ${y1} = ${v1}, ხოლო ${x2} × ${y2} = ${v2}. უფრო დიდია ${v1 > v2 ? "A" : "B"}.`,
        timeLimit: 20
      };
    }

    // Level 8-10
    const mode = randInt(1, 3);
    if (mode === 1) {
      const a = randInt(12, 24);
      const b = randInt(4, 9);
      const c = randInt(3, 8);
      const ans = (a + b) * c;
      return buildMathObj(lvl, "ფრჩხილებიანი გამოსახულება", `(${a} + ${b}) × ${c} = ?`, ans, `ჯერ ფრჩხილებში: ${a} + ${b} = ${a + b}, შემდეგ × ${c} = ${ans}.`, useNumpad, 24);
    }
    if (mode === 2) {
      const pct = [15, 30, 40, 75][randInt(0, 3)];
      const base = randInt(3, 12) * 20;
      const ans = (pct * base) / 100;
      return buildMathObj(lvl, "პროცენტი", `${base}-ის ${pct}% = ?`, ans, `${base}-ის ${pct}% არის (${base} × ${pct}) ÷ 100 = ${ans}.`, useNumpad, 24);
    }
    const a = randInt(11, 25);
    const b = randInt(5, 14);
    const c = randInt(3, 12);
    const ans = a * b - c * 4;
    return buildMathObj(lvl, "კომპლექსური არითმეტიკა", `${a} × ${b} − ${c * 4} = ?`, ans, `${a} × ${b} = ${a * b}, გამოკლებული ${c * 4} უდრის ${ans}.`, useNumpad, 25);
  }

  function buildMathObj(level, kicker, expression, ans, explanation, useNumpad, timeLimit) {
    if (useNumpad) {
      return {
        category: "math",
        type: "numpad",
        level,
        kicker,
        prompt: "გამოთვალე პასუხი:",
        expression,
        answerValue: ans,
        explanation,
        timeLimit
      };
    }
    const { options, answer } = makeNumericOptions(ans);
    return {
      category: "math",
      type: "quiz",
      level,
      kicker,
      prompt: "აირჩიე სწორი პასუხი:",
      expression,
      options,
      answer,
      explanation,
      timeLimit
    };
  }

  function generateSequenceQuestion(level) {
    const lvl = Math.max(1, Math.min(10, level));
    let seq = [];
    let nextVal = 0;
    let explanation = "";

    if (lvl <= 3) {
      const start = randInt(2, 18);
      const step = randInt(2, 7 + lvl);
      for (let i = 0; i < 4; i++) seq.push(start + step * i);
      nextVal = start + step * 4;
      explanation = `ყოველი მომდევნო რიცხვი იზრდება +${step}-ით (${seq[3]} + ${step} = ${nextVal}).`;
    } else if (lvl <= 6) {
      const mode = randInt(1, 2);
      if (mode === 1) {
        // Increasing difference: +2, +4, +6, +8...
        let cur = randInt(2, 12);
        const baseStep = randInt(2, 4);
        seq.push(cur);
        for (let i = 1; i <= 3; i++) {
          cur += baseStep * i;
          seq.push(cur);
        }
        nextVal = cur + baseStep * 4;
        explanation = `სხვაობა ყოველ ნაბიჯზე იზრდება +${baseStep}-ით (+${baseStep}, +${baseStep * 2}, +${baseStep * 3}, +${baseStep * 4}). პასუხი: ${cur} + ${baseStep * 4} = ${nextVal}.`;
      } else {
        // Alternating +a, -b
        let cur = randInt(10, 25);
        const add = randInt(5, 11);
        const sub = randInt(2, 4);
        seq.push(cur);
        cur += add; seq.push(cur);
        cur -= sub; seq.push(cur);
        cur += add; seq.push(cur);
        nextVal = cur - sub;
        explanation = `კანონზომიერება მონაცვლეობს: +${add}, −${sub}. ბოლო ნაბიჯია ${cur} − ${sub} = ${nextVal}.`;
      }
    } else {
      const mode = randInt(1, 2);
      if (mode === 1) {
        // ×2 + k
        let cur = randInt(2, 5);
        const k = randInt(1, 3);
        seq.push(cur);
        for (let i = 0; i < 3; i++) {
          cur = cur * 2 + k;
          seq.push(cur);
        }
        nextVal = cur * 2 + k;
        explanation = `ყოველი წევრი მრავლდება 2-ზე და ემატება ${k} (${cur} × 2 + ${k} = ${nextVal}).`;
      } else {
        // Fibonacci-like
        const a = randInt(1, 5);
        const b = randInt(2, 7);
        seq = [a, b, a + b, a + 2 * b];
        nextVal = seq[2] + seq[3];
        explanation = `ყოველი მომდევნო რიცხვი წინა ორი რიცხვის ჯამია (${seq[2]} + ${seq[3]} = ${nextVal}).`;
      }
    }

    const { options, answer } = makeNumericOptions(nextVal, 10);
    return {
      category: "logic",
      type: "quiz",
      level: lvl,
      kicker: "რიცხვითი კანონზომიერება",
      prompt: "რა რიცხვი უნდა იყოს კითხვის ნიშნის ადგილას?",
      expression: `${seq.join(" , ")} , ?`,
      options,
      answer,
      explanation,
      timeLimit: 25
    };
  }

  function generateLogicQuestion(level, usedPrompts) {
    const lvl = Math.max(1, Math.min(10, level));
    const bank = global.GoniQuestionsData ? global.GoniQuestionsData.LOGIC_TEXT_BANK : [];

    if (bank && bank.length > 0 && Math.random() < 0.5) {
      const pick = pickFromBank(bank, lvl, usedPrompts, 2, false);
      if (pick) {
        return {
          category: "logic",
          type: "quiz",
          level: lvl,
          kicker: pick.kicker,
          prompt: pick.prompt,
          options: pick.options,
          answer: pick.answer,
          explanation: pick.explanation,
          timeLimit: 32
        };
      }
    }
    return generateSequenceQuestion(lvl);
  }

  function generateMemoryGridQuestion(level) {
    const lvl = Math.max(1, Math.min(10, level));
    const gridSize = lvl <= 3 ? 3 : lvl <= 7 ? 4 : 5;
    const totalCells = gridSize * gridSize;
    const targetCount = Math.min(totalCells - 2, Math.max(3, 2 + Math.ceil(lvl * 0.7)));
    const indices = shuffle(Array.from({ length: totalCells }, function (_, i) { return i; })).slice(0, targetCount);
    const showMs = Math.max(1150, 2100 - lvl * 90);

    return {
      category: "memory",
      type: "memory_grid",
      level: lvl,
      kicker: "მეხსიერების მატრიცა",
      prompt: `დაიმახსოვრე განათებული ${targetCount} უჯრა!`,
      gridSize,
      targets: indices,
      showMs,
      explanation: `სწორი პასუხისთვის საჭირო იყო ${targetCount} განათებული უჯრის ზუსტად აღდგენა.`,
      timeLimit: 22
    };
  }

  function generateStroopQuestion(level) {
    const lvl = Math.max(1, Math.min(10, level));
    const colors = [
      { name: "წითელი", hex: "#EF4444" },
      { name: "ლურჯი", hex: "#3B82F6" },
      { name: "მწვანე", hex: "#10B981" },
      { name: "ყვითელი", hex: "#EAB308" },
      { name: "იისფერი", hex: "#8B5CF6" }
    ];
    const wordIdx = randInt(0, colors.length - 1);
    let inkIdx = randInt(0, colors.length - 1);
    if (inkIdx === wordIdx) {
      inkIdx = (inkIdx + 1) % colors.length;
    }
    const wordColor = colors[wordIdx];
    const inkColor = colors[inkIdx];

    const opts = shuffle(colors.slice(0, 4).includes(inkColor) ? colors.slice(0, 4) : [inkColor, colors[0], colors[1], colors[2]].slice(0, 4));
    // Ensure unique 4 options including inkColor
    const uniqueOpts = [inkColor];
    for (const c of shuffle(colors)) {
      if (uniqueOpts.length < 4 && c.name !== inkColor.name) {
        uniqueOpts.push(c);
      }
    }
    const finalOpts = shuffle(uniqueOpts);

    return {
      category: "memory",
      type: "stroop",
      level: lvl,
      kicker: "ყურადღების ფოკუსი",
      prompt: "რა ფერით არის დაწერილი სიტყვა? (არ წაიკითხო ტექსტი, შეხედე ფერს!)",
      stroopText: wordColor.name,
      stroopColor: inkColor.hex,
      options: finalOpts.map(function (c) { return c.name; }),
      answer: finalOpts.findIndex(function (c) { return c.name === inkColor.name; }),
      explanation: `სიტყვა ეწერა „${wordColor.name}“, მაგრამ შრიფტის ფერი იყო ${inkColor.name}.`,
      timeLimit: Math.max(10, 18 - Math.floor(lvl / 2))
    };
  }

  function generateOddSymbolQuestion(level) {
    const lvl = Math.max(1, Math.min(10, level));
    const pairs = [
      ["◆", "◇"],
      ["●", "○"],
      ["▲", "△"],
      ["■", "□"],
      ["★", "☆"],
      ["✦", "✧"],
      ["◈", "◇"],
      ["⬟", "⬠"]
    ];
    const pair = pairs[randInt(0, pairs.length - 1)];
    const gridSize = lvl <= 4 ? 3 : 4;
    const total = gridSize * gridSize;
    const oddIndex = randInt(0, total - 1);
    const cells = Array.from({ length: total }, function (_, idx) {
      return idx === oddIndex ? pair[1] : pair[0];
    });

    return {
      category: "memory",
      type: "odd_symbol",
      level: lvl,
      kicker: "ყურადღების სკანერი",
      prompt: "იპოვე განსხვავებული სიმბოლო ბადეში!",
      gridSize,
      cells,
      oddIndex,
      explanation: `განსხვავებული სიმბოლო (${pair[1]}) მდებარეობდა მე-${oddIndex + 1} უჯრაში.`,
      timeLimit: 16
    };
  }

  function generateMemoryQuestion(level) {
    const roll = Math.random();
    if (roll < 0.45) return generateMemoryGridQuestion(level);
    if (roll < 0.75) return generateStroopQuestion(level);
    return generateOddSymbolQuestion(level);
  }

  function generateVerbalQuestion(level, usedPrompts) {
    const lvl = Math.max(1, Math.min(10, level));
    const bank = global.GoniQuestionsData ? global.GoniQuestionsData.VERBAL_BANK : [];
    const pick = pickFromBank(bank, lvl, usedPrompts, 2, true);
    return {
      category: "verbal",
      type: "quiz",
      level: lvl,
      kicker: pick.kicker,
      prompt: pick.prompt,
      options: pick.options,
      answer: pick.answer,
      explanation: pick.explanation,
      timeLimit: 28
    };
  }

  function generateRound(category, level, count) {
    const used = new Set();
    const questions = [];
    for (let i = 0; i < (count || 5); i++) {
      if (category === "math") questions.push(generateMathQuestion(level, used));
      else if (category === "logic") questions.push(generateLogicQuestion(level, used));
      else if (category === "memory") questions.push(generateMemoryQuestion(level));
      else questions.push(generateVerbalQuestion(level, used));
    }
    return questions;
  }

  function generateDiagnosticSet() {
    const used = new Set();
    return [
      generateMathQuestion(3, used),
      generateMathQuestion(6, used),
      generateLogicQuestion(3, used),
      generateLogicQuestion(6, used),
      generateMemoryGridQuestion(3),
      generateStroopQuestion(6),
      generateVerbalQuestion(3, used),
      generateVerbalQuestion(6, used)
    ];
  }

  global.GoniGenerators = {
    generateRound,
    generateDiagnosticSet
  };
})(window);
