"""render.py で書き出した連番 PNG を、スライド用の WebP 2組(大・小)に変換する。

  python 13-frames/encode.py <PNG のフォルダ>

出力: 13-frames/frames/lg/001.webp …(パソコン向け)
      13-frames/frames/sm/001.webp …(スマホ向け)
最後に、組ごとの枚数と合計容量を表示する。
"""
import os
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "_png"
SETS = {            # 組の名前: (一辺のピクセル数, 画質)
    "lg": (1080, 72),
    "sm": (540, 70),
}

pngs = sorted(SRC.glob("*.png"))
if not pngs:
    sys.exit(f"PNG がありません: {SRC}")

for name, (size, quality) in SETS.items():
    out = HERE / "frames" / name
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.webp"):
        old.unlink()
    total = 0
    for i, png in enumerate(pngs, 1):
        im = Image.open(png).convert("RGBA")
        if im.width != size:
            im = im.resize((size, size), Image.LANCZOS)
        dst = out / f"{i:03d}.webp"
        # 背景は透明のまま。method=6 は遅いが小さくなる
        im.save(dst, "WEBP", quality=quality, alpha_quality=80, method=6)
        total += dst.stat().st_size
    print(f"{name}: {len(pngs)} 枚, {size}px, 合計 {total / 1024 / 1024:.2f} MB, 1枚平均 {total / len(pngs) / 1024:.0f} KB")
