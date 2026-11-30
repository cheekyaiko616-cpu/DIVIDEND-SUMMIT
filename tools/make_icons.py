#!/usr/bin/env python3
"""アイコンを作る（Pillow が必要）。 python3 tools/make_icons.py
山の形と、頂上へ向かう道の上の現在地（オレンジの点）。背景は不透明（ホーム画面の角丸はiPhoneが付ける）。"""
import pathlib
from PIL import Image, ImageDraw
root = pathlib.Path(__file__).resolve().parent.parent / "icons"
S = 2048   # 大きく描いて縮める
im = Image.new("RGB", (S, S), "#1d6352"); d = ImageDraw.Draw(im)
def p(x, y): return (x * S / 100, y * S / 100)
d.polygon([p(8, 80), p(36, 40), p(48, 56), p(66, 24), p(94, 80)], fill="#dcebe5")     # 山
d.polygon([p(66, 24), p(58, 38), p(66, 34), p(72, 40), p(75, 34)], fill="#ffffff")   # 雪
d.line([p(20, 80), p(40, 66), p(56, 56), p(66, 40)], fill="#1d6352", width=int(S * .018), joint="curve")   # 道
d.ellipse([p(61.5, 35.5)[0], p(61.5, 35.5)[1], p(70.5, 44.5)[0], p(70.5, 44.5)[1]], fill="#e0612b", outline="#ffffff", width=int(S * .008))   # 現在地
for name, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180), ("favicon-32.png", 32)):
    im.resize((size, size), Image.LANCZOS).save(root / name, optimize=True)
print("icons:", sorted(x.name for x in root.glob("*.png")))
