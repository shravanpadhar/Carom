"""Draw web/public/og-image.png (1200x630): the opening layout plus the title.

Usage: python tools/make_og_image.py [serif.ttf] [sans.ttf]
Pass font paths if you have them; otherwise Pillow's default font is used.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from strikerzero import constants as C
from strikerzero.board import standard_layout
from strikerzero.render_gif import BG, BLACK, BLACK_RING, BOARD, FRAME, LINES, QUEEN, STRIKER, BRASS, WHITE, WHITE_RING

OUT = Path(__file__).resolve().parents[1] / "web" / "public" / "og-image.png"
W, H = 1200, 630


def font(path: str | None, size: int):
    try:
        return ImageFont.truetype(path, size) if path else ImageFont.load_default(size)
    except OSError:
        return ImageFont.load_default(size)


def main(argv: list[str]) -> None:
    serif = argv[0] if argv else None
    sans = argv[1] if len(argv) > 1 else serif
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)

    size, ox, oy = 510, 650, 60
    pad = 34
    scale = (size - 2 * pad) / (2 * C.HALF)

    def px(x, y):
        return ox + pad + (x + C.HALF) * scale, oy + pad + (C.HALF - y) * scale

    d.rounded_rectangle([ox, oy, ox + size, oy + size], radius=14, fill=FRAME)
    d.rectangle([ox + pad, oy + pad, ox + size - pad, oy + size - pad], fill=BOARD)
    for x, y in C.POCKETS:
        cx, cy = px(x, y)
        r = C.POCKET_R * scale
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(20, 16, 12))
    cx, cy = px(0, 0)
    r = 0.085 * scale
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=LINES, width=2)
    for sgn in (1, -1):
        y = sgn * C.BASELINE_Y
        x0, y0 = px(-C.BASELINE_HALF_LEN, y + C.COIN_R)
        x1, y1 = px(C.BASELINE_HALF_LEN, y - C.COIN_R)
        d.rectangle([x0, y0, x1, y1], outline=LINES, width=2)

    xs, ys, _active = standard_layout()
    for i in range(1, C.N_BODIES):
        cx, cy = px(xs[i], ys[i])
        r = C.COIN_R * scale
        fill, ring = (WHITE, WHITE_RING) if i <= 9 else (BLACK, BLACK_RING) if i <= 18 else (QUEEN, QUEEN)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill, outline=ring, width=2)
    cx, cy = px(0, C.BASELINE_Y)
    r = C.STRIKER_R * scale
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=STRIKER, outline=BRASS, width=3)

    d.text((70, 70), "StrikerZero", font=font(sans, 34), fill=BRASS)
    big = font(serif, 54)
    d.text((70, 170), "A carrom AI that", font=big, fill=(236, 231, 220))
    d.text((70, 240), "learned from scratch", font=big, fill=(236, 231, 220))
    small = font(sans, 28)
    d.text((70, 380), "Reinforcement learning with self-play.", font=small, fill=(163, 172, 166))
    d.text((70, 420), "Play it in your browser.", font=small, fill=(163, 172, 166))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT, optimize=True)
    print(OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main(sys.argv[1:])
