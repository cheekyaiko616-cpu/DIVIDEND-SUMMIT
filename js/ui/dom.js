"use strict";
// ===== 画面の小さな道具 =====
// 役割: 要素の取得・短い通知・2回押しの確認
// 依存: なし
// 公開: $, toast, armed
const $ = (id) => document.getElementById(id);
let toastTimer = 0;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidden = true;
  }, 2200);
}
// 2回押しで確定する（誤操作よけ）。1回目はボタンの文字を label に変え、3秒で戻す
function armed(btn, label) {
  if (btn.dataset.armed) {
    delete btn.dataset.armed;
    return true;
  }
  btn.dataset.armed = "1";
  btn.dataset.orig = btn.textContent;
  btn.textContent = label;
  setTimeout(() => {
    if (btn.dataset.armed) {
      delete btn.dataset.armed;
      btn.textContent = btn.dataset.orig;
    }
  }, 3000);
  return false;
}
