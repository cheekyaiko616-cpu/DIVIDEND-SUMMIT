// node tools/test_regress.js [--write]
// 整理の前後で、同じ見本データから同じ計算結果が出ることを確かめる（日付は2026-11-25に固定）。--write で基準（tools/golden.json）を作り直す
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, ".."), FIXED = Date.UTC(2026, 10, 25, 3, 0, 0);
class FD extends Date { constructor(...a) { if (a.length) super(...a); else super(FIXED); } static now() { return FIXED; } }
const ctx = vm.createContext({ console, Date: FD });
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
[...html.matchAll(/<script src="(js\/core\/[^"]+)"/g)].forEach((m) => vm.runInContext(fs.readFileSync(path.join(root, m[1]), "utf8"), ctx, { filename: m[1] }));
ctx.__sample = JSON.parse(fs.readFileSync(path.join(__dirname, "sample.json"), "utf8"));
const got = vm.runInContext(`(() => {
  const r = (n) => Math.round(n * 1000) / 1000, out = {};
  const run = (name, s) => {
    const g = s.goal, o = {};
    o.total = r(annualTotal(s)); o.progress = r(progress(s)); o.next = nextMilestone(s) && { n: nextMilestone(s).n, remain: r(nextMilestone(s).remain) };
    o.forecast = forecastMonths(s); o.best = bestStock(s) && bestStock(s).id; o.yield = r(stockYield(s)); o.core = coreRatio(s); o.nisa = nisaUsed(s);
    o.climb = monthClimb(s, "2026-11"); o.plan = planInfo(s) && { x0: planInfo(s).x0, x1: planInfo(s).x1, a0: r(planInfo(s).a0) }; o.planNow = planAt(s, "2026-11") == null ? null : r(planAt(s, "2026-11"));
    o.table = milestoneTable(s).map((x) => [x.n, r(x.annual), x.done, x.reached, x.plan, x.eta]);
    o.at = ["2026-01", "2026-06", "2026-11"].map((m) => r(annualAt(s, m)));
    o.sum = {}; o.dist = {};
    ["all", "jp", "us", "fund"].forEach((f) => ["value", "cost"].forEach((b) => [true, false].forEach((a) => { const l = filterList(s, f), m = summary(l, g, b, a); o.sum[f + b + a] = [r(m.annual), r(m.value), r(m.yieldPct), m.count]; o.dist[f + b + a] = ["name", "sector", "yield", "cat"].map((md) => distribution(l, g, md, b, a).map((x) => [x.label, r(x.amount)])); })));
    o.month = monthlyOf(s.holdings, g, true).map(r);
    o.tree = treemap(distribution(s.holdings, g, "name", "value", true), 0, 0, 320, 260, true).map((q) => [q.label, r(q.x), r(q.y), r(q.w), r(q.h)]);
    out[name] = o;
  };
  const a = sanitize(__sample); run("base", a);
  const b = sanitize(__sample); b.goal.nisaTaxFree = false; run("taxed", b);
  const c = sanitize(__sample); c.goal.benefit = true; run("benefit", c);
  const d = sanitize(__sample); d.goal.deadline = ""; d.goal.start = ""; run("noplan", d);
  out.state = sanitize(__sample);
  return JSON.stringify(out);
})()`, ctx);
const gp = path.join(__dirname, "golden.json");
if (process.argv.includes("--write") || !fs.existsSync(gp)) { fs.writeFileSync(gp, got); console.log("基準を書きました:", got.length, "文字"); process.exit(0); }
const canon = (x) => JSON.stringify(x, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((q) => [q, v[q]])) : v);   // 項目の並び順は無視して比べる
const want = fs.readFileSync(gp, "utf8");
if (canon(JSON.parse(want)) === canon(JSON.parse(got))) { console.log("計算結果は基準と一致しました"); process.exit(0); }
const A = JSON.parse(want), B = JSON.parse(got); let n = 0;
const walk = (x, y, p) => { if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === "object") { new Set([...Object.keys(x), ...Object.keys(y)]).forEach((k) => walk(x[k], y[k], p + "." + k)); } else if (n++ < 12) console.log("相違", p, JSON.stringify(x), "→", JSON.stringify(y)); };
walk(A, B, ""); console.log("不一致", n, "件"); process.exit(1);
