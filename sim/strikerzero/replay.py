"""Record games as compact JSON. The browser re-simulates them with the TS engine.

Each shot stores the striker's world x and the *executed* world velocity
(after noise), so replays need no random numbers and no trigonometry to
reproduce: only the physics, which matches across languages.
"""
from __future__ import annotations

import numpy as np

from . import constants as C
from .opponents import play_shot
from .rules import Game

SCHEMA_VERSION = 1


def record_game(agent_a, agent_b, seed: int, first: int = 0, name: str = "replay",
                labels: tuple[str, str] = ("A", "B"), max_shots: int | None = None) -> dict:
    rng = np.random.default_rng(seed)
    g = Game(first=first)
    initial = g.to_dict()
    shots = []
    players = (agent_a, agent_b)
    while not g.done and (max_shots is None or len(shots) < max_shots):
        p = g.current
        r = play_shot(g, players[p].act(g, p, rng), rng)
        sign = 1.0 if p == 0 else -1.0
        shots.append({
            "player": p, "x": r.x, "angle": r.angle, "power": r.power,
            "striker_x": sign * r.x, "vx": r.vx, "vy": r.vy,
            "pocketed": r.pocketed, "foul": r.foul, "queen_event": r.queen_event,
            "left": [g.left_count(0), g.left_count(1)],
        })
    return {"schema_version": SCHEMA_VERSION, "name": name, "players": list(labels), "seed": seed,
            "initial": initial, "shots": shots,
            "final": {"winner": g.winner, "done": g.done, "left": [g.left_count(0), g.left_count(1)],
                      "queen_state": g.queen_state}}


def replay_game(rep: dict, record_frames: bool = False):
    """Re-simulate a replay. Yields (shot_dict, ShotResult, game_after)."""
    g = Game.from_dict(rep["initial"])
    for s in rep["shots"]:
        assert g.current == s["player"], "replay out of sync"
        r = g.apply_velocity_shot(s["striker_x"], s["vx"], s["vy"], record_frames=record_frames)
        yield s, r, g


def verify_replay(rep: dict) -> bool:
    last = None
    for s, r, g in replay_game(rep):
        if [g.left_count(0), g.left_count(1)] != s["left"] or r.pocketed != s["pocketed"]:
            return False
        last = g
    if last is None:
        return True
    return [last.left_count(0), last.left_count(1)] == rep["final"]["left"] and last.winner == rep["final"]["winner"]
