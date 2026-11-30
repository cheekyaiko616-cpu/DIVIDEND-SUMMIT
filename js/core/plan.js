"use strict";
// ===== 計画と実績・到達点 =====
// 役割: 買付の記録から過去の配当を逆算し、計画線と到達点（10等分）を作る。画面に触れない
// 依存: util.js, model.js, calc.js
// 公開: annualAt, planInfo, planAt, milestoneTable
const startMonth = (s) => s.goal.start || (s.logs.length ? s.logs.map((l) => l.month).sort()[0] : monthStr());
// ym の月末時点の年間手取り配当＝今の値から、それより後の買付ぶんを引いたもの
function annualAt(s, ym) {
  const later = s.logs
    .filter((l) => l.month > ym)
    .reduce((a, l) => {
      const h = s.holdings.find((x) => x.id === l.hid);
      return h && !h.nodiv ? a + l.shares * h.dps * taxFactor(h, s.goal) : a;
    }, 0);
  return Math.max(0, annualTotal(s) - later);
}
function planInfo(s) {
  const st = startMonth(s),
    end = s.goal.deadline;
  if (!end || ymIdx(end) <= ymIdx(st)) return null;
  return { x0: ymIdx(st) - 1, x1: ymIdx(end), a0: annualAt(s, addMonths(st, -1)) };
}
function planAt(s, ym) {
  const p = planInfo(s);
  if (!p) return null;
  return p.a0 + (targetAnnual(s) - p.a0) * Math.max(0, Math.min(1, (ymIdx(ym) - p.x0) / (p.x1 - p.x0)));
}
// 到達点の一覧：届いた段は届いた月、まだの段は「計画の月」と「今のペースの予測の月」
function milestoneTable(s) {
  const T = targetAnnual(s),
    total = annualTotal(s),
    p = planInfo(s),
    now = ymIdx(monthStr());
  const g = (s.goal.sat + s.goal.bonus / 12) * stockYield(s);
  return MILESTONES.map((m) => {
    const lv = (T * m.p) / 100,
      row = {
        n: m.n,
        p: m.p,
        annual: lv,
        monthly: lv / 12,
        done: total >= lv,
        reached: null,
        plan: null,
        eta: null,
      };
    if (row.done) {
      for (let i = p ? p.x0 : now; i <= now; i++)
        if (annualAt(s, idxYm(i)) >= lv) {
          row.reached = idxYm(i);
          break;
        }
      if (!row.reached) row.reached = monthStr();
    } else {
      if (p && T > p.a0 && lv > p.a0)
        row.plan = idxYm(Math.round(p.x0 + ((lv - p.a0) / (T - p.a0)) * (p.x1 - p.x0)));
      if (g > 0) {
        const k = Math.ceil((lv - total) / g);
        if (k < 1200) row.eta = addMonths(monthStr(), k);
      }
    }
    return row;
  });
}
