"""Opponent pool with prioritized sampling.

Opponents the agent struggles against are sampled more often:
    weight(opponent) = (1 - agent_win_rate_vs_them)^2 + 0.05
with the win rate tracked as an exponential moving average of recent boards.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class PoolEntry:
    id: str
    path: str
    shots: int
    win_rate: float = 0.5  # EMA of agent results vs this snapshot (draw = 0.5)
    games: int = 0


@dataclass
class OpponentPool:
    max_size: int = 20
    ema: float = 0.05
    prioritized: bool = True
    entries: list[PoolEntry] = field(default_factory=list)

    def add(self, id: str, path: str, shots: int) -> None:
        self.entries.append(PoolEntry(id=id, path=path, shots=shots))
        if len(self.entries) > self.max_size:
            self.entries.pop(0)

    def weights(self) -> list[float]:
        if not self.prioritized:
            return [1.0] * len(self.entries)
        return [(1.0 - e.win_rate) ** 2 + 0.05 for e in self.entries]

    def probs(self) -> list[float]:
        w = self.weights()
        s = sum(w)
        return [x / s for x in w] if s > 0 else []

    def record(self, id: str, result: str) -> None:
        score = {"win": 1.0, "draw": 0.5, "loss": 0.0}[result]
        for e in self.entries:
            if e.id == id:
                e.win_rate = (1 - self.ema) * e.win_rate + self.ema * score
                e.games += 1
                return

    def to_dict(self) -> dict:
        return {"max_size": self.max_size, "ema": self.ema, "prioritized": self.prioritized,
                "entries": [e.__dict__.copy() for e in self.entries]}

    @staticmethod
    def from_dict(d: dict) -> "OpponentPool":
        p = OpponentPool(max_size=d["max_size"], ema=d["ema"], prioritized=d["prioritized"])
        p.entries = [PoolEntry(**e) for e in d["entries"]]
        return p
