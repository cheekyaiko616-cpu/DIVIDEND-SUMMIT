"use strict";
// ===== 設定の画面：目標・積立・期間・税と優待・バックアップ =====
// 役割: 項目の一覧を出し、押した項目の全画面で入力する。バックアップは書き出しと、点検つきの復元
// 依存: util.js, storage.js, dom.js, fields.js, sheet.js, fx-update.js, importer.js
// 公開: renderSettings
const SETTING_ROWS = [
  ["goal", "目標", (g) => "月 " + yen(g.monthly)],
  ["save", "毎月の積立", (g) => "月 " + yen(g.core + g.sat)],
  ["term", "期間", (g) => (g.deadline ? ymLabel(g.deadline) + "まで" : "未設定")],
  ["tax", "税と優待", (g) => (g.nisaTaxFree ? "NISA非課税" : "NISA課税") + (g.benefit ? "・優待あり" : "")],
  ["fx", "為替（ドル円）", () => (state.fx.r ? state.fx.r.toFixed(2) + "円 " + mdStr(state.fx.at) : "未取得")],
  ["import", "SBI証券から取り込み", () => ""],
  ["data", "バックアップ", () => (state.backupAt ? mdStr(state.backupAt) : "未実施")],
];
function renderSettings() {
  $("v-settings").innerHTML =
    '<div class="card"><button class="go" id="sLog"><div class="row"><span>買付の記録</span><span class="r">' +
    state.logs.length +
    "件</span></div></button></div>" +
    '<div class="card">' +
    SETTING_ROWS.map(
      (r) =>
        '<button class="go" data-s="' +
        r[0] +
        '"><div class="row"><span>' +
        r[1] +
        '</span><span class="r">' +
        r[2](state.goal) +
        "</span></div></button>",
    ).join("") +
    "</div>";
  $("sLog").onclick = () => document.dispatchEvent(new CustomEvent("go-tab", { detail: "log" })); // 画面の切り替えは main.js が受ける
  $("v-settings")
    .querySelectorAll("[data-s]")
    .forEach((b) => {
      b.onclick = () => openSetting(b.dataset.s);
    });
}
// 検査を通ったら、目標の一部を書き換えて保存する
function commitGoal(patch, checks) {
  clearErrs($("shB"));
  const errs = checks();
  if (errs.length) {
    errs.forEach((e) => showErr(e[0], e[1]));
    return;
  }
  state.goal = { ...state.goal, ...patch() };
  closeSheet();
  save();
  toast("保存しました");
}
function openSetting(k) {
  const g = state.goal,
    saveBtn = (patch, checks) => [{ label: "保存", run: () => commitGoal(patch, checks) }];
  if (k === "goal")
    openSheet(
      "目標",
      fNum("gMonthly", "目標の配当（月・手取り）", g.monthly, "円") +
        fNum("gPrin", "投資額の目標", g.principal, "円"),
      saveBtn(
        () => ({ monthly: num("gMonthly"), principal: num("gPrin") }),
        () => (num("gMonthly") > 0 ? [] : [["gMonthly", "1以上を入れてください"]]),
      ),
    );
  else if (k === "save")
    openSheet(
      "毎月の積立",
      fNum("gCore", "コア（インデックス）", g.core, "円") +
        fNum("gSat", "サテライト（個別株）", g.sat, "円") +
        fNum("gBonus", "年間のボーナス投資", g.bonus, "円"),
      saveBtn(
        () => ({ core: num("gCore"), sat: num("gSat"), bonus: num("gBonus") }),
        () => [],
      ),
    );
  else if (k === "term")
    openSheet(
      "期間",
      fMonth("gStart", "開始月（空なら最初の記録の月）", g.start) +
        fMonth("gDead", "目標にする月", g.deadline),
      saveBtn(
        () => ({ start: val("gStart"), deadline: val("gDead") }),
        () =>
          val("gStart") && val("gDead") && val("gDead") <= val("gStart")
            ? [["gDead", "開始月より後にしてください"]]
            : [],
      ),
    );
  else if (k === "tax")
    openSheet(
      "税と優待",
      fSelect("gTax", "NISAの配当の受け取り方式", g.nisaTaxFree ? "1" : "0", {
        1: "株式数比例配分方式（非課税）",
        0: "それ以外（課税として計算）",
      }) +
        fSelect("gUs", "米国株の配当", g.usLocalTax ? "1" : "0", {
          1: "現地税引後（10%を引く）",
          0: "税引前",
        }) +
        fSelect("gCr", "外国税額控除（課税口座の米国株）", g.usCredit ? "1" : "0", { 0: "なし", 1: "あり" }) +
        fSelect("gBen", "株主優待", g.benefit ? "1" : "0", { 0: "現金配当のみ", 1: "優待の価値も合算" }),
      saveBtn(
        () => ({
          nisaTaxFree: $("gTax").value === "1",
          usLocalTax: $("gUs").value === "1",
          usCredit: $("gCr").value === "1",
          benefit: $("gBen").value === "1",
        }),
        () => [],
      ),
    );
  else if (k === "fx") refreshFx();
  else if (k === "import") openImport();
  else openData();
}
async function refreshFx() {
  toast((await updateFx(true)) ? "更新しました" : "更新できませんでした");
}
async function exportBackup() {
  const name = "mountain-backup-" + todayStr().replace(/-/g, "") + ".json",
    text = backupText(),
    done = () => {
      state.backupAt = todayStr();
      save();
      toast("書き出しました");
    };
  try {
    const file = new File([text], name, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });
      done();
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  done();
}
function openData() {
  openSheet(
    "バックアップ",
    '<button class="btn" id="bOut">データを書き出す</button><button class="btn ghost" id="bIn">バックアップから復元</button><button class="btn ghost" id="bUndo"' +
      (hasPrev() ? "" : " hidden") +
      '>直前の取り込み・復元を元に戻す</button><input type="file" id="bFile" accept=".json,application/json" hidden>',
    [],
    () => {
      $("bOut").onclick = exportBackup;
      $("bIn").onclick = (e) => {
        if (armed(e.currentTarget, "もう一度押すと、今のデータを置き換えます")) $("bFile").click();
      };
      $("bFile").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const err = restoreBackup(await f.text());
        if (err) toast(err);
        else {
          closeSheet();
          toast("復元しました");
        }
      };
      $("bUndo").onclick = () => {
        if (undoRestore()) {
          closeSheet();
          toast("元に戻しました");
        }
      };
    },
  );
}
