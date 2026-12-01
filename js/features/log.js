"use strict";
// ===== 記録の画面：買付の記録 =====
// 役割: 買付を入れると、その銘柄の保有数と取得額が増える。記録を直すと入れ直し、削除すると元に戻る
// 依存: util.js, model.js, calc.js, storage.js, dom.js, fields.js, sheet.js
// 公開: renderLog
let lastHid = "";
const LG = { range: "all", from: "", to: "", acc: "all", hid: "all" }; // 表示する期間（保存しない）。from・toは空なら制限なし
const RANGES = [
  ["3m", "3か月"],
  ["6m", "半年"],
  ["1y", "1年"],
  ["all", "すべて"],
  ["custom", "指定"],
];
const LOG_MAX = 100;
function rangeOf() {
  // [開始月, 終了月]。"" は制限なし。指定で逆順に入れたときは入れ替える
  const n = { "3m": 3, "6m": 6, "1y": 12 }[LG.range];
  if (n) return [addMonths(monthStr(), 1 - n), ""];
  if (LG.range === "custom") return LG.from && LG.to && LG.from > LG.to ? [LG.to, LG.from] : [LG.from, LG.to];
  return ["", ""];
}
function renderLog() {
  const s = state,
    el = $("v-log"),
    [from, to] = rangeOf();
  const hold = (l) => s.holdings.find((y) => y.id === l.hid),
    filt = LG.acc !== "all" || LG.hid !== "all";
  const all = s.logs
      .filter((l) => (!from || l.month >= from) && (!to || l.month <= to))
      .filter(
        (l) =>
          (LG.hid === "all" || l.hid === LG.hid) &&
          (LG.acc === "all" || (hold(l) && hold(l).account === LG.acc)),
      )
      .sort((a, b) => b.month.localeCompare(a.month) || b.id.localeCompare(a.id)),
    logs = all.slice(0, LOG_MAX);
  const head =
      segHtml("lRange", LG.range, RANGES) +
      (LG.range === "custom"
        ? '<div class="grid2">' + fMonth("lFrom", "から", LG.from) + fMonth("lTo", "まで", LG.to) + "</div>"
        : "") +
      '<div class="grid2">' +
      fSelect("lAcc", "口座", LG.acc, Object.assign({ all: "全て" }, ACCOUNTS)) +
      fSelect("lHid", "銘柄", LG.hid, {
        all: "全て",
        ...Object.fromEntries(s.holdings.map((h) => [h.id, h.name])),
      }) +
      "</div>",
    plan = s.goal.core + s.goal.sat;
  const row = (l) => {
    const x = hold(l),
      name = esc(x ? x.name : "（削除した銘柄）"),
      qty = l.shares.toLocaleString() + (x && x.type === "index" ? "口" : "株");
    return (
      '<button class="go" data-l="' +
      esc(l.id) +
      '"><div class="row"><span>' +
      name +
      '<br><span class="sub">' +
      qty +
      '</span></span><span class="r">' +
      yen(l.amount) +
      "</span></div></button>"
    );
  };
  let list = "",
    cur = null;
  logs.forEach((l, i) => {
    const k = l.month;
    if (k !== cur) {
      cur = k;
      const sum = all.filter((y) => y.month === cur).reduce((a, y) => a + y.amount, 0);
      list +=
        (i ? "</div>" : "") +
        '<div class="card"><div class="row nb mh"><b>' +
        ymLabel(cur) +
        '</b><span class="r">' +
        yen(sum) +
        (!filt && plan > 0 ? " / 積立 " + yen(plan) : "") +
        "</span></div>";
    }
    list += row(l);
  });
  el.innerHTML =
    '<div class="pin"><button class="btn top-btn" id="lAdd">＋ 買付を記録</button>' +
    (s.logs.length ? head : "") +
    '</div><div class="body">' +
    (s.logs.length
      ? logs.length
        ? list + "</div>"
        : '<p class="empty">この期間に記録がありません</p>'
      : '<p class="empty">記録がありません</p>') +
    "</div>";
  [
    ["lAcc", "acc"],
    ["lHid", "hid"],
  ].forEach((x) => {
    $(x[0]) &&
      ($(x[0]).onchange = () => {
        LG[x[1]] = $(x[0]).value;
        renderLog();
      });
  });
  bindSeg("lRange", (v) => {
    LG.range = v;
    if (v === "custom" && !LG.from && !LG.to) {
      LG.from = addMonths(monthStr(), -5);
      LG.to = monthStr();
    }
    renderLog();
  });
  [
    ["lFrom", "from"],
    ["lTo", "to"],
  ].forEach((x) => {
    if ($(x[0]))
      $(x[0]).onchange = () => {
        LG[x[1]] = $(x[0]).value;
        renderLog();
      };
  });
  $("lAdd").onclick = () => openLog();
  el.querySelectorAll("[data-l]").forEach((b) => {
    b.onclick = () => openLog(state.logs.find((y) => y.id === b.dataset.l));
  });
}
// 買付の入力画面。logを渡すと「直す」画面になり、中に削除がある
function openLog(log) {
  if (!state.holdings.length) {
    toast("先に銘柄を登録してください");
    return;
  }
  const names = {};
  state.holdings.forEach((h) => {
    names[h.id] = h.name;
  });
  const cur = log && names[log.hid] ? log.hid : names[lastHid] ? lastHid : state.holdings[0].id;
  const acts = [
    {
      label: log ? "保存" : "記録する",
      run: () => {
        clearErrs($("shB"));
        const month = val("lMonth"),
          amount = num("lAmt"),
          shares = num("lSh"),
          h = state.holdings.find((x) => x.id === $("lHold").value),
          errs = [];
        if (!/^\d{4}-\d{2}$/.test(month)) errs.push(["lMonth", "月を選んでください"]);
        if (amount <= 0) errs.push(["lAmt", "1以上を入れてください"]);
        if (h && h.type === "stock" && shares <= 0) errs.push(["lSh", "1以上を入れてください"]);
        if (errs.length) {
          errs.forEach((e) => showErr(e[0], e[1]));
          document.querySelector('[data-f="' + errs[0][0] + '"]').scrollIntoView({ block: "center" });
          return;
        }
        lastHid = h.id;
        if (log) {
          applyLog(state, log, -1);
          Object.assign(log, { month, hid: h.id, amount, shares });
          applyLog(state, log, 1);
        } // 直すときは、元の分を戻してから入れ直す
        else {
          const n = { id: uid(), month, hid: h.id, amount, shares };
          state.logs.push(n);
          applyLog(state, n, 1);
        }
        closeSheet();
        save();
        toast(log ? "直しました" : "記録しました");
      },
    },
  ];
  if (log)
    acts.push({
      label: "削除",
      kind: "danger",
      run: (b) => {
        if (!armed(b, "もう一度押すと削除します")) return;
        applyLog(state, log, -1);
        state.logs = state.logs.filter((y) => y !== log);
        closeSheet();
        save();
        toast("削除して、保有数も戻しました");
      },
    });
  openSheet(
    log ? "買付を直す" : "買付を記録",
    fMonth("lMonth", "投資した月", log ? log.month : monthStr()) +
      fSelect("lHold", "銘柄", cur, names) +
      '<div class="grid2">' +
      fNum("lAmt", "買付金額", log ? log.amount : "", "円") +
      fNum("lSh", "買った数", log ? log.shares : "", "株") +
      "</div>",
    acts,
  );
  const unit = () => {
    const x = state.holdings.find((h) => h.id === $("lHold").value);
    document.querySelector('[data-f="lSh"] .unit').textContent = x && x.type === "index" ? "口" : "株";
  };
  $("lHold").addEventListener("change", unit);
  unit();
}
