"use strict";
// ===== 保存（端末の localStorage のみ。通信しない）・バックアップ =====
// 役割: 読み込み・保存（変更があったときだけ書く）・バックアップの書き出しと復元（直前の1回分は元に戻せる）
// 依存: model.js, history.js
// 公開: state, hooks, load, save, backupText, storePrev, restoreBackup, undoRestore, hasPrev
const KEY = "mountain-v1",
  PREV = "mountain-v1-prev";
let state = DEFAULT_STATE(),
  savedText = "";
const hooks = { onSaved: null, onError: null }; // 画面側が入れる（保存したあとの再描画・失敗の通知）
function load() {
  try {
    const r = localStorage.getItem(KEY);
    if (r) {
      state = sanitize(JSON.parse(r));
      savedText = JSON.stringify(state);
    }
  } catch (e) {
    state = DEFAULT_STATE();
  }
}
function write(text) {
  try {
    localStorage.setItem(KEY, text);
    savedText = text;
    return true;
  } catch (e) {
    if (hooks.onError) hooks.onError();
    return false;
  }
}
function save() {
  takeSnapshot(state); // 評価額・取得額が変わっていれば記録する
  const t = JSON.stringify(state);
  if (t === savedText) return; // 変更がなければ書かない・描き直さない
  if (write(t) && hooks.onSaved) hooks.onSaved();
}
const backupText = () => JSON.stringify(state);
const hasPrev = () => {
  try {
    return !!localStorage.getItem(PREV);
  } catch (e) {
    return false;
  }
};
// 取り込みや復元の前に、今の状態を1つだけ取っておく（元に戻す用）。戻り値：取れたか
function storePrev() {
  try {
    localStorage.setItem(PREV, savedText || JSON.stringify(state));
    return true;
  } catch (e) {
    return false;
  }
}
// 点検に通ったときだけ置き換える。戻り値：エラーの文（空なら成功）
function restoreBackup(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    return "ファイルを読めません";
  }
  if (!d || typeof d !== "object" || !Array.isArray(d.holdings) || typeof d.goal !== "object")
    return "このアプリのデータではありません";
  if (!storePrev()) return "保存できません";
  state = sanitize(d);
  if (write(JSON.stringify(state)) && hooks.onSaved) hooks.onSaved();
  return "";
}
function undoRestore() {
  let t = null;
  try {
    t = localStorage.getItem(PREV);
  } catch (e) {
    /* 読めなければ何もしない */
  }
  if (!t) return false;
  state = sanitize(JSON.parse(t));
  if (write(JSON.stringify(state)) && hooks.onSaved) hooks.onSaved();
  try {
    localStorage.removeItem(PREV);
  } catch (e) {
    /* 残っても害はない */
  }
  return true;
}
