"""Write shared parity fixtures to /fixtures (read by web/tests/*.parity.test.ts).

Uses the pure-Python engine (no Numba) so values are the reference ones.
Run:  python -m scripts.make_fixtures
"""
from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

os.environ["STRIKERZERO_NO_NUMBA"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np  # noqa: E402

from strikerzero import constants as C  # noqa: E402
from strikerzero.actions import action_to_shot  # noqa: E402
from strikerzero.board import standard_layout  # noqa: E402
from strikerzero.env import scattered_game  # noqa: E402
from strikerzero.export import random_model, round_model  # noqa: E402
from strikerzero.observation import observation  # noqa: E402
from strikerzero.opponents import MLP  # noqa: E402
from strikerzero.physics import simulate  # noqa: E402
from strikerzero.rules import Game, QUEEN_BOARD, QUEEN_COVERED, QUEEN_PENDING, ShotResult  # noqa: E402

ROOT = Path(__file__).resolve().parents[2] / "fixtures"


def random_state(rng, k: int) -> Game:
    if k % 3 == 0:
        g = Game(first=int(rng.integers(2)))
    else:
        g = scattered_game(rng, int(rng.integers(2)), "S1")
    # perturb a little so cases differ
    for i in range(1, C.N_BODIES):
        if g.active[i] > 0.5 and k % 3 != 0:
            g.x[i] += float(rng.uniform(-0.003, 0.003))
            g.y[i] += float(rng.uniform(-0.003, 0.003))
    return g


def physics_cases(rng, n: int = 60) -> list[dict]:
    cases = []
    for k in range(n):
        g = random_state(rng, k)
        x, y, act = list(g.x), list(g.y), list(g.active)
        player = int(rng.integers(2))
        sign = 1.0 if player == 0 else -1.0
        x[0] = sign * float(rng.uniform(-C.STRIKER_X_MAX, C.STRIKER_X_MAX))
        y[0] = sign * C.BASELINE_Y
        act[0] = 1.0
        ang = float(rng.uniform(math.radians(20), math.radians(160)))
        sp = float(rng.uniform(0.5, 6.0))
        vx = [0.0] * C.N_BODIES
        vy = [0.0] * C.N_BODIES
        vx[0], vy[0] = sign * sp * math.cos(ang), sign * sp * math.sin(ang)
        r = simulate(x, y, vx, vy, act, use_numba=False)
        cases.append({"x": x, "y": y, "vx": vx, "vy": vy, "active": act,
                      "out": {"x": r.x, "y": r.y, "active": r.active, "pocketed": r.pocketed, "sim_time": r.sim_time}})
    return cases


def observation_cases(rng, n: int = 60) -> list[dict]:
    cases = []
    for k in range(n):
        g = random_state(rng, k)
        for i in range(1, C.N_BODIES):
            if rng.random() < 0.2:
                g.active[i] = 0.0
        q = int(rng.integers(3))
        if q == 0:
            g.queen_state, g.queen_owner = QUEEN_BOARD, -1
        elif q == 1:
            g.queen_state, g.queen_owner = QUEEN_PENDING, int(rng.integers(2))
            g.active[C.QUEEN] = 0.0
        else:
            g.queen_state, g.queen_owner = QUEEN_COVERED, int(rng.integers(2))
            g.active[C.QUEEN] = 0.0
        g.shots = int(rng.integers(0, 120))
        player = int(rng.integers(2))
        cases.append({"state": g.to_dict(), "player": player, "obs": observation(g, player).tolist()})
    return cases


def rules_cases(rng, n: int = 60) -> list[dict]:
    """Scripted 'pocketed' outcomes -> resolved state (no physics)."""
    cases = []
    for k in range(n):
        g = Game(first=int(rng.integers(2)))
        # random pre-pocketed coins
        for i in list(C.WHITE) + list(C.BLACK):
            if rng.random() < (0.25 if k % 4 else 0.85):
                g.active[i] = 0.0
        if rng.random() < 0.3:
            g.active[C.QUEEN] = 0.0
            g.queen_state, g.queen_owner = QUEEN_COVERED, int(rng.integers(2))
        g.shots = int(rng.integers(0, 120))
        start = g.to_dict()
        shots = []
        for _ in range(int(rng.integers(1, 5))):
            if g.done:
                break
            on = [i for i in range(1, C.N_BODIES) if g.active[i] > 0.5]
            m = int(rng.integers(0, min(3, len(on)) + 1))
            pk = [int(v) for v in rng.choice(on, size=m, replace=False)] if m else []
            if rng.random() < 0.15:
                pk.append(0)
            for i in pk:
                g.active[i] = 0.0
            res = ShotResult(shooter=g.current, x=0.0, angle=90.0, power=1.0, vx=0.0, vy=1.0, pocketed=pk)
            g.resolve(res)
            shots.append({"pocketed": pk, "after": g.to_dict(),
                          "result": {"foul": res.foul, "queen_event": res.queen_event, "returned": res.returned,
                                     "turn_continues": res.turn_continues, "early_finish": res.early_finish,
                                     "winner": res.winner, "done": res.done}})
        cases.append({"start": start, "shots": shots})
    return cases


def shot_cases(rng, n: int = 30) -> list[dict]:
    """Full Game.shoot (placement + trig + physics + rules) without noise."""
    cases = []
    for k in range(n):
        g = random_state(rng, k)
        start = g.to_dict()
        a = rng.uniform(-1, 1, size=3).tolist()
        x, ang, pw = action_to_shot(a)
        r = g.shoot(x, ang, pw)
        cases.append({"start": start, "action": a, "shot": [x, ang, pw], "vx": r.vx, "vy": r.vy, "striker_x": r.x,
                      "after": g.to_dict(), "pocketed": r.pocketed})
    return cases


def main() -> None:
    ROOT.mkdir(exist_ok=True)
    rng = np.random.default_rng(20261222)
    x, y, act = standard_layout()
    (ROOT / "physics_cases.json").write_text(json.dumps({
        "constants": C.raw(), "layout": {"x": x, "y": y, "active": act}, "cases": physics_cases(rng)}))
    (ROOT / "observation_cases.json").write_text(json.dumps({"cases": observation_cases(rng)}))
    (ROOT / "rules_cases.json").write_text(json.dumps({"cases": rules_cases(rng), "shot_cases": shot_cases(rng)}))
    model = round_model(random_model(42, model_id="fixture"), 6)
    mlp = MLP(model)
    pc = []
    for _ in range(40):
        obs = rng.uniform(-1.5, 1.5, size=model["obs_dim"])
        pc.append({"obs": obs.tolist(), "action": mlp.forward(obs).tolist()})
    (ROOT / "policy_cases.json").write_text(json.dumps({"model": model, "cases": pc}))
    print("fixtures written to", ROOT)


if __name__ == "__main__":
    main()
