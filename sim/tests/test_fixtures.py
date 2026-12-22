"""The committed /fixtures must still match the Python engine (the TS port is tested against them).
If an engine change breaks this, regenerate with `python -m scripts.make_fixtures` in the same PR."""
import json
from pathlib import Path

import numpy as np

from strikerzero.observation import observation
from strikerzero.physics import simulate
from strikerzero.rules import Game, ShotResult

F = Path(__file__).resolve().parents[2] / "fixtures"


def test_constants_copy_identical():
    a = (Path(__file__).resolve().parents[1] / "strikerzero" / "constants.json").read_bytes()
    b = (Path(__file__).resolve().parents[2] / "web" / "src" / "engine" / "constants.json").read_bytes()
    assert a == b


def test_physics_fixtures():
    data = json.loads((F / "physics_cases.json").read_text())
    assert len(data["cases"]) >= 50
    for c in data["cases"]:
        r = simulate(c["x"], c["y"], c["vx"], c["vy"], c["active"], use_numba=False)
        assert r.pocketed == c["out"]["pocketed"]
        assert np.allclose(r.x, c["out"]["x"], atol=1e-9) and np.allclose(r.y, c["out"]["y"], atol=1e-9)


def test_observation_fixtures():
    data = json.loads((F / "observation_cases.json").read_text())
    assert len(data["cases"]) >= 50
    for c in data["cases"]:
        assert np.allclose(observation(Game.from_dict(c["state"]), c["player"]), c["obs"], atol=1e-12)


def test_rules_fixtures():
    data = json.loads((F / "rules_cases.json").read_text())
    for c in data["cases"]:
        g = Game.from_dict(c["start"])
        for s in c["shots"]:
            for i in s["pocketed"]:
                g.active[i] = 0.0
            res = ShotResult(shooter=g.current, x=0.0, angle=90.0, power=1.0, vx=0.0, vy=1.0, pocketed=s["pocketed"])
            g.resolve(res)
            assert g.to_dict() == s["after"]
