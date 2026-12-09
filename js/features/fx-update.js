"use strict";
// ===== 為替の自動更新：開いたとき、日に1回だけドル円を取りに行く =====
// 役割: 今日まだ取っていなければレートを取得して反映する。失敗しても何も出さず、前のレートのまま（次に開いたとき再挑戦）
// 依存: util.js, fx.js, storage.js
// 公開: updateFx
let fxBusy = false;
// force=true は設定からの「今すぐ更新」（今日取っていても、ドル建てがなくても取る）。戻り値：更新できたか
async function updateFx(force) {
  if (fxBusy || (!force && (!state.holdings.some((h) => h.usd) || !fxDue(state, todayStr())))) return false;
  fxBusy = true;
  try {
    const res = await fetch(FX_URL, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }),
      rate = res.ok ? parseFx(await res.json()) : 0;
    if (!rate) return false;
    applyFx(state, rate, todayStr());
    save();
    return true;
  } catch (e) {
    return false; // 電波がない・つながらない
  } finally {
    fxBusy = false;
  }
}
