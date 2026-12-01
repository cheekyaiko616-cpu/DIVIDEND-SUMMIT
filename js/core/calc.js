"use strict";
// ===== 配当・進み具合の計算 =====
// 役割: 税引後の配当・達成率・次の合目・到達予測・元本の内訳。画面に触れない
// 依存: util.js, model.js
// 公開: taxFactor, netDividend, divOf, dueOf, thisMon, holdingValue, annualTotal, targetAnnual, progress, nextMilestone, bestStock, sharesNeeded, stockYield, forecastMonths, nisaUsed, coreRatio, applyLog, monthClimb, staleDays, daysSince, valueStale, filterList, benefitTotal
const TAX = 0.79685; // 特定口座：所得税15.315%＋住民税5%＝20.315%を引いた残りの割合
// NISAは、受け取り方式が「非課税」のときだけ税がかからない（設定で切り替える）
const taxFactor = (h, g) => (h.account === "specific" ? TAX : g.nisaTaxFree ? 1 : TAX);
const netDividend = (h, g) => h.shares * h.dps * taxFactor(h, g);
const benefitEligible = (h) => h.benefit > 0 && (h.threshold <= 0 || h.shares >= h.threshold);
const benefitOf = (h, g) => (g.benefit && benefitEligible(h) ? h.benefit : 0);
// 優待を含めたときに増える年間の金額（設定が除くでも計算する）。配当除外の銘柄は数えない
const benefitTotal = (s) =>
  s.holdings.reduce((a, h) => a + (h.shares > 0 && !h.nodiv && benefitEligible(h) ? h.benefit : 0), 0);
const divOf = (h, g, after) =>
  h.shares > 0 && !h.nodiv ? (after ? netDividend(h, g) : h.shares * h.dps) + benefitOf(h, g) : 0; // 売却済み（保有0）と配当除外は、配当も優待もなし
const holdingValue = (h) => (h.value > 0 ? h.value : h.cost); // 評価額が未入力なら取得額で代用
const annualTotal = (s) => s.holdings.reduce((a, h) => a + divOf(h, s.goal, true), 0);
const targetAnnual = (s) => s.goal.monthly * 12;
const progress = (s) => {
  const t = targetAnnual(s);
  return t > 0 ? Math.min(100, (annualTotal(s) / t) * 100) : 0;
};
function nextMilestone(s) {
  const pct = progress(s),
    m = MILESTONES.find((x) => x.p > pct);
  return m ? { n: m.n, p: m.p, remain: Math.max(0, (targetAnnual(s) * m.p) / 100 - annualTotal(s)) } : null;
}
// 取得額あたりの手取り配当が最も高い個別株
function bestStock(s) {
  let best = null,
    by = 0;
  s.holdings.forEach((h) => {
    if (h.type !== "stock" || h.nodiv || h.shares <= 0 || h.dps <= 0 || h.cost <= 0) return;
    const y = (h.dps * taxFactor(h, s.goal)) / (h.cost / h.shares);
    if (y > by) {
      by = y;
      best = h;
    }
  });
  return best;
}
const sharesNeeded = (remain, h, g) => {
  const per = h.dps * taxFactor(h, g);
  return per > 0 ? Math.ceil(remain / per) : 0;
};
// 個別株の取得額あたりの手取り配当。到達予測に使う（配当の再投資と増配・減配は含めない）
function stockYield(s) {
  const st = s.holdings.filter((h) => h.type === "stock" && !h.nodiv);
  const cost = st.reduce((a, h) => a + h.cost, 0);
  return cost > 0 ? st.reduce((a, h) => a + divOf(h, s.goal, true), 0) / cost : 0;
}
// あと何か月か。0＝届いている、null＝予測できない
function forecastMonths(s) {
  const remain = targetAnnual(s) - annualTotal(s);
  if (remain <= 0) return 0;
  const y = stockYield(s),
    inv = s.goal.sat + s.goal.bonus / 12;
  if (y <= 0 || inv <= 0) return null;
  const m = Math.ceil(remain / (inv * y));
  return m > 1200 ? null : m;
}
function nisaUsed(s) {
  const f = (k) => s.holdings.filter((h) => h.account === k).reduce((a, h) => a + h.cost, 0);
  return {
    growth: f("nisa_growth"),
    tsumitate: f("nisa_tsumitate"),
    total: f("nisa_growth") + f("nisa_tsumitate"),
  };
}
function coreRatio(s) {
  const c = s.holdings.filter((h) => h.type === "index").reduce((a, h) => a + h.cost, 0),
    t = s.holdings.reduce((a, h) => a + h.cost, 0);
  return { core: c, sat: t - c, total: t, corePct: t > 0 ? (c / t) * 100 : 0 };
}
// 買付の記録を保有に反映する（sign=1）／取り消す（sign=-1）
function applyLog(s, log, sign) {
  const h = s.holdings.find((x) => x.id === log.hid);
  if (!h) return;
  const cost = Math.max(0, h.cost + sign * log.amount);
  h.shares = Math.max(0, h.shares + sign * log.shares);
  h.cost = cost;
  if (h.avg !== undefined) {
    if (h.shares > 0) h.avg = (cost / h.shares) * unitOf(h); // 買い増しは、平均の取得単価に直す
    syncTotals(h);
  }
}
// その月の買付で、年間の手取り配当がいくら増えたか
function monthClimb(s, ym) {
  const up = s.logs
      .filter((l) => l.month === ym)
      .reduce((a, l) => {
        const h = s.holdings.find((x) => x.id === l.hid);
        return h ? a + l.shares * h.dps * taxFactor(h, s.goal) : a;
      }, 0),
    t = targetAnnual(s);
  return { yen: up, pct: t > 0 ? (up / t) * 100 : 0 };
}
const daysSince = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : 0);
const staleDays = (h) => daysSince(h.dpsAt);
const valueStale = (h) => (h.value > 0 ? daysSince(h.valueAt) : 0); // 評価額を入れてからの日数（日付がなければ0＝不明）
const filterList = (s, f) =>
  s.holdings.filter((h) => h.shares > 0 && !h.nodiv && (f === "all" || h.market === f)); // 売却済みと配当除外は数えない
const thisMon = () => Number(monthStr().slice(5, 7));
// その月（1〜12）に配当が入る銘柄と、1回あたりの金額（年間を配当月の数で等分した目安）。多い順
const dueOf = (list, g, mon, after = true) =>
  list
    .filter((h) => h.shares > 0 && (h.months || []).includes(mon))
    .map((h) => ({ h, amt: divOf(h, g, after) / h.months.length }))
    .filter((x) => x.amt > 0)
    .sort((a, b) => b.amt - a.amt);
