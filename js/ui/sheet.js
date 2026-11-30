"use strict";
// ===== 重ねて開く全画面 =====
// 役割: 全画面の入力画面。実行・やめるのボタンは下に固定し、上の‹か、下へのスワイプで閉じる
// 依存: util.js, dom.js, fields.js
// 公開: openSheet, closeSheet, sheetIsOpen
let sheetActs = [];
const sheetIsOpen = () => !$("sheet").hidden;
// body：中身のHTML、acts：[{label, kind, run(btn)}]（下に固定）、onOpen：開いたあとに呼ぶ
function openSheet(title, body, acts, onOpen) {
  const el = $("sheet");
  sheetActs = acts || [];
  el.innerHTML =
    '<div class="sheet-h"><button id="shX" aria-label="閉じる">‹</button><span class="t">' +
    esc(title) +
    '</span><span class="sp"></span></div><div class="sheet-b" id="shB"><div class="in">' +
    body +
    "</div></div>" +
    (sheetActs.length
      ? '<div class="sheet-f">' +
        sheetActs
          .map(
            (a, i) =>
              '<button class="btn ' + (a.kind || "") + '" data-act="' + i + '">' + esc(a.label) + "</button>",
          )
          .join("") +
        "</div>"
      : "");
  el.hidden = false;
  $("shX").onclick = closeSheet;
  el.querySelectorAll("[data-act]").forEach((b) => {
    b.onclick = () => sheetActs[b.dataset.act].run(b);
  });
  bindFields($("shB"));
  if (onOpen) onOpen($("shB"));
}
function closeSheet() {
  const el = $("sheet");
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  el.hidden = true;
  el.innerHTML = "";
  sheetActs = [];
}
// 一番上にいるときに、下へ大きく払うと閉じる（指の動きの途中は何もしない）
(function () {
  let sy = 0,
    sx = 0,
    ok = false;
  const el = $("sheet");
  el.addEventListener(
    "touchstart",
    (e) => {
      const b = $("shB");
      ok = e.touches.length === 1 && (!b || b.scrollTop <= 0);
      sy = e.touches[0].clientY;
      sx = e.touches[0].clientX;
    },
    { passive: true },
  );
  el.addEventListener(
    "touchend",
    (e) => {
      if (!ok) return;
      ok = false;
      const t = e.changedTouches[0],
        dy = t.clientY - sy,
        dx = t.clientX - sx;
      if (
        dy > 110 &&
        dy > Math.abs(dx) * 2 &&
        !(document.activeElement && document.activeElement.matches("input, select"))
      )
        closeSheet();
    },
    { passive: true },
  );
})();
