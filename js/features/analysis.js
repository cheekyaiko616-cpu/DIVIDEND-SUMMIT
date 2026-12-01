"use strict";
// ===== 分析の画面：年間配当・年利・評価額・円チャート・月別チャート・ツリーマップ =====
// 役割: 絞り込みと切り替えで、配当の内訳を見る。切り替えは保存しない（開き直すと初期に戻る）
// 依存: util.js, calc.js, stats.js, storage.js, dom.js, fields.js, home-cards.js, trend.js
// 公開: renderAnalysis
const AN = { filter: "all", chart: "pie", mode: "name", base: "value", after: true, month: 0 }; // month：月別チャートで選んだ月（0＝今月）
const PALETTE = [
  "#2e7d5b",
  "#e0612b",
  "#4a7fc1",
  "#c9a227",
  "#8e5bb5",
  "#d0577f",
  "#3fa7a3",
  "#7a8b3a",
  "#b4531c",
  "#6b7b86",
];
function arc(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)],
    big = a1 - a0 > Math.PI ? 1 : 0,
    [x0, y0] = p(r1, a0),
    [x1, y1] = p(r1, a1),
    [x2, y2] = p(r0, a1),
    [x3, y3] = p(r0, a0);
  return (
    "M" +
    x0 +
    " " +
    y0 +
    "A" +
    r1 +
    " " +
    r1 +
    " 0 " +
    big +
    " 1 " +
    x1 +
    " " +
    y1 +
    "L" +
    x2 +
    " " +
    y2 +
    "A" +
    r0 +
    " " +
    r0 +
    " 0 " +
    big +
    " 0 " +
    x3 +
    " " +
    y3 +
    "Z"
  );
}
function donutSvg(items, count) {
  const tot = items.reduce((a, b) => a + b.amount, 0),
    full = Math.PI * 2 - 0.0001;
  let a = 0,
    paths = "";
  items.forEach((it, i) => {
    const sw = (it.amount / tot) * Math.PI * 2;
    paths +=
      '<path d="' +
      arc(100, 100, 52, 90, a, items.length === 1 ? full : Math.min(a + sw, full)) +
      '" fill="' +
      PALETTE[i % PALETTE.length] +
      '"/>';
    a += sw;
  });
  return (
    '<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="円チャート">' +
    paths +
    '<text class="lb" x="100" y="94" text-anchor="middle" style="font-size:11px">銘柄数</text><text x="100" y="116" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor">' +
    count +
    "件</text></svg>"
  );
}
// 長い名前は、幅に入る文字数で切って「…」を付ける（全角は1文字11px）
const fitLabel = (t, w) => {
  const n = Math.floor(w / 11);
  return t.length <= n ? t : t.slice(0, Math.max(1, n - 1)) + "…";
};
// 凡例は上位5件だけ。残りは「その他」にまとめる（1画面に収めるため）
function legendItems(items) {
  if (items.length <= 6) return items;
  const rest = items.slice(5);
  return items
    .slice(0, 5)
    .concat({ label: "その他 " + rest.length + "件", amount: rest.reduce((a, b) => a + b.amount, 0) });
}
function treemapSvg(items) {
  const W = 320,
    H = 120,
    tot = items.reduce((a, b) => a + b.amount, 0);
  return (
    '<svg class="tm" viewBox="0 0 ' +
    W +
    " " +
    H +
    '" role="img" aria-label="ツリーマップ">' +
    treemap(items, 0, 0, W, H, true)
      .map(
        (r) =>
          '<rect x="' +
          (r.x + 1) +
          '" y="' +
          (r.y + 1) +
          '" width="' +
          Math.max(0, r.w - 2) +
          '" height="' +
          Math.max(0, r.h - 2) +
          '" rx="4" fill="' +
          PALETTE[r.i % PALETTE.length] +
          '"/>' +
          (r.w > 46 && r.h > 28
            ? '<text x="' +
              (r.x + 6) +
              '" y="' +
              (r.y + 16) +
              '" font-size="11" fill="#fff">' +
              esc(fitLabel(r.label, r.w - 10)) +
              '</text><text x="' +
              (r.x + 6) +
              '" y="' +
              (r.y + 30) +
              '" font-size="10" fill="#fff" opacity=".9">' +
              ((r.amount / tot) * 100).toFixed(1) +
              "%</text>"
            : ""),
      )
      .join("") +
    "</svg>"
  );
}
function renderAnalysis() {
  const s = state,
    el = $("v-analysis");
  if (!s.holdings.length) {
    el.innerHTML = '<p class="empty">銘柄を登録すると、ここに分析が出ます</p>';
    return;
  }
  const list = filterList(s, AN.filter),
    sm = summary(list, s.goal, AN.base, AN.after),
    baseName = AN.base === "value" ? "評価額" : "取得額";
  let h =
    '<div class="hero"><div class="n num">' +
    yen(sm.annual) +
    '</div><div class="t">年間の配当 ・ 月平均 ' +
    yen(sm.month) +
    '</div><div class="pills"><span class="pill on">年利 ' +
    sm.yieldPct.toFixed(2) +
    '%</span><button class="pill" id="aBase">基準：' +
    baseName +
    '</button><button class="pill" id="aTax">税：' +
    (AN.after ? "引後" : "引前") +
    "</button>" +
    (benefitTotal(s)
      ? '<button class="pill" id="aBen">優待：' + (s.goal.benefit ? "含む" : "除く") + "</button>"
      : "") +
    "</div></div>" +
    '<div class="grid2">' +
    fSelect("aFilter", "銘柄の種類", AN.filter, { all: "全て", jp: "日本株", us: "米国株", fund: "投信" }) +
    fSelect("aChart", "グラフ", AN.chart, { pie: "円チャート", bar: "月別", tree: "ツリー", trend: "推移" }) +
    "</div>";
  if (AN.chart === "bar") {
    const cal = monthlyOf(list, s.goal, AN.after),
      mx = Math.max(1, ...cal),
      now = thisMon(),
      sel = AN.month || now;
    const st = (m) => (m < now ? "done" : m === now ? "now" : "plan"),
      stLabel = { done: "受取済み", now: "今月末に受取", plan: "予定" };
    const got = cal.slice(0, now - 1).reduce((a, b) => a + b, 0),
      left = cal.slice(now - 1).reduce((a, b) => a + b, 0),
      due = dueOf(list, s.goal, sel, AN.after);
    h +=
      '<div class="card"><div class="bars" id="aCal">' +
      cal
        .map(
          (v, i) =>
            '<button class="bc ' +
            st(i + 1) +
            (i + 1 === sel ? " sel" : "") +
            '" data-m="' +
            (i + 1) +
            '" aria-label="' +
            (i + 1) +
            "月 " +
            yen(v) +
            '"><b style="height:' +
            Math.round((v / mx) * 70) +
            'px"></b>' +
            (i + 1) +
            "</button>",
        )
        .join("") +
      "</div>" +
      '<div class="two"><div><div class="sub">受取済み（先月まで）</div><b class="num">' +
      yen(got) +
      '</b></div><div><div class="sub">今月以降の予定</div><b class="num">' +
      yen(left) +
      "</b></div></div>" +
      "</div>" +
      '<div class="card dense"><div class="row nb"><b>' +
      sel +
      "月の配当（" +
      stLabel[st(sel)] +
      '）</b><span class="r">' +
      yen(cal[sel - 1]) +
      "</span></div>" +
      (due.length
        ? (due.length > 4
            ? due.slice(0, 3).concat({
                h: { name: "ほか " + (due.length - 3) + "件" },
                amt: due.slice(3).reduce((a, d) => a + d.amt, 0),
              })
            : due
          )
            .map(
              (d) =>
                '<div class="row"><span>' +
                esc(d.h.name) +
                '</span><span class="r">' +
                yen(d.amt) +
                "</span></div>",
            )
            .join("")
        : '<p class="sub">この月に入る配当はありません</p>') +
      "</div>";
  } else if (AN.chart === "trend") {
    h += '<div class="card">' + trendCard(s, AN.filter) + "</div>";
  } else {
    h += segHtml("aMode", AN.mode, [
      ["name", "銘柄"],
      ["sector", "セクター"],
      ["yield", "利回り"],
      ["cat", "カテゴリ"],
    ]);
    const items = distribution(list, s.goal, AN.mode, AN.base, AN.after),
      tot = items.reduce((a, b) => a + b.amount, 0);
    h += items.length
      ? '<div class="card">' +
        (AN.chart === "pie" ? donutSvg(items, list.length) : treemapSvg(items)) +
        '<div class="leg">' +
        legendItems(items)
          .map(
            (it, i) =>
              '<div class="row"><span><i class="dot" style="background:' +
              PALETTE[i % PALETTE.length] +
              '"></i>' +
              esc(it.label) +
              '</span><span class="r"><span class="pc">' +
              ((it.amount / tot) * 100).toFixed(1) +
              '%</span><span class="am">' +
              yen(it.amount) +
              "</span></span></div>",
          )
          .join("") +
        "</div></div>"
      : '<p class="empty">表示できる配当がありません</p>';
  }
  el.innerHTML = h;
  const set = (k) => (v) => {
    AN[k] = v;
    renderAnalysis();
  };
  $("aCal") &&
    $("aCal")
      .querySelectorAll("[data-m]")
      .forEach((b) => {
        b.onclick = () => {
          AN.month = Number(b.dataset.m);
          renderAnalysis();
        };
      });
  $("aChart").onchange = () => set("chart")($("aChart").value);
  bindSeg("aMode", set("mode"));
  $("aFilter").onchange = () => set("filter")($("aFilter").value);
  $("aBase").onclick = () => {
    AN.base = AN.base === "value" ? "cost" : "value";
    renderAnalysis();
  };
  if ($("aBen")) $("aBen").onclick = toggleBenefit;
  $("aTax").onclick = () => {
    AN.after = !AN.after;
    renderAnalysis();
  };
}
