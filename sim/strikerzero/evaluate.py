"""Evaluation protocol: fixed panel, deterministic policy, noise on, shaping off.

Agents are described by picklable specs so matches can run in parallel:
    ("bot", "random") | ("bot", "greedy_k8") | ("model", "/path/to/model.json")
"""
from __future__ import annotations

import math
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass

import numpy as np

from .opponents import SnapshotPolicy, make_bot, play_shot
from .rules import Game

EVAL_SEED_BASE = 10_000_000  # never used by training (training seeds are small ints)


def make_agent(spec):
    kind, val = spec
    if kind == "bot":
        return make_bot(val)
    if kind == "model":
        return SnapshotPolicy(val)
    raise ValueError(spec)


def wilson(k: float, n: int, z: float = 1.96) -> tuple[float, float]:
    """Wilson score interval for a binomial proportion."""
    if n == 0:
        return (0.0, 1.0)
    p = k / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return (max(0.0, centre - half), min(1.0, centre + half))


@dataclass
class MatchResult:
    boards: int
    win: int
    loss: int
    draw: int
    shots: int  # shots taken by agent A
    fouls: int
    coins: int  # own coins pocketed by A
    turns: int  # turns taken by A

    def summary(self) -> dict:
        lo, hi = wilson(self.win, self.boards)
        return {"boards": self.boards, "win": self.win / self.boards, "loss": self.loss / self.boards,
                "draw": self.draw / self.boards, "win_ci95": [lo, hi],
                "foul_rate": self.fouls / max(self.shots, 1), "coins_per_turn": self.coins / max(self.turns, 1)}


def _play_chunk(args) -> MatchResult:
    spec_a, spec_b, boards, seed = args
    a, b = make_agent(spec_a), make_agent(spec_b)
    rng = np.random.default_rng(seed)
    res = MatchResult(0, 0, 0, 0, 0, 0, 0, 0)
    for k in boards:
        g = Game(first=k % 2)  # alternate who breaks; A is always player 0
        players = (a, b)
        prev = None
        while not g.done:
            p = g.current
            if p == 0 and prev != 0:
                res.turns += 1
            r = play_shot(g, players[p].act(g, p, rng), rng)
            if p == 0:
                res.shots += 1
                res.fouls += int(r.foul)
                res.coins += r.pocketed_own
            prev = p
        res.boards += 1
        if g.winner == 0:
            res.win += 1
        elif g.winner == 1:
            res.loss += 1
        else:
            res.draw += 1
    return res


def play_match(spec_a, spec_b, boards: int = 400, seed: int = 0, workers: int = 1) -> MatchResult:
    """A vs B over ``boards`` boards with fixed evaluation seeds."""
    chunks = max(1, workers)
    ids = list(range(boards))
    parts = [ids[i::chunks] for i in range(chunks)]
    jobs = [(spec_a, spec_b, part, EVAL_SEED_BASE + seed * 1000 + i) for i, part in enumerate(parts) if part]
    if workers <= 1:
        outs = [_play_chunk(j) for j in jobs]
    else:
        with ProcessPoolExecutor(max_workers=workers) as ex:
            outs = list(ex.map(_play_chunk, jobs))
    total = MatchResult(0, 0, 0, 0, 0, 0, 0, 0)
    for o in outs:
        for f in total.__dataclass_fields__:
            setattr(total, f, getattr(total, f) + getattr(o, f))
    return total


def fit_elo(names: list[str], results: dict, anchor: str = "random", anchor_elo: float = 1000.0,
            iters: int = 2000) -> dict:
    """Bradley-Terry / Elo fit from pairwise scores.

    ``results[(a, b)] = (score_of_a, boards)`` where score counts a draw as 0.5.
    """
    idx = {n: i for i, n in enumerate(names)}
    r = np.zeros(len(names))
    lr = 10.0
    for _ in range(iters):
        grad = np.zeros(len(names))
        for (a, b), (score, n) in results.items():
            ea = 1.0 / (1.0 + 10 ** ((r[idx[b]] - r[idx[a]]) / 400.0))
            grad[idx[a]] += (score - n * ea) / max(n, 1)
            grad[idx[b]] -= (score - n * ea) / max(n, 1)
        r += lr * grad
    r += anchor_elo - r[idx[anchor]]
    return {n: float(r[idx[n]]) for n in names}
