"""Opponents: RandomBot, GreedyBot(K) and SnapshotPolicy (frozen agent weights).

Every opponent returns a *raw* action in [-1, 1]^3. Execution noise is added
by the caller (``play_shot``) exactly as for the learning agent.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

from . import constants as C
from .actions import action_to_shot, apply_noise, shot_to_action
from .board import baseline_y
from .observation import observation
from .rules import Game, QUEEN_BOARD, QUEEN_COVERED, QUEEN_PENDING, own_coins, ShotResult


def play_shot(game: Game, action, rng, noise: bool = True, record_frames: bool = False) -> ShotResult:
    """Map a raw action to a shot, add execution noise and play it."""
    x, angle, power = action_to_shot(action)
    if noise:
        angle, power = apply_noise(angle, power, rng)
    return game.shoot(x, angle, power, record_frames=record_frames)


class RandomBot:
    name = "random"

    def act(self, game: Game, player: int, rng) -> np.ndarray:
        return rng.uniform(-1.0, 1.0, size=3)


def shot_score(res: ShotResult, game_after: Game, player: int) -> float:
    """Immediate score used by GreedyBot (and documented in docs/env-spec.md)."""
    s = 1.0 * res.pocketed_own - 0.6 * res.pocketed_opp
    if res.foul:
        s -= 2.0
    if res.queen_event == "covered":
        s += 2.0
    elif res.queen_event == "pocketed_pending_cover":
        s += 0.5
    elif res.queen_event == "returned":
        s -= 0.5
    if res.early_finish:
        s -= 2.0
    if res.done:
        if res.winner == player:
            s += 10.0
        elif res.winner is not None:
            s -= 10.0
    return s


def aimed_candidate(game: Game, player: int, rng) -> list[float] | None:
    """Ghost-ball cut shot at a random own coin (or the queen) into a random pocket."""
    sign = 1.0 if player == 0 else -1.0
    targets = [i for i in own_coins(player) if game.active[i] > 0.5]
    # the queen must be covered before the last coin: chase it when few coins are left
    queen_p = 0.85 if len(targets) <= 2 else 0.3
    if game.active[C.QUEEN] > 0.5 and (game.queen_state == QUEEN_BOARD) and rng.random() < queen_p:
        targets = [C.QUEEN]
    if not targets:
        return None
    t = targets[int(rng.integers(len(targets)))]
    tx, ty = sign * game.x[t], sign * game.y[t]  # own frame
    px, py = C.POCKETS[int(rng.integers(4))]
    ux, uy = px - tx, py - ty
    dist_tp = math.sqrt(ux * ux + uy * uy)
    if dist_tp < 1e-9:
        return None
    ux, uy = ux / dist_tp, uy / dist_tp
    gx = tx - ux * (C.COIN_R + C.STRIKER_R)
    gy = ty - uy * (C.COIN_R + C.STRIKER_R)
    sx = float(rng.uniform(-C.STRIKER_X_MAX, C.STRIKER_X_MAX))
    sy = baseline_y(0)
    ax, ay = gx - sx, gy - sy
    if ay <= 0.0:
        return None
    angle = math.degrees(math.atan2(ay, ax))
    if not (C.ANGLE_MIN <= angle <= C.ANGLE_MAX):
        return None
    d_s = math.sqrt(ax * ax + ay * ay)
    # speed needed so the coin still has some speed at the pocket, with margin
    need = math.sqrt(2.0 * C.FRICTION * (d_s + 2.2 * dist_tp)) + 0.4
    power = min(max(need * float(rng.uniform(0.9, 1.5)), C.POWER_MIN), C.POWER_MAX)
    return shot_to_action(sx, angle, power)


class GreedyBot:
    """Sample K candidate shots, simulate each once *with noise*, keep the best."""

    def __init__(self, k: int = 8, aimed_frac: float = 0.75):
        self.k = k
        self.aimed_frac = aimed_frac
        self.name = f"greedy_k{k}"

    def act(self, game: Game, player: int, rng) -> np.ndarray:
        best, best_s = None, -1e9
        for _ in range(self.k):
            cand = None
            if rng.random() < self.aimed_frac:
                cand = aimed_candidate(game, player, rng)
            if cand is None:
                cand = list(rng.uniform(-1.0, 1.0, size=3))
            g = game.copy()
            res = play_shot(g, cand, rng, noise=True)
            s = shot_score(res, g, player)
            if s > best_s:
                best, best_s = cand, s
        return np.asarray(best, dtype=np.float64)


class MLP:
    """Numpy forward pass of an exported policy (same format as web/public/models)."""

    def __init__(self, model: dict):
        self.model = model
        self.layers = [(np.asarray(l["W"], dtype=np.float64), np.asarray(l["b"], dtype=np.float64), l["activation"])
                       for l in model["layers"]]
        n = model["obs_norm"]
        self.mean = np.asarray(n["mean"], dtype=np.float64)
        self.var = np.asarray(n["var"], dtype=np.float64)
        self.clip = float(n["clip"])
        self.eps = float(n["epsilon"])

    def normalize(self, obs: np.ndarray) -> np.ndarray:
        return np.clip((obs - self.mean) / np.sqrt(self.var + self.eps), -self.clip, self.clip)

    def forward(self, obs) -> np.ndarray:
        h = self.normalize(np.asarray(obs, dtype=np.float64))
        for W, b, act in self.layers:
            h = W @ h + b
            if act == "tanh":
                h = np.tanh(h)
            elif act == "relu":
                h = np.maximum(h, 0.0)
        return np.clip(h, -1.0, 1.0)


class SnapshotPolicy:
    """A frozen copy of the agent, loaded from exported JSON weights."""

    def __init__(self, model: dict | str | Path, name: str | None = None):
        if not isinstance(model, dict):
            model = json.loads(Path(model).read_text())
        self.mlp = MLP(model)
        self.name = name or model.get("id", "snapshot")

    def act(self, game: Game, player: int, rng) -> np.ndarray:
        return self.mlp.forward(observation(game, player))


def make_bot(name: str):
    if name == "random":
        return RandomBot()
    if name.startswith("greedy_k"):
        return GreedyBot(int(name[len("greedy_k"):]))
    raise ValueError(name)
