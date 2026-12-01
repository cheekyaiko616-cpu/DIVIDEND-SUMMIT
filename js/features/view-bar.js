"use strict";
// ===== 目標の見せ方：10分割の横バー・注目する目標・計画と実績のグラフ =====
// 役割: 1本の横バーを10分割して現在地を塗り、押した%の目標を示す。計画線と実績線のグラフ
// 依存: util.js, model.js, calc.js, plan.js
// 公開: MV, focusP, segBar, focusText, lineChart
const MV = { focus: null }; // 注目する目標の p（null＝次の目標）。開き直すと次に戻る
const focusP = (s) => MV.focus || (nextMilestone(s) || { p: 100 }).p;
// 1本の横バーを10分割。各区間は現在地に応じて塗る（届いた区間は全部・途中は一部）。押すとその%の目標に切り替わる
function segBar(s, fp) {
  const pct = progress(s),
    p = planInfo(s),
    plan = p ? planAt(s, monthStr()) : null,
    t = targetAnnual(s),
    nx = nextMilestone(s);
  const planPct = plan != null && t > 0 ? Math.max(0, Math.min(100, (plan / t) * 100)) : null;
  const cells = MILESTONES.map(
    (m) =>
      '<button class="sg' +
      (m.p === fp ? " on" : "") +
      '" data-v="' +
      m.p +
      '" aria-label="' +
      m.p +
      '%の目標"><i style="width:' +
      Math.max(0, Math.min(100, (pct - (m.p - 10)) * 10)) +
      '%"></i></button>',
  ).join("");
  const nums = MILESTONES.map(
    (m) => '<span class="' + (m.p === fp ? "on" : "") + '">' + (nx && nx.p === m.p ? "次" : m.p) + "</span>",
  ).join("");
  return (
    '<div class="sgw"><div class="sgb" id="mvFocus">' +
    cells +
    (planPct != null ? '<div class="bp" style="left:' + planPct + '%"><span>計画</span></div>' : "") +
    '</div><div class="sgn">' +
    nums +
    "</div></div>"
  );
}
function focusText(s, r) {
  const name = r.p === 100 ? "最終目標" : r.p + "%の目標",
    total = annualTotal(s);
  let t =
    '<div class="row nb"><span>' +
    name +
    '</span><span class="r"><b>月 ' +
    yen(r.monthly) +
    "</b>（年 " +
    yen(r.annual) +
    ")</span></div>";
  if (r.done) return t + '<p class="sub">' + ymLabel(r.reached) + "</p>";
  const b = bestStock(s),
    parts = [r.plan ? "計画 " + ymLabel(r.plan) : "", r.eta ? "予測 " + ymLabel(r.eta) : ""].filter(Boolean);
  t += "<p>あと <b>" + yen(r.annual - total) + "</b>（月 " + yen((r.annual - total) / 12) + "）</p>";
  if (parts.length) t += '<p class="sub">' + parts.join(" ／ ") + "</p>";
  if (b)
    t +=
      '<p class="sub">' +
      esc(b.name) +
      " なら、あと約 " +
      sharesNeeded(r.annual - total, b, s.goal).toLocaleString() +
      "株</p>";
  return t;
}
// 計画線と実績線のグラフ。注目する到達点の線を強調する。縦軸は変化が見える範囲に絞る
function lineChart(s, fp) {
  const p = planInfo(s);
  if (!p) return "";
  const now = ymIdx(monthStr()),
    t = targetAnnual(s),
    fm = forecastMonths(s),
    tb = milestoneTable(s),
    flv = (t * fp) / 100;
  const cn = Math.min(Math.max(now, p.x0), p.x1), // 横軸は設定した期間（開始〜期限）だけ。今がその外なら端に置く
    W = 320,
    H = 210,
    L = 26,
    R = 8,
    T = 12,
    B = 22;
  const step = Math.max(1, Math.ceil((cn - p.x0) / 60)),
    act = [];
  for (let i = p.x0; i <= cn; i += step) act.push([i, annualAt(s, idxYm(i))]);
  if (act[act.length - 1][0] !== cn) act.push([cn, cn === now ? annualTotal(s) : annualAt(s, idxYm(cn))]);
  const hi = Math.max(t, ...act.map((a) => a[1])),
    lo = Math.min(p.a0, flv, ...act.map((a) => a[1])),
    ymin = Math.max(0, lo - (hi - lo) * 0.25),
    ymax = hi + (hi - lo) * 0.1;
  const X = (i) => L + ((i - p.x0) / (p.x1 - p.x0)) * (W - L - R),
    Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const pts = (a) => a.map((q) => X(q[0]).toFixed(1) + "," + Y(q[1]).toFixed(1)).join(" ");
  const lines = tb
    .filter((r) => r.annual > ymin + (ymax - ymin) * 0.06)
    .map((r) => {
      const y = Y(r.annual),
        on = r.p === fp,
        c = r.done ? " ok" : "";
      return (
        '<line class="gl' +
        (on ? " on" : r.p === 100 ? " top" : "") +
        '" x1="' +
        L +
        '" x2="' +
        (W - R) +
        '" y1="' +
        y +
        '" y2="' +
        y +
        '"/><text class="lb' +
        (on ? " on" : c) +
        '" x="' +
        (L - 3) +
        '" y="' +
        (y + 3) +
        '" text-anchor="end">' +
        (r.p === 100 ? "目標" : r.p + "%") +
        "</text>" +
        (on
          ? '<text class="lb on" x="' +
            (W - R) +
            '" y="' +
            (y - 4) +
            '" text-anchor="end">目標 月' +
            Math.round(r.monthly).toLocaleString() +
            "円</text>"
          : "")
      );
    })
    .join("");
  const dots = tb
    .filter((r) => r.annual > ymin)
    .map((r) =>
      r.done && r.reached
        ? '<circle class="pt-act" cx="' +
          Math.max(L, X(ymIdx(r.reached))) +
          '" cy="' +
          Y(r.annual) +
          '" r="3.2"/>'
        : r.plan
          ? '<circle class="pt-plan" cx="' + X(ymIdx(r.plan)) + '" cy="' + Y(r.annual) + '" r="2.8"/>'
          : "",
    )
    .join("");
  const cur = annualTotal(s),
    fEnd = Math.min(now + fm, p.x1), // 予測の線は、期限で切る
    fc =
      fm && fm > 0 && fm < 240 && now < p.x1
        ? '<polyline class="ln fc" points="' +
          pts([
            [now, cur],
            [fEnd, cur + ((t - cur) * (fEnd - now)) / fm],
          ]) +
          '"/>'
        : "";
  const yl = (i) => {
    const [y, m] = idxYm(i).split("-");
    return y.slice(2) + "/" + Number(m);
  };
  return (
    '<svg class="lc" viewBox="0 0 ' +
    W +
    " " +
    H +
    '" role="img" aria-label="計画線と実績線">' +
    lines +
    '<polyline class="ln plan" points="' +
    pts([
      [p.x0, p.a0],
      [p.x1, t],
    ]) +
    '"/>' +
    fc +
    '<polyline class="ln act" points="' +
    pts(act) +
    '"/>' +
    dots +
    '<line class="now-ln" x1="' +
    X(cn) +
    '" x2="' +
    X(cn) +
    '" y1="' +
    T +
    '" y2="' +
    (H - B) +
    '"/><circle class="pt-now" cx="' +
    X(cn) +
    '" cy="' +
    Y(annualTotal(s)) +
    '" r="4"/>' +
    '<text class="lb" x="' +
    L +
    '" y="' +
    (H - 6) +
    '">' +
    yl(p.x0 + 1) +
    "</text>" +
    (X(cn) > L + 40 && X(cn) < W - R - 40
      ? '<text class="lb" x="' + X(cn) + '" y="' + (H - 6) + '" text-anchor="middle">今</text>'
      : "") +
    '<text class="lb" x="' +
    X(p.x1) +
    '" y="' +
    (H - 6) +
    '" text-anchor="' +
    "end" +
    '">' +
    yl(p.x1) +
    "</text></svg>" +
    '<div class="lg">' +
    '<span><i style="background:var(--accent)"></i>実績</span>' +
    '<span><i style="background:var(--plan)"></i>計画</span>' +
    '<span><i class="fc"></i>予測</span>' +
    "</div>"
  );
}
