"use strict";
// ===== ホーム：現在地・今月の配当・評価額・推移（くわしくに年間の数字と投資額）=====
// 役割: 達成率と10分割のバー、今月と来月の配当、評価額、推移グラフ。バックアップが古いときは知らせる
// 依存: util.js, model.js, calc.js, plan.js, storage.js, dom.js, fields.js, holdings.js, home-cards.js, view-bar.js
// 公開: renderMountain
function renderMountain() {
  const s = state,
    el = $("v-mountain");
  if (!s.holdings.length) {
    el.innerHTML =
      '<div class="card"><p class="empty">銘柄を登録すると、現在地が出ます</p><button class="btn" id="mGo">＋ 銘柄を登録</button></div>';
    $("mGo").onclick = () => openHolding(null);
    return;
  }
  const fp = focusP(s),
    row = milestoneTable(s).find((r) => r.p === fp),
    cr = coreRatio(s),
    nu = nisaUsed(s),
    mc = monthClimb(s, monthStr());
  el.innerHTML =
    updateCard(s) +
    backupCard(s) +
    '<div class="card"><div class="sub">目標に対する割合（年間の配当 ÷ 目標）</div><div class="big">' +
    progress(s).toFixed(1) +
    "%</div>" +
    yoyLine(s) +
    segBar(s, fp) +
    focusText(s, row) +
    benefitChip(s, "mBen") +
    "</div>" +
    dueCard(s) +
    valueCard(s) +
    (planInfo(s) ? '<div class="card">' + lineChart(s, fp) + "</div>" : "") +
    '<details class="more"><summary>くわしく</summary><div class="card">' +
    statRows(s) +
    (mc.yen > 0
      ? '<div class="row"><span>今月の買付で</span><span class="r">年間 +' + yen(mc.yen) + "</span></div>"
      : "") +
    paceText(s) +
    "</div>" +
    '<div class="card">' +
    barRow(
      "投資額",
      yen(cr.total),
      yen(s.goal.principal),
      s.goal.principal > 0 ? Math.min(100, (cr.total / s.goal.principal) * 100) : 0,
    ) +
    '<div class="row"><span>コア：サテライト</span><span class="r">' +
    cr.corePct.toFixed(0) +
    " : " +
    (cr.total > 0 ? (100 - cr.corePct).toFixed(0) : 0) +
    "</span></div>" +
    '<div class="row"><span>NISA 生涯枠</span><span class="r">' +
    yen(nu.total) +
    " / " +
    yen(NISA_LIFETIME) +
    "</span></div>" +
    '<div class="row"><span>うち成長投資枠</span><span class="r">' +
    yen(nu.growth) +
    " / " +
    yen(NISA_GROWTH_LIMIT) +
    (nu.growth > NISA_GROWTH_LIMIT ? ' <span class="badge w">超過</span>' : "") +
    "</span></div></div></details>";
  if ($("mBen")) $("mBen").onclick = toggleBenefit;
  if ($("mBen")) $("mBen").onclick = toggleBenefit;
  if ($("mUp"))
    $("mUp").onclick = () => {
      document.querySelector('[data-tab="settings"]').click();
      document.querySelector('[data-s="import"]').click(); // 取り込みを開く
    };
  if ($("mBk")) $("mBk").onclick = () => document.querySelector('[data-tab="settings"]').click();
  bindSeg("vKind", (v) => {
    HV.kind = v;
    renderMountain();
  });
  bindSeg("mvFocus", (v) => {
    MV.focus = Number(v);
    renderMountain();
  });
}
