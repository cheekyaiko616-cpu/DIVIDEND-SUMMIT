"use strict";
// ===== SBI証券「保有証券」CSVの読み取りと、今の銘柄への反映 =====
// 役割: 文字コードの判定、表の見出しからの口座・種類の判定、銘柄ごとの照合。画面は持たない
// 依存: util.js, model.js
// 公開: decodeCsv, parseSbiCsv, planImport, applyImport
const nz = (s) =>
  String(s == null ? "" : s)
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
const csvNum = (s) => {
  const t = nz(s).replace(/[,+口株]/g, "");
  return t === "" ? NaN : Number(t);
};
function decodeCsv(buf) {
  const u = new TextDecoder("utf-8").decode(buf).replace(/^﻿/, "");
  return /保有証券|ファンド名|銘柄/.test(u) ? u : new TextDecoder("shift_jis").decode(buf);
}
function splitCsv(text) {
  const rows = [];
  let row = [],
    cur = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
const colOf = (cols, names) => {
  for (const n of names) {
    const k = Object.keys(cols).find((h) => h.includes(n));
    if (k) return cols[k];
  }
  return -1;
};
// 戻り値：{ rows:[{name,ticker,type,market,account,shares,cost,value}], warnings:[文], error:"" }
function parseSbiCsv(text) {
  const rows = [],
    warnings = [],
    table = splitCsv(text);
  let cur = null;
  const warn = (w) => {
    if (!warnings.includes(w)) warnings.push(w);
  };
  for (const r of table) {
    const cells = r.map(nz);
    if (!cells.some(Boolean)) continue;
    if (cells[0] && !cells.slice(1).some(Boolean)) {
      // 1つ目の欄だけ＝見出し行
      const t = cells[0];
      if (t === "保有証券一覧" || /合計$/.test(t)) {
        cur = null;
        continue;
      }
      const kind = /^外国株/.test(t) ? "us" : /^株式/.test(t) ? "jp" : /^投資信託/.test(t) ? "fund" : "";
      if (!kind) {
        cur = null;
        warn("読めない表を飛ばしました：" + t);
        continue;
      }
      let account = /成長/.test(t)
        ? "nisa_growth"
        : /つみたて/.test(t)
          ? "nisa_tsumitate"
          : /特定/.test(t)
            ? "specific"
            : "";
      if (!account) {
        account = "specific";
        warn("口座区分を特定口座として扱いました：" + t);
      }
      if (kind === "us") warn("米国株の金額が円か外貨か、取り込み後に確認してください");
      cur = { kind, account, cols: null };
      continue;
    }
    if (!cur) continue;
    if (!cur.cols) {
      if (cells[0] === "銘柄コード" || cells[0] === "ファンド名") {
        cur.cols = {};
        cells.forEach((c, i) => {
          if (c) cur.cols[c] = i;
        });
      }
      continue;
    }
    const fund = cur.kind === "fund",
      c = cur.cols;
    const iName = colOf(c, fund ? ["ファンド名"] : ["銘柄名称", "銘柄名"]),
      iCode = fund ? -1 : colOf(c, ["銘柄コード"]);
    const iSh = colOf(c, ["保有口数", "保有株数", "保有数量", "数量"]),
      iCost = colOf(c, ["取得金額"]),
      iVal = colOf(c, ["評価額"]);
    const name = iName >= 0 ? cells[iName] : "",
      shares = iSh >= 0 ? csvNum(cells[iSh]) : NaN;
    if (!name || !isFinite(shares)) continue; // 合計や空きの行
    if (iCost < 0 || iVal < 0) {
      warn("取得金額か評価額の列が見つかりません：" + name);
      continue;
    }
    const cost = csvNum(cells[iCost]),
      value = csvNum(cells[iVal]);
    rows.push({
      name: name.slice(0, 40),
      ticker: fund ? "" : (iCode >= 0 ? cells[iCode] : "").slice(0, 12),
      type: fund ? "index" : "stock",
      market: fund ? "fund" : cur.kind,
      account: cur.account,
      shares,
      cost: isFinite(cost) ? Math.round(cost) : 0,
      value: isFinite(value) ? Math.round(value) : 0,
    });
  }
  return { rows, warnings, error: rows.length ? "" : "保有証券の表が見つかりません" };
}
// 今の銘柄と照合する：株は「コード＋口座」、投信は「名前＋口座」。無ければ新規
function planImport(st, rows) {
  const same = (h, r) =>
    h.account === r.account &&
    (r.type === "stock" && r.ticker ? h.ticker === r.ticker : nz(h.name) === r.name);
  const items = rows.map((r) => {
    const match = st.holdings.find((h) => same(h, r)) || null;
    return { row: r, match, dv: match && match.value > 0 && r.value > 0 ? r.value - match.value : null };
  }); // dv：評価額の増減（今の値が無ければnull）
  const dvs = items.filter((x) => x.dv !== null);
  return {
    items,
    added: items.filter((x) => !x.match).length,
    updated: items.filter((x) => x.match).length,
    dv: dvs.reduce((a, x) => a + x.dv, 0),
    dvCount: dvs.length,
  };
}
// 保有数・取得額・評価額だけを更新する（配当・配当月・業種などは今のまま）。戻り値：上限で入らなかった件数
function applyImport(st, plan) {
  let over = 0;
  plan.items.forEach((x) => {
    if (x.match) {
      const m = x.match,
        r = x.row,
        u = unitOf(m);
      m.shares = r.shares;
      m.avg = r.shares > 0 ? (r.cost / r.shares) * u : 0;
      m.price = r.shares > 0 && r.value > 0 ? (r.value / r.shares) * u : 0;
      syncTotals(m);
      syncUsd(m);
      x.match.valueAt = x.row.value > 0 ? todayStr() : "";
      return;
    }
    if (st.holdings.length >= MAX_HOLDINGS) {
      over++;
      return;
    }
    st.holdings.push(
      cleanHolding({ ...x.row, dps: 0, months: [], valueAt: x.row.value > 0 ? todayStr() : "" }),
    );
  });
  return over;
}
