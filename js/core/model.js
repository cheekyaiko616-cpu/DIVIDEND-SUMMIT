"use strict";
// ===== データの形・上限・初期値・読み込み時の点検 =====
// 役割: 保存データの定義はここだけに置く（形を変えるときは STATE_VERSION を上げて migrate で古い形を直す）
// 依存: util.js, etf.js
// 公開: MAX_HIST, MAX_HOLDINGS, ACCOUNTS, MARKETS, MILESTONES, NISA_LIFETIME, NISA_GROWTH_LIMIT, DEFAULT_STATE, cleanHolding, syncUsd, unitOf, syncTotals, sanitize
const STATE_VERSION = 1;
const MAX_HOLDINGS = 200,
  MAX_LOGS = 5000,
  MAX_HIST = 240; // 評価額の記録の上限（古いものから消える）
const NISA_LIFETIME = 18000000,
  NISA_GROWTH_LIMIT = 12000000;
const ACCOUNTS = {
  nisa_growth: "新NISA 成長投資枠",
  nisa_tsumitate: "新NISA つみたて枠",
  specific: "特定口座",
};
const MARKETS = { jp: "日本", us: "米国", fund: "投信" };
// 目標を10等分した到達点（1〜10合目＝10%刻み）。金額は目標から自動で決まる
const MILESTONES = Array.from({ length: 10 }, (_, i) => ({ n: i + 1, p: (i + 1) * 10 }));
const DEFAULT_STATE = () => ({
  v: STATE_VERSION,
  goal: {
    monthly: 10000,
    principal: 2660000,
    core: 40000,
    sat: 30000,
    bonus: 200000,
    start: "",
    deadline: "",
    nisaTaxFree: true,
    usLocalTax: true, // 米国株の配当は、米国で引かれる10%を引いた金額（現地税引後）を標準にする
    usCredit: false, // 外国税額控除（課税される口座の米国株で、米国の10%を国内の税から差し引く）
    benefit: false,
  },
  holdings: [],
  logs: [],
  history: [],
  backupAt: "",
  fx: { r: 0, at: "" }, // 自動で取った1ドルの円と、取った日
});
const isYm = (v) => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);
const nonNeg = (v) => Math.max(0, toNum(v));
// 単価の基準：株は1株、投信（インデックス）は1万口あたり
const unitOf = (h) => (h.type === "index" ? 10000 : 1);
// 取得額・評価額は、単価×保有数から出す（保有数や単価が変わったら呼ぶ）。現在値が空なら評価額は0（未入力）
function syncTotals(h) {
  h.cost = Math.round((h.avg * h.shares) / unitOf(h));
  h.value = h.price > 0 ? Math.round((h.price * h.shares) / unitOf(h)) : 0;
  return h;
}
// ドル建ての銘柄で、円の値（取得単価・現在値・配当）を直接書き換えたあとに、ドルの値を合わせ直す
function syncUsd(h) {
  if (h.usd && h.fx > 0) {
    const d = (y) => Math.round((y / h.fx) * 10000) / 10000;
    h.avgU = d(h.avg);
    h.priceU = d(h.price);
    h.dpsU = d(h.dps);
  }
  return h;
}
function cleanHolding(h) {
  const o = h && typeof h === "object" ? h : {};
  const type = o.type === "index" ? "index" : "stock";
  const shares = nonNeg(o.shares),
    u = type === "index" ? 10000 : 1,
    per = (total) => (shares > 0 ? (nonNeg(total) / shares) * u : 0); // 古い形（合計額）からの引き継ぎ
  // 米国株はドルで入力できる。ドルの値と為替(円/ドル)を残し、計算に使う円の値はここで出す
  const market = MARKETS[o.market] ? o.market : type === "index" ? "fund" : "jp",
    fx = nonNeg(o.fx),
    usd = o.usd === true && market === "us" && fx > 0,
    yen = (u, y) => (usd ? Math.round(nonNeg(u) * fx * 100) / 100 : y);
  // ETFは月別の実績を持てる。前の年の実績があれば、年間配当・配当月・月ごとの割合はそこから決まる
  const etf = type === "stock" && o.etf === true,
    act = etf ? cleanAct(o.act) : {},
    plan = etf ? etfPlan(act, (a) => yen(a, a), thisYear()) : null;
  return syncTotals({
    id: String(o.id || uid()),
    name: String(o.name || "").slice(0, 40),
    ticker: String(o.ticker || "").slice(0, 12),
    type,
    account: ACCOUNTS[o.account] ? o.account : "nisa_growth",
    market,
    usd,
    fx,
    avgU: usd ? nonNeg(o.avgU) : 0,
    priceU: usd ? nonNeg(o.priceU) : 0,
    dpsU: usd ? (plan ? plan.dpsU : nonNeg(o.dpsU)) : 0,
    sector: String(o.sector || "").slice(0, 20),
    shares,
    avg: yen(o.avgU, o.avg === undefined ? per(o.cost) : nonNeg(o.avg)),
    price: yen(o.priceU, o.price === undefined ? per(o.value) : nonNeg(o.price)),
    cost: 0,
    value: 0,
    dps: type === "index" ? 0 : plan ? plan.dps : yen(o.dpsU, nonNeg(o.dps)),
    dpsAt: /^\d{4}-\d{2}-\d{2}$/.test(o.dpsAt) ? o.dpsAt : "",
    valueAt: /^\d{4}-\d{2}-\d{2}$/.test(o.valueAt) ? o.valueAt : "",
    benefit: nonNeg(o.benefit),
    threshold: nonNeg(o.threshold),
    goalS: nonNeg(o.goalS), // 短期の目標株数（0=なし）
    goalL: nonNeg(o.goalL), // 長期の目標株数（0=なし）
    prio: [1, 3].includes(Number(o.prio)) ? Number(o.prio) : 2, // 優先度：1高・2中・3低
    nodiv: o.nodiv === true,
    months: plan
      ? plan.months
      : Array.isArray(o.months)
        ? [...new Set(o.months.map(Number).filter((m) => m >= 1 && m <= 12))].sort((a, b) => a - b)
        : [],
    ...(etf ? { etf, act, mw: plan ? plan.mw : {} } : {}), // ETFだけ：月別の実績と、月ごとの1株配当（円）
  });
}
// 古い形のデータを今の形に直す（今は形が1種類だけ。形を変えたら、ここに版ごとの直しを足す）
function migrate(d) {
  return d;
}
function sanitize(raw) {
  const s = DEFAULT_STATE(),
    d = migrate(raw);
  if (!d || typeof d !== "object") return s;
  const g = d.goal || {};
  s.goal = {
    monthly: nonNeg(g.monthly) || s.goal.monthly,
    principal: nonNeg(g.principal),
    core: nonNeg(g.core),
    sat: nonNeg(g.sat),
    bonus: nonNeg(g.bonus),
    start: isYm(g.start) ? g.start : "",
    deadline: isYm(g.deadline) ? g.deadline : "",
    nisaTaxFree: g.nisaTaxFree !== false,
    usLocalTax: g.usLocalTax !== false,
    usCredit: g.usCredit === true,
    benefit: g.benefit === true,
  };
  s.holdings = (Array.isArray(d.holdings) ? d.holdings : []).slice(0, MAX_HOLDINGS).map(cleanHolding);
  s.logs = (Array.isArray(d.logs) ? d.logs : [])
    .slice(0, MAX_LOGS)
    .filter((l) => l && isYm(l.month))
    .map((l) => ({
      id: String(l.id || uid()),
      month: l.month,
      hid: String(l.hid),
      amount: nonNeg(l.amount),
      shares: nonNeg(l.shares),
    }));
  s.history = (Array.isArray(d.history) ? d.history : [])
    .filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.i && typeof x.i === "object")
    .slice(-MAX_HIST)
    .map((x) => {
      const i = {};
      Object.keys(x.i)
        .slice(0, MAX_HOLDINGS)
        .forEach((k) => {
          const a = x.i[k];
          if (/^[\w-]{1,40}$/.test(k) && k !== "__proto__" && Array.isArray(a))
            i[k] = [Math.round(nonNeg(a[0])), Math.round(nonNeg(a[1]))];
        });
      return { d: x.d, i };
    });
  s.backupAt = /^\d{4}-\d{2}-\d{2}$/.test(d.backupAt) ? d.backupAt : "";
  const f = d.fx || {};
  if (nonNeg(f.r) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.at)) s.fx = { r: nonNeg(f.r), at: f.at };
  return s;
}
