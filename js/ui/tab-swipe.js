"use strict";
// ===== 左右へのスワイプでタブを移る =====
// 役割: 画面を左右へ払うと、下のタブの並びでとなりの画面へ移る
// 依存: sheet.js
// 公開: initTabSwipe
// 入力欄・横にスクロールする部品・重ねた画面の上では動かない。離したときに1回だけ判定する（touchmove は使わない）
function initTabSwipe(el, order, getTab, go) {
  let sx = 0,
    sy = 0,
    ok = false;
  const hScroll = (n) => {
    for (; n && n !== el; n = n.parentElement)
      if (n.scrollWidth > n.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowX))
        return true;
    return false;
  };
  el.addEventListener(
    "touchstart",
    (e) => {
      ok =
        e.touches.length === 1 &&
        !sheetIsOpen() &&
        !(e.target.closest && e.target.closest("input, select, textarea, .sgb")) &&
        !hScroll(e.target);
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    },
    { passive: true },
  );
  el.addEventListener(
    "touchend",
    (e) => {
      if (!ok) return;
      ok = false;
      const t = e.changedTouches[0],
        dx = t.clientX - sx,
        dy = t.clientY - sy;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      const i = order.indexOf(getTab()),
        n = order[i + (dx < 0 ? 1 : -1)];
      if (i >= 0 && n) go(n);
    },
    { passive: true },
  );
}
