"""Board layout, striker placement and coin return spots.

Everything here avoids trigonometry where positions must match the TS port
exactly (the layout uses sqrt(3) only, which is correctly rounded in both).
"""
from __future__ import annotations

import math

from . import constants as C


def standard_layout() -> tuple[list[float], list[float], list[float]]:
    """Queen in the centre, 6 coins in an inner ring, 12 in an outer ring.

    Colours alternate so that rotating the board 180 degrees swaps colours
    (both players face the same break). Returns (x, y, active) for 20 bodies;
    the striker (index 0) starts off the board.
    """
    x = [0.0] * C.N_BODIES
    y = [0.0] * C.N_BODIES
    active = [0.0] + [1.0] * 19
    d = 2.0 * C.COIN_R + C.LAYOUT_GAP  # centre-to-centre spacing
    s3 = math.sqrt(3.0)
    # unit directions at 0,60,...,300 degrees (exact via sqrt(3))
    hex6 = [(1.0, 0.0), (0.5, s3 / 2.0), (-0.5, s3 / 2.0), (-1.0, 0.0), (-0.5, -s3 / 2.0), (0.5, -s3 / 2.0)]
    # directions at 30,90,...,330 degrees
    hex6b = [(s3 / 2.0, 0.5), (0.0, 1.0), (-s3 / 2.0, 0.5), (-s3 / 2.0, -0.5), (0.0, -1.0), (s3 / 2.0, -0.5)]
    white = list(C.WHITE)
    black = list(C.BLACK)
    spots: list[tuple[float, float, int]] = []  # (x, y, colour 0=white 1=black)
    for k, (ux, uy) in enumerate(hex6):  # inner ring, alternating
        spots.append((ux * d, uy * d, k % 2))
    # outer ring: 12 spots at angles 0,30,...,330; colour W if floor(k/2) even
    outer = []
    for k in range(12):
        if k % 2 == 0:
            ux, uy = hex6[k // 2]
            outer.append((ux * 2.0 * d, uy * 2.0 * d))
        else:
            ux, uy = hex6b[k // 2]
            outer.append((ux * s3 * d, uy * s3 * d))
    for k, (ox, oy) in enumerate(outer):
        spots.append((ox, oy, (k // 2) % 2))
    for sx, sy, colour in spots:
        idx = white.pop(0) if colour == 0 else black.pop(0)
        x[idx] = sx
        y[idx] = sy
    x[C.QUEEN] = 0.0
    y[C.QUEEN] = 0.0
    return x, y, active


def baseline_y(player: int) -> float:
    return C.BASELINE_Y if player == 0 else -C.BASELINE_Y


def _overlaps(px: float, py: float, r: float, x, y, active, skip: int = -1) -> bool:
    for i in range(1, C.N_BODIES):
        if i == skip or active[i] < 0.5:
            continue
        dx = x[i] - px
        dy = y[i] - py
        rs = r + C.RADII[i]
        if dx * dx + dy * dy < rs * rs:
            return True
    return False


def place_striker(player: int, own_x: float, x, y, active) -> float:
    """Legal striker x in the *player's own frame* after clamping and nudging.

    The striker must sit on its baseline within +-STRIKER_X_MAX. If it
    overlaps a coin it is moved to the nearest free spot, trying +step, -step,
    +2 step, -2 step, ... in that order. If nothing is free, the clamped x is
    kept (the overlap is then resolved by the physics on the first step).
    """
    xm = C.STRIKER_X_MAX
    cx = min(max(own_x, -xm), xm)
    by = baseline_y(player)
    sign = 1.0 if player == 0 else -1.0
    if not _overlaps(sign * cx, by, C.STRIKER_R, x, y, active):
        return cx
    k = 1
    max_k = int(2.0 * xm / C.NUDGE_STEP) + 1
    while k <= max_k:
        for cand in (cx + k * C.NUDGE_STEP, cx - k * C.NUDGE_STEP):
            if -xm <= cand <= xm and not _overlaps(sign * cand, by, C.STRIKER_R, x, y, active):
                return cand
        k += 1
    return cx


def _return_offsets() -> list[tuple[float, float]]:
    """Grid offsets sorted by distance, then by (y, x); deterministic, no trig."""
    step = C.RETURN_GRID_STEP
    n = 40
    pts = []
    for j in range(-n, n + 1):
        for i in range(-n, n + 1):
            pts.append((i * i + j * j, j, i))
    pts.sort()
    return [(i * step, j * step) for _, j, i in pts]


_RETURN_OFFSETS = _return_offsets()


def return_to_centre(idx: int, x, y, active) -> None:
    """Put body ``idx`` back on the board at the nearest free spot to the centre."""
    for ox, oy in _RETURN_OFFSETS:
        if not _overlaps(ox, oy, C.RADII[idx], x, y, active, skip=idx):
            x[idx] = ox
            y[idx] = oy
            active[idx] = 1.0
            return
    raise RuntimeError("no free spot to return coin")  # pragma: no cover
