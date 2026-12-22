"""2D carrom physics: circles, cushions, corner pockets, sliding friction.

The kernel ``_simulate`` is written in plain scalar Python so that:
  * it runs without Numba (pure-Python fallback, used for tests and fixtures),
  * Numba can JIT the very same source when it is installed (Kaggle),
  * the TypeScript port (web/src/engine/physics.ts) can mirror it operation by
    operation, which keeps Python <-> TS results equal to ~1e-12.

Do not "optimise" the arithmetic order here without changing physics.ts in
the same commit and regenerating fixtures (see docs/decisions.md).
"""
from __future__ import annotations

import math
import os
from dataclasses import dataclass, field

import numpy as np

from . import constants as C

try:  # optional speed-up
    if os.environ.get("STRIKERZERO_NO_NUMBA"):
        raise ImportError
    from numba import njit  # type: ignore

    HAVE_NUMBA = True
except ImportError:  # pragma: no cover - depends on environment
    HAVE_NUMBA = False


def _simulate(x, y, vx, vy, active, rad, invm, events, moving, mflag, frames, record,
              half, pocket_r, pockets_x, pockets_y, dt, friction, stop_speed,
              max_time, e_ball, e_cushion, frame_every, rmin):
    """Advance until everything stops. Mutates x, y, vx, vy, active in place.

    Returns (n_events, n_frames, sim_time). ``events`` receives body indices in
    the order they were pocketed.
    """
    n = len(x)
    n_events = 0
    n_frames = 0
    t = 0.0
    steps = 0
    if record:
        for i in range(n):
            frames[0, i, 0] = x[i]
            frames[0, i, 1] = y[i]
            frames[0, i, 2] = active[i]
        n_frames = 1
    pr2 = pocket_r * pocket_r
    while True:
        vmax = 0.0
        for i in range(n):
            if active[i] > 0.5:
                s = math.sqrt(vx[i] * vx[i] + vy[i] * vy[i])
                if s > vmax:
                    vmax = s
        if vmax < stop_speed:
            break
        if t >= max_time:
            for i in range(n):
                vx[i] = 0.0
                vy[i] = 0.0
            break
        nsub = int(math.ceil(vmax * dt / (rmin * 0.5)))
        if nsub < 1:
            nsub = 1
        h = dt / nsub
        for _s in range(nsub):
            # 1. move
            for i in range(n):
                if active[i] > 0.5:
                    x[i] = x[i] + vx[i] * h
                    y[i] = y[i] + vy[i] * h
            # 2. cushions (reflect position and velocity)
            for i in range(n):
                if active[i] > 0.5:
                    r = rad[i]
                    lo = -half + r
                    hi = half - r
                    if x[i] < lo:
                        x[i] = lo + (lo - x[i])
                        vx[i] = -vx[i] * e_cushion
                    elif x[i] > hi:
                        x[i] = hi - (x[i] - hi)
                        vx[i] = -vx[i] * e_cushion
                    if y[i] < lo:
                        y[i] = lo + (lo - y[i])
                        vy[i] = -vy[i] * e_cushion
                    elif y[i] > hi:
                        y[i] = hi - (y[i] - hi)
                        vy[i] = -vy[i] * e_cushion
            # 3. circle-circle collisions. Pairs are visited as: for each body i
            #    moving at the start of this phase (ascending), every other active
            #    body j (ascending), skipping j == i and moving j < i (already
            #    visited). Bodies at rest never need a check against each other.
            nmov = 0
            for i in range(n):
                if active[i] > 0.5 and (vx[i] != 0.0 or vy[i] != 0.0):
                    moving[nmov] = i
                    nmov += 1
                    mflag[i] = 1.0
                else:
                    mflag[i] = 0.0
            for a in range(nmov):
                i = moving[a]
                for j in range(n):
                    if j == i or active[j] < 0.5:
                        continue
                    if mflag[j] > 0.5 and j < i:
                        continue
                    if active[i] < 0.5:
                        break
                    dx = x[j] - x[i]
                    dy = y[j] - y[i]
                    d2 = dx * dx + dy * dy
                    rs = rad[i] + rad[j]
                    if d2 >= rs * rs or d2 <= 0.0:
                        continue
                    d = math.sqrt(d2)
                    nx = dx / d
                    ny = dy / d
                    wi = invm[i]
                    wj = invm[j]
                    wsum = wi + wj
                    overlap = rs - d
                    ci = overlap * (wi / wsum)
                    cj = overlap * (wj / wsum)
                    x[i] = x[i] - nx * ci
                    y[i] = y[i] - ny * ci
                    x[j] = x[j] + nx * cj
                    y[j] = y[j] + ny * cj
                    vn = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny
                    if vn < 0.0:
                        jimp = -(1.0 + e_ball) * vn / wsum
                        vx[i] = vx[i] - jimp * wi * nx
                        vy[i] = vy[i] - jimp * wi * ny
                        vx[j] = vx[j] + jimp * wj * nx
                        vy[j] = vy[j] + jimp * wj * ny
            # 4. pockets (centre enters pocket circle)
            for i in range(n):
                if active[i] > 0.5:
                    for p in range(4):
                        ddx = x[i] - pockets_x[p]
                        ddy = y[i] - pockets_y[p]
                        if ddx * ddx + ddy * ddy < pr2:
                            active[i] = 0.0
                            vx[i] = 0.0
                            vy[i] = 0.0
                            events[n_events] = i
                            n_events += 1
                            break
        # 5. sliding friction (constant deceleration), once per full step
        for i in range(n):
            if active[i] > 0.5:
                s = math.sqrt(vx[i] * vx[i] + vy[i] * vy[i])
                if s > 0.0:
                    ns = s - friction * dt
                    if ns <= stop_speed:
                        vx[i] = 0.0
                        vy[i] = 0.0
                    else:
                        k = ns / s
                        vx[i] = vx[i] * k
                        vy[i] = vy[i] * k
        t = t + dt
        steps += 1
        if record and steps % frame_every == 0 and n_frames < frames.shape[0]:
            for i in range(n):
                frames[n_frames, i, 0] = x[i]
                frames[n_frames, i, 1] = y[i]
                frames[n_frames, i, 2] = active[i]
            n_frames += 1
    if record and n_frames < frames.shape[0]:
        for i in range(n):
            frames[n_frames, i, 0] = x[i]
            frames[n_frames, i, 1] = y[i]
            frames[n_frames, i, 2] = active[i]
        n_frames += 1
    return n_events, n_frames, t


_simulate_py = _simulate
_simulate_jit = njit(cache=True)(_simulate) if HAVE_NUMBA else None

_PX = [p[0] for p in C.POCKETS]
_PY = [p[1] for p in C.POCKETS]
_RMIN = min(C.COIN_R, C.STRIKER_R)
_EMPTY_FRAMES = np.zeros((1, C.N_BODIES, 3))


@dataclass
class SimResult:
    x: list
    y: list
    active: list
    pocketed: list  # body indices in pocket order
    sim_time: float
    frames: np.ndarray | None = field(default=None, repr=False)


def simulate(x, y, vx, vy, active, record_frames: bool = False, use_numba: bool | None = None) -> SimResult:
    """Simulate one shot from the given state (lists of 20 floats each).

    ``active`` holds 1.0 for bodies on the board and 0.0 for pocketed ones.
    Inputs are not mutated.
    """
    if use_numba is None:
        use_numba = HAVE_NUMBA and not record_frames
    events_len = C.N_BODIES
    if use_numba and _simulate_jit is not None:
        ax = np.array(x, dtype=np.float64)
        ay = np.array(y, dtype=np.float64)
        avx = np.array(vx, dtype=np.float64)
        avy = np.array(vy, dtype=np.float64)
        aact = np.array(active, dtype=np.float64)
        events = np.zeros(events_len, dtype=np.int64)
        moving = np.zeros(C.N_BODIES, dtype=np.int64)
        mflag = np.zeros(C.N_BODIES)
        frames = np.zeros((C.MAX_FRAMES, C.N_BODIES, 3)) if record_frames else _EMPTY_FRAMES
        ne, nf, t = _simulate_jit(ax, ay, avx, avy, aact, np.array(C.RADII), np.array(C.INV_MASSES),
                                  events, moving, mflag, frames, record_frames, C.HALF, C.POCKET_R,
                                  np.array(_PX), np.array(_PY), C.DT, C.FRICTION, C.STOP_SPEED,
                                  C.MAX_SIM_TIME, C.E_BALL, C.E_CUSHION, C.FRAME_EVERY, _RMIN)
        return SimResult(ax.tolist(), ay.tolist(), aact.tolist(), [int(e) for e in events[:ne]], float(t),
                         frames[:nf].copy() if record_frames else None)
    lx, ly, lvx, lvy = list(map(float, x)), list(map(float, y)), list(map(float, vx)), list(map(float, vy))
    lact = [float(a) for a in active]
    events = [0] * events_len
    frames = np.zeros((C.MAX_FRAMES, C.N_BODIES, 3)) if record_frames else _EMPTY_FRAMES
    ne, nf, t = _simulate_py(lx, ly, lvx, lvy, lact, C.RADII, C.INV_MASSES, events, [0] * C.N_BODIES,
                             [0.0] * C.N_BODIES, frames, record_frames,
                             C.HALF, C.POCKET_R, _PX, _PY, C.DT, C.FRICTION, C.STOP_SPEED, C.MAX_SIM_TIME,
                             C.E_BALL, C.E_CUSHION, C.FRAME_EVERY, _RMIN)
    return SimResult(lx, ly, lact, events[:ne], float(t), frames[:nf].copy() if record_frames else None)


def kinetic_energy(vx, vy, active) -> float:
    e = 0.0
    for i in range(len(vx)):
        if active[i] > 0.5:
            e += 0.5 * C.MASSES[i] * (vx[i] * vx[i] + vy[i] * vy[i])
    return e
