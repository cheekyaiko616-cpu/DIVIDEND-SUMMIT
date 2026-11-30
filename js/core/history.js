"use strict";
// ===== 評価額の記録と前回比 =====
// 役割: 保存のたびに、評価額と取得額を銘柄ごとに日付つきで残す（変わったときだけ）。前回との増減と、推移の点列を出す。画面に触れない
// 依存: util.js, model.js, calc.js
// 公開: takeSnapshot, compare, series
const sumOf = (i, ids) =>
  Object.keys(i).reduce((a, k) => (!ids || ids.has(k) ? [a[0] + i[k][0], a[1] + i[k][1]] : a), [0, 0]);
// 今の評価額・取得額を記録する。直前と同じ中身なら記録しない。同じ日に変わったら、その日の記録を書き換える
function takeSnapshot(s) {
  const i = {};
  let n = 0;
  s.holdings.forEach((h) => {
    if (h.shares > 0) {
      i[h.id] = [Math.round(holdingValue(h)), Math.round(h.cost)];
      n++;
    }
  });
  if (!n) return;
  const hs = s.history,
    last = hs[hs.length - 1],
    d = todayStr();
  if (last && JSON.stringify(last.i) === JSON.stringify(i)) return;
  if (last && last.d === d) last.i = i;
  else hs.push({ d, i });
  if (hs.length > MAX_HIST) hs.splice(0, hs.length - MAX_HIST);
}
// 最新の記録と、その前の記録の比べ。記録が2つ未満ならnull。items：銘柄ごとの増減
function compare(s) {
  const hs = s.history;
  if (hs.length < 2) return null;
  const a = hs[hs.length - 2],
    b = hs[hs.length - 1],
    [av, ac] = sumOf(a.i),
    [bv, bc] = sumOf(b.i),
    items = {};
  Object.keys(b.i).forEach((k) => {
    if (a.i[k]) items[k] = { dv: b.i[k][0] - a.i[k][0], dp: b.i[k][0] - b.i[k][1] - (a.i[k][0] - a.i[k][1]) };
  });
  return {
    since: a.d,
    dv: bv - av,
    dvPct: av > 0 ? ((bv - av) / av) * 100 : 0,
    dc: bc - ac,
    dp: bv - bc - (av - ac),
    items,
  };
}
// 推移の点列。市場で絞る（all以外は、今ある銘柄のうちその市場のものだけ）
function series(s, f) {
  const ids = f === "all" ? null : new Set(s.holdings.filter((h) => h.market === f).map((h) => h.id));
  return s.history.map((x) => {
    const [v, c] = sumOf(x.i, ids);
    return { d: x.d, v, c };
  });
}
