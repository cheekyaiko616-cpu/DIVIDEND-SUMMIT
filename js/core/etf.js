"use strict";
// ===== ETFの月別実績 =====
// 役割: ETFの月ごとの実績（1株・税引前）から、今年の予想（年間配当・配当月・月ごとの割合）を出す。ある年の合計が、次の年の予想になる
// 依存: util.js
// 公開: thisYear, cleanAct, actYearSum, etfPlan
const MAX_ACT = 120; // 実績の上限（古いものから消える）
const ACT_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const thisYear = () => Number(todayStr().slice(0, 4));
// 実績の点検："YYYY-MM"→0より大きい数だけ残す
function cleanAct(a) {
  const o = {};
  if (a && typeof a === "object")
    Object.keys(a)
      .filter((k) => ACT_KEY.test(k) && toNum(a[k]) > 0)
      .sort()
      .slice(-MAX_ACT)
      .forEach((k) => {
        o[k] = toNum(a[k]);
      });
  return o;
}
const actYearSum = (act, y) =>
  Math.round(
    Object.keys(act)
      .filter((k) => k.startsWith(y + "-"))
      .reduce((a, k) => a + act[k], 0) * 10000,
  ) / 10000;
// 今年の予想：今年より前で、いちばん新しい年の実績をそのまま使う（なければ null）。toYen：入力の金額を円に直す関数
function etfPlan(act, toYen, year) {
  const ys = Object.keys(act)
    .map((k) => Number(k.slice(0, 4)))
    .filter((y) => y < year);
  if (!ys.length) return null;
  const y = Math.max(...ys),
    mw = {};
  Object.keys(act)
    .filter((k) => k.startsWith(y + "-"))
    .forEach((k) => {
      mw[Number(k.slice(5, 7))] = toYen(act[k]);
    });
  const months = Object.keys(mw)
    .map(Number)
    .sort((a, b) => a - b);
  const sum = (f) => Math.round(months.reduce((a, m) => a + f(m), 0) * 10000) / 10000;
  return {
    y,
    months,
    mw,
    dps: sum((m) => mw[m]),
    dpsU: actYearSum(act, y),
  };
}
