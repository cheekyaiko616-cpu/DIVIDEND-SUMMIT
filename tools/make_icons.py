#!/usr/bin/env python3
"""アイコンを作る（Pillow が必要）。 python3 tools/make_icons.py
tools/icon-source.png（円グラフと折れ線。背景は透明）を、余白をそろえて正方形にし、4つの大きさで icons/ に書き出す。"""
import pathlib
from PIL import Image
here = pathlib.Path(__file__).resolve().parent
root = here.parent / "icons"
src = Image.open(here / "icon-source.png").convert("RGBA")
box = src.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()   # 絵のある範囲
art = src.crop(box)
side = int(max(art.size) / 0.84)   # まわりに8%ずつの余白
im = Image.new("RGBA", (side, side), (0, 0, 0, 0))
im.paste(art, ((side - art.width) // 2, (side - art.height) // 2), art)
for name, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180), ("favicon-32.png", 32)):
    im.resize((size, size), Image.LANCZOS).save(root / name, optimize=True)
print("icons:", sorted(x.name for x in root.glob("*.png")))
