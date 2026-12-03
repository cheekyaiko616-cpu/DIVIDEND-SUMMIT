"use strict";
// ===== 配当のまとめ入力：配当が未入力の銘柄を、1件ずつ続けて入れる =====
// 役割: 配当が0の個別株を順に出し、「1株の年間配当」と「配当月」を入れて次へ進む。入れた値はそのまま保存する
// 依存: util.js, storage.js, dom.js, fields.js, sheet.js
// 公開: pendingDividend, openDividendEntry
const pendingDividend = (s) =>
  s.holdings.filter((h) => h.type === "stock" && !h.nodiv && h.shares > 0 && !h.dps);
function openDividendEntry() {
  const ids = pendingDividend(state).map((h) => h.id);
  if (ids.length) showDividendStep(ids, 0);
}
function showDividendStep(ids, i) {
  const h = state.holdings.find((x) => x.id === ids[i]);
  if (!h) return finishDividendEntry(ids, i);
  const last = i === ids.length - 1;
  const body =
    '<p class="row nb"><b>' +
    esc(h.name) +
    "</b></p>" +
    fNum("dDps", "1株あたりの年間配当（予想・税引前）", "", h.usd ? "ドル" : "円", true) +
    fChecks("dMonths", "配当を受け取る月", h.months);
  const acts = [
    {
      label: last ? "保存して完了" : "保存して次へ",
      run: () => {
        clearErrs($("shB"));
        const months = checked("dMonths"),
          errs = [];
        if (num("dDps") <= 0) errs.push(["dDps", "1以上を入れてください"]);
        if (!months.length) errs.push(["dMonths", "月を選んでください"]);
        if (errs.length) return errs.forEach((e) => showErr(e[0], e[1]));
        Object.assign(
          h,
          h.usd
            ? { dpsU: num("dDps"), dps: Math.round(num("dDps") * h.fx * 100) / 100 }
            : { dps: num("dDps") },
          { dpsAt: todayStr(), months },
        );
        save();
        finishDividendEntry(ids, i + 1);
      },
    },
    { label: "飛ばす", kind: "ghost", run: () => finishDividendEntry(ids, i + 1) },
  ];
  openSheet("配当を入力（" + (i + 1) + " / " + ids.length + "）", body, acts);
}
function finishDividendEntry(ids, next) {
  if (next < ids.length) return showDividendStep(ids, next);
  closeSheet();
  toast("入力しました");
}
