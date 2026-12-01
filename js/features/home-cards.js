"use strict";
// ===== ホームのカード：評価額・お知らせ（更新・バックアップ）・年間の数字 =====
// 役割: ホームに並べる小さなカードと行の部品。数字を出すだけで、状態は変えない
// 依存: util.js, calc.js, plan.js, history.js, storage.js, dom.js, fields.js
// 公開: HV, pagerDots, bindPager, valueCard, noticeCard, barRow, statRows, paceText, yoyLine, benefitChip, toggleBenefit
// 評価額（更新日・前回比つき）・評価損益。個別株と投信を分けて見られる（両方あるときだけ切替を出す。保存しない）
const HV = { kind: "all", page: 0 }; // 切替の状態（保存しない）。page は目標の割合(0)／グラフ(1)
const VKINDS = [
  ["all", "全体"],
  ["stock", "個別株"],
  ["index", "投信"],
];
function valueCard(s) {
  const all = s.holdings.filter((h) => h.shares > 0);
  if (!all.length) return "";
  const both = all.some((h) => h.type === "stock") && all.some((h) => h.type === "index"),
    kind = both ? HV.kind : "all",
    act = kind === "all" ? all : all.filter((h) => h.type === kind),
    v = act.reduce((a, h) => a + holdingValue(h), 0),
    c = act.reduce((a, h) => a + h.cost, 0),
    p = compare(s),
    last = s.history.length ? s.history[s.history.length - 1].d : "";
  const dv = p ? act.reduce((a, h) => a + (p.items[h.id] ? p.items[h.id].dv : 0), 0) : 0,
    pct = v - dv > 0 ? (dv / (v - dv)) * 100 : 0;
  const r = (l, x, cls) =>
    '<div class="row"><span>' + l + '</span><span class="r ' + (cls || "") + '">' + x + "</span></div>";
  return (
    '<div class="card dense">' +
    (both ? segHtml("vKind", kind, VKINDS) : "") +
    '<div class="row"><span>評価額' +
    (last ? '<br><span class="sub">' + mdStr(last) + "更新</span>" : "") +
    '</span><span class="r">' +
    yen(v) +
    (p
      ? '<br><span class="sub ' +
        dcls(dv) +
        '">前回比 ' +
        sgn(dv) +
        " (" +
        (pct >= 0 ? "+" : "−") +
        Math.abs(pct).toFixed(1) +
        "%)</span>"
      : "") +
    "</span></div>" +
    r("評価損益", sgn(v - c), dcls(v - c)) +
    "</div>"
  );
}
// 上のお知らせは1行だけ。現在値の更新（毎月15日）を先に、済んでいればバックアップ（30日以上前、未実施なら記録開始から7日以上）。押すと取り込み／設定へ
function noticeCard(s) {
  const act = s.holdings.filter((h) => h.shares > 0),
    due = updateDay(todayStr()),
    first = s.history.length ? s.history[0].d : "",
    last = act.reduce((a, h) => (h.valueAt > a ? h.valueAt : a), "");
  const row = (id, label, val) =>
    '<button class="card go" id="' +
    id +
    '"><div class="row nb"><span>' +
    label +
    '</span><span class="r warn">' +
    val +
    "</span></div></button>";
  if (act.length && last < due && !(first && first > due))
    return row("mUp", "現在値の更新", last ? "前回 " + mdStr(last) : "未更新");
  if (s.backupAt ? daysSince(s.backupAt) >= 30 : daysSince(first) >= 7)
    return row("mBk", "バックアップ", s.backupAt ? daysSince(s.backupAt) + "日前" : "未実施");
  return "";
}
// 横にスライドして切り替える（割合／グラフ）。点を押しても切り替わる。スクロールの通知だけで動く（常駐処理なし）
function pagerDots(n) {
  return n > 1
    ? '<div class="dots" id="mDots">' +
        Array.from(
          { length: n },
          (_, i) =>
            '<button data-p="' +
            i +
            '" aria-label="' +
            (i ? "グラフ" : "目標に対する割合") +
            '"' +
            (i === HV.page ? ' class="on"' : "") +
            "></button>",
        ).join("") +
        "</div>"
    : "";
}
function bindPager() {
  const pg = $("mPager"),
    dots = $("mDots");
  if (!pg || !dots) return;
  pg.scrollLeft = HV.page * pg.clientWidth;
  pg.onscroll = () => {
    const i = Math.round(pg.scrollLeft / pg.clientWidth);
    if (i !== HV.page) {
      HV.page = i;
      dots.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
    }
  };
  dots.querySelectorAll("button").forEach((b) => {
    b.onclick = () => pg.scrollTo({ left: Number(b.dataset.p) * pg.clientWidth, behavior: "smooth" });
  });
}
function barRow(label, v, tgt, pct) {
  return (
    '<div class="bl"><div class="row nb"><span>' +
    label +
    '</span><span class="r"><b>' +
    v +
    "</b> / " +
    tgt +
    '</span></div><div class="bt"><div class="bf" style="width:' +
    pct +
    '%"></div></div></div>'
  );
}
// 年間・月あたり
function statRows(s) {
  const total = annualTotal(s);
  return (
    '<div class="row"><span>年間の手取り配当</span><span class="r"><b>' +
    yen(total) +
    '</b></span></div><div class="row"><span>月あたり</span><span class="r">' +
    yen(total / 12) +
    " / 目標 " +
    yen(s.goal.monthly) +
    "</span></div>"
  );
}
// 計画との差と、今のペースでの到達の見込み
function paceText(s) {
  const plan = planAt(s, monthStr()),
    fm = forecastMonths(s),
    p = planInfo(s);
  let t = "";
  if (plan != null) {
    const d = annualTotal(s) - plan;
    t +=
      '<p>計画より年間で <b class="' +
      (d >= 0 ? "" : "warn") +
      '">' +
      (d >= 0 ? "+" : "−") +
      yen(Math.abs(d)) +
      (d >= 0 ? "（先行）" : "（遅れ）") +
      "</b></p>";
  }
  if (fm === null) t += '<p class="sub">到達の見込み：予測できません</p>';
  else if (fm > 0) {
    const eta = addMonths(monthStr(), fm),
      late = p ? ymIdx(eta) - p.x1 : 0;
    t +=
      '<p class="sub">今のペースでは ' +
      ymLabel(eta) +
      "ごろ" +
      (p
        ? "（希望より " + (late > 0 ? late + "か月遅れ" : late < 0 ? -late + "か月早い" : "ちょうど") + "）"
        : "") +
      "</p>";
  }
  return t;
}
// 年間の手取り配当の、1年前との差と伸び率（買付の記録から、1年前の配当を逆算する）
function yoyLine(s) {
  const prev = annualAt(s, addMonths(monthStr(), -12)),
    d = annualTotal(s) - prev;
  if (prev <= 0) return "";
  const pct = (d / prev) * 100;
  return (
    '<div class="sub ' +
    dcls(d) +
    '">1年前比 ' +
    sgn(d) +
    "（" +
    (pct >= 0 ? "+" : "−") +
    Math.abs(pct).toFixed(1) +
    "%）</div>"
  );
}
// 優待を配当に含めるかを、1回押して切り替える。優待を入れた銘柄がなければ出さない
function benefitChip(s, id) {
  if (!benefitTotal(s)) return "";
  return (
    '<button class="chip' +
    (s.goal.benefit ? " on" : "") +
    '" id="' +
    id +
    '">優待：' +
    (s.goal.benefit ? "含む" : "除く") +
    " " +
    yen(benefitTotal(s)) +
    "</button>"
  );
}
function toggleBenefit() {
  state.goal.benefit = !state.goal.benefit;
  save();
}
