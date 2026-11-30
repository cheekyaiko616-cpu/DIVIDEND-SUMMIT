"use strict";
// ===== SBI証券の保有証券CSVの取り込み画面 =====
// 役割: ファイルを選ぶ → 確認画面（新規・更新・注意）→ 反映。反映の前の状態は1つ取っておき、バックアップ画面から戻せる
// 依存: util.js, model.js, csvimport.js, storage.js, dom.js, sheet.js
// 公開: openImport
function openImport() {
  openSheet(
    "SBI証券から取り込み",
    '<button class="btn" id="iPick">ファイルを選ぶ</button><input type="file" id="iFile" accept=".csv,text/csv,text/plain" hidden>',
    [],
    () => {
      $("iPick").onclick = () => $("iFile").click();
      $("iFile").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        let res;
        try {
          res = parseSbiCsv(decodeCsv(await f.arrayBuffer()));
        } catch (err) {
          toast("ファイルを読めません");
          return;
        }
        if (res.error) {
          toast(res.error);
          return;
        }
        openPreview(res);
      };
    },
  );
}
function openPreview(res) {
  const plan = planImport(state, res.rows),
    noDps = plan.items.filter((x) => !x.match && x.row.type === "stock").length;
  const list = plan.items
    .map(
      (x) =>
        '<div class="row"><span>' +
        esc(x.row.name) +
        (x.row.ticker ? " " + esc(x.row.ticker) : "") +
        '<br><span class="sub">' +
        ACCOUNTS[x.row.account] +
        " ・ " +
        x.row.shares.toLocaleString() +
        (x.row.type === "index" ? "口" : "株") +
        '</span></span><span class="r">' +
        yen(x.row.value) +
        '<br><span class="sub">' +
        (x.match ? "更新" : "新規") +
        (x.dv !== null ? ' <span class="' + dcls(x.dv) + '">' + sgn(x.dv) + "</span>" : "") +
        "</span></span></div>",
    )
    .join("");
  const notes = res.warnings.concat(
    noDps ? ["新規の株" + noDps + "件は、配当が未入力です。銘柄から入れてください"] : [],
  );
  openSheet(
    "取り込みの確認",
    '<div class="card"><div class="row nb"><span>新規</span><span class="r">' +
      plan.added +
      '件</span></div><div class="row nb"><span>更新</span><span class="r">' +
      plan.updated +
      "件</span></div>" +
      (plan.dvCount
        ? '<div class="row nb"><span>評価額の増減（更新分）</span><span class="r ' +
          dcls(plan.dv) +
          '">' +
          sgn(plan.dv) +
          "</span></div>"
        : "") +
      "</div>" +
      (notes.length
        ? '<div class="card">' + notes.map((n) => '<p class="sub">' + esc(n) + "</p>").join("") + "</div>"
        : "") +
      '<div class="card">' +
      list +
      "</div>",
    [
      {
        label: "反映する",
        run: () => {
          if (!storePrev()) {
            toast("保存できません");
            return;
          }
          const over = applyImport(state, plan);
          closeSheet();
          save();
          toast(over ? "取り込みました（上限で" + over + "件は入りません）" : "取り込みました");
        },
      },
      { label: "やめる", kind: "ghost", run: closeSheet },
    ],
  );
}
