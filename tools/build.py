#!/usr/bin/env python3
"""index.html の css・js を1ファイルにまとめる（動作確認用）。 python3 tools/build.py [出力先]"""
import re, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith("--")]
sample = "--sample" in sys.argv     # 架空のデータを、保存データが無いときだけ入れた見本
out = pathlib.Path(args[0]) if args else root / "dist" / "preview.html"
src = (root / "index.html").read_text(encoding="utf8")
rd = lambda p: (root / p).read_text(encoding="utf8")
css = "\n".join(rd(h) for h in re.findall(r'<link rel="stylesheet" href="([^"]+)">', src))
js = "\n".join(re.sub(r'^"use strict";\n', "", rd(j)) for j in re.findall(r'<script src="([^"]+)"></script>', src))
seed = ('<script>try{if(!localStorage.getItem("mountain-v1"))localStorage.setItem("mountain-v1",' + __import__("json").dumps((root / "tools/sample.json").read_text(encoding="utf8")) + ')}catch(e){}</script>\n') if sample else ""
body = re.sub(r'<script src="[^"]+"></script>\n?', "", re.search(r"<body>(.*)</body>", src, re.S).group(1)).strip()
head = re.search(r"<head>(.*?)</head>", src, re.S).group(1)
head = re.sub(r'<link[^>]+>\n?', "", head).strip()
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(f'<!doctype html>\n<html lang="ja">\n<head>\n{head}\n<style>\n{css}\n</style>\n</head>\n<body>\n{seed}{body}\n<script>\n"use strict";\n{js}\n</script>\n</body>\n</html>\n', encoding="utf8")
print("書き出しました:", out)
