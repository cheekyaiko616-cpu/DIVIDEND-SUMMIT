"use strict";
// ===== 共通の小さな関数 =====
// 役割: 金額・日付・月・文字の整形。画面には触れない
// 依存: なし
// 公開: pad2, mdStr, sgn, dcls, esc, yen, toNum, uid, todayStr, monthStr, ymIdx, idxYm, addMonths, ymLabel
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const yen = (n) => Math.round(n).toLocaleString("ja-JP") + "円";
// 増減の表示。+1,200円／−300円／±0円。色の名前（up＝増える・dn＝減る）
const sgn = (n) =>
  (Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : "±") +
  Math.abs(Math.round(n)).toLocaleString("ja-JP") +
  "円";
const dcls = (n) => (Math.round(n) > 0 ? "up" : Math.round(n) < 0 ? "dn" : "");
const mdStr = (d) => Number(d.slice(5, 7)) + "/" + Number(d.slice(8, 10)); // 2026-01-05 → 1/5
const toNum = (v) => {
  const n = Number(
    String(v == null ? "" : v)
      .normalize("NFKC")
      .replace(/[,\s]/g, ""),
  );
  return isFinite(n) ? n : 0;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad2 = (n) => ("0" + n).slice(-2);
const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
};
const monthStr = () => todayStr().slice(0, 7);
// "YYYY-MM" と、通し番号（年×12＋月−1）の行き来
const ymIdx = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return y * 12 + m - 1;
};
const idxYm = (i) => Math.floor(i / 12) + "-" + pad2((i % 12) + 1);
const addMonths = (ym, n) => idxYm(ymIdx(ym) + n);
const ymLabel = (ym) => ym.replace("-", "年").replace(/月?$/, "月").replace(/年0/, "年");
