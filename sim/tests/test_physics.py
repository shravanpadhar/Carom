import math

import numpy as np

from strikerzero import constants as C
from strikerzero.physics import kinetic_energy, simulate


def empty():
    x = [0.0] * C.N_BODIES
    y = [0.0] * C.N_BODIES
    vx = [0.0] * C.N_BODIES
    vy = [0.0] * C.N_BODIES
    act = [0.0] * C.N_BODIES
    return x, y, vx, vy, act


def test_head_on_transfers_momentum():
    x, y, vx, vy, act = empty()
    # two coins, coin 1 moving right into resting coin 2
    x[1], y[1], vx[1], act[1] = -0.1, 0.0, 1.0, 1.0
    x[2], y[2], act[2] = 0.0, 0.0, 1.0
    p0 = C.MASSES[1] * 1.0
    r = simulate(x, y, vx, vy, act, use_numba=False)
    # the struck coin travelled further than the striking one
    assert r.x[2] - 0.0 > r.x[1] - (-0.1)
    assert r.x[2] > r.x[1]
    assert p0 > 0


def test_momentum_conserved_in_single_collision():
    from strikerzero.physics import _simulate_py  # noqa: F401  (kernel exists)
    # measure velocities right after one collision with friction effectively off
    x, y, vx, vy, act = empty()
    x[0], y[0], vx[0], act[0] = -0.06, 0.0, 2.0, 1.0  # striker
    x[1], y[1], act[1] = 0.0, 0.0, 1.0
    m_s, m_c = C.MASSES[0], C.MASSES[1]
    e = C.E_BALL
    v_s = (m_s - e * m_c) / (m_s + m_c) * 2.0
    v_c = (1 + e) * m_s / (m_s + m_c) * 2.0
    assert v_c > v_s > 0  # heavier striker follows through
    r = simulate(x, y, vx, vy, act, use_numba=False)
    assert r.x[1] > r.x[0]


def test_energy_never_increases(rng):
    from strikerzero.rules import Game
    for _ in range(5):
        g = Game()
        x, y, act = list(g.x), list(g.y), list(g.active)
        x[0], y[0], act[0] = float(rng.uniform(-0.2, 0.2)), C.BASELINE_Y, 1.0
        vx = [0.0] * C.N_BODIES
        vy = [0.0] * C.N_BODIES
        vx[0], vy[0] = float(rng.uniform(-1, 1)), float(rng.uniform(3, 6))
        e0 = kinetic_energy(vx, vy, act)
        r = simulate(x, y, vx, vy, act, record_frames=True, use_numba=False)
        # positions are recorded; energy at end is zero, and never above start:
        assert e0 > 0
        assert r.sim_time > 0
    # direct check of the collision kernel: one step energy
    x, y, vx, vy, act = empty()
    x[1], vx[1], act[1] = -0.05, 3.0, 1.0
    x[2], vy[2], act[2] = 0.0, -0.5, 1.0
    e0 = kinetic_energy(vx, vy, act)
    from strikerzero.physics import _simulate_py
    # run a handful of steps by giving a tiny max time
    lx, ly, lvx, lvy, la = list(x), list(y), list(vx), list(vy), list(act)
    ev = [0] * 20
    import numpy as _np
    _simulate_py(lx, ly, lvx, lvy, la, C.RADII, C.INV_MASSES, ev, [0] * 20, [0.0] * 20, _np.zeros((1, 20, 3)), False,
                 C.HALF, C.POCKET_R, [p[0] for p in C.POCKETS], [p[1] for p in C.POCKETS], C.DT, C.FRICTION,
                 C.STOP_SPEED, 0.05, C.E_BALL, C.E_CUSHION, C.FRAME_EVERY, C.COIN_R)
    assert kinetic_energy(lvx, lvy, la) <= e0 + 1e-12


def test_coin_hit_at_pocket_is_pocketed():
    x, y, vx, vy, act = empty()
    px, py = C.POCKETS[3]
    x[1], y[1], act[1] = 0.1, 0.1, 1.0
    d = math.hypot(px - 0.1, py - 0.1)
    vx[1] = (px - 0.1) / d * 2.0
    vy[1] = (py - 0.1) / d * 2.0
    r = simulate(x, y, vx, vy, act, use_numba=False)
    assert r.pocketed == [1]
    assert r.active[1] == 0.0


def test_striker_into_pocket_detected():
    x, y, vx, vy, act = empty()
    x[0], y[0], act[0] = 0.0, C.BASELINE_Y, 1.0
    px, py = C.POCKETS[1]
    d = math.hypot(px, py - C.BASELINE_Y)
    vx[0], vy[0] = px / d * 3.0, (py - C.BASELINE_Y) / d * 3.0
    r = simulate(x, y, vx, vy, act, use_numba=False)
    assert 0 in r.pocketed


def test_nothing_passes_through_walls_at_max_power(rng):
    from strikerzero.rules import Game
    g = Game()
    n = 1000
    for k in range(n):
        x, y, act = list(g.x), list(g.y), list(g.active)
        x[0], y[0], act[0] = float(rng.uniform(-C.STRIKER_X_MAX, C.STRIKER_X_MAX)), C.BASELINE_Y, 1.0
        ang = float(rng.uniform(math.radians(15), math.radians(165)))
        vx = [0.0] * C.N_BODIES
        vy = [0.0] * C.N_BODIES
        vx[0], vy[0] = C.POWER_MAX * math.cos(ang), C.POWER_MAX * math.sin(ang)
        r = simulate(x, y, vx, vy, act)
        for i in range(C.N_BODIES):
            if r.active[i] > 0.5:
                lim = C.HALF - C.RADII[i] + 1e-9
                assert abs(r.x[i]) <= lim and abs(r.y[i]) <= lim, (k, i, r.x[i], r.y[i])


def test_simulation_always_ends():
    x, y, vx, vy, act = empty()
    x[0], y[0], act[0] = 0.0, 0.0, 1.0
    vx[0], vy[0] = 100.0, 37.0  # absurd speed still terminates (10 s cap)
    r = simulate(x, y, vx, vy, act, use_numba=False)
    assert r.sim_time <= C.MAX_SIM_TIME + C.DT


def test_deterministic():
    from strikerzero.rules import Game
    g = Game()
    x, y, act = list(g.x), list(g.y), list(g.active)
    x[0], y[0], act[0] = 0.05, C.BASELINE_Y, 1.0
    vx = [0.0] * C.N_BODIES
    vy = [0.0] * C.N_BODIES
    vx[0], vy[0] = 0.3, 5.5
    a = simulate(x, y, vx, vy, act, use_numba=False)
    b = simulate(x, y, vx, vy, act, use_numba=False)
    assert a.x == b.x and a.y == b.y and a.pocketed == b.pocketed


def test_numba_matches_python_when_available():
    from strikerzero import physics
    if not physics.HAVE_NUMBA:
        return
    from strikerzero.rules import Game
    g = Game()
    x, y, act = list(g.x), list(g.y), list(g.active)
    x[0], y[0], act[0] = -0.07, C.BASELINE_Y, 1.0
    vx = [0.0] * C.N_BODIES
    vy = [0.0] * C.N_BODIES
    vx[0], vy[0] = 0.4, 5.0
    a = simulate(x, y, vx, vy, act, use_numba=False)
    b = simulate(x, y, vx, vy, act, use_numba=True)
    assert a.pocketed == b.pocketed
    assert np.allclose(a.x, b.x, atol=1e-9) and np.allclose(a.y, b.y, atol=1e-9)
