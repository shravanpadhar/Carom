"""Gymnasium environment: one RL step = one agent shot.

The opponent's shots are played inside ``step`` until it is the agent's turn
again or the board ends. Curriculum stage, shaping coefficient and the
opponent mix are set from the training process through ``set_*`` methods
(called via ``VecEnv.env_method``), so they work with SubprocVecEnv.
"""
from __future__ import annotations

import json
from collections import deque
from pathlib import Path

import gymnasium as gym
import numpy as np

from . import constants as C
from .observation import OBS_DIM, observation
from .opponents import GreedyBot, RandomBot, SnapshotPolicy, play_shot
from .rules import Game, QUEEN_BOARD, QUEEN_COVERED, own_coins

STAGES = ("S0", "S1", "S2", "S3")
S0_MAX_SHOTS = 30

SHAPING = {
    "own_coin": 0.10,
    "opp_coin": -0.10,
    "foul": -0.20,
    "cover_queen": 0.15,
    "touch_s0": 0.05,
}

DEFAULT_MIX = {"pool": 0.6, "greedy": 0.2, "random": 0.1, "mirror": 0.1}


def shaping_reward(res, stage: str, touched: bool) -> float:
    """Shaping terms for one agent shot (before multiplying by the coefficient)."""
    r = SHAPING["own_coin"] * res.pocketed_own + SHAPING["opp_coin"] * res.pocketed_opp
    if res.foul:
        r += SHAPING["foul"]
    if res.queen_event == "covered":
        r += SHAPING["cover_queen"]
    if stage == "S0" and touched:
        r += SHAPING["touch_s0"]
    return r


def _random_spots(rng, n: int, taken: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out = []
    lim = C.HALF - C.COIN_R - 0.02
    tries = 0
    while len(out) < n:
        tries += 1
        if tries > 20000:  # pragma: no cover
            raise RuntimeError("could not place coins")
        px, py = float(rng.uniform(-lim, lim)), float(rng.uniform(-lim, lim))
        if any((px - qx) ** 2 + (py - qy) ** 2 < 0.07 ** 2 for qx, qy in C.POCKETS):
            continue
        if any((px - qx) ** 2 + (py - qy) ** 2 < (2 * C.COIN_R + 0.002) ** 2 for qx, qy in taken + out):
            continue
        out.append((px, py))
    return out


def scattered_game(rng, agent: int, stage: str) -> Game:
    """S0 / S1 start positions."""
    g = Game(first=agent)
    for i in range(1, C.N_BODIES):
        g.active[i] = 0.0
        g.x[i] = g.y[i] = 0.0
    if stage == "S0":
        n_own = int(rng.integers(1, 4))
        spots = _random_spots(rng, n_own, [])
        for idx, (px, py) in zip(own_coins(agent)[:n_own], spots):
            g.x[idx], g.y[idx], g.active[idx] = px, py, 1.0
        g.queen_state, g.queen_owner = QUEEN_COVERED, agent
        g.max_shots = S0_MAX_SHOTS
        g.practice = True
    else:
        n_a, n_b = int(rng.integers(5, 10)), int(rng.integers(5, 10))
        spots = _random_spots(rng, n_a + n_b + 1, [])
        ids = list(own_coins(agent)[:n_a]) + list(own_coins(1 - agent)[:n_b]) + [C.QUEEN]
        for idx, (px, py) in zip(ids, spots):
            g.x[idx], g.y[idx], g.active[idx] = px, py, 1.0
        g.queen_state, g.queen_owner = QUEEN_BOARD, -1
    return g


class CarromEnv(gym.Env):
    metadata = {"render_modes": []}

    def __init__(self, stage: str = "S2", shaping_coef: float = 1.0, opponent=None, seed: int | None = None,
                 midgame_prob: float = 0.25, selfplay: bool = True, greedy_k_weak: int = 8,
                 greedy_k_strong: int = 32):
        super().__init__()
        assert stage in STAGES
        self.observation_space = gym.spaces.Box(-2.0, 2.0, shape=(OBS_DIM,), dtype=np.float32)
        self.action_space = gym.spaces.Box(-1.0, 1.0, shape=(3,), dtype=np.float32)
        self.stage = stage
        self.shaping_coef = float(shaping_coef)
        self.fixed_opponent = opponent
        self.midgame_prob = midgame_prob
        self.selfplay = selfplay
        self.rng = np.random.default_rng(seed)
        self.random_bot = RandomBot()
        self.greedy_weak = GreedyBot(greedy_k_weak)
        self.greedy_strong = GreedyBot(greedy_k_strong)
        self.mix = dict(DEFAULT_MIX)
        self.pool: list[str] = []
        self.pool_probs: list[float] = []
        self.mirror_path: str | None = None
        self.mirror_version = -1
        self._mirror = None
        self._snap_cache: dict[str, SnapshotPolicy] = {}
        self.midgame: deque = deque(maxlen=500)
        self.game: Game | None = None
        self.agent = 0
        self.opponent = None
        self.opponent_id = "none"

    # ---- control from the trainer ------------------------------------------
    def set_stage(self, stage: str) -> None:
        assert stage in STAGES
        self.stage = stage

    def set_shaping(self, coef: float) -> None:
        self.shaping_coef = float(coef)

    def set_opponent_pool(self, paths: list[str], probs: list[float], mix: dict | None = None) -> None:
        self.pool = list(paths)
        self.pool_probs = list(probs)
        if mix is not None:
            self.mix = dict(mix)

    def set_mirror(self, path: str, version: int) -> None:
        self.mirror_path, self.mirror_version = path, version
        self._mirror = None

    # ---- opponents --------------------------------------------------------------
    def _snapshot(self, path: str) -> SnapshotPolicy:
        if path not in self._snap_cache:
            if len(self._snap_cache) > 25:
                self._snap_cache.clear()
            self._snap_cache[path] = SnapshotPolicy(json.loads(Path(path).read_text()), name=Path(path).stem)
        return self._snap_cache[path]

    def _pick_opponent(self):
        if self.fixed_opponent is not None:
            return self.fixed_opponent, getattr(self.fixed_opponent, "name", "fixed")
        r = self.rng.random()
        if self.stage == "S0":
            return None, "none"
        if self.stage == "S1":
            return self.random_bot, "random"
        if self.stage == "S2":
            return (self.random_bot, "random") if r < 0.5 else (self.greedy_weak, self.greedy_weak.name)
        # S3
        if not self.selfplay:
            if r < 0.4:
                return self.greedy_weak, self.greedy_weak.name
            if r < 0.8:
                return self.greedy_strong, self.greedy_strong.name
            return self.random_bot, "random"
        m = self.mix
        if r < m["pool"] and self.pool:
            p = np.asarray(self.pool_probs, dtype=np.float64)
            p = p / p.sum() if p.sum() > 0 else None
            path = self.pool[int(self.rng.choice(len(self.pool), p=p))]
            return self._snapshot(path), "snap:" + Path(path).stem
        r -= m["pool"] if self.pool else 0.0
        if r < m["mirror"] and self.mirror_path:
            if self._mirror is None:
                self._mirror = SnapshotPolicy(json.loads(Path(self.mirror_path).read_text()), name="mirror")
            return self._mirror, "mirror"
        r2 = self.rng.random()
        if r2 < m["greedy"] / max(m["greedy"] + m["random"], 1e-9):
            bot = self.greedy_weak if self.rng.random() < 0.5 else self.greedy_strong
            return bot, bot.name
        return self.random_bot, "random"

    # ---- gym API ------------------------------------------------------------------
    def _obs(self) -> np.ndarray:
        return observation(self.game, self.agent).astype(np.float32)

    def reset(self, *, seed: int | None = None, options: dict | None = None):
        super().reset(seed=seed)
        if seed is not None:
            self.rng = self.np_random
        options = options or {}
        self.agent = int(options.get("agent", self.rng.integers(2)))
        first = int(options.get("first", self.rng.integers(2)))
        if self.stage in ("S0", "S1"):
            self.game = scattered_game(self.rng, self.agent, self.stage)
            self.game.current = self.agent if self.stage == "S0" else first
        elif len(self.midgame) >= 20 and self.rng.random() < self.midgame_prob and not options.get("no_midgame"):
            d = self.midgame[int(self.rng.integers(len(self.midgame)))]
            self.game = Game.from_dict(d)
            self.game.current = self.agent
        else:
            self.game = Game(first=first)
        self.opponent, self.opponent_id = self._pick_opponent()
        self.stats = {"agent_shots": 0, "pocketed_own": 0, "pocketed_opp": 0, "fouls": 0, "pocket_shots": 0}
        self._play_opponent()
        if self.game.done:  # opponent won on the break (extremely rare): start again
            return self.reset(options={**options, "no_midgame": True})
        return self._obs(), {"stage": self.stage, "opponent": self.opponent_id}

    def _play_opponent(self) -> None:
        g = self.game
        while not g.done and g.current != self.agent:
            if self.opponent is None:  # S0: no opponent
                g.current = self.agent
                break
            a = self.opponent.act(g, g.current, self.rng)
            play_shot(g, a, self.rng)

    def step(self, action):
        g = self.game
        assert g is not None and not g.done
        before = (list(g.x), list(g.y))
        res = play_shot(g, np.asarray(action, dtype=np.float64), self.rng)
        touched = any(abs(before[0][i] - g.x[i]) > 1e-9 or abs(before[1][i] - g.y[i]) > 1e-9
                      for i in range(1, C.N_BODIES) if g.active[i] > 0.5) or len(res.pocketed) > (1 if res.foul else 0)
        self.stats["agent_shots"] += 1
        self.stats["pocketed_own"] += res.pocketed_own
        self.stats["pocketed_opp"] += res.pocketed_opp
        self.stats["fouls"] += int(res.foul)
        self.stats["pocket_shots"] += int(res.pocketed_own > 0)
        shaping = shaping_reward(res, self.stage, touched)
        reward = self.shaping_coef * shaping
        if not g.done:
            if self.stage in ("S2", "S3") and 4 <= g.shots <= 90 and self.rng.random() < 0.1:
                self.midgame.append(g.to_dict())
            if self.stage == "S0":
                g.current = self.agent
            else:
                self._play_opponent()
        terminated = bool(g.done)
        truncated = False
        info = {"stage": self.stage, "opponent": self.opponent_id, "foul": bool(res.foul),
                "pocketed_own": res.pocketed_own, "pocketed_opp": res.pocketed_opp, "shaping": shaping}
        if terminated:
            if g.winner == self.agent:
                reward += 1.0
                result = "win"
            elif g.winner is None:
                result = "draw"
            else:
                reward -= 1.0
                result = "loss"
            if self.stage == "S0" and result == "draw":
                terminated, truncated = False, True  # shot cap in practice mode is a time limit
            info.update({"result": result, "board_stats": dict(self.stats)})
        return self._obs(), float(reward), terminated, truncated, info
