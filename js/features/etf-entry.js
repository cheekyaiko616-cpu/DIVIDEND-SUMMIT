"use strict";
// ===== ETFの月別実績の入力（銘柄を直す画面の中に出す） =====
// 役割: 年を切り替えて、12か月ぶんの1株あたりの実績（税引前）を入れる。ある年の合計が次の年の予想になる。入れた値は下書きとして持ち、保存は銘柄の保存と一緒に行う
// 依存: util.js, etf.js, dom.js, fields.js
// 公開: etfHtml, bindEtf
const etfHtml = () =>
  '<div id="hEtfW"><p class="sub sec">月ごとの実績（1株・税引前）</p>' +
  segHtml(
    "hAy",
    String(thisYear()),
    [thisYear() - 2, thisYear() - 1, thisYear()].map((y) => [y, y + "年"]),
  ) +
  '<div id="hAct" class="grid2"></div><div class="card" id="hActSum"></div></div>';
// v：直す銘柄（新規は null）、isUsd：いまドル入力か、onChange：入力や年の切り替えのあとに呼ぶ
// 戻り値：act()＝下書きの実績、plan()＝今年の予想（なければ null）、units()＝通貨の表示を直す
function bindEtf(v, isUsd, onChange) {
  const act = { ...(v && v.act ? v.act : {}) };
  let ay = thisYear();
  const cur = () => (isUsd() ? "ドル" : "円"),
    plan = () => etfPlan(cleanAct(act), (a) => a, thisYear()),
    num4 = (n) => String(Math.round(n * 10000) / 10000) + cur();
  const sum = () => {
    const p = plan();
    $("hActSum").innerHTML =
      '<div class="row"><span>' +
      ay +
      '年の合計</span><span class="r">' +
      num4(actYearSum(act, ay)) +
      '</span></div><div class="row"><span>今年の予想' +
      (p ? "（" + p.y + "年の実績）" : "") +
      '</span><span class="r">' +
      (p ? num4(p.dpsU) : "手入力") +
      "</span></div>";
  };
  const render = () => {
    $("hAct").innerHTML = Array.from({ length: 12 }, (_, i) =>
      fNum("hA" + (i + 1), i + 1 + "月", act[ay + "-" + pad2(i + 1)] || "", cur(), true),
    ).join("");
    bindFields($("hAct"));
    sum();
  };
  $("hAct").oninput = (e) => {
    const k = ay + "-" + pad2(Number(e.target.id.slice(2))),
      n = toNum(e.target.value);
    if (n > 0) act[k] = n;
    else delete act[k];
    sum();
    onChange();
  };
  bindSeg("hAy", (y) => {
    ay = Number(y);
    $("hAy")
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("on", b.dataset.v === y));
    render();
    onChange();
  });
  render();
  return {
    act: () => cleanAct(act),
    plan,
    units: () => {
      $("hAct")
        .querySelectorAll(".unit")
        .forEach((u) => {
          u.textContent = cur();
        });
      sum();
    },
  };
}
