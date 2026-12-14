"use strict";
// ===== 銘柄の画面：一覧・登録・直す・消す =====
// 役割: 保有銘柄の一覧と、登録・修正の全画面（くわしい項目は折りたたむ）
// 依存: util.js, model.js, calc.js, storage.js, dom.js, fields.js, sheet.js, dividend-entry.js, etf-entry.js
// 公開: renderHoldings, openHolding
// 入力欄に出す数：円の長い小数（買付で平均を出し直したあとなど）は小数2桁までに丸めて見せる
const shownNum = (n) => (n === "" || n == null ? "" : String(Math.round(Number(n) * 100) / 100));
let numKeep = {}, // 開いている銘柄画面で、見せた文字と元の値の組。触らずに保存するなら元の値のまま（取得額・更新日がずれない）
  editingH = null,
  etfH = null; // 開いている銘柄画面の、ETF月別実績の入力
const HS = { sort: "div", acc: "all" }; // 並び順（保存しない）
const SORTS = {
  added: "登録順",
  account: "口座",
  div: "配当額",
  yield: "利回り",
  sector: "セクター",
  prio: "優先度",
};
function sortList(list) {
  const g = state.goal,
    yld = (h) => (holdingValue(h) > 0 ? netDividend(h, g) / holdingValue(h) : 0),
    a = [...list];
  if (HS.sort === "div") a.sort((x, y) => netDividend(y, g) - netDividend(x, g));
  else if (HS.sort === "yield") a.sort((x, y) => yld(y) - yld(x));
  else if (HS.sort === "prio") a.sort((x, y) => rank(x) - rank(y) || x.name.localeCompare(y.name, "ja"));
  else if (HS.sort === "sector")
    a.sort(
      (x, y) =>
        (x.sector || "\uffff").localeCompare(y.sector || "\uffff", "ja") ||
        x.name.localeCompare(y.name, "ja"),
    );
  return a;
}
// 優先度の順位。配当を入れない投信は、設定にかかわらず最低（3）として扱う
const rank = (x) => (x.type === "index" && x.nodiv ? 3 : x.prio);
// 為替の入力欄の初期値：自動で取った為替。なければ、ほかのドル建て銘柄で使った為替
const fxLast = () => state.fx.r || (state.holdings.find((h) => h.usd) || { fx: "" }).fx;
function holdingRow(x) {
  const ben =
    x.threshold > 0
      ? x.shares >= x.threshold
        ? '<span class="badge">優待' + x.threshold + "株</span>"
        : '<span class="badge w">優待まで' + (x.threshold - x.shares) + "株</span>"
      : "";
  const pr =
    rank(x) === 2 || (x.type === "index" && x.nodiv)
      ? ""
      : '<span class="badge">優先 ' + (rank(x) === 1 ? "高" : "低") + "</span>";
  const nd = x.nodiv ? '<span class="badge">配当除外</span>' : "";
  const old =
    (staleDays(x) > 365 ? '<span class="badge w">配当が古い</span>' : "") +
    (valueStale(x) > 30 ? '<span class="badge w">評価額が古い</span>' : "");
  const sold = x.shares <= 0,
    name = esc(x.name) + (x.ticker ? " " + esc(x.ticker) : ""),
    head = '<button class="go" data-h="' + esc(x.id) + '"><div class="row"><span>';
  if (sold)
    return (
      head +
      name +
      '<br><span class="sub">' +
      ACCOUNTS[x.account] +
      " ・ 売却済み</span></span></div></button>"
    );
  const v = holdingValue(x),
    pl = x.value > 0 ? x.value - x.cost : null,
    dv = netDividend(x, state.goal),
    // 右の下の行：配当額順なら配当単価、セクター順ならセクター、ほかは損益
    sub =
      HS.sort === "div"
        ? x.dps > 0 && !x.nodiv
          ? "単価 " + yen(x.dps)
          : "—"
        : HS.sort === "sector"
          ? esc(x.sector || "—")
          : pl === null
            ? "&nbsp;"
            : "損益 " + sgn(pl),
    main =
      HS.sort === "div"
        ? yen(dv) + "/年"
        : HS.sort === "yield"
          ? (v > 0 ? ((dv / v) * 100).toFixed(2) : "0.00") + "%"
          : yen(v);
  return (
    head +
    name +
    ben +
    pr +
    nd +
    old +
    '<br><span class="sub">' +
    ACCOUNTS[x.account] +
    " ・ " +
    x.shares.toLocaleString() +
    (x.type === "index" ? "口" : "株") +
    (x.type === "stock" && !x.dps && !x.nodiv ? " ・ 配当未入力" : "") +
    '</span></span><span class="r">' +
    main +
    '<br><span class="sub ' +
    (HS.sort === "div" || HS.sort === "sector" || pl === null ? "" : dcls(pl)) +
    '">' +
    sub +
    "</span></span></div></button>"
  );
}
function renderHoldings() {
  const el = $("v-holdings");
  const inAcc = (h) => HS.acc === "all" || h.account === HS.acc,
    act = state.holdings.filter((h) => h.shares > 0 && inAcc(h)),
    sold = state.holdings.filter((h) => h.shares <= 0 && inAcc(h));
  el.innerHTML =
    '<div class="pin"><button class="btn top-btn" id="hAdd">＋ 銘柄を登録</button>' +
    (pendingDividend(state).length
      ? '<button class="card go" id="hDiv"><div class="row nb"><span>配当が未入力</span><span class="r warn">' +
        pendingDividend(state).length +
        "件</span></div></button>"
      : "") +
    (state.holdings.length > 1
      ? '<div class="grid2">' +
        fSelect("hFlt", "口座", HS.acc, Object.assign({ all: "全て" }, ACCOUNTS)) +
        fSelect("hSort", "並び順", HS.sort, SORTS) +
        "</div>"
      : "") +
    '</div><div class="body">' +
    (state.holdings.length
      ? (act.length
          ? '<div class="card">' +
            sortList(act)
              .map((x) => holdingRow(x))
              .join("") +
            "</div>"
          : "") +
        (sold.length
          ? '<p class="sub sec">売却済み</p><div class="card">' +
            sold.map((x) => holdingRow(x)).join("") +
            "</div>"
          : "")
      : '<p class="empty">銘柄がありません</p>') +
    (state.holdings.length && !act.length && !sold.length
      ? '<p class="empty">該当する銘柄がありません</p>'
      : "") +
    "</div>";
  $("hAdd").onclick = () => openHolding(null);
  if ($("hDiv")) $("hDiv").onclick = openDividendEntry;
  if ($("hFlt"))
    $("hFlt").onchange = () => {
      HS.acc = $("hFlt").value;
      renderHoldings();
    };
  if ($("hSort"))
    $("hSort").onchange = () => {
      HS.sort = $("hSort").value;
      renderHoldings();
    };
  el.querySelectorAll("[data-h]").forEach((b) => {
    b.onclick = () => openHolding(state.holdings.find((x) => x.id === b.dataset.h));
  });
}
function openHolding(x) {
  editingH = x || null;
  const v = x || {
    name: "",
    ticker: "",
    type: "stock",
    account: "nisa_growth",
    market: "jp",
    sector: "",
    shares: "",
    avg: "",
    price: "",
    dps: "",
    benefit: "",
    threshold: "",
    usd: false,
    fx: "",
    avgU: "",
    priceU: "",
    dpsU: "",
    goalS: "",
    goalL: "",
    prio: 2,
    nodiv: false,
    months: [],
    etf: false,
  };
  const body =
    fText("hName", "銘柄名", v.name, 40) +
    fText("hTicker", "銘柄コード（任意）", v.ticker, 12) +
    '<div class="grid2">' +
    fSelect("hType", "種類", v.etf ? "etf" : v.type, { stock: "個別株", etf: "ETF", index: "インデックス" }) +
    fSelect("hMkt", "市場", v.market, MARKETS) +
    "</div>" +
    fSelect("hAcc", "口座", v.account, ACCOUNTS) +
    fSelect("hPrio", "優先度", String(v.prio), { 1: "高", 2: "中", 3: "低" }) +
    fNum("hShares", "保有株数（売却したら0）", v.shares, "株") +
    '<div class="adj" id="hAdj"></div>' +
    '<div class="grid2">' +
    fNum("hGoalS", "短期の目標株数", v.goalS || "", "株") +
    fNum("hGoalL", "長期の目標株数", v.goalL || "", "株") +
    "</div>" +
    '<div id="hUsW" class="grid2">' +
    fSelect("hCur", "入力の通貨", v.usd ? "usd" : "jpy", { jpy: "円", usd: "ドル" }) +
    fNum("hFx", "1ドル＝何円", v.fx || fxLast(), "円", true) +
    "</div>" +
    fNum("hAvg", "取得単価", shownNum(v.usd ? v.avgU : v.avg), "円", true) +
    fNum("hPrice", "現在値（空なら取得単価）", shownNum(v.usd ? v.priceU : v.price), "円", true) +
    '<div id="hDpsW">' +
    fNum("hDps", "1株あたりの年間配当（予想・税引前）", v.usd ? v.dpsU : v.dps, "円", true) +
    "</div>" +
    '<div id="hMonW">' +
    fChecks("hMonths", "配当を受け取る月", v.months) +
    "</div>" +
    etfHtml() +
    '<details class="more"' +
    (v.sector || v.benefit || v.threshold || v.nodiv ? " open" : "") +
    "><summary>くわしく</summary>" +
    fText("hSec", "セクター", v.sector, 20) +
    '<div class="grid2">' +
    fNum("hBen", "年間の優待価値", v.benefit, "円") +
    fNum("hThr", "優待に必要な株数", v.threshold, "株") +
    "</div>" +
    fSelect("hNoDiv", "配当の計算", v.nodiv ? "1" : "0", { 0: "入れる", 1: "入れない（成長株など）" }) +
    "</details>";
  const rawAvg = v.usd ? v.avgU : v.avg,
    rawPrice = v.usd ? v.priceU : v.price;
  numKeep = { hAvg: [shownNum(rawAvg), rawAvg], hPrice: [shownNum(rawPrice), rawPrice] };
  const acts = [{ label: "保存", run: saveHolding }];
  if (x)
    acts.push({
      label: "削除",
      kind: "danger",
      run: (b) => {
        if (!armed(b, "もう一度押すと削除します")) return;
        state.holdings = state.holdings.filter((y) => y !== editingH);
        state.logs = state.logs.filter((l) => l.hid !== editingH.id);
        closeSheet();
        save();
        toast("削除しました");
      },
    });
  openSheet(x ? "銘柄を直す" : "銘柄を登録", body, acts, () => {
    const sync = () => {
      // 種類に合わせて、名前と単位を変える。インデックスは配当の欄を出さない
      const idx = $("hType").value === "index",
        etf = $("hType").value === "etf";
      // 米国株だけ、円かドルかを選べる。ドルのときは為替を入れ、金額の単位をドルにする
      const us = $("hMkt").value === "us" && !idx,
        usd = us && $("hCur").value === "usd";
      // ETFは、前の年の実績があれば、年間配当と配当月はそこから決まる（入力欄は隠す）
      const auto = etf && !!etfH.plan();
      $("hDpsW").hidden = idx || auto;
      $("hMonW").hidden = auto;
      $("hEtfW").hidden = !etf;
      etfH.units();
      $("hUsW").hidden = !us;
      $("hFx").closest("[data-f]").hidden = !usd;
      ["hAvg", "hPrice", "hDps"].forEach((k) => {
        document.querySelector('[data-f="' + k + '"] .unit').textContent = usd ? "ドル" : "円";
      });
      document.querySelector('[data-f="hShares"] label').textContent = idx
        ? "保有口数（売却したら0）"
        : "保有株数（売却したら0）";
      document.querySelector('[data-f="hShares"] .unit').textContent = idx ? "口" : "株";
      document.querySelector('[data-f="hAvg"] label').textContent = idx
        ? "取得単価（1万口あたり）"
        : "取得単価";
      document.querySelector('[data-f="hPrice"] label').textContent = idx
        ? "現在値（1万口あたり。空なら取得単価）"
        : "現在値（空なら取得単価）";
      const st = idx ? [1000, 10000] : [1, 100]; // 数の増減ボタン
      $("hAdj").innerHTML = [-st[1], -st[0], st[0], st[1]]
        .map(
          (d) =>
            '<button type="button" class="btn ghost sm" data-d="' +
            d +
            '">' +
            (d > 0 ? "+" : "−") +
            Math.abs(d).toLocaleString() +
            "</button>",
        )
        .join("");
      $("hAdj")
        .querySelectorAll("[data-d]")
        .forEach((b) => {
          b.onclick = () => {
            const e = $("hShares");
            e.value = Math.max(0, num("hShares") + Number(b.dataset.d)).toLocaleString("ja-JP");
            e.dispatchEvent(new Event("input", { bubbles: true }));
          };
        });
    };
    // 米国のETFは、分配をドルで入れるのを初期にする（新規のとき）
    const usDefault = () => {
      if (!x && $("hMkt").value === "us" && $("hType").value === "etf") $("hCur").value = "usd";
    };
    $("hType").onchange = () => {
      const idx = $("hType").value === "index";
      if (idx) $("hMkt").value = "fund";
      else if ($("hMkt").value === "fund") $("hMkt").value = "jp";
      usDefault();
      sync();
    }; // インデックスは投信、個別株は日本を初期に
    $("hMkt").onchange = () => {
      usDefault();
      sync();
    };
    $("hCur").onchange = sync;
    etfH = bindEtf(x, () => $("hMkt").value === "us" && $("hCur").value === "usd", sync);
    sync();
  });
}
function saveHolding() {
  clearErrs($("shB"));
  const kind = $("hType").value,
    type = kind === "index" ? "index" : "stock",
    errs = [];
  if (!val("hName")) errs.push(["hName", "銘柄名を入れてください"]);
  if (num("hShares") < (editingH ? 0 : 1)) errs.push(["hShares", "1以上を入れてください"]); // 直すときは0（売却済み）も可
  const usd = $("hMkt").value === "us" && type !== "index" && $("hCur").value === "usd";
  if (usd && num("hFx") <= 0) errs.push(["hFx", "為替を入れてください"]);
  if (errs.length) {
    errs.forEach((e) => showErr(e[0], e[1]));
    document.querySelector('[data-f="' + errs[0][0] + '"]').scrollIntoView({ block: "center" });
    return;
  }
  const dps = type === "index" ? 0 : num("hDps"),
    // 見せた文字のままなら、元の（丸めていない）値を使う
    keep = (id) =>
      numKeep[id] && val(id) === numKeep[id][0] && numKeep[id][1] !== "" ? Number(numKeep[id][1]) : num(id),
    avg = keep("hAvg"),
    price = keep("hPrice");
  const next = cleanHolding({
    id: editingH ? editingH.id : uid(),
    name: val("hName"),
    ticker: val("hTicker"),
    type,
    account: $("hAcc").value,
    market: $("hMkt").value,
    sector: val("hSec"),
    shares: num("hShares"),
    usd,
    fx: usd ? num("hFx") : 0,
    avg,
    price,
    avgU: usd ? avg : 0,
    priceU: usd ? price : 0,
    dpsU: usd ? dps : 0,
    dps,
    benefit: num("hBen"),
    threshold: num("hThr"),
    goalS: num("hGoalS"),
    goalL: num("hGoalL"),
    prio: Number($("hPrio").value),
    nodiv: $("hNoDiv").value === "1",
    months: checked("hMonths"),
    etf: kind === "etf",
    act: kind === "etf" ? etfH.act() : {},
  });
  // 更新日は、値が変わったときだけ今日にする（円に直した値で比べる）
  const same = (k, d) => editingH && editingH[k] === next[k] && editingH[d];
  next.valueAt = next.price <= 0 ? "" : same("price", "valueAt") ? editingH.valueAt : todayStr();
  next.dpsAt = same("dps", "dpsAt") ? editingH.dpsAt : todayStr();
  if (editingH) Object.assign(editingH, next);
  else state.holdings.push(next);
  closeSheet();
  save();
  toast("保存しました");
}
