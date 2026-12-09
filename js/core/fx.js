"use strict";
// ===== 為替（ドル円）：取得したレートの点検と、ドル建て銘柄への反映 =====
// 役割: レートの点検・「今日はもう取ったか」の判定・ドル建て銘柄の円の値の計算し直し（通信はしない）
// 依存: model.js
// 公開: FX_URL, parseFx, fxDue, applyFx
const FX_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY";
// 取得結果から1ドルの円を取り出す。形が違う・極端な値なら0（使わない）
function parseFx(j) {
  const r = j && j.rates && j.rates.JPY;
  return typeof r === "number" && r >= 50 && r <= 500 ? Math.round(r * 100) / 100 : 0;
}
const fxDue = (s, today) => s.fx.at !== today;
// レートを保存し、ドル建ての銘柄だけ円の値（取得単価・現在値・配当・評価額）を直す。開いている画面の銘柄を壊さないよう、同じ入れ物のまま書き換える
function applyFx(s, rate, today) {
  s.fx = { r: rate, at: today };
  s.holdings.forEach((h) => {
    if (h.usd) Object.assign(h, cleanHolding({ ...h, fx: rate }));
  });
}
