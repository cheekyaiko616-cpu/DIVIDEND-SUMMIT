"use strict";
// ===== オフライン対応：アプリのファイルを端末に保存して、電波がなくても起動できるようにする =====
// 役割: 保存済みのファイルをすぐ返し、裏で最新版に取り替える（更新は次に開いたときに表示される）
// 依存: なし（index.html の読み込みファイルと同じ一覧を持つ。test_ui.js が一致を確認する）
// 公開: なし
const CACHE = "divsummit-v1";
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icons/favicon-32.png",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "css/base.css",
  "css/components.css",
  "css/forms.css",
  "js/core/util.js",
  "js/core/etf.js",
  "js/core/model.js",
  "js/core/fx.js",
  "js/core/calc.js",
  "js/core/plan.js",
  "js/core/stats.js",
  "js/core/history.js",
  "js/core/csvimport.js",
  "js/core/storage.js",
  "js/ui/dom.js",
  "js/ui/fields.js",
  "js/ui/sheet.js",
  "js/ui/tab-swipe.js",
  "js/features/dividend-entry.js",
  "js/features/etf-entry.js",
  "js/features/holdings.js",
  "js/features/home-cards.js",
  "js/features/view-bar.js",
  "js/features/mountain.js",
  "js/features/trend.js",
  "js/features/analysis.js",
  "js/features/log.js",
  "js/features/importer.js",
  "js/features/fx-update.js",
  "js/features/settings.js",
  "js/main.js",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
// 保存済みを先に返し、裏で取り直して保存し直す。電波がないときは保存済みだけで動く
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(e.request, { ignoreSearch: true }).then((hit) => {
        const net = fetch(e.request, { cache: "no-cache" })
          .then((r) => {
            if (r.ok) c.put(e.request, r.clone());
            return r;
          })
          .catch(() => hit);
        return hit || net;
      }),
    ),
  );
});
