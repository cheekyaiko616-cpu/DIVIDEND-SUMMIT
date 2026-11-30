// node tools/test_ui.js [--md 出力先.md]
// 実際のブラウザ（headless Chrome）でアプリを動かし、ボタンを押し・入力する操作テストを、画面幅・暗い設定・再起動・性能の条件ごとに実行する
const { execFileSync } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const root = path.join(__dirname, ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mt-"));
const chrome = ["google-chrome", "chromium", "chromium-browser"].find((c) => { try { execFileSync("which", [c]); return true; } catch (e) { return false; } });
if (!chrome) { console.log("Chrome が見つかりません"); process.exit(2); }
execFileSync("python3", [path.join(__dirname, "build.py"), path.join(tmp, "app.html")], { cwd: root });
const app = fs.readFileSync(path.join(tmp, "app.html"), "utf8"), suite = fs.readFileSync(path.join(__dirname, "ui_suite.js"), "utf8");
const page = (phase) => { const f = path.join(tmp, "t_" + phase + ".html"); fs.writeFileSync(f, app.replace("</body>", "<script>window.__PHASE=" + JSON.stringify(phase) + ";</script><script>\n" + suite + "\n</script></body>")); return f; };
const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
// 枠（iframe）の幅で画面幅を決める（headless Chrome の窓は500pxより細くできないため）。本実行→再起動を、同じブラウザの中で続けて動かす
function runWrapped(label, width, extra) {
  ["main", "reload"].forEach((ph) => page(ph));
  const wf = path.join(tmp, "w_" + width + ".html");
  fs.writeFileSync(wf, '<!doctype html><body style="margin:0"><iframe id="f" style="width:' + width + 'px;height:900px;border:0"></iframe><script>const ph=["main","reload"];let i=0;const out=[];const nx=()=>{document.getElementById("f").src="t_"+ph[i]+".html"};window.addEventListener("message",(e)=>{out.push(JSON.parse(e.data));i++;if(i<ph.length)nx();else{const p=document.createElement("pre");p.id="__r";p.textContent=JSON.stringify(out);document.body.appendChild(p);}});nx();</script></body>');
  const args = ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--allow-file-access-from-files", "--user-data-dir=" + path.join(tmp, "u" + width + (extra || []).length), "--window-size=700,950", "--virtual-time-budget=180000"].concat(extra || [], ["--dump-dom", "file://" + wf]);
  let out = ""; try { out = execFileSync(chrome, args, { encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }); } catch (e) { out = e.stdout || ""; }
  const m = out.match(/<pre id="__r">([\s\S]*?)<\/pre>/);
  if (!m) return [{ label, R: [["実行できた", false, "結果が出なかった"]], errs: [] }];
  return JSON.parse(decode(m[1])).map((j) => { j.label = label + (j.phase === "reload" ? "：再起動して前回のデータが残るか" : "：本実行"); return j; });
}
function runPerf() {
  const args = ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--user-data-dir=" + path.join(tmp, "perf"), "--window-size=500,900", "--dump-dom", "file://" + page("perf")];
  let out = ""; try { out = execFileSync(chrome, args, { encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }); } catch (e) { out = e.stdout || ""; }
  const m = out.match(/<pre id="__r">([\s\S]*?)<\/pre>/);
  if (!m) return { label: "性能", R: [["実行できた", false, "結果が出なかった"]], errs: [] };
  const j = JSON.parse(decode(m[1])); j.label = "性能（実時間）"; return j;
}
const runs = [].concat(runWrapped("幅390px（iPhone）", 390), runWrapped("幅320px（小さい画面）", 320), runWrapped("幅430px（大きい画面）", 430), runWrapped("暗い設定・幅390px", 390, ["--blink-settings=preferredColorScheme=1"]), [runPerf()]);
let total = 0, fail = 0; const lines = [];
runs.forEach((r) => {
  const bad = r.R.filter((x) => !x[1]); total += r.R.length; fail += bad.length;
  lines.push("## " + r.label + "：" + (r.R.length - bad.length) + " / " + r.R.length + " 合格" + (r.errs.length ? "（エラー " + r.errs.length + " 件）" : ""));
  r.R.forEach((x) => lines.push((x[1] ? "- 合格　" : "- **不合格**　") + x[0] + (x[2] ? "（" + x[2] + "）" : "")));
  if (r.errs.length) { fail += r.errs.length; r.errs.forEach((e) => lines.push("- **エラー**　" + e)); }
});
const md = process.argv.indexOf("--md"); if (md > 0) fs.writeFileSync(process.argv[md + 1], lines.join("\n") + "\n");
console.log(lines.filter((l) => l.startsWith("##") || l.includes("不合格") || l.includes("エラー")).join("\n"));
console.log("操作テスト：" + (total - runs.reduce((a, r) => a + r.R.filter((x) => !x[1]).length, 0)) + " / " + total + " 合格、不合格・エラー " + fail + " 件");
process.exit(fail ? 1 : 0);
