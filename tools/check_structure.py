#!/usr/bin/env python3
"""コードの分け方が守られているかを調べる（標準ライブラリだけで動く）。

  python3 tools/check_structure.py            … 検査（エラーがあれば終了コード1）
  python3 tools/check_structure.py --report   … ファイル数・行数などの数字も出す

エラー：index.html と js/ の一致／読み込み順（core → ui → features → main）／各ファイル先頭の「役割・依存・公開」／
        「依存」の書き漏れ・順番／「公開」の漏れ／core が画面に触れない／名前の重複／CSSの変数の定義／絵文字
注意：使われていない名前・class／使われていない「依存」「公開」
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LAYER = lambda f: 0 if f.startswith("js/core/") else 1 if f.startswith("js/ui/") else 2 if f.startswith("js/features/") else 3

# 絵文字（Extended_Pictographic の主な範囲＋異体字選択子・ZWJ・囲み数字・国旗）。✓ ✕ ‹ › ▼ ＋ ・ ¥ 〜 などの記号は絵文字ではないので使ってよい
EMOJI_OK = set("\u2713\u2715")
EMOJI_RANGES = [(0x1F000, 0x1FAFF), (0x2600, 0x27BF), (0x2194, 0x2199), (0x21A9, 0x21AA), (0x231A, 0x231B), (0x2328, 0x2328), (0x23CF, 0x23CF),
                (0x23E9, 0x23F3), (0x23F8, 0x23FA), (0x24C2, 0x24C2), (0x25AA, 0x25AB), (0x25B6, 0x25B6), (0x25C0, 0x25C0), (0x25FB, 0x25FE),
                (0x2934, 0x2935), (0x2B05, 0x2B07), (0x2B1B, 0x2B1C), (0x2B50, 0x2B50), (0x2B55, 0x2B55), (0x3030, 0x3030), (0x303D, 0x303D),
                (0x3297, 0x3297), (0x3299, 0x3299), (0xFE0F, 0xFE0F), (0x200D, 0x200D), (0x20E3, 0x20E3), (0xA9, 0xA9), (0xAE, 0xAE),
                (0x203C, 0x203C), (0x2049, 0x2049), (0x2122, 0x2122), (0x2139, 0x2139)]
def is_emoji(ch):
    return ch not in EMOJI_OK and any(a <= ord(ch) <= b for a, b in EMOJI_RANGES)

def read_(p):
    return None

def strip_js(src):
    """コメントと文字列の中身を空にする（構造だけ残す）。正規表現リテラルは / ... / を残す。"""
    out, i, n = [], 0, len(src)
    prev = ""                                           # 直前の意味のある文字（正規表現か割り算かの判定用）
    while i < n:
        c = src[i]
        if src.startswith("//", i):
            j = src.find("\n", i); i = n if j < 0 else j; continue
        if src.startswith("/*", i):
            j = src.find("*/", i + 2); i = n if j < 0 else j + 2; continue
        if c in "\"'`":
            q = c; j = i + 1
            while j < n and src[j] != q:
                j += 2 if src[j] == "\\" else 1
            out.append(q + q); i = j + 1; prev = q; continue
        if c == "/" and prev in "(,=:[!&|?{};\n" + "":
            j = i + 1; inc = False
            while j < n and (src[j] != "/" or inc) and src[j] != "\n":
                if src[j] == "\\": j += 1
                elif src[j] == "[": inc = True
                elif src[j] == "]": inc = False
                j += 1
            out.append("/ /"); i = j + 1
            while i < n and src[i].isalpha(): i += 1
            prev = "/"; continue
        out.append(c)
        if not c.isspace(): prev = c
        i += 1
    return "".join(out)

def split_top(s, sep=","):
    parts, depth, cur = [], 0, []
    for ch in s:
        if ch in "([{": depth += 1
        elif ch in ")]}": depth -= 1
        if ch == sep and depth == 0:
            parts.append("".join(cur)); cur = []
        else:
            cur.append(ch)
    parts.append("".join(cur)); return parts

def top_names(code):
    """行頭（0桁目）で宣言された名前を集める。"""
    names = []
    for m in re.finditer(r"^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)", code, re.M):
        names.append(m.group(1))
    for m in re.finditer(r"^(?:const|let|var)\s+", code, re.M):
        j = m.end(); depth = 0; k = j
        while k < len(code):
            ch = code[k]
            if ch in "([{": depth += 1
            elif ch in ")]}": depth -= 1
            elif ch == ";" and depth == 0: break
            k += 1
        for part in split_top(code[j:k]):
            part = part.strip()
            d = re.match(r"\[([^\]]*)\]", part)
            if d:
                names += [x.strip() for x in d.group(1).split(",") if re.match(r"^[A-Za-z_$][\w$]*$", x.strip())]
                continue
            nm = re.match(r"([A-Za-z_$][\w$]*)", part)
            if nm: names.append(nm.group(1))
    return names

def local_names(code):
    """関数の中（行頭以外）で宣言された名前・引数名。グローバルの名前と紛れるものを見分けるために使う。"""
    loc = set()
    for m in re.finditer(r"[ \t]+(?:const|let|var)\s+([^;=]+?)(?:=|;|\bof\b|\bin\b)", code):
        for x in re.findall(r"[A-Za-z_$][\w$]*", m.group(1)): loc.add(x)
    for m in re.finditer(r"(?:const|let|var)\s+(?:\[([^\]]*)\]|\{([^}]*)\})", code):
        for g in m.groups():
            if g:
                for x in re.findall(r"[A-Za-z_$][\w$]*", g): loc.add(x)
    for m in re.finditer(r"function\s*[\w$]*\s*\(([^)]*)\)", code):
        for x in re.findall(r"[A-Za-z_$][\w$]*", m.group(1)): loc.add(x)
    for m in re.finditer(r"\(([^()]*)\)\s*=>", code):
        for x in re.findall(r"[A-Za-z_$][\w$]*", m.group(1)): loc.add(x)
    for m in re.finditer(r"([A-Za-z_$][\w$]*)\s*=>", code): loc.add(m.group(1))
    for m in re.finditer(r"catch\s*\(\s*([\w$]+)", code): loc.add(m.group(1))
    return loc

def words(code):
    for m in re.finditer(r"(?<![\w$.])([A-Za-z_$][\w$]*)", code):
        # オブジェクトのキー（名前: 値）は使用とみなさない
        after = code[m.end():m.end() + 2].lstrip()
        if after.startswith(":") and not after.startswith("::"):
            before = code[max(0, m.start() - 2):m.start()].strip()
            if before in ("{", ",", ""):
                continue
        yield m.group(1)

def read(p):
    return (ROOT / p).read_text(encoding="utf8")

def header_list(head, key):
    m = re.search(r"//\s*" + key + r":\s*(.*)", head)
    return None if not m else [x.strip() for x in m.group(1).split(",") if x.strip()]

def main():
    errors, warns = [], []
    # オフライン用 sw.js の保存一覧が、index.html の読み込みファイルをすべて含むか
    import re as _re
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    listed = set(_re.findall(r'^\s*"([^"]+)",?$', sw, _re.M))
    for a in _re.findall(r'(?:src|href)="([^"]+)"', (ROOT / "index.html").read_text(encoding="utf-8")):
        if not a.startswith("http") and a not in listed: errors.append(f"sw.js: {a} が保存一覧にない（オフラインで開けなくなる）")
    for a in listed:
        if a != "./" and not (ROOT / a).exists() and "/" in a + "x" and a.endswith((".js", ".css", ".png", ".html", ".webmanifest")): errors.append(f"sw.js: {a} のファイルがない")
    html = read("index.html")
    scripts = re.findall(r'<script src="([^"]+)"></script>', html)
    files = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "js").rglob("*.js"))
    for f in files:
        if f not in scripts: errors.append(f"{f}: index.html に書かれていない")
    for s in scripts:
        if not (ROOT / s).exists(): errors.append(f"{s}: ファイルがない")
    scripts = [s for s in scripts if (ROOT / s).exists()]
    if [LAYER(s) for s in scripts] != sorted(LAYER(s) for s in scripts): errors.append("index.html: 読み込み順が core → ui → features → main になっていない")
    pos = {s: i for i, s in enumerate(scripts)}
    code, defs, loc, deps, pub, raw = {}, {}, {}, {}, {}, {}
    for f in scripts:
        raw[f] = read(f); code[f] = strip_js(raw[f]); defs[f] = top_names(code[f]); loc[f] = local_names(code[f])
        head = "\n".join(raw[f].splitlines()[:8])
        for n, line in enumerate(raw[f].splitlines(), 1):   # 1行が長すぎると読みにくい（コメント行は除く）
            if len(line) > 200 and not line.lstrip().startswith("//"): warns.append(f"{f}:{n}: 1行が{len(line)}文字（200文字まで）")
        for key in ("役割", "依存", "公開"):
            if header_list(head, key) is None: errors.append(f"{f}: 先頭に「{key}:」の説明がない")
        d, p = header_list(head, "依存") or [], header_list(head, "公開") or []
        deps[f] = set(d); pub[f] = set(x for x in p if x != "なし")
    dup = {}
    for f in scripts:
        for n in defs[f]: dup.setdefault(n, []).append(f)
    for n, fs in dup.items():
        if len(fs) > 1: errors.append(f"名前の重複: {n}（{', '.join(fs)}）")
    used_by = {f: {} for f in scripts}
    for g in scripts:
        used = set(words(code[g])) - loc[g]
        for f in scripts:
            if f == g: continue
            for n in defs[f]:
                if n not in used: continue
                used_by[f].setdefault(n, set()).add(g)
                fn = f.split("/")[-1]
                if "すべて" not in deps[g] and fn not in deps[g]: errors.append(f"{g}: {n} を使っているが「依存」に {fn} がない")
                if pos[f] > pos[g]: errors.append(f"{g}: {fn} より前に読み込まれる（{n} を使う）")
                if n not in pub[f]: errors.append(f"{f}: {n} は {g} から使われているが「公開」に書かれていない")
    for f in scripts:
        names = set(defs[f])
        for n in pub[f]:
            if n not in names: errors.append(f"{f}: 「公開」の {n} が定義されていない")
            elif n not in used_by[f]: warns.append(f"{f}: 「公開」の {n} は他のファイルから使われていない")
        for dn in deps[f] - {"すべて", "なし"}:
            if not any(x.endswith("/" + dn) for x in scripts): errors.append(f"{f}: 「依存」の {dn} が存在しない")
            elif dn != "なし" and not any(n in set(words(code[f])) for x in scripts if x.endswith("/" + dn) for n in defs[x]): warns.append(f"{f}: 「依存」の {dn} は使っていない")
        if f.startswith("js/core/"):
            for m in re.finditer(r"\bdocument\.|\bwindow\.|\$\(|\btoast\(|\bnavigator\.", code[f]): errors.append(f"{f}: core が画面に触れている（{m.group(0)}）")
            if f != "js/core/storage.js" and "localStorage" in code[f]: errors.append(f"{f}: localStorage は storage.js だけで使う")
    alltext = "\n".join(code.values())
    for f in scripts:
        for n in defs[f]:
            if len(re.findall(r"(?<![\w$.])" + re.escape(n) + r"(?![\w$])", alltext)) <= 1: warns.append(f"{f}: {n} は使われていない")
    # CSS
    css_files = sorted((ROOT / "css").glob("*.css")); css = {c.name: c.read_text(encoding="utf8") for c in css_files}
    defined = set(); used_vars = {}
    for name, t in css.items():
        defined |= set(re.findall(r"(--[\w-]+)\s*:", t))
        for v in re.findall(r"var\((--[\w-]+)", t): used_vars.setdefault(v, name)
    for t in list(raw.values()) + [html]:
        for v in re.findall(r"var\((--[\w-]+)", t): used_vars.setdefault(v, "js/html")
    for v, where in used_vars.items():
        if v not in defined: errors.append(f"{where}: CSS の変数 {v} が定義されていない")
    corpus = html + "\n".join(raw.values())
    for name, t in css.items():
        for c in sorted(set(re.findall(r"\.([a-z][\w-]*)(?=[\s,.:{>\[+~)]|$)", re.sub(r"/\*.*?\*/|\{[^}]*\}", lambda m: "{}" if m.group(0).startswith("{") else "", t, flags=re.S)))):
            if not re.search(r"(?<![\w-])" + re.escape(c) + r"(?![\w-])", corpus): warns.append(f"css/{name}: class {c} は使われていない")
    # 絵文字
    for f in ["index.html"] + files + [f"css/{c.name}" for c in css_files]:
        for ln, line in enumerate(read(f).splitlines(), 1):
            for ch in line:
                if is_emoji(ch): errors.append(f"{f}:{ln}: 絵文字 {ch!r}"); break
    if "--report" in sys.argv:
        print(f"js {len(files)} 個 / {sum(len(read(f).splitlines()) for f in files)} 行 ・ css {len(css)} 個 / {sum(len(t.splitlines()) for t in css.values())} 行")
    for e in errors: print("エラー:", e)
    for w in warns: print("注意:", w)
    print(f"エラー {len(errors)} ・ 注意 {len(warns)}")
    sys.exit(1 if errors else 0)

if __name__ == "__main__":
    main()
