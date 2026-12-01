"use strict";
// ===== ホームのカード：評価額・バックアップの知らせ・今月と来月の配当・年間の数字 =====
// 役割: ホームに並べる小さなカードと行の部品。数字を出すだけで、状態は変えない
// 依存: util.js, calc.js, plan.js, history.js, storage.js, fields.js
// 公開: HV, valueCard, backupCard, updateCard, dueCard, barRow, statRows, paceText, yoyLine, benefitChip, toggleBenefit
// 評価額・前回比・評価損益。個別株と投信を分けて見られる（両方あるときだけ切替を出す。保存しない）
const HV = { kind: "all" };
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
    '<div class="card">' +
    (both ? segHtml("vKind", kind, VKINDS) : "") +
    r("評価額" + (last ? "（" + mdStr(last) + "更新）" : ""), yen(v)) +
    (p
      ? r(
          "前回（" + mdStr(p.since) + "）比",
          sgn(dv) + " (" + (pct >= 0 ? "+" : "−") + Math.abs(pct).toFixed(1) + "%)",
          dcls(dv),
        )
      : "") +
    r("評価損益", sgn(v - c), dcls(v - c)) +
    "</div>"
  );
}
// 毎月15日になっても現在値が更新されていないとき、ホームに出す（記録開始がその15日より後なら出さない）。押すと取り込みへ
function updateCard(s) {
  const act = s.holdings.filter((h) => h.shares > 0),
    due = updateDay(todayStr()),
    first = s.history.length ? s.history[0].d : "",
    last = act.reduce((a, h) => (h.valueAt > a ? h.valueAt : a), "");
  if (!act.length || last >= due || (first && first > due)) return "";
  return (
    '<button class="card go" id="mUp"><div class="row nb"><span>現在値の更新</span><span class="r warn">' +
    (last ? "前回 " + mdStr(last) : "未更新") +
    "</span></div></button>"
  );
}
// バックアップが30日以上前（未実施なら、記録開始から7日以上）のとき、ホームに出す
function backupCard(s) {
  const first = s.history.length ? s.history[0].d : "";
  if (s.backupAt ? daysSince(s.backupAt) < 30 : daysSince(first) < 7) return "";
  return (
    '<button class="card go" id="mBk"><div class="row nb"><span>バックアップ</span><span class="r warn">' +
    (s.backupAt ? daysSince(s.backupAt) + "日前" : "未実施") +
    "</span></div></button>"
  );
}
// 今月と来月に配当が入る銘柄。受け取りは、その月の月末とみなす
function dueCard(s) {
  const m = thisMon(),
    months = [
      ["今月（月末に受取）", m],
      ["来月", (m % 12) + 1],
    ],
    lists = months.map((x) => dueOf(s.holdings, s.goal, x[1]));
  if (!lists.some((l) => l.length)) return "";
  return (
    '<div class="card">' +
    months
      .map((x, i) => {
        const l = lists[i],
          names =
            l
              .slice(0, 3)
              .map((d) => esc(d.h.name))
              .join("、") + (l.length > 3 ? " ほか" + (l.length - 3) + "件" : "");
        return (
          '<div class="row"><span>' +
          x[0] +
          '<br><span class="sub">' +
          (l.length ? names : "なし") +
          '</span></span><span class="r">' +
          yen(l.reduce((a, d) => a + d.amt, 0)) +
          "</span></div>"
        );
      })
      .join("") +
    "</div>"
  );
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
