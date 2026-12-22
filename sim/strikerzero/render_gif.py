"""Render a replay JSON to an animated GIF with Pillow (runs on Kaggle)."""
from __future__ import annotations

from pathlib import Path

from . import constants as C
from .replay import replay_game

BOARD = (232, 210, 166)
FRAME = (107, 63, 31)
LINES = (138, 46, 42)
WHITE = (244, 238, 223)
WHITE_RING = (207, 198, 178)
BLACK = (29, 27, 24)
BLACK_RING = (74, 70, 63)
QUEEN = (198, 47, 69)
STRIKER = (233, 228, 215)
BRASS = (201, 150, 46)
BG = (14, 19, 17)


def render(rep: dict, out: str | Path, size: int = 360, max_shots: int = 24, frame_step: int = 2) -> Path:
    from PIL import Image, ImageDraw

    pad = int(size * 0.06)
    inner = size - 2 * pad
    scale = inner / (2 * C.HALF)

    def to_px(x, y):
        return pad + (x + C.HALF) * scale, pad + (C.HALF - y) * scale

    base = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(base)
    d.rectangle([pad * 0.3, pad * 0.3, size - pad * 0.3, size - pad * 0.3], fill=FRAME)
    d.rectangle([pad, pad, size - pad, size - pad], fill=BOARD)
    for px, py in C.POCKETS:
        cx, cy = to_px(px, py)
        r = C.POCKET_R * scale
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(20, 16, 12))
    cx, cy = to_px(0, 0)
    r = 0.085 * scale
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=LINES, width=1)
    for sgn in (1, -1):
        y = sgn * C.BASELINE_Y
        x0, y0 = to_px(-C.BASELINE_HALF_LEN, y + C.COIN_R)
        x1, y1 = to_px(C.BASELINE_HALF_LEN, y - C.COIN_R)
        d.rectangle([x0, y0, x1, y1], outline=LINES, width=1)

    frames = []
    for n, (_s, res, _g) in enumerate(replay_game(rep, record_frames=True)):
        if n >= max_shots:
            break
        fr = res.frames
        for k in range(0, len(fr), frame_step):
            im = base.copy()
            dd = ImageDraw.Draw(im)
            for i in range(C.N_BODIES):
                if fr[k, i, 2] < 0.5:
                    continue
                x, y = to_px(fr[k, i, 0], fr[k, i, 1])
                rad = C.RADII[i] * scale
                if i == 0:
                    fill, ring = STRIKER, BRASS
                elif i == C.QUEEN:
                    fill, ring = QUEEN, (150, 30, 50)
                elif i <= 9:
                    fill, ring = WHITE, WHITE_RING
                else:
                    fill, ring = BLACK, BLACK_RING
                dd.ellipse([x - rad, y - rad, x + rad, y + rad], fill=fill, outline=ring, width=2)
            frames.append(im)
    out = Path(out)
    if frames:
        frames[0].save(out, save_all=True, append_images=frames[1:], duration=33, loop=0, optimize=True)
    return out
