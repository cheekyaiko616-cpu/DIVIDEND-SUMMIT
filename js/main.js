"use strict";
// ===== 起動とタブの切り替え。見えている画面だけを描く =====
// 役割: タブの切り替え・保存後の再描画・起動
// 依存: すべて
// 公開: なし
const ORDER = ["mountain", "analysis", "holdings", "settings"]; // 下のタブの並び。記録は設定から開く
const RENDER = {
  mountain: renderMountain,
  holdings: renderHoldings,
  analysis: renderAnalysis,
  log: renderLog,
  settings: renderSettings,
};
let tab = "mountain";
const renderAll = () => RENDER[tab]();
function showTab(t) {
  tab = t;
  document.querySelectorAll(".view").forEach((v) => {
    v.hidden = v.id !== "v-" + t;
  });
  document.querySelectorAll("#tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  renderAll();
  $("main").scrollTop = 0;
}
document.querySelectorAll("#tabs [data-tab]").forEach((b) => {
  b.onclick = () => showTab(b.dataset.tab);
});
$("navAdd").onclick = () => openLog();
document.addEventListener("go-tab", (e) => showTab(e.detail));
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false }); // iPhoneのピンチ拡大を止める
hooks.onSaved = renderAll;
hooks.onError = () => toast("保存できませんでした");
load();
showTab("mountain");
initTabSwipe($("main"), ORDER, () => tab, showTab);
// 為替は日に1回だけ更新する。開きっぱなしの場合は、日が変わったあとに開き直したときに更新（タイマーは使わない）
updateFx(false);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateFx(false);
});
// オフライン対応（ウェブで開いたときだけ。ファイルとして開いたときは使わない）
if ("serviceWorker" in navigator && location.protocol.startsWith("http"))
  navigator.serviceWorker.register("sw.js");
