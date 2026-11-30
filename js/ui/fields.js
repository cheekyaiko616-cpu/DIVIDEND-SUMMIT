"use strict";
// ===== 入力部品 =====
// 役割: 数字・文字・選択・月・複数選択の入力欄と、切り替えボタンの作り方。数字は桁区切りで見せ、エラーは欄の下に出す
// 依存: util.js, dom.js
// 公開: fNum, fText, fSelect, fMonth, fChecks, bindFields, showErr, clearErrs, num, val, checked, segHtml, bindSeg
const attr = (v) => esc(v == null ? "" : v);
function wrap(id, label, inner, unit) {
  return (
    '<div class="fld" data-f="' +
    id +
    '"><label for="' +
    id +
    '">' +
    esc(label) +
    '</label><div class="inp">' +
    inner +
    (unit ? '<span class="unit">' + unit + "</span>" : "") +
    '</div><div class="err" hidden></div></div>'
  );
}
// 数字：整数は桁区切りで見せる。小数（dec）はそのまま
function fNum(id, label, v, unit, dec) {
  const show = v === "" || v == null ? "" : dec ? String(v) : Number(v).toLocaleString("ja-JP");
  return wrap(
    id,
    label,
    '<input id="' +
      id +
      '" type="text" inputmode="' +
      (dec ? "decimal" : "numeric") +
      '" enterkeyhint="next" autocomplete="off" data-num="' +
      (dec ? "d" : "i") +
      '" value="' +
      attr(show) +
      '">',
    unit,
  );
}
const fText = (id, label, v, max) =>
  wrap(
    id,
    label,
    '<input id="' +
      id +
      '" type="text" enterkeyhint="next" autocomplete="off" maxlength="' +
      max +
      '" value="' +
      attr(v) +
      '">',
  );
const fMonth = (id, label, v) =>
  wrap(id, label, '<input id="' + id + '" type="month" value="' + attr(v) + '">');
function fSelect(id, label, v, opts) {
  return wrap(
    id,
    label,
    '<select id="' +
      id +
      '">' +
      Object.keys(opts)
        .map(
          (k) =>
            '<option value="' + k + '"' + (k === v ? " selected" : "") + ">" + esc(opts[k]) + "</option>",
        )
        .join("") +
      "</select>",
  );
}
function fChecks(id, label, sel) {
  let m = "";
  for (let i = 1; i <= 12; i++)
    m +=
      '<label><input type="checkbox" value="' +
      i +
      '"' +
      (sel.includes(i) ? " checked" : "") +
      ">" +
      i +
      "月</label>";
  return (
    '<div class="fld" data-f="' +
    id +
    '"><span class="lab">' +
    esc(label) +
    '</span><div class="checks" id="' +
    id +
    '">' +
    m +
    '</div><div class="err" hidden></div></div>'
  );
}
const val = (id) => $(id).value.trim();
const num = (id) => toNum($(id).value);
const checked = (id) => [...$(id).querySelectorAll("input:checked")].map((i) => Number(i.value));
function showErr(id, msg) {
  const f = document.querySelector('[data-f="' + id + '"]');
  if (!f) return;
  f.classList.toggle("bad", !!msg);
  const e = f.querySelector(".err");
  e.textContent = msg || "";
  e.hidden = !msg;
}
function clearErrs(root) {
  root.querySelectorAll(".fld.bad").forEach((f) => {
    f.classList.remove("bad");
    f.querySelector(".err").hidden = true;
  });
}
// 入力欄の動き：押したら全選択・桁区切りの出し入れ・Enterで次へ・キーボードに隠れない位置へ
function bindFields(root) {
  const inputs = [...root.querySelectorAll(".inp input")];
  inputs.forEach((el, i) => {
    el.addEventListener("focus", () => {
      if (el.dataset.num === "i") el.value = el.value.replace(/,/g, "");
      setTimeout(() => {
        if (document.activeElement === el) el.scrollIntoView({ block: "center" });
      }, 280); // キーボードが出てから見える位置へ
    });
    el.addEventListener("blur", () => {
      if (el.dataset.num === "i" && el.value.trim() !== "")
        el.value = toNum(el.value).toLocaleString("ja-JP");
      const f = el.closest(".fld");
      if (f && f.classList.contains("bad")) showErr(f.dataset.f, "");
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const nx = inputs[i + 1];
      if (nx && nx.type !== "month") nx.focus();
      else el.blur();
    });
  });
}
// 切り替えボタン（seg）
function segHtml(id, cur, opts, cls) {
  return (
    '<div class="' +
    (cls || "seg") +
    '" id="' +
    id +
    '">' +
    opts
      .map(
        (o) =>
          '<button data-v="' + o[0] + '"' + (o[0] === cur ? ' class="on"' : "") + ">" + o[1] + "</button>",
      )
      .join("") +
    "</div>"
  );
}
function bindSeg(id, fn) {
  const n = $(id);
  if (n)
    n.querySelectorAll("button").forEach((b) => {
      b.onclick = () => fn(b.dataset.v);
    });
}
