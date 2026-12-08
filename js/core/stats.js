"use strict";
// ===== 分析用の集計 =====
// 役割: 年間配当・年利・円チャート／ツリーマップの分け方・月ごとの受取。画面に触れない
// 依存: model.js, calc.js
// 公開: summary, distribution, treemap, monthlyOf
function summary(list, g, base, after) {
  const annual = list.reduce((a, h) => a + divOf(h, g, after), 0);
  const value = list.reduce((a, h) => a + (base === "value" ? holdingValue(h) : h.cost), 0);
  return {
    annual,
    month: annual / 12,
    value,
    yieldPct: value > 0 ? (annual / value) * 100 : 0,
    count: list.length,
  };
}
// 分け方。銘柄・セクター・カテゴリ（市場）は配当額（配当が無い組は評価額）、利回りは評価額（取得額）の割合
function distribution(list, g, mode, base, after) {
  const map = new Map(),
    noDiv = list.every((h) => divOf(h, g, after) <= 0); // 配当が出ない組（投信だけなど）は、評価額（取得額）の割合で見せる
  list.forEach((h) => {
    const val = base === "value" ? holdingValue(h) : h.cost,
      d = divOf(h, g, after);
    let key,
      amt = noDiv ? val : d;
    if (mode === "name") key = h.name;
    else if (mode === "sector") key = h.sector || "未設定";
    else if (mode === "cat") key = MARKETS[h.market] || "その他";
    else {
      const lo = Math.floor((val > 0 ? (d / val) * 100 : 0) * 2) / 2;
      key = lo.toFixed(1) + "〜" + (lo + 0.5).toFixed(1) + "%";
      amt = val;
    }
    map.set(key, (map.get(key) || 0) + amt);
  });
  const items = [...map].map(([label, amount]) => ({ label, amount })).filter((x) => x.amount > 0);
  return items.sort(
    mode === "yield" ? (a, b) => parseFloat(a.label) - parseFloat(b.label) : (a, b) => b.amount - a.amount,
  );
}
// ツリーマップ：面積が金額に比例する長方形に分ける（縦横を交互に二分）。各長方形に元の並びの番号 i を付ける
function treemap(items, x, y, w, h, vertical, base) {
  const b = base || 0;
  if (!items.length) return [];
  if (items.length === 1) return [{ ...items[0], i: b, x, y, w, h }];
  const total = items.reduce((a, q) => a + q.amount, 0);
  let acc = 0,
    k = 0;
  while (k < items.length - 1 && acc + items[k].amount <= total / 2) {
    acc += items[k].amount;
    k++;
  }
  if (k === 0) {
    acc = items[0].amount;
    k = 1;
  }
  const a = items.slice(0, k),
    c = items.slice(k),
    r = acc / total;
  return vertical
    ? treemap(a, x, y, w * r, h, !vertical, b).concat(
        treemap(c, x + w * r, y, w * (1 - r), h, !vertical, b + k),
      )
    : treemap(a, x, y, w, h * r, !vertical, b).concat(
        treemap(c, x, y + h * r, w, h * (1 - r), !vertical, b + k),
      );
}
// 月ごとの受取（権利月に年間の配当を等分。ETFは月別の実績の割合）
function monthlyOf(list, g, after) {
  const out = Array(12).fill(0);
  list.forEach((h) => {
    const ms = h.months || [];
    if (!ms.length) return;
    const a = divOf(h, g, after);
    ms.forEach((m) => {
      out[m - 1] += a * monthShare(h, m);
    });
  });
  return out;
}
