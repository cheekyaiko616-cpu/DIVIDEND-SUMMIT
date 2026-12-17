// ブラウザの中で動く操作テスト（tools/test_ui.js が、アプリの1ファイル版の後ろに付けて動かす）。実際にボタンを押し、入力し、結果を確かめる
(async function () {
  const R = [],
    errs = [],
    PH = window.__PHASE || "main";
  const ok = (name, cond, info) => R.push([name, !!cond, info === undefined ? "" : String(info)]);
  window.addEventListener("error", (e) => errs.push("error: " + e.message));
  window.addEventListener("unhandledrejection", (e) => errs.push("rejection: " + e.reason));
  const origErr = console.error;
  console.error = (...a) => {
    errs.push("console.error: " + a.join(" "));
    origErr.apply(console, a);
  };
  const q = (s, r) => (r || document).querySelector(s),
    qa = (s, r) => [...(r || document).querySelectorAll(s)];
  const go = (t) => showTab(t);
  const typeIn = (id, v) => {
    const e = $(id);
    e.dispatchEvent(new Event("focus"));
    e.value = v;
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("blur"));
  };
  const pick = (id, v) => {
    const e = $(id);
    e.value = v;
    e.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const act = (i) => q('[data-act="' + i + '"]').click();
  const stored = () => JSON.parse(localStorage.getItem("mountain-v1") || "null");
  const text = (sel) => (q(sel) ? q(sel).textContent : "");
  const sheetOpen = () => !$("sheet").hidden;
  const blank = () => {
    localStorage.clear();
    state = DEFAULT_STATE();
    savedText = "";
    MV.focus = null;
    closeSheet();
    go("mountain");
  };
  const addHolding = (o) => {
    go("holdings");
    $("hAdd").click();
    if (o.type) pick("hType", o.type);
    if (o.acc) pick("hAcc", o.acc);
    if (o.mkt) pick("hMkt", o.mkt);
    typeIn("hName", o.name);
    typeIn("hShares", o.shares);
    typeIn(
      "hAvg",
      o.avg !== undefined ? o.avg : (Number(o.cost) / Number(o.shares)) * (o.type === "index" ? 10000 : 1),
    );
    if (o.dps !== undefined && o.type !== "index") typeIn("hDps", o.dps);
    (o.months || []).forEach((m) => {
      qa("#hMonths input")[m - 1].checked = true;
    });
    act(0);
  };
  const overflow = () => {
    const bad = [];
    ["mountain", "holdings", "analysis", "log", "settings"].forEach((t) => {
      go(t);
      const m = $("main");
      if (m.scrollWidth > m.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1)
        bad.push(t + ":" + m.scrollWidth + ">" + m.clientWidth);
    });
    return bad;
  };

  // ===== 性能（実時間で測る別の実行） =====
  if (PH === "perf") {
    blank();
    const s = DEFAULT_STATE();
    s.goal.deadline = "2030-12";
    s.goal.start = "2020-01";
    for (let i = 0; i < 200; i++)
      s.holdings.push(
        cleanHolding({
          id: "h" + i,
          name: "銘柄" + i,
          type: i % 5 ? "stock" : "index",
          account: ["nisa_growth", "nisa_tsumitate", "specific"][i % 3],
          market: ["jp", "us", "fund"][i % 3],
          sector: "S" + (i % 12),
          shares: 100 + i,
          cost: 300000 + i * 1000,
          value: 350000 + i * 1000,
          dps: 50 + (i % 40),
          months: [3, 9],
        }),
      );
    for (let i = 0; i < 5000; i++)
      s.logs.push({
        id: "l" + i,
        month: idxYm(ymIdx("2020-01") + (i % 80)),
        hid: "h" + (i % 200),
        amount: 10000,
        shares: 1,
      });
    state = sanitize(s);
    const t = (fn) => {
      const a = performance.now();
      fn();
      return Math.round(performance.now() - a);
    };
    const ms = {
      山: t(renderMountain),
      銘柄: t(renderHoldings),
      分析円: t(() => {
        AN.chart = "pie";
        renderAnalysis();
      }),
      分析ツリー: t(() => {
        AN.chart = "tree";
        renderAnalysis();
      }),
      記録: t(renderLog),
      保存: t(save),
    };
    Object.keys(ms).forEach((k) =>
      ok("性能：200銘柄・5,000件の記録で " + k + " を描く", ms[k] < 400, ms[k] + "ms"),
    );
    ok("性能：一覧は上限100件の記録だけ描く", qa("[data-l]", $("v-log")).length === 100);
    return finish();
  }

  // ===== 再起動（保存したデータが残るか） =====
  if (PH === "reload") {
    const st = stored();
    ok(
      "再起動：保存したデータが残っている",
      st && st.holdings.length === 2 && st.logs.length === 1,
      st && st.holdings.length,
    );
    ok("再起動：山の画面に前回の数字が出る", /%/.test(text("#v-mountain .big")), text("#v-mountain .big"));
    go("holdings");
    ok("再起動：銘柄の一覧が出る", qa("[data-h]").length === 2);
    go("log");
    ok("再起動：記録の一覧が出る", qa("[data-l]").length === 1);
    ok("再起動：エラーなし", errs.length === 0, errs.join("|"));
    return finish();
  }

  // ===== 1. 起動・空の状態 =====
  blank();
  ok("起動：5つのタブ", qa("#tabs button").length === 5);
  ok("起動：山の画面に登録の案内だけが出る", !!$("mGo") && !q("#v-mountain .sg"));
  ok("起動：ヘッダーにアプリ名", /Divsummit/.test(text("header")));
  ok("起動：lang=ja", document.documentElement.lang === "ja");
  go("analysis");
  ok("空の分析：案内が出てエラーにならない", /登録/.test(text("#v-analysis")));
  go("log");
  $("navAdd").click();
  ok("空の記録：先に銘柄の登録を促し、画面は開かない", !sheetOpen() && /先に銘柄/.test(text("#toast")));
  go("holdings");
  ok("空の銘柄：一覧は空の表示", /銘柄がありません/.test(text("#v-holdings")));

  // ===== 2. 銘柄の登録（入力チェック・桁区切り・保存） =====
  $("hAdd").click();
  ok("銘柄の登録：全画面で開く", sheetOpen() && !!q(".sheet-f"));
  act(0);
  ok(
    "入力チェック：名前が空だとエラー表示で閉じない",
    sheetOpen() && !q('[data-f="hName"] .err').hidden && !q('[data-f="hShares"] .err').hidden,
  );
  typeIn("hName", "架空A");
  ok("入力チェック：入力するとエラーが消える", q('[data-f="hName"] .err').hidden);
  typeIn("hShares", "１，２００");
  ok("入力：全角数字・カンマを読める", $("hShares").value === "1,200", $("hShares").value);
  $("hShares").dispatchEvent(new Event("focus"));
  ok("入力：押すと桁区切りが外れて直しやすい", $("hShares").value === "1200");
  typeIn("hShares", "200");
  typeIn("hAvg", "3000");
  ok("入力：単価は小数も入れられる", $("hAvg").value === "3000");
  typeIn("hDps", "100.5");
  ok("入力：配当は小数を許す", $("hDps").value === "100.5");
  typeIn("hDps", "100");
  const nxt = $("hName");
  let prevented = false;
  nxt.addEventListener(
    "keydown",
    (e) => {
      prevented = e.defaultPrevented;
    },
    { once: true },
  );
  nxt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  ok("入力：Enterで次の欄へ（改行や送信をしない）", prevented);
  qa("#hMonths input")[5].checked = true;
  qa("#hMonths input")[11].checked = true;
  act(0);
  ok("登録：保存して画面が閉じる", !sheetOpen());
  ok(
    "登録：端末に保存された",
    stored() &&
      stored().holdings.length === 1 &&
      stored().holdings[0].shares === 200 &&
      stored().holdings[0].months.join() === "6,12",
  );
  ok("登録：一覧に出る", qa("[data-h]").length === 1);
  addHolding({
    name: "架空B",
    acc: "specific",
    mkt: "us",
    shares: "100",
    cost: "340000",
    dps: "145",
    months: [4, 10],
  });
  addHolding({
    name: "全世界インデックス",
    type: "index",
    acc: "nisa_tsumitate",
    shares: "480000",
    cost: "480000",
  });
  ok("登録：3銘柄", state.holdings.length === 3);
  ok(
    "登録：インデックスは配当0・市場は投信",
    state.holdings[2].dps === 0 && state.holdings[2].market === "fund",
  );
  $("hAdd").click();
  pick("hType", "index");
  ok(
    "種類：インデックスにすると配当の欄を隠し、単位が口に変わる",
    $("hDpsW").hidden && /口/.test(text('[data-f="hShares"] label')),
  );
  closeSheet();
  ok(
    "計算：年間の手取り配当（NISA非課税＋米国株の特定口座は米国10%と20.315%引き）",
    Math.abs(annualTotal(state) - (20000 + 14500 * 0.79685 * 0.9)) < 0.01,
    annualTotal(state),
  );

  // ===== 3. 山の画面：10分割バー・目標の切り替え =====
  go("mountain");
  ok("山：10分割のバー", qa(".sg").length === 10);
  const nxP = nextMilestone(state).p;
  ok(
    "山：初期は次の合目が選ばれている",
    q(".sg.on").dataset.v === String(nxP),
    q(".sg.on") && q(".sg.on").dataset.v,
  );
  ok(
    "山：現在地の分だけ区間が塗られる（届いた区間は100%・次の区間は途中）",
    qa(".sg i")[0].style.width === "100%" &&
      /^\d/.test(qa(".sg i")[2].style.width) &&
      parseFloat(qa(".sg i")[2].style.width) > 0 &&
      parseFloat(qa(".sg i")[2].style.width) < 100,
    qa(".sg i")
      .map((i) => i.style.width)
      .join(),
  );
  q('.sg[data-v="80"]').click();
  ok(
    "山：区間を1回押すと、その%の目標に切り替わる",
    /80%の目標/.test(text("#v-mountain")) &&
      /月 8,000円/.test(text("#v-mountain")) &&
      q(".sg.on").dataset.v === "80",
  );
  q('.sg[data-v="10"]').click();
  ok(
    "山：届いている合目は月だけを表示（「達成」の文字なし）",
    !/達成/.test(text("#v-mountain")) && /10%の目標/.test(text("#v-mountain")),
  );
  ok("山：「達成」の文字が山の画面のどこにもない", !/達成/.test($("v-mountain").textContent));
  MV.focus = null;
  renderMountain();
  ok("山：開き直すと次の合目に戻る", q(".sg.on").dataset.v === String(nxP));
  ok("山：計画が未設定のときはグラフを出さない", !q("svg.lc"));
  ok(
    "ホーム：「頂上」「合目」「元本」の言葉がどこにもない",
    !/頂上|合目|元本/.test($("v-mountain").textContent),
  );
  ok("ホーム：割合の意味を示す見出しがある", /目標に対する割合/.test(text("#v-mountain")));
  ok(
    "ホーム：細かい数字は「くわしく」の中にある",
    !!q("#v-mountain details.more") &&
      !q("#v-mountain details.more").open &&
      /投資額/.test(q("#v-mountain details.more").textContent),
  );
  {
    const xs = (c) => {
      const e = q("#v-mountain svg.lc polyline." + c);
      return e
        ? e
            .getAttribute("points")
            .split(" ")
            .map((p) => parseFloat(p))
        : [];
    };
    const pl = xs("plan"),
      fc = xs("fc"),
      ac = xs("act");
    ok(
      "グラフ：実績・予測の線が、設定した期間（計画の右端）を超えない",
      !pl.length ||
        (Math.max(...fc, 0) <= Math.max(...pl) + 0.5 && Math.max(...ac, 0) <= Math.max(...pl) + 0.5),
    );
    const ts = qa("#v-mountain svg.lc text.lb").filter((e) => e.getAttribute("y") > 190),
      bs = ts.map((e) => e.getBoundingClientRect());
    ok(
      "グラフ：下の日付の文字が重ならない",
      bs.every((a, i) => bs.every((b, j) => i >= j || a.right <= b.left + 0.5 || b.right <= a.left + 0.5)),
    );
    ok(
      "グラフ：予測の線は凡例と同じ色（実績と別の色）",
      !pl.length ||
        getComputedStyle(q("#v-mountain svg.lc polyline.fc") || document.body).stroke !==
          getComputedStyle(q("#v-mountain svg.lc polyline.act")).stroke,
    );
  }
  ok("ホーム：「目標まで」と「あと」が重複しない", !/目標まで（年間）/.test(text("#v-mountain")));

  {
    go("holdings");
    const base = state.holdings.length; // 銘柄名が長くても、右の金額（円）は2段にならない
    state.holdings.push(
      cleanHolding({ id: "tmpA", name: "短い", shares: 100, avg: 1000, price: 1200 }),
      cleanHolding({
        id: "tmpB",
        name: "とても長い名前の銘柄ファンド・インデックス・オープン（為替ヘッジなし）",
        ticker: "ABCDEFG",
        shares: 100,
        avg: 1000,
        price: 1234567,
      }),
    );
    renderHoldings();
    const hA = q('[data-h="tmpA"] .r').getBoundingClientRect().height,
      hB = q('[data-h="tmpB"] .r').getBoundingClientRect().height,
      w = q('[data-h="tmpB"] .r').scrollWidth <= q('[data-h="tmpB"] .r').clientWidth + 1;
    ok("銘柄：名前が長くても、右の金額は1段のまま", Math.abs(hA - hB) < 1 && w);
    state.holdings.length = base;
    renderHoldings();
  }

  // ===== 4. 設定：目標・期間・税 =====
  go("settings");
  ok("設定：項目の一覧", qa("[data-s]").length === 7);
  {
    const bad = []; // 文字が枠の上下中央にあるか（ボタン・ピル・チップ・バッジ・目盛り）
    const chk = () =>
      document
        .querySelectorAll("button:not([hidden]), .pill, .chip, .badge, .sg, .tabs button, #tabs button")
        .forEach((e) => {
          const r = e.getBoundingClientRect();
          if (r.height < 14 || !e.textContent.trim() || e.closest("[hidden]") || r.width === 0) return;
          const g = document.createRange();
          g.selectNodeContents(e);
          const t = g.getBoundingClientRect();
          if (!t.height) return;
          const cs = getComputedStyle(e);
          if (e.classList.contains("bc") || (cs.display === "block" && e.querySelector(".row"))) return; // 行ボタンは左寄せの複数行
          const d = Math.abs((t.top + t.bottom) / 2 - (r.top + r.bottom) / 2);
          if (d > 2.5)
            bad.push(
              (e.className || e.id || e.tagName) +
                ":" +
                e.textContent.trim().slice(0, 8) +
                ":" +
                d.toFixed(1),
            );
        });
    ["mountain", "holdings", "analysis", "log", "settings"].forEach((t) => {
      go(t);
      chk();
    });
    AN.chart = "bar";
    go("analysis");
    renderAnalysis();
    chk();
    AN.chart = "pie";
    renderAnalysis();
    go("mountain");
    ok(
      "文字の位置：ボタン・ピル・バッジの文字が枠の上下中央（" + bad.slice(0, 4).join(" / ") + "）",
      bad.length === 0,
    );
  }
  {
    const bad2 = []; // 同じカードの中で、右寄せの数字（.r）の右端がそろっているか
    const chk2 = (tag) =>
      document.querySelectorAll(".card").forEach((c) => {
        if (c.closest("[hidden]")) return;
        const rs = [
          ...c.querySelectorAll(":scope > .row > .r, :scope > button > .row > .r, :scope > .row .r"),
        ].filter((e) => e.textContent.trim() && e.getBoundingClientRect().width > 0);
        if (rs.length < 2) return;
        const es = rs.map((e) => {
            const g = document.createRange();
            g.selectNodeContents(e);
            return g.getBoundingClientRect().right;
          }),
          mx = Math.max(...es),
          mn = Math.min(...es);
        if (mx - mn > 2.5)
          bad2.push(tag + ":" + c.textContent.trim().slice(0, 10) + ":" + (mx - mn).toFixed(1));
      });
    ["mountain", "holdings", "analysis", "log", "settings"].forEach((t) => {
      go(t);
      chk2(t);
    });
    go("mountain");
    ok(
      "文字の位置：同じカードの右寄せの数字は右端がそろう（" + bad2.slice(0, 4).join(" / ") + "）",
      bad2.length === 0,
    );
  }
  {
    go("holdings");
    ok(
      "銘柄：初めの並び順は配当額順",
      $("hSort").value === "div" && /円\/年/.test(q("#v-holdings .card .r").textContent),
    );
    pick("hSort", "div");
    ok("銘柄：配当額順は右に年間配当", /円\/年/.test(q("#v-holdings .card .r").textContent));
    pick("hSort", "yield");
    ok("銘柄：利回り順は右に利回り%", /%$/.test(q("#v-holdings .card .r").firstChild.textContent.trim()));
    pick("hSort", "added");
    go("mountain");
  }
  {
    const bad3 = []; // カードの中の文字は、上・下・左の余白がほぼ同じ（中心にそろう）
    const gaps = (c) => {
      const r = c.getBoundingClientRect(),
        w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
      let t = 1e9,
        b = -1e9,
        l = 1e9,
        n;
      while ((n = w.nextNode())) {
        if (!n.textContent.trim() || n.parentElement.closest("[hidden]")) continue;
        const g = document.createRange();
        g.selectNodeContents(n);
        [...g.getClientRects()].forEach((x) => {
          if (x.width < 1) return;
          t = Math.min(t, x.top);
          b = Math.max(b, x.bottom);
          l = Math.min(l, x.left);
        });
      }
      return t > 1e8 ? null : { top: t - r.top, bot: r.bottom - b, left: l - r.left };
    };
    ["mountain", "holdings", "analysis", "log", "settings"].forEach((t) => {
      go(t);
      document.querySelectorAll("#v-" + t + " > .card").forEach((c) => {
        const g = c.querySelector("svg, canvas, .seg") ? null : gaps(c);
        if (!g || c.getBoundingClientRect().width < 1) return;
        if (Math.abs(g.top - g.bot) > 4 || Math.abs(g.top - g.left) > 5 || Math.abs(g.bot - g.left) > 5)
          bad3.push(
            t +
              ":" +
              c.textContent.trim().slice(0, 8) +
              " 上" +
              g.top.toFixed(0) +
              "/下" +
              g.bot.toFixed(0) +
              "/左" +
              g.left.toFixed(0),
          );
      });
    });
    go("mountain");
    ok(
      "余白：カード内の文字の上・下・左の余白がそろう（" + bad3.slice(0, 6).join(" ; ") + "）",
      bad3.length === 0,
    );
  }
  {
    const mx = [],
      pk2 = (k, v) => {
        $(k).value = v;
        $(k).dispatchEvent(new Event("change"));
      }; // 分析：どのグラフでも、スマホ1画面（約640px）に収まる
    go("analysis");
    [
      ["pie", "name"],
      ["pie", "sector"],
      ["tree", "name"],
      ["bar", ""],
      ["trend", ""],
    ].forEach((c) => {
      pk2("aChart", c[0]);
      if (c[1]) q('#aMode [data-v="' + c[1] + '"]').click();
      mx.push(c[0] + ":" + Math.round($("v-analysis").getBoundingClientRect().height));
    });
    ok(
      "分析：どのグラフも1画面に収まる（" + mx.join(" ") + "）",
      mx.every((x) => Number(x.split(":")[1]) <= 570),
    );
    pk2("aChart", "pie");
    go("mountain");
  }
  {
    go("holdings");
    const m = q("main");
    ok(
      "銘柄：上のボタンは固定で、一覧だけスクロールする",
      getComputedStyle(m).overflowY === "hidden" &&
        getComputedStyle(q("#v-holdings .body")).overflowY === "auto",
    );
    go("log");
    ok(
      "記録：上のボタンは固定で、一覧だけスクロールする",
      getComputedStyle(m).overflowY === "hidden" && getComputedStyle(q("#v-log .body")).overflowY === "auto",
    );
    go("mountain");
  }
  {
    go("mountain");
    ok(
      "ホーム：割合とグラフは横スライドで切り替わる（2枚・点2つ）",
      qa("#mPager .pg").length === (planInfo(state) ? 2 : 1) &&
        qa("#mDots button").length === (planInfo(state) ? 2 : 0) &&
        getComputedStyle($("mPager")).scrollSnapType.includes("x"),
    );
    ok(
      "ホーム：スライドの1枚目は目標に対する割合、2枚目はグラフ",
      (/目標に対する割合/.test(qa("#mPager .pg")[0].textContent) && !planInfo(state)) ||
        !!qa("#mPager .pg")[1].querySelector("svg"),
    );
    go("holdings");
    pick("hFlt", "nisa_growth");
    const accs = qa("#v-holdings [data-h]").map(
      (el) => state.holdings.find((h) => h.id === el.dataset.h).account,
    );
    ok("銘柄：口座で絞り込める", accs.length > 0 && accs.every((x) => x === "nisa_growth"), accs.join());
    pick("hFlt", "all");
    ok("銘柄：口座を全てに戻せる", qa("#v-holdings [data-h]").length > accs.length);
    go("mountain");
  }
  {
    go("mountain");
    state.holdings.forEach((h) => {
      h.valueAt = "";
    });
    renderMountain();
    const hh = Math.round($("v-mountain").getBoundingClientRect().height); // 知らせが出ている最悪の状態でも、「くわしく」まで1画面（約600px）
    ok(
      "ホーム：「くわしく」まで1画面に収まる（高さ " + hh + "px）",
      hh <= 600 && !!q("#v-mountain details.more summary"),
    );
    state.holdings.forEach((h) => {
      h.valueAt = todayStr();
    });
    renderMountain();
  }
  {
    go("mountain");
    const dt = q("#v-mountain details.more");
    dt.open = false;
    ok("ホーム：「くわしく」を開くまでスクロールしない", getComputedStyle(q("main")).overflowY === "hidden");
    dt.open = true;
    ok("ホーム：「くわしく」を開くとスクロールできる", getComputedStyle(q("main")).overflowY === "auto");
    dt.open = false;
  }
  {
    go("holdings");
    const gh = state.holdings.find((h) => h.shares > 0 && h.type === "stock"),
      s0 = gh.shares;
    q('[data-h="' + gh.id + '"]').click();
    typeIn("hGoalS", String(s0 + 10));
    typeIn("hGoalL", String(s0 + 50));
    act(0);
    ok("目標株数：短期・長期を保存できる", gh.goalS === s0 + 10 && gh.goalL === s0 + 50);
    ok(
      "目標株数：一覧には出さない（メモとして残すだけ）",
      !/目標|まであと/.test(q('[data-h="' + gh.id + '"]').textContent),
    );
    gh.shares = s0;
    gh.goalS = 0;
    gh.goalL = 0;
    save();
    go("mountain");
  }
  {
    const fx = ["mountain", "analysis", "holdings", "log", "settings"].every((t) => {
      go(t);
      const h = q("header").getBoundingClientRect(),
        n = q("#tabs").getBoundingClientRect();
      return h.top === 0 && Math.abs(n.bottom - innerHeight) < 1;
    });
    ok(
      "上の帯と下のナビはどの画面でも動かない（位置固定・なぞり無効）",
      fx &&
        getComputedStyle(document.body).position === "fixed" &&
        getComputedStyle(q("header")).touchAction === "none" &&
        getComputedStyle(q("#tabs")).touchAction === "none",
    );
    go("mountain");
  }
  {
    go("holdings");
    const stk = state.holdings.find((h) => h.shares > 0 && h.dps > 0 && !h.nodiv);
    pick("hSort", "div");
    ok(
      "銘柄：配当額順は、右の下に配当単価",
      new RegExp("単価 " + stk.dps.toLocaleString()).test(q('[data-h="' + stk.id + '"]').textContent),
    );
    pick("hSort", "sector");
    ok(
      "銘柄：セクター順は、評価額の下にセクター",
      /円/.test(q('[data-h="' + stk.id + '"] .r').firstChild.textContent) &&
        q('[data-h="' + stk.id + '"] .r .sub').textContent.trim() === (stk.sector || "—"),
    );
    const fd = {
      id: "tFund",
      name: "テスト投信",
      type: "index",
      account: "nisa_growth",
      market: "jp",
      shares: 10,
      cost: 1000,
      value: 1000,
      avg: 1000,
      price: 1000,
      nodiv: true,
      prio: 1,
      months: [],
      dps: 0,
      sector: "",
      benefit: 0,
      threshold: 0,
    };
    state.holdings.push(sanitize({ holdings: [fd] }).holdings[0]);
    pick("hSort", "prio");
    const names = qa("#v-holdings [data-h]").map((e) => e.textContent),
      fi = names.findIndex((t) => /テスト投信/.test(t));
    ok(
      "銘柄：配当除外の投信は優先度を表示せず、最低ランクで並ぶ",
      fi >= 0 &&
        !/優先/.test(names[fi]) &&
        names.slice(fi + 1).every((t) => /テスト投信|売却済み/.test(t) || /優先 低/.test(t)),
    );
    state.holdings = state.holdings.filter((h) => h.id !== "tFund");
    pick("hSort", "added");
    go("mountain");
  }
  {
    go("settings");
    const a0 = annualTotal(state);
    ok("設定：米国株の配当は現地税引後が標準", state.goal.usLocalTax === true);
    q('[data-s="tax"]').click();
    pick("gUs", "0");
    act(0);
    const a1 = annualTotal(state);
    ok("設定：米国株を税引前にすると年間配当が増える", a1 > a0 && state.goal.usLocalTax === false);
    q('[data-s="tax"]').click();
    pick("gUs", "1");
    act(0);
    ok("設定：現地税引後に戻すと元の値", Math.abs(annualTotal(state) - a0) < 0.01);
    const us = cleanHolding({
      id: "tUs",
      name: "控除試験",
      type: "stock",
      market: "us",
      account: "specific",
      shares: 100,
      avg: 100,
      dps: 100,
    });
    state.holdings.push(us);
    const b0 = annualTotal(state);
    q('[data-s="tax"]').click();
    ok("設定：外国税額控除の選択がある（既定はなし）", $("gCr").value === "0");
    pick("gCr", "1");
    act(0);
    const b1 = annualTotal(state);
    ok(
      "設定：控除ありにすると、特定口座の米国株の手取りが増える（71.7%→79.7%）",
      state.goal.usCredit === true &&
        b1 > b0 &&
        Math.abs(netDividend(us, state.goal) - 10000 * 0.79685) < 0.01,
    );
    q('[data-s="tax"]').click();
    pick("gCr", "0");
    act(0);
    ok("設定：控除なしに戻すと元の値", Math.abs(annualTotal(state) - b0) < 0.01);
    state.holdings = state.holdings.filter((h) => h.id !== "tUs");
    save();
    go("mountain");
  }
  {
    go("holdings");
    $("hAdd").click();
    typeIn("hName", "テストUSD");
    pick("hMkt", "us");
    ok("ドル入力：米国株だけ通貨の選択が出る", !$("hUsW").hidden);
    pick("hMkt", "jp");
    ok("ドル入力：日本株では通貨の選択が出ない", $("hUsW").hidden);
    pick("hMkt", "us");
    ok("ドル入力：円のときは為替欄を出さない", q('[data-f="hFx"]').hidden);
    pick("hCur", "usd");
    ok(
      "ドル入力：ドルにすると為替欄が出て、単位がドルになる",
      !q('[data-f="hFx"]').hidden && q('[data-f="hAvg"] .unit').textContent === "ドル",
    );
    typeIn("hShares", "10");
    typeIn("hAvg", "100");
    typeIn("hPrice", "120");
    typeIn("hDps", "2");
    act(0);
    ok(
      "ドル入力：為替が空だと保存できない",
      sheetOpen() && !state.holdings.some((h) => h.name === "テストUSD"),
    );
    typeIn("hFx", "150");
    act(0);
    const u = state.holdings.find((h) => h.name === "テストUSD");
    ok(
      "ドル入力：円に直して保存される（取得150円×100…）",
      !!u &&
        u.usd &&
        u.avg === 15000 &&
        u.price === 18000 &&
        u.dps === 300 &&
        u.cost === 150000 &&
        u.value === 180000 &&
        u.avgU === 100 &&
        u.fx === 150,
    );
    q('[data-h="' + u.id + '"]').click();
    ok(
      "ドル入力：直すときはドルの値が出る",
      $("hAvg").value === "100" &&
        $("hPrice").value === "120" &&
        $("hDps").value === "2" &&
        $("hFx").value === "150" &&
        $("hCur").value === "usd",
    );
    typeIn("hFx", "160");
    act(0);
    ok(
      "ドル入力：為替を変えると円の値が変わる",
      u.avg === 16000 && u.price === 19200 && u.dps === 320 && u.avgU === 100,
    );
    {
      const f0 = window.fetch,
        d0 = state.fx;
      let calls = 0; // 為替の自動更新（通信は見本の返事に差し替える）
      window.fetch = () => {
        calls++;
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ rates: { JPY: 158.5 } }) });
      };
      state.fx = { r: 0, at: "" };
      const r1 = await updateFx(false);
      ok(
        "為替：今日まだなら取りに行き、ドル建ての円の値が変わる",
        r1 &&
          calls === 1 &&
          state.fx.r === 158.5 &&
          u.fx === 158.5 &&
          u.avg === 15850 &&
          u.price === 19020 &&
          u.dps === 317 &&
          u.avgU === 100,
      );
      const r2 = await updateFx(false);
      ok("為替：同じ日にはもう取りに行かない", !r2 && calls === 1);
      window.fetch = () => Promise.reject(new Error("offline"));
      const r3 = await updateFx(true);
      ok(
        "為替：つながらないときは前のレートのまま・エラーを出さない",
        !r3 && state.fx.r === 158.5 && u.fx === 158.5,
      );
      window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ rates: {} }) });
      ok("為替：変な結果は使わない", !(await updateFx(true)) && state.fx.r === 158.5);
      go("settings");
      ok("設定：為替の行に円と日付が出る", /158\.50円/.test(text("#v-settings")));
      window.fetch = f0;
      applyFx(state, 160, todayStr());
      state.fx = d0;
      save();
      go("holdings");
    }
    {
      go("holdings");
      $("hAdd").click();
      pick("hType", "etf");
      const yr = thisYear(),
        yb = qa("#hAy button");
      ok(
        "ETF：種類にETFが選べて、月別実績の欄が出る",
        !$("hEtfW").hidden && qa("#hAct .fld").length === 12 && yb.length === 3,
      );
      pick("hType", "stock");
      ok("ETF：個別株に戻すと月別実績の欄は消える", $("hEtfW").hidden && !$("hDpsW").hidden);
      pick("hType", "etf");
      typeIn("hName", "テストETF");
      pick("hMkt", "us");
      ok(
        "ETF：米国にすると入力がドルになる",
        $("hCur").value === "usd" && q('[data-f="hA1"] .unit').textContent === "ドル",
      );
      pick("hAcc", "specific");
      typeIn("hFx", "150");
      typeIn("hShares", "100");
      typeIn("hAvg", "50");
      typeIn("hPrice", "60");
      yb[1].click();
      typeIn("hA3", "0.5");
      typeIn("hA6", "0.3");
      typeIn("hA9", "0.4");
      typeIn("hA12", "0.6");
      ok(
        "ETF：前の年の合計が出る",
        text("#hActSum").includes(yr - 1 + "年の合計") && text("#hActSum").includes("1.8ドル"),
      );
      ok(
        "ETF：前の年の実績があると、配当の入力欄（年間配当・月）は隠れる",
        $("hDpsW").hidden &&
          $("hMonW").hidden &&
          text("#hActSum").includes("今年の予想（" + (yr - 1) + "年の実績）"),
      );
      yb[2].click();
      typeIn("hA3", "0.7");
      ok(
        "ETF：年を切り替えても入力が残る・今年の合計が出る",
        text("#hActSum").includes(yr + "年の合計") && text("#hActSum").includes("0.7ドル"),
      );
      yb[1].click();
      ok("ETF：前の年に戻ると、入れた値が出る", $("hA3").value === "0.5" && $("hA12").value === "0.6");
      act(0);
      const e = state.holdings.find((h) => h.name === "テストETF");
      ok(
        "ETF：保存で、前の年の実績が年間配当・配当月・円換算（ドル×為替）になる",
        !!e &&
          e.etf &&
          e.type === "stock" &&
          e.dpsU === 1.8 &&
          e.dps === 270 &&
          e.months.join() === "3,6,9,12" &&
          e.mw[3] === 75 &&
          e.mw[12] === 90,
      );
      ok("ETF：今年の実績は、来年の予想用に残る", e.act[yr + "-03"] === 0.7 && e.act[yr - 1 + "-12"] === 0.6);
      ok(
        "ETF：選んだ特定口座で保存され、手取りは現地税と国内の税を引いた円（100株×270円）",
        e.account === "specific" && Math.abs(netDividend(e, state.goal) - 27000 * 0.79685 * 0.9) < 0.01,
      );
      ok(
        "ETF：月ごとの金額が実績の割合で違う",
        dueOf([e], state.goal, 3)[0].amt > dueOf([e], state.goal, 6)[0].amt &&
          dueOf([e], state.goal, 1).length === 0,
      );
      q('[data-h="' + e.id + '"]').click();
      ok(
        "ETF：直すときは種類ETF・実績・ドルが出る",
        $("hType").value === "etf" && $("hCur").value === "usd" && !$("hEtfW").hidden,
      );
      qa("#hAy button")[1].click();
      typeIn("hA6", "0.35");
      act(0);
      ok("ETF：実績を直すと年間配当も変わる", e.dpsU === 1.85 && e.dps === 277.5);
      const re = sanitize(JSON.parse(JSON.stringify(state))).holdings.find((h) => h.name === "テストETF");
      ok(
        "ETF：復元・再起動しても同じ",
        re.dps === e.dps &&
          re.months.join() === e.months.join() &&
          re.etf === true &&
          re.act[yr + "-03"] === 0.7,
      );
      state.holdings = state.holdings.filter((h) => h !== e);
      save(); // 後の試験の並びを変えないよう、試験用の銘柄は消す
    }
    const cl = cleanHolding(JSON.parse(JSON.stringify(u)));
    ok(
      "ドル入力：保存し直しても同じ（再起動・復元）",
      cl.avg === u.avg && cl.usd === true && cl.dps === u.dps,
    );
    applyLog(state, { hid: u.id, shares: 10, amount: 200000 }, 1);
    ok(
      "ドル入力：買い増しでも、ドルの取得単価が合う",
      Math.abs(u.avgU * u.fx - u.avg) < 0.5 && u.shares === 20,
    );
    state.holdings = state.holdings.filter((h) => h !== u);
    save();
    go("mountain");
  }
  {
    go("mountain");
    ok(
      "ホーム評価額：個別株と投信の切替がある",
      !!$("vKind") && $("vKind").querySelectorAll("button").length === 3,
    );
    const sum = (f) =>
        state.holdings.filter((h) => h.shares > 0 && f(h)).reduce((a, h) => a + holdingValue(h), 0),
      yenT = (n) => n.toLocaleString("ja-JP") + "円";
    q('#vKind [data-v="stock"]').click();
    ok(
      "ホーム評価額：個別株だけの評価額になる",
      text("#v-mountain").includes(yenT(sum((h) => h.type === "stock"))) &&
        q('#vKind [data-v="stock"]').classList.contains("on"),
    );
    q('#vKind [data-v="index"]').click();
    ok(
      "ホーム評価額：投信だけの評価額になる",
      text("#v-mountain").includes(yenT(sum((h) => h.type === "index"))),
    );
    q('#vKind [data-v="all"]').click();
    ok("ホーム評価額：全体に戻る", text("#v-mountain").includes(yenT(sum(() => true))));
  }
  {
    const d0 = state.history.length ? state.history[0].d : null,
      b0 = state.backupAt,
      v0 = state.holdings.map((h) => h.valueAt);
    state.holdings.forEach((h) => {
      h.valueAt = todayStr();
    }); // 更新のお知らせを先に出さないため
    if (d0) state.history[0].d = "2020-01-01";
    state.backupAt = "";
    renderSettings();
    ok("設定：バックアップ未実施と表示", /未実施/.test(text("#v-settings")));
    renderMountain();
    ok(
      "ホーム：バックアップが未実施で記録開始から7日以上なら知らせる",
      !!q("#mBk") && /未実施/.test(q("#mBk").textContent),
    );
    state.backupAt = todayStr();
    renderMountain();
    ok("ホーム：バックアップが新しければ知らせない", !q("#mBk"));
    state.backupAt = "2020-01-01";
    renderMountain();
    ok("ホーム：30日より古ければ日数で知らせる", !!q("#mBk") && /日前/.test(q("#mBk").textContent));
    q("#mBk").click();
    ok(
      "ホーム：知らせを押すと設定の画面へ",
      $("v-settings").classList.contains("on") || !$("v-settings").hidden,
    );
    state.backupAt = b0 || "";
    if (d0) state.history[0].d = d0;
    state.holdings.forEach((h, i) => {
      h.valueAt = v0[i];
    });
    go("settings");
  }
  {
    go("mountain");
    ok("ホーム：「この銘柄なら、あと約N株」の行はない", !/なら、あと約/.test(text("#v-mountain")));
    const d0 = state.history.length ? state.history[0].d : null,
      v0 = state.holdings.map((h) => h.valueAt);
    if (d0) state.history[0].d = "2020-01-01";
    state.holdings.forEach((h) => {
      h.valueAt = "2020-01-01";
    });
    renderMountain();
    ok(
      "更新のお知らせ：15日の更新が済んでいなければ、ホームに出る",
      !!q("#mUp") && /前回 1\/1/.test(q("#mUp").textContent),
    );
    q("#mUp").click();
    ok("更新のお知らせ：押すと取り込みの画面が開く", sheetOpen() && /取り込み/.test(text("#sheet")));
    closeSheet();
    go("mountain");
    state.holdings[0].valueAt = todayStr();
    renderMountain();
    ok("更新のお知らせ：更新済みなら出ない", !q("#mUp"));
    state.holdings.forEach((h) => {
      h.valueAt = "";
    });
    renderMountain();
    ok(
      "更新のお知らせ：現在値が一度も未更新なら「未更新」と出る",
      !!q("#mUp") && /未更新/.test(q("#mUp").textContent),
    );
    state.history[0].d = todayStr();
    renderMountain();
    ok("更新のお知らせ：使い始めが今日なら出さない", !q("#mUp"));
    state.holdings.forEach((h, i) => {
      h.valueAt = v0[i];
    });
    if (d0) state.history[0].d = d0;
    go("settings");
  }
  {
    go("holdings");
    const h0 = state.holdings[0];
    qa("[data-h]")[0].click();
    ok("優先度：銘柄の入力に「優先度」がある（既定は中）", !!$("hPrio") && $("hPrio").value === "2");
    pick("hPrio", "1");
    act(0);
    ok(
      "優先度：高にすると保存され、一覧に「優先 高」が出る",
      state.holdings.find((h) => h.id === h0.id).prio === 1 &&
        /優先 高/.test(text("#v-holdings")) &&
        stored().holdings.find((h) => h.id === h0.id).prio === 1,
    );
    go("holdings");
    pick("hSort", "prio");
    ok(
      "優先度：優先度の順に並べ替えられる（高が先頭）",
      qa("[data-h]")[0].textContent.includes(h0.name),
      qa("[data-h]")[0].textContent.slice(0, 20),
    );
    pick("hSort", "added");
    state.holdings.forEach((h) => {
      h.prio = 2;
    });
    save();
    ok("優先度：中は印が出ない", !/優先 /.test(text("#v-holdings")));
    go("holdings");
  }
  {
    go("mountain");
    const h0 = state.holdings[0],
      b0 = [h0.benefit, h0.threshold],
      g0 = state.goal.benefit;
    h0.benefit = 5000;
    h0.threshold = 0;
    state.goal.benefit = false;
    save();
    const a0 = annualTotal(state);
    ok(
      "優待：優待を入れた銘柄があると、ホームに切替ボタンが出る（除く）",
      !!q("#mBen") && /優待：除く/.test(q("#mBen").textContent),
    );
    q("#mBen").click();
    ok(
      "優待：1回押すと含めた数字になり、保存される",
      state.goal.benefit === true &&
        Math.abs(annualTotal(state) - a0 - benefitTotal(state)) < 1 &&
        stored().goal.benefit === true &&
        /優待：含む/.test(q("#mBen").textContent),
    );
    go("analysis");
    ok("優待：分析にも同じ切替がある", !!q("#aBen") && /優待：含む/.test(q("#aBen").textContent));
    q("#aBen").click();
    ok(
      "優待：分析の切替で除くに戻る",
      state.goal.benefit === false && /優待：除く/.test(q("#aBen").textContent),
    );
    h0.benefit = 0;
    save();
    go("mountain");
    ok("優待：優待の銘柄がなければ切替は出ない", !q("#mBen"));
    h0.benefit = b0[0];
    h0.threshold = b0[1];
    state.goal.benefit = g0;
    save();
  }
  {
    go("holdings");
    const h0 = state.holdings[0],
      a0 = annualTotal(state);
    qa("[data-h]")[0].click();
    q("details.more").open = true;
    ok("配当除外：銘柄の入力に「配当の計算」がある", !!$("hNoDiv") && $("hNoDiv").value === "0");
    $("hNoDiv").value = "1";
    act(0);
    ok(
      "配当除外：入れないにすると保存され、年間配当から外れる",
      state.holdings.some((h) => h.nodiv) && annualTotal(state) < a0,
    );
    go("holdings");
    ok("配当除外：一覧に「配当除外」が出る", /配当除外/.test(text("#v-holdings")));
    go("analysis");
    ok(
      "配当除外：分析の件数から外れる",
      filterList(state, "all").length === state.holdings.filter((h) => h.shares > 0).length - 1,
    );
    state.holdings.forEach((h) => {
      h.nodiv = false;
    });
    save();
    ok("配当除外：戻すと元の年間配当に戻る", Math.abs(annualTotal(state) - a0) < 1);
    go("holdings");
  }
  {
    go("holdings");
    addHolding({ name: "単価テスト", shares: "10", avg: "100", dps: "5" });
    const H = state.holdings[state.holdings.length - 1];
    qa("[data-h]")
      .find((b) => /単価テスト/.test(b.textContent))
      .click();
    ok(
      "単価：取得単価と現在値の欄がある（評価額の合計欄はない）",
      !!$("hAvg") && !!$("hPrice") && !$("hVal") && !$("hCost"),
    );
    typeIn("hPrice", "120");
    act(0);
    ok(
      "単価：現在値を入れると評価額＝現在値×保有数、損益＝差×保有数",
      H.value === 1200 && H.cost === 1000 && /\+200円/.test(text("#v-holdings")),
    );
    qa("[data-h]")
      .find((b) => /単価テスト/.test(b.textContent))
      .click();
    q('#hAdj [data-d="100"]').click();
    act(0);
    ok(
      "単価：保有数を増やすと、単価のまま評価額と損益が増える",
      H.shares === 110 && H.value === 13200 && H.value - H.cost === 2200,
    );
    qa("[data-h]")
      .find((b) => /単価テスト/.test(b.textContent))
      .click();
    ok("単価：直す画面に単価がそのまま入る", $("hAvg").value === "100" && $("hPrice").value === "120");
    typeIn("hType", "stock");
    act(1);
    q('[data-act="1"]') && q('[data-act="1"]').click();
    state.holdings = state.holdings.filter((h) => h.id !== H.id);
    save();
    go("holdings");
  }
  {
    go("analysis");
    AN.filter = "fund";
    AN.chart = "pie";
    renderAnalysis();
    ok(
      "分析：投信で絞ると、インデックスが円チャートと内訳に出る",
      !!q("#v-analysis svg") && /全世界インデックス/.test(text("#v-analysis")),
    );
    AN.filter = "all";
    renderAnalysis();
    go("mountain");
  }
  {
    go("mountain");
    const y = state.logs.length ? yoyLine(state) : "";
    ok("1年前比：前の配当があれば、増減と伸び率が出る（なければ出さない）", y === "" || /1年前比/.test(y));
  }
  q('[data-s="goal"]').click();
  typeIn("gMonthly", "0");
  act(0);
  ok("設定：目標が0だとエラーで保存しない", sheetOpen() && !q('[data-f="gMonthly"] .err').hidden);
  typeIn("gMonthly", "20,000");
  act(0);
  ok(
    "設定：目標を保存（画面が閉じ、再描画）",
    !sheetOpen() && state.goal.monthly === 20000 && stored().goal.monthly === 20000,
  );
  go("mountain");
  {
    const nm = nextMilestone(state);
    ok(
      "山：目標を変えると、次の合目の金額が新しい目標の" +
        nm.p +
        "%（月" +
        yen((20000 * nm.p) / 100) +
        "）になる",
      text("#v-mountain").includes("月 " + yen((20000 * nm.p) / 100)),
      nm.p,
    );
  }
  go("settings");
  q('[data-s="term"]').click();
  typeIn("gStart", "");
  $("gStart").value = "2026-06";
  $("gDead").value = "2026-05";
  act(0);
  ok("設定：達成月が開始月より前だとエラー", sheetOpen() && !q('[data-f="gDead"] .err').hidden);
  $("gDead").value = "2028-06";
  $("gStart").value = "2026-01";
  act(0);
  ok("設定：期間を保存", !sheetOpen() && state.goal.deadline === "2028-06" && state.goal.start === "2026-01");
  go("mountain");
  ok(
    "山：期間を入れると推移グラフと計画の線が出る",
    !!q("svg.lc") && !!q(".bp") && /計画/.test(text("#v-mountain")),
  );
  ok("山：グラフに10本の到達線の一部と注目線", qa("svg.lc .gl").length >= 2 && !!q("svg.lc .gl.on"));
  ok("山：計画との差が出る", /計画より年間で/.test(text("#v-mountain")));
  const before = annualTotal(state);
  go("settings");
  q('[data-s="tax"]').click();
  pick("gTax", "0");
  act(0);
  const after = annualTotal(state);
  ok(
    "設定：NISAを課税にすると配当が20.315%減る（NISA分のみ）",
    Math.abs(after - (before - 20000 * (1 - 0.79685))) < 0.01,
    before + "→" + after,
  );
  q('[data-s="tax"]').click();
  pick("gTax", "1");
  act(0);
  ok("設定：非課税に戻すと元の値", Math.abs(annualTotal(state) - before) < 0.01);

  // ===== 5. 買付の記録 =====
  const bShares = state.holdings[1].shares,
    bCost = state.holdings[1].cost;
  go("log");
  $("navAdd").click();
  pick("lHold", state.holdings[1].id);
  act(0);
  ok(
    "記録：金額と数が空だとエラー",
    sheetOpen() && !q('[data-f="lAmt"] .err').hidden && !q('[data-f="lSh"] .err').hidden,
  );
  typeIn("lAmt", "30000");
  typeIn("lSh", "9");
  act(0);
  ok(
    "記録：保存すると、銘柄の保有数と取得額が増える",
    !sheetOpen() && state.holdings[1].shares === bShares + 9 && state.holdings[1].cost === bCost + 30000,
  );
  ok("記録：一覧に出る", qa("[data-l]").length === 1);
  {
    const h = state.holdings[1],
      s0 = h.shares,
      c0 = h.cost,
      a0 = h.avg;
    go("log");
    $("navAdd").click();
    pick("lHold", h.id);
    ok("記録：単価の欄がある（1株の単価）", q('[data-f="lPx"] label').textContent === "1株の単価");
    typeIn("lSh", "10");
    typeIn("lPx", "2845");
    ok("記録：単価×数で、買付金額（合計）が自動で入る", $("lAmt").value === "28,450", $("lAmt").value);
    typeIn("lPx", "3000");
    ok("記録：単価を変えると、合計も変わる", $("lAmt").value === "30,000");
    typeIn("lPx", "2845");
    act(0);
    const lg = state.logs[state.logs.length - 1];
    ok(
      "記録：単価2845円で10株なら、取得額は28,450円増え、平均の取得単価に直る",
      lg.amount === 28450 &&
        h.shares === s0 + 10 &&
        h.cost === c0 + 28450 &&
        Math.abs(h.avg - (c0 + 28450) / (s0 + 10)) < 0.01,
    );
    applyLog(state, lg, -1);
    state.logs.pop();
    save();
    ok("記録：試験の買付を戻すと元の値", h.shares === s0 && h.cost === c0 && Math.abs(h.avg - a0) < 0.01);
  }
  {
    const h = state.holdings[1],
      t0 = h.valueAt;
    go("holdings");
    q('[data-h="' + h.id + '"]').click();
    ok(
      "記録：買付のあと、取得単価の入力欄は長い小数にならない",
      /^\d+(\.\d{1,2})?$/.test($("hAvg").value) && Math.abs(h.avg - Number($("hAvg").value)) < 0.01,
      $("hAvg").value,
    );
    const c0 = h.cost,
      a0 = h.avg,
      p0 = h.price;
    act(0);
    ok(
      "記録：触らずに保存しても、取得額・取得単価・現在値・更新日は変わらない",
      h.cost === c0 && h.avg === a0 && h.price === p0 && (h.price <= 0 || h.valueAt === t0),
    );
    q('[data-h="' + h.id + '"]').click();
    typeIn("hAvg", "1000.5");
    act(0);
    ok(
      "記録：取得単価を直すと、そのとおりに入る",
      h.avg === 1000.5 && h.cost === Math.round(1000.5 * h.shares),
    );
    h.avg = a0;
    syncTotals(h);
    save(); /* 後の試験のため元に戻す */
  }
  go("mountain");
  ok("山：今月の買付で年間いくら増えたかが出る", /今月の買付で/.test(text("#v-mountain")));
  go("log");
  ok("記録：一覧の行に「消す」ボタンがない（押すと直す画面）", !q("#v-log .danger"));
  q("[data-l]").click();
  ok(
    "記録：直す画面が開き、現在の値が入っている",
    sheetOpen() &&
      /買付を直す/.test(text("#sheet")) &&
      $("lAmt").value === "30,000" &&
      $("lSh").value === "9" &&
      $("lHold").value === state.holdings[1].id,
    $("lAmt") && $("lAmt").value,
  );
  typeIn("lAmt", "50000");
  typeIn("lSh", "15");
  act(0);
  ok(
    "記録：直すと、保有数と取得額が差し引きで変わる",
    !sheetOpen() &&
      state.logs.length === 1 &&
      state.logs[0].amount === 50000 &&
      state.holdings[1].shares === bShares + 15 &&
      state.holdings[1].cost === bCost + 50000,
    state.holdings[1].shares,
  );
  q("[data-l]").click();
  pick("lHold", state.holdings[0].id);
  act(0);
  {
    const A = state.holdings[0];
    ok(
      "記録：銘柄を変えると、元の銘柄から戻して新しい銘柄に入れる",
      state.holdings[1].shares === bShares &&
        state.holdings[1].cost === bCost &&
        A.shares >= 15 &&
        state.logs[0].hid === A.id,
    );
  }
  q("[data-l]").click();
  typeIn("lAmt", "");
  act(0);
  ok(
    "記録：直すときも入力チェックが働く（保存されず開いたまま）",
    sheetOpen() && !q('[data-f="lAmt"] .err').hidden && state.logs[0].amount === 50000,
  );
  typeIn("lAmt", "30000");
  typeIn("lSh", "9");
  pick("lHold", state.holdings[1].id);
  const A0 = state.holdings[0];
  {
    const aSh = A0.shares - 15;
    act(0);
    ok(
      "記録：元の記録に戻す",
      state.logs[0].amount === 30000 &&
        state.holdings[1].shares === bShares + 9 &&
        state.holdings[0].shares === aSh,
    );
  }
  q("[data-l]").click();
  const del = q('[data-act="1"]');
  ok("記録：直す画面の中に削除ボタンがある", /削除/.test(del.textContent));
  del.click();
  ok(
    "記録：削除の1回目は確認の表示（まだ消えない）",
    state.logs.length === 1 && sheetOpen() && /もう一度/.test(del.textContent),
  );
  q('[data-act="1"]').click();
  ok(
    "記録：削除の2回目で消え、保有数も元に戻る",
    state.logs.length === 0 && state.holdings[1].shares === bShares && state.holdings[1].cost === bCost,
  );
  $("navAdd").click();
  typeIn("lAmt", "30000");
  typeIn("lSh", "9");
  act(0);
  ok("記録：もう一度入れられる（後の再起動テスト用）", state.logs.length === 1);

  // ===== 5b. 記録の表示期間 =====
  {
    const keep = state.logs.slice(),
      m = (n) => addMonths(monthStr(), -n),
      hid = state.holdings[0].id,
      cnt = () => qa("[data-l]").length,
      snapL = () => JSON.stringify(state);
    state.logs = keep.concat([
      { id: "t1", month: m(1), hid, amount: 1000, shares: 1 },
      { id: "t2", month: m(4), hid, amount: 2000, shares: 1 },
      { id: "t3", month: m(13), hid, amount: 3000, shares: 1 },
    ]);
    save();
    go("log");
    const before = snapL(),
      set = (id, v) => {
        $(id).value = v;
        $(id).dispatchEvent(new Event("change", { bubbles: true }));
      };
    ok(
      "記録の期間：初めは「すべて」で全件が出る",
      cnt() === keep.length + 3 && q("#lRange .on").dataset.v === "all",
      cnt(),
    );
    ok(
      "記録の期間：期間の件数と合計が出る",
      qa("#v-log [data-l]").length === keep.length + 3 &&
        /積立/.test(text("#v-log")) &&
        qa("#v-log .mh").length >= 1,
    );
    q('#lRange [data-v="3m"]').click();
    ok("記録の期間：3か月（今月＋前2か月）", cnt() === keep.length + 1, cnt());
    q('#lRange [data-v="6m"]').click();
    ok("記録の期間：半年（4か月前を含む）", cnt() === keep.length + 2, cnt());
    q('#lRange [data-v="1y"]').click();
    ok(
      "記録の期間：1年（13か月前は含まない）",
      cnt() === keep.length + 2 && /積立/.test(text("#v-log")),
      cnt(),
    );
    q('#lRange [data-v="custom"]').click();
    ok(
      "記録の期間：指定を押すと開始月・終了月の欄が出る（初期は半年）",
      !!$("lFrom") && !!$("lTo") && $("lFrom").value === m(5) && $("lTo").value === monthStr(),
      $("lFrom") && $("lFrom").value,
    );
    set("lFrom", m(5));
    set("lTo", m(3));
    ok(
      "記録の期間：指定（5か月前〜3か月前）は4か月前の1件だけ",
      cnt() === 1 && /2,000円/.test(text("#v-log")),
      cnt(),
    );
    set("lFrom", m(3));
    set("lTo", m(5));
    ok("記録の期間：逆に入れても入れ替えて同じ結果", cnt() === 1, cnt());
    set("lFrom", m(2));
    set("lTo", "");
    ok("記録の期間：終了月が空なら、開始月以降すべて", cnt() === keep.length + 1, cnt());
    set("lFrom", "");
    set("lTo", m(4));
    ok("記録の期間：開始月が空なら、終了月（4か月前）以前すべて（2件）", cnt() === 2, cnt());
    set("lFrom", m(30));
    set("lTo", m(20));
    ok(
      "記録の期間：該当がなければ案内を出す",
      cnt() === 0 && /この期間に記録がありません/.test(text("#v-log")),
    );
    ok("記録の期間：期間を変えてもデータは変わらない", snapL() === before);
    const ov = $("main").scrollWidth <= $("main").clientWidth + 1;
    ok("記録の期間：指定の入力欄も横にはみ出さない", ov);
    q('#lRange [data-v="all"]').click();
    ok("記録の期間：すべてに戻せる", cnt() === keep.length + 3);
    go("log");
    const h1 = state.holdings.find((h) => state.logs.some((l) => l.hid === h.id));
    pick("lHid", h1.id);
    ok(
      "記録：銘柄で絞り込める",
      qa("#v-log [data-l]").length === state.logs.filter((l) => l.hid === h1.id).length &&
        qa("#v-log [data-l]").length > 0,
    );
    pick("lHid", "all");
    pick("lAcc", h1.account);
    ok(
      "記録：口座で絞り込める",
      qa("#v-log [data-l]").length ===
        state.logs.filter((l) => (state.holdings.find((h) => h.id === l.hid) || {}).account === h1.account)
          .length,
    );
    pick("lAcc", "all");
    ok("記録：全てに戻せる", qa("#v-log [data-l]").length === state.logs.length);
    state.logs = keep;
    save();
    LG.range = "all";
    LG.from = "";
    LG.to = "";
    renderLog();
  }

  // ===== 6. 銘柄の直す・消す =====
  go("holdings");
  q("[data-h]").click();
  ok("直す：現在の値が入って開く", $("hName").value === "架空A" && $("hShares").value === "200");
  typeIn("hShares", "250");
  act(0);
  ok("直す：保存で反映", state.holdings[0].shares === 250 && stored().holdings[0].shares === 250);
  typeIn;
  q("[data-h]").click();
  typeIn("hShares", "200");
  act(0);
  addHolding({ name: "消す用", shares: "10", cost: "10000", dps: "10" });
  q("[data-h]:last-child");
  qa("[data-h]")[3].click();
  const d = q('[data-act="1"]');
  d.click();
  ok("消す：1回目は確認の表示", state.holdings.length === 4 && /もう一度/.test(d.textContent));
  q('[data-act="1"]').click();
  ok("消す：2回目で消える", state.holdings.length === 3 && !sheetOpen());
  // 記録のある銘柄を消すと、その記録も消える
  addHolding({ name: "記録つき", shares: "10", cost: "10000", dps: "10" });
  go("log");
  $("navAdd").click();
  pick("lHold", state.holdings[3].id);
  typeIn("lAmt", "1000");
  typeIn("lSh", "1");
  act(0);
  const n = state.logs.length;
  go("holdings");
  qa("[data-h]")[3].click();
  q('[data-act="1"]').click();
  q('[data-act="1"]').click();
  ok("消す：その銘柄の記録も一緒に消える", state.logs.length === n - 1 && state.holdings.length === 3);

  // ===== 6b. 配当の月・カレンダー・並べ替え・売却済み・増減ボタン・評価額の古さ =====
  {
    const m0 = thisMon(),
      nx = (m0 % 12) + 1,
      A = state.holdings[0],
      B = state.holdings[1],
      keep = [A.months.slice(), B.months.slice()];
    A.months = [m0, nx];
    B.months = [nx];
    save();
    go("mountain");
    ok("山：配当の受取予定はホームに出さない（分析で見る）", !/今月（月末に受取）/.test(text("#v-mountain")));
    AN.chart = "bar";
    AN.month = m0;
    go("analysis");
    ok("分析：今月の金額は1回分（NISAの年2万円÷2回＝1万円）", /10,000円/.test(text("#v-analysis")));
    go("mountain");
    ok("お知らせは1行だけ", document.querySelectorAll("#v-mountain > .card.go").length <= 1);
    A.months = [m0, nx];
    B.months = [nx];
    save();
    go("analysis");
    AN.chart = "bar";
    AN.month = 0;
    renderAnalysis();
    ok("カレンダー：12か月の棒が押せる", qa("#aCal .bc").length === 12);
    ok(
      "カレンダー：先月までは受取済み・今月は今月末・以降は予定",
      qa("#aCal .done").length === m0 - 1 &&
        qa("#aCal .now").length === 1 &&
        qa("#aCal .plan").length === 12 - m0,
    );
    ok(
      "カレンダー：最初は今月が選ばれ、今月末に受取と出る",
      q("#aCal .sel").dataset.m === String(m0) &&
        /今月末に受取/.test(text("#v-analysis")) &&
        /架空A/.test(text("#v-analysis")),
    );
    q('#aCal [data-m="' + nx + '"]').click();
    ok(
      "カレンダー：押した月の内訳に切り替わる（" + nx + "月）",
      q("#aCal .sel").dataset.m === String(nx) &&
        new RegExp(nx + "月の配当（" + (nx < m0 ? "受取済み" : "予定") + "）").test(text("#v-analysis")) &&
        /架空B/.test(text("#v-analysis")),
    );
    q('#aCal [data-m="' + ((m0 % 12) + 6 > 12 ? (m0 % 12) + 6 - 12 : (m0 % 12) + 6) + '"]').click();
    ok("カレンダー：配当のない月は「ありません」", /この月に入る配当はありません/.test(text("#v-analysis")));
    ok(
      "カレンダー：受取済みと今月以降の合計が出る",
      /受取済み（先月まで）/.test(text("#v-analysis")) && /今月以降の予定/.test(text("#v-analysis")),
    );
    AN.chart = "pie";
    AN.month = 0;
    A.months = keep[0];
    B.months = keep[1];
    save();
    // 並べ替え
    go("holdings");
    const top = () => q("[data-h] .row span").textContent,
      byDiv = state.holdings
        .slice()
        .sort((a, b) => netDividend(b, state.goal) - netDividend(a, state.goal))[0].name;
    pick("hSort", "div");
    ok("並べ替え：配当額の多い順", top().startsWith(byDiv), top());
    const byYield = state.holdings
      .filter((h) => h.shares > 0)
      .slice()
      .sort(
        (a, b) =>
          (holdingValue(b) ? netDividend(b, state.goal) / holdingValue(b) : 0) -
          (holdingValue(a) ? netDividend(a, state.goal) / holdingValue(a) : 0),
      )[0].name;
    pick("hSort", "yield");
    ok("並べ替え：利回りの高い順", top().startsWith(byYield), top());
    pick("hSort", "added");
    ok("並べ替え：登録順に戻る", top().startsWith("架空A"), top());
    // 数の増減ボタン
    qa("[data-h]")[0].click();
    ok(
      "増減：株は ±1・±100 のボタン",
      qa("#hAdj [data-d]")
        .map((b) => b.dataset.d)
        .join() === "-100,-1,1,100",
    );
    q('#hAdj [data-d="100"]').click();
    ok("増減：+100で保有数が増える", $("hShares").value === "300", $("hShares").value);
    q('#hAdj [data-d="-1"]').click();
    ok("増減：−1で減る", $("hShares").value === "299");
    typeIn("hShares", "50");
    q('#hAdj [data-d="-100"]').click();
    ok("増減：0より下にならない", $("hShares").value === "0");
    pick("hType", "index");
    ok(
      "増減：インデックスは ±1,000・±10,000",
      qa("#hAdj [data-d]")
        .map((b) => b.dataset.d)
        .join() === "-10000,-1000,1000,10000",
    );
    closeSheet();
    // 売却済み
    const annual0 = annualTotal(state),
      n0 = state.holdings.length,
      bSh = state.holdings[1].shares,
      bNet = netDividend(state.holdings[1], state.goal);
    qa("[data-h]")[1].click();
    typeIn("hShares", "0");
    act(0);
    ok("売却済み：直すときは0で保存できる", !sheetOpen() && state.holdings[1].shares === 0);
    ok(
      "売却済み：年間の配当から外れる",
      annualTotal(state) < annual0 && Math.abs(annual0 - annualTotal(state) - bNet) < 0.01,
    );
    ok(
      "売却済み：一覧は「売却済み」の欄に分かれ、銘柄は消えない",
      /売却済み/.test(text("#v-holdings")) && qa("[data-h]").length === n0,
    );
    go("analysis");
    ok(
      "売却済み：分析の銘柄に数えない",
      !new RegExp("架空B").test(text("#v-analysis")) || AN.filter !== "all",
    );
    AN.filter = "us";
    renderAnalysis();
    ok(
      "売却済み：米国で絞ると売却した銘柄は出ず、案内になる",
      /表示できる配当がありません|登録/.test(text("#v-analysis")) && !/架空B/.test(text("#v-analysis")),
    );
    AN.filter = "all";
    go("holdings");
    $("hAdd").click();
    typeIn("hName", "新規0");
    typeIn("hShares", "0");
    act(0);
    ok("売却済み：新しく登録するときは0を許さない", sheetOpen() && !q('[data-f="hShares"] .err').hidden);
    closeSheet();
    qa("[data-h]")
      .find((b) => /架空B/.test(b.textContent))
      .click();
    typeIn("hShares", String(bSh));
    act(0);
    ok(
      "売却済み：数を戻すと元の一覧に戻る",
      state.holdings[1].shares === bSh && !/売却済み/.test(text("#v-holdings")),
    );
    // 評価額の更新日
    addHolding({ name: "評価日テスト", shares: "10", cost: "10000", dps: "10" });
    const H = state.holdings[state.holdings.length - 1];
    ok("評価額の日付：評価額が空なら日付も空", H.valueAt === "" && !/評価額が古い/.test(text("#v-holdings")));
    qa("[data-h]")
      .find((b) => /評価日テスト/.test(b.textContent))
      .click();
    typeIn("hPrice", "1200");
    act(0);
    ok("評価額の日付：評価額を入れると今日の日付になる", H.valueAt === todayStr(), H.valueAt);
    H.valueAt = "2020-01-01";
    renderHoldings();
    ok("評価額の日付：30日より古いと「評価額が古い」が出る", /評価額が古い/.test(text("#v-holdings")));
    qa("[data-h]")
      .find((b) => /評価日テスト/.test(b.textContent))
      .click();
    typeIn("hName", "評価日テスト2");
    act(0);
    ok("評価額の日付：評価額を変えずに保存しても日付は変わらない", H.valueAt === "2020-01-01");
    qa("[data-h]")
      .find((b) => /評価日テスト2/.test(b.textContent))
      .click();
    typeIn("hPrice", "1300");
    act(0);
    ok("評価額の日付：評価額を変えると今日に更新される", H.valueAt === todayStr());
    qa("[data-h]")
      .find((b) => /評価日テスト2/.test(b.textContent))
      .click();
    q('[data-act="1"]').click();
    q('[data-act="1"]').click();
    ok("評価額の日付：後片付け", state.holdings.length === n0);
  }

  // ===== 6c. 評価額の記録・前回比・推移 =====
  {
    go("mountain");
    ok(
      "前回比：記録が1回だけのときは、前回比の行を出さない",
      state.history.length === 1 && !/2回たまると/.test(text("#v-mountain")),
    );
    go("holdings");
    ok("前回比：記録が1回だけのときは、銘柄にも前回比を出さない", !/前回比/.test(text("#v-holdings")));
    go("analysis");
    AN.chart = "trend";
    renderAnalysis();
    ok(
      "推移：記録が1回だけなら案内を出して落ちない",
      /2回たまると/.test(text("#v-analysis")) && !q("#v-analysis svg.lc"),
    );
    const A = state.holdings[0],
      v0 = A.value > 0 ? A.value : A.cost;
    state.history[0].d = "2020-01-01";
    A.price = ((v0 + 5000) / A.shares) * unitOf(A);
    syncTotals(A);
    save();
    ok(
      "記録：日が変わって評価額が変わると、記録が2件になる",
      state.history.length === 2 && state.history[1].d === todayStr() && stored().history.length === 2,
    );
    go("mountain");
    ok(
      "山：評価額（更新日）・前回比・損益が出る",
      /評価額/.test(text("#v-mountain")) &&
        /前回比/.test(text("#v-mountain")) &&
        /\+5,000円/.test(text("#v-mountain")) &&
        /評価損益/.test(text("#v-mountain")) &&
        /更新/.test(text("#v-mountain")),
    );
    ok("山：増えたときは色が「増える」になる", !!q("#v-mountain .r.up"));
    go("holdings");
    const rowA = qa("[data-h]").find((b) => /架空A/.test(b.textContent));
    ok(
      "銘柄：評価額・損益（+5,000円）が出る",
      /損益 \+5,000円/.test(rowA.textContent),
      rowA.textContent.replace(/\s+/g, " ").slice(0, 80),
    );
    ok(
      "銘柄：増えた銘柄は up、変わらない銘柄は色なし",
      !!rowA.querySelector(".r .up") &&
        !qa("[data-h]")
          .find((b) => /架空B/.test(b.textContent))
          .querySelector(".r .up, .r .dn"),
    );
    A.price = ((v0 - 3000) / A.shares) * unitOf(A);
    syncTotals(A);
    save();
    go("holdings");
    ok(
      "銘柄：減ったときは −と dn の色",
      /損益 −3,000円/.test(text("#v-holdings")) && !!q("#v-holdings .r .dn"),
      text("#v-holdings").slice(0, 80),
    );
    go("analysis");
    AN.chart = "trend";
    AN.filter = "all";
    renderAnalysis();
    ok(
      "推移：折れ線（評価額・取得額）と増減が出る",
      !!q("#v-analysis svg.lc polyline.act") &&
        !!q("#v-analysis svg.lc polyline.cost") &&
        /取得額/.test(text("#v-analysis")) &&
        /値動きの損益/.test(text("#v-analysis")),
    );
    ok(
      "分析：銘柄の種類とグラフは、1行に並ぶ選択欄（iPhoneではドラムロール）",
      $("aFilter").tagName === "SELECT" &&
        $("aChart").tagName === "SELECT" &&
        Math.abs($("aFilter").getBoundingClientRect().top - $("aChart").getBoundingClientRect().top) < 2 &&
        qa("#v-analysis .subtabs").length === 0,
    );
    AN.filter = "us";
    renderAnalysis();
    ok(
      "推移：市場で絞り込める（米国）",
      !!q("#v-analysis svg.lc") || /2回たまると/.test(text("#v-analysis")),
    );
    AN.filter = "all";
    AN.chart = "pie";
    ok(
      "記録：バックアップにも履歴が入り、読み込める",
      JSON.parse(backupText()).history.length === 2 &&
        sanitize(JSON.parse(backupText())).history.length === 2,
    );
  }

  // ===== 7. 安全：特殊な文字・壊れたデータ =====
  addHolding({ name: '<img src=x onerror="window.__xss=1">', shares: "1", cost: "1", dps: "1" });
  ok(
    "安全：銘柄名のHTMLは文字として出る（実行されない）",
    !window.__xss && !q("#v-holdings img") && /<img/.test($("v-holdings").textContent),
  );
  qa("[data-h]")[3].click();
  q('[data-act="1"]').click();
  q('[data-act="1"]').click();
  const bad = sanitize({
    holdings: [
      {
        name: "x",
        shares: "-5",
        cost: "abc",
        dps: 1e400,
        months: [0, 13, "5", 5, 5],
        account: "zzz",
        market: "q",
      },
    ],
    goal: { monthly: "-1", start: "2026-13x", deadline: 5 },
    logs: [{ month: "bad" }, { month: "2026-01", hid: 1, amount: -3, shares: "x" }],
  });
  ok(
    "安全：壊れたデータでも落ちず、範囲に直す",
    bad.holdings[0].shares === 0 &&
      bad.holdings[0].cost === 0 &&
      bad.holdings[0].account === "nisa_growth" &&
      bad.holdings[0].months.join() === "5" &&
      bad.goal.monthly === 10000 &&
      bad.goal.start === "" &&
      bad.logs.length === 1 &&
      bad.logs[0].amount === 0,
    JSON.stringify(bad.holdings[0]),
  );
  ok("安全：配当が無限大でも有限の数にする", isFinite(bad.holdings[0].dps));
  ok(
    "安全：__proto__ を含むデータでも汚染されない",
    (() => {
      sanitize(JSON.parse('{"__proto__":{"polluted":1},"goal":{"__proto__":{"p2":1}},"holdings":[]}'));
      return !{}.polluted && !{}.p2;
    })(),
  );

  // ===== 8. 分析：全部の組み合わせ =====
  go("analysis");
  let combos = 0,
    fails = [];
  ["all", "jp", "us", "fund"].forEach((f) =>
    ["pie", "bar", "tree"].forEach((c) =>
      ["name", "sector", "yield", "cat"].forEach((m) =>
        [true, false].forEach((b) =>
          [true, false].forEach((t) => {
            AN.filter = f;
            AN.chart = c;
            AN.mode = m;
            AN.base = b ? "value" : "cost";
            AN.after = t;
            try {
              renderAnalysis();
              combos++;
              const el = $("v-analysis");
              if (!/円/.test(el.textContent) || /NaN|undefined|Infinity/.test(el.textContent))
                fails.push([f, c, m, b, t].join("/"));
              if (c === "pie" && !q(".donut") && !/表示できる/.test(el.textContent))
                fails.push("nochart " + [f, c, m].join("/"));
            } catch (e) {
              fails.push("throw " + [f, c, m].join("/") + e.message);
            }
          }),
        ),
      ),
    ),
  );
  ok(
    "分析：192通りの組み合わせがすべて描ける（NaN・undefinedなし）",
    combos === 192 && fails.length === 0,
    combos + " " + fails.slice(0, 3).join("|"),
  );
  AN.filter = "all";
  AN.chart = "pie";
  AN.mode = "name";
  AN.base = "value";
  AN.after = true;
  renderAnalysis();
  q("#aTax").click();
  ok("分析：税引前に切り替わる", /引前/.test(text("#aTax")) && AN.after === false);
  q("#aBase").click();
  ok("分析：取得額に切り替わる", /基準：取得額/.test(text("#aBase")));
  pick("aFilter", "us");
  ok(
    "分析：米国で絞り込める",
    AN.filter === "us" && /架空B/.test(text("#v-analysis")) && !/架空A/.test(text("#v-analysis")),
  );
  pick("aChart", "tree");
  ok("分析：ツリーマップ", !!q("svg.tm"));
  pick("aChart", "bar");
  ok("分析：月別チャート", qa(".bars .bc").length === 12);
  AN.filter = "all";
  AN.chart = "pie";
  AN.after = true;
  AN.base = "value";

  // ===== 9. バックアップ・復元 =====
  const snap = JSON.stringify(state);
  go("settings");
  q('[data-s="data"]').click();
  ok("バックアップ：直前の復元の戻しは、復元前は出さない", q("#bUndo").hidden);
  const bIn = $("bIn");
  bIn.click();
  ok("バックアップ：復元の1回目は確認の表示", /もう一度/.test(bIn.textContent) && bIn.dataset.armed === "1");
  const feed = async (content) => {
    const dt = new DataTransfer();
    dt.items.add(new File([content], "x.json", { type: "application/json" }));
    $("bFile").files = dt.files;
    $("toast").textContent = "";
    await $("bFile").onchange({ target: $("bFile") });
  }; // 画面の処理を直接待つ（時間に頼らない）
  await feed("これはJSONではない");
  ok(
    "復元：JSONでないファイルは拒否し、データは変わらない",
    JSON.stringify(state) === snap && /読めません/.test(text("#toast")),
  );
  await feed("[]");
  ok(
    "復元：このアプリのデータでない形は拒否",
    JSON.stringify(state) === snap && /ではありません/.test(text("#toast")),
  );
  await feed('{"holdings":"x","goal":{}}');
  ok("復元：中身が違う形も拒否", JSON.stringify(state) === snap);
  await feed(
    JSON.stringify({
      v: 1,
      goal: { monthly: 33333 },
      holdings: [cleanHolding({ name: "復元した銘柄", shares: 1, cost: 1 })],
      logs: [],
    }),
  );
  ok(
    "復元：正しいデータで置き換わる（画面が閉じる）",
    state.goal.monthly === 33333 &&
      state.holdings.length === 1 &&
      state.holdings[0].name === "復元した銘柄" &&
      !sheetOpen(),
    state.holdings.length,
  );
  ok("復元：端末にも保存された", stored().goal.monthly === 33333);
  go("settings");
  q('[data-s="data"]').click();
  ok("復元：直前の復元を元に戻すボタンが出る", !q("#bUndo").hidden);
  q("#bUndo").click();
  {
    const cur = JSON.stringify(state);
    let k = 0;
    while (k < cur.length && cur[k] === snap[k]) k++;
    ok(
      "復元：元に戻すと復元前の状態に戻る",
      cur === snap,
      k + ":" + cur.slice(Math.max(0, k - 60), k + 60) + " | " + snap.slice(Math.max(0, k - 60), k + 60),
    );
  }
  ok(
    "バックアップ：書き出す内容は読み込める同じ形",
    (() => {
      const t = backupText();
      const s2 = sanitize(JSON.parse(t));
      return (
        JSON.stringify(s2.goal) === JSON.stringify(state.goal) && s2.holdings.length === state.holdings.length
      );
    })(),
  );

  // ===== 9b. SBI証券CSVの取り込み =====
  const CSV =
    "保有証券一覧,,\n株式（NISA預り（成長投資枠））,,,,,\n銘柄コード,銘柄名称,保有株数,売却注文中,取得単価,現在値,取得金額,評価額,評価損益\n8316,三井住友,4,,2936,2991,11744,11964,+220\n9432,ＮＴＴ,100,,164,168,16400,16800,+400\n投資信託（金額/NISA預り（つみたて投資枠））,,\nファンド名,保有口数,売却注文中,取得単価,基準価額,取得金額,評価額,評価損益,分配金受取方法\nｅＭＡＸＩＳ　Ｓｌｉｍ　全世界株式,46700口,,37474,35539,175003,165967,-9036,再投資\n";
  const pickCsv = async (content) => {
    const dt = new DataTransfer();
    dt.items.add(new File([content], "SaveFile.csv", { type: "text/csv" }));
    $("iFile").files = dt.files;
    await $("iFile").onchange({ target: $("iFile") });
  };
  const snap2 = JSON.stringify(state),
    n0 = state.holdings.length;
  go("settings");
  q('[data-s="import"]').click();
  ok("取り込み：設定から開く", sheetOpen() && !!$("iPick"));
  await pickCsv("これは違うファイル");
  ok(
    "取り込み：関係ないファイルは拒否し、確認画面に進まない",
    /見つかりません/.test(text("#toast")) && !!$("iPick") && JSON.stringify(state) === snap2,
  );
  await pickCsv(CSV);
  ok(
    "取り込み：確認画面に新規3件・更新0件が出る",
    /取り込みの確認/.test(text("#sheet")) &&
      /新規\s*3件/.test(text("#sheet")) &&
      /更新\s*0件/.test(text("#sheet")),
    text("#sheet").slice(0, 60),
  );
  ok(
    "取り込み：確認の段階ではデータを変えない",
    JSON.stringify(state) === snap2 && /配当が未入力/.test(text("#sheet")),
  );
  act(1);
  ok("取り込み：やめるで閉じ、何も変わらない", !sheetOpen() && JSON.stringify(state) === snap2);
  q('[data-s="import"]').click();
  await pickCsv(CSV);
  act(0);
  ok(
    "取り込み：反映すると3銘柄が増え、保存される",
    !sheetOpen() && state.holdings.length === n0 + 3 && stored().holdings.length === n0 + 3,
  );
  {
    const h = state.holdings.find((x) => x.ticker === "8316");
    ok(
      "取り込み：値が正しい（全角→半角、金額、口座）",
      h &&
        h.shares === 4 &&
        h.cost === 11744 &&
        h.value === 11964 &&
        h.account === "nisa_growth" &&
        h.dps === 0,
    );
  }
  ok(
    "取り込み：投信は口数・インデックス",
    (() => {
      const h = state.holdings.find((x) => x.name.startsWith("eMAXIS"));
      return h && h.shares === 46700 && h.type === "index" && h.account === "nisa_tsumitate";
    })(),
  );
  go("holdings");
  ok("取り込み：銘柄の一覧に「配当未入力」が出る", /配当未入力/.test(text("#v-holdings")));
  {
    const n = pendingDividend(state).length;
    ok(
      "まとめ入力：未入力の件数が一覧の上に出る",
      n >= 2 && !!q("#hDiv") && q("#hDiv").textContent.includes(n + "件"),
    );
    q("#hDiv").click();
    ok(
      "まとめ入力：1件目の画面（1 / " + n + "）が開く",
      sheetOpen() && new RegExp("1 / " + n).test(text("#sheet")),
    );
    act(0);
    ok(
      "まとめ入力：空のまま保存するとエラーで進まない",
      new RegExp("1 / " + n).test(text("#sheet")) &&
        !q('[data-f="dDps"] .err').hidden &&
        !q('[data-f="dMonths"] .err').hidden,
    );
    typeIn("dDps", "55.5");
    $("dMonths").querySelector('input[value="6"]').click();
    $("dMonths").querySelector('input[value="12"]').click();
    act(0);
    ok(
      "まとめ入力：保存して次の銘柄（2 / " + n + "）へ進み、1件目に値が入る",
      new RegExp("2 / " + n).test(text("#sheet")) &&
        state.holdings.filter((h) => h.dps === 55.5 && h.months.join() === "6,12").length === 1,
    );
    ok("まとめ入力：最後の画面のボタンは「保存して完了」", n !== 2 || /保存して完了/.test(text("#sheet")));
    act(1);
    ok(
      "まとめ入力：最後を飛ばすと閉じ、未入力が残る",
      !sheetOpen() && pendingDividend(state).length === n - 1,
    );
    ok("まとめ入力：JSONに保存される", stored().holdings.filter((h) => h.dps === 55.5).length === 1);
    renderHoldings();
    ok("まとめ入力：残りの件数が更新される", q("#hDiv").textContent.includes(n - 1 + "件"));
  }
  state.holdings.find((x) => x.ticker === "8316").dps = 120;
  state.holdings.find((x) => x.ticker === "8316").months = [3, 9];
  save();
  go("settings");
  q('[data-s="import"]').click();
  await pickCsv(CSV.replace("11744,11964", "20000,21000"));
  ok(
    "取り込み：更新分の評価額の増減が出る（+9,036円）",
    /評価額の増減（更新分）/.test(text("#sheet")) && /\+9,036円/.test(text("#sheet")),
    text("#sheet").slice(0, 120),
  );
  ok(
    "取り込み：2回目は更新扱い（更新3件・新規0件）",
    /更新\s*3件/.test(text("#sheet")) && /新規\s*0件/.test(text("#sheet")),
  );
  act(0);
  {
    const h = state.holdings.find((x) => x.ticker === "8316");
    ok(
      "取り込み：更新しても配当・配当月は残る",
      h.cost === 20000 &&
        h.value === 21000 &&
        h.dps === 120 &&
        h.months.join() === "3,9" &&
        state.holdings.length === n0 + 3,
    );
  }
  go("settings");
  q('[data-s="data"]').click();
  ok("取り込み：元に戻すボタンが出る", !q("#bUndo").hidden);
  q("#bUndo").click();
  ok(
    "取り込み：元に戻すと、直前（1回目の取り込み後）の状態に戻る",
    state.holdings.find((x) => x.ticker === "8316").cost === 11744 && state.holdings.length === n0 + 3,
  );
  {
    const sj = Object.assign(state, sanitize(JSON.parse(JSON.stringify(state))));
    void sj;
  }
  go("holdings");
  qa("[data-h]")
    .filter((b) => /三井住友|ＮＴＴ|NTT|eMAXIS/.test(b.textContent))
    .forEach((b) => {
      b.click();
      q('[data-act="1"]').click();
      q('[data-act="1"]').click();
    });
  ok("取り込み：後片付け（取り込んだ銘柄を消す）", state.holdings.length === n0, state.holdings.length);
  state = sanitize(JSON.parse(snap));
  save();

  // ===== 10. 保存の仕組み（電池・安全） =====
  let writes = 0;
  const si = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k === "mountain-v1") writes++;
    return si.call(this, k, v);
  };
  save();
  save();
  save();
  ok("保存：変更がなければ何も書かない", writes === 0, writes);
  go("mountain");
  $("v-holdings").innerHTML = "SENTINEL";
  state.goal.monthly += 1;
  save();
  ok("保存：変更があれば1回だけ書く", writes === 1, writes);
  ok("描画：保存後に描き直すのは見えている画面だけ", $("v-holdings").innerHTML === "SENTINEL");
  state.goal.monthly -= 1;
  save();
  Storage.prototype.setItem = si;
  renderHoldings();
  const failSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function () {
    throw new Error("quota");
  };
  state.goal.monthly += 5;
  save();
  ok("保存：端末の容量が足りないときは通知して落ちない", /保存できませんでした/.test(text("#toast")));
  Storage.prototype.setItem = failSet;
  state.goal.monthly -= 5;
  save();
  ok(
    "保存：保存データは必ず今の形に点検される（再読み込みで同じ）",
    (() => {
      const a = JSON.stringify(state),
        b = JSON.stringify(sanitize(JSON.parse(localStorage.getItem("mountain-v1"))));
      return a === b;
    })(),
  );

  // ===== 11. スワイプ・重ねた画面 =====
  const touch = (type, x, y, target) => {
    const t = new Touch({ identifier: 1, target, clientX: x, clientY: y });
    target.dispatchEvent(
      new TouchEvent(type, {
        touches: type === "touchend" ? [] : [t],
        changedTouches: [t],
        bubbles: true,
        cancelable: true,
      }),
    );
  };
  go("mountain");
  const mainEl = $("main");
  touch("touchstart", 300, 300, mainEl);
  touch("touchend", 120, 305, mainEl);
  ok("スワイプ：左へ払うと次のタブ（分析）へ", !$("v-analysis").hidden);
  touch("touchstart", 120, 300, mainEl);
  touch("touchend", 300, 300, mainEl);
  ok("スワイプ：右へ払うと前のタブ（山）へ", !$("v-mountain").hidden);
  touch("touchstart", 300, 300, mainEl);
  touch("touchend", 270, 300, mainEl);
  ok("スワイプ：短い払いでは動かない", !$("v-mountain").hidden);
  touch("touchstart", 300, 300, mainEl);
  touch("touchend", 100, 420, mainEl);
  ok("スワイプ：斜め・縦の動きでは動かない", !$("v-mountain").hidden);
  touch("touchstart", 300, 300, q(".sgb"));
  touch("touchend", 100, 300, q(".sgb"));
  ok("スワイプ：10分割のバーの上では動かない（誤操作よけ）", !$("v-mountain").hidden);
  go("log");
  go("holdings");
  q("[data-h]").click();
  touch("touchstart", 200, 100, $("sheet"));
  touch("touchend", 200, 300, $("sheet"));
  ok("スワイプ：重ねた画面は下へ払うと閉じる", !sheetOpen());
  q("[data-h]").click();
  touch("touchstart", 300, 300, $("sheet"));
  touch("touchend", 100, 300, $("sheet"));
  ok("スワイプ：重ねた画面の上ではタブが動かない", sheetOpen() && !$("v-holdings").hidden);
  q("#shX").click();
  ok("閉じる：‹ボタンで閉じる", !sheetOpen());

  // ===== 12. 見た目・使いやすさ =====
  go("mountain");
  const small = [];
  const tapOK = () =>
    qa("button")
      .filter((b) => b.offsetParent && !b.closest("[hidden]"))
      .forEach((b) => {
        const r = b.getBoundingClientRect();
        if (r.height < 36 || (r.width < 30 && !b.classList.contains("sg") && !b.classList.contains("bc")))
          small.push(
            (b.textContent || b.className).slice(0, 12) +
              ":" +
              Math.round(r.width) +
              "x" +
              Math.round(r.height),
          );
      });
  ["mountain", "holdings", "analysis", "log", "settings"].forEach((t) => {
    go(t);
    tapOK();
  });
  ok(
    "操作性：すべてのボタンが 36px 以上の高さ（主なボタンは44px）",
    small.length === 0,
    small.slice(0, 5).join(","),
  );
  go("holdings");
  $("hAdd").click();
  const inputs = qa(".inp input, .inp select"),
    tiny = inputs.filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16);
  ok(
    "入力欄：すべて16px以上（iPhoneで入力時に画面が拡大されない）",
    inputs.length > 5 && tiny.length === 0,
    tiny.length,
  );
  ok(
    "入力欄：すべてにラベルがある",
    inputs.every((i) => q('label[for="' + i.id + '"]')),
    inputs
      .filter((i) => !q('label[for="' + i.id + '"]'))
      .map((i) => i.id)
      .join(),
  );
  ok(
    "入力欄：数字の欄は数字キーボードを出す",
    $("hShares").inputMode === "numeric" &&
      ["hAvg", "hPrice", "hDps"].every((id) => $(id).inputMode === "decimal"),
  );
  ok(
    "入力欄：保存ボタンは下に固定（本文のスクロールと別）",
    !!q(".sheet-f") &&
      getComputedStyle($("sheet")).position === "fixed" &&
      getComputedStyle(q(".sheet-b")).overflowY === "auto",
  );
  closeSheet();
  ok(
    "アクセシビリティ：ボタンはすべて名前（文字かaria-label）を持つ",
    qa("button").every((b) => b.textContent.trim() || b.getAttribute("aria-label")),
    qa("button").filter((b) => !(b.textContent.trim() || b.getAttribute("aria-label"))).length,
  );
  go("mountain");
  ok(
    "アクセシビリティ：グラフに説明（aria-label）がある",
    qa("svg:not([aria-hidden])").every((s) => s.getAttribute("aria-label")),
  );
  const ov = overflow();
  ok("レイアウト：" + innerWidth + "px幅で、どの画面も横にはみ出さない", ov.length === 0, ov.join(","));
  go("holdings");
  $("hAdd").click();
  const sb = $("shB");
  ok(
    "レイアウト：" + innerWidth + "px幅で、入力画面も横にはみ出さない",
    sb.scrollWidth <= sb.clientWidth + 1,
    sb.scrollWidth + ">" + sb.clientWidth,
  );
  closeSheet();
  ok(
    "見た目：色は暗い設定にも対応（" +
      (matchMedia("(prefers-color-scheme: dark)").matches ? "暗い" : "明るい") +
      "で実行）",
    getComputedStyle(document.body).backgroundColor !== "rgba(0, 0, 0, 0)",
  );
  ok(
    "見た目：絵文字を使っていない",
    !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(document.body.innerHTML.replace(/[✓✕]/g, "")),
  );
  ok(
    "見た目：書体は端末のもの1つだけ（外部フォントなし）",
    !qa("link[rel=stylesheet]").length &&
      !/@font-face/.test(
        qa("style")
          .map((s) => s.textContent)
          .join(""),
      ),
  );
  ok(
    "通信：外部への読み込みがない",
    !/https?:\/\/(?!www\.w3\.org)/.test(
      document.documentElement.innerHTML.replace(/<script[\s\S]*?<\/script>/g, (m) =>
        m.replace(/https?:\/\/[^\s"']*/g, ""),
      ),
    ),
  );

  // ===== 13. 最後：エラーなし。再起動テスト用に保存を整える =====
  blank();
  addHolding({ name: "再起動A", acc: "nisa_growth", shares: "100", cost: "300000", dps: "100", months: [6] });
  addHolding({ name: "再起動B", acc: "specific", shares: "50", cost: "200000", dps: "80" });
  go("log");
  $("navAdd").click();
  typeIn("lAmt", "5000");
  typeIn("lSh", "1");
  act(0);
  ok("全体：実行中にエラー・警告が1件も出ていない", errs.length === 0, errs.slice(0, 3).join("|"));
  return finish();

  function finish() {
    send({ phase: PH, width: innerWidth, R, errs });
  }
})().catch((e) =>
  send({ phase: "crash", R: [["実行できた", false, "途中で止まった"]], errs: [String((e && e.stack) || e)] }),
);
function send(obj) {
  // 枠（iframe）の中なら親へ、単独なら画面に出す
  const s = JSON.stringify(obj);
  if (window.parent !== window) {
    window.parent.postMessage(s, "*");
    return;
  }
  const pre = document.createElement("pre");
  pre.id = "__r";
  pre.textContent = s;
  document.body.appendChild(pre);
}
