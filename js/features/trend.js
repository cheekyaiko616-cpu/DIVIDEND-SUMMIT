"use strict";
// ===== 評価額の推移（分析の「推移」）=====
// 役割: 評価額と取得額の記録を折れ線にし、期間の増減を並べる
// 依存: util.js, history.js
// 公開: trendCard
function trendCard(s, f) {
  const pts = series(s, f);
  if (pts.length < 2) return '<p class="empty">記録が2回たまると出ます</p>';
  const W = 320,
    H = 170,
    L = 8,
    R = 8,
    T = 14,
    B = 22,
    day = (d) => Date.parse(d) / 86400000,
    t0 = day(pts[0].d),
    t1 = day(pts[pts.length - 1].d);
  const all = pts.flatMap((p) => [p.v, p.c]),
    hi = Math.max(...all),
    lo = Math.min(...all),
    pad = (hi - lo) * 0.1 || hi * 0.05 || 1,
    ymin = Math.max(0, lo - pad),
    ymax = hi + pad;
  const X = (p, i) => L + (t1 > t0 ? (day(p.d) - t0) / (t1 - t0) : i / (pts.length - 1)) * (W - L - R),
    Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const line = (k) => pts.map((p, i) => X(p, i).toFixed(1) + "," + Y(p[k]).toFixed(1)).join(" "),
    md = mdStr,
    man = (v) => (v / 10000).toFixed(1) + "万";
  const a = pts[0],
    b = pts[pts.length - 1],
    lastX = X(b, pts.length - 1),
    dv = b.v - a.v,
    dc = b.c - a.c,
    dp = b.v - b.c - (a.v - a.c);
  const row = (l, x, cls) =>
    '<div class="row"><span>' + l + '</span><span class="r ' + cls + '">' + x + "</span></div>";
  return (
    '<svg class="lc" viewBox="0 0 ' +
    W +
    " " +
    H +
    '" role="img" aria-label="評価額と取得額の推移"><line class="gl" x1="' +
    L +
    '" x2="' +
    (W - R) +
    '" y1="' +
    Y(hi) +
    '" y2="' +
    Y(hi) +
    '"/><line class="gl" x1="' +
    L +
    '" x2="' +
    (W - R) +
    '" y1="' +
    Y(lo) +
    '" y2="' +
    Y(lo) +
    '"/>' +
    '<text class="lb" x="' +
    L +
    '" y="' +
    (Y(hi) - 3) +
    '">' +
    man(hi) +
    '</text><text class="lb" x="' +
    L +
    '" y="' +
    (Y(lo) + 11) +
    '">' +
    man(lo) +
    "</text>" +
    '<polyline class="ln cost" points="' +
    line("c") +
    '"/><polyline class="ln act" points="' +
    line("v") +
    '"/><circle class="pt-now" cx="' +
    lastX +
    '" cy="' +
    Y(b.v) +
    '" r="4"/>' +
    '<text class="lb" x="' +
    L +
    '" y="' +
    (H - 6) +
    '">' +
    md(a.d) +
    '</text><text class="lb" x="' +
    (W - R) +
    '" y="' +
    (H - 6) +
    '" text-anchor="end">' +
    md(b.d) +
    "</text></svg>" +
    '<div class="lg"><span><i style="background:var(--accent)"></i>評価額</span><span><i style="background:var(--muted)"></i>取得額</span></div>' +
    row("評価額（" + md(a.d) + "→" + md(b.d) + "）", sgn(dv), dcls(dv)) +
    row("取得額", sgn(dc), dcls(dc)) +
    row("値動きの損益", sgn(dp), dcls(dp))
  );
}
