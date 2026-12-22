"""Curriculum stages, automatic promotion and the fading shaping schedule."""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field

STAGE_INFO = [
    {"stage": "S0", "name": "Pocket practice", "promotion_rule": "Pockets a coin in > 40% of shots (rolling 500 boards)"},
    {"stage": "S1", "name": "Scattered board", "promotion_rule": "Win rate vs Random > 80% (rolling 500 boards)"},
    {"stage": "S2", "name": "Full break", "promotion_rule": "Win rate vs Greedy-weak > 50% (rolling 500 boards)"},
    {"stage": "S3", "name": "Self-play", "promotion_rule": "Runs until the shot budget ends"},
]
ORDER = ["S0", "S1", "S2", "S3"]


@dataclass
class Curriculum:
    window: int = 500
    enabled: bool = True
    stage: str = "S0"
    history: deque = field(default_factory=lambda: deque(maxlen=500))
    promotions: list = field(default_factory=list)  # [(stage, shots)]

    def __post_init__(self):
        self.history = deque(self.history, maxlen=self.window)
        if not self.enabled:
            self.stage = "S3"

    def record(self, info: dict) -> None:
        """Add a finished board (the env's terminal info dict)."""
        st = info.get("board_stats", {})
        self.history.append({
            "stage": info.get("stage"), "opponent": info.get("opponent"), "result": info.get("result"),
            "shots": st.get("agent_shots", 0), "pocket_shots": st.get("pocket_shots", 0),
        })

    def metric(self) -> float | None:
        h = [b for b in self.history if b["stage"] == self.stage]
        if len(h) < self.window:
            return None
        if self.stage == "S0":
            shots = sum(b["shots"] for b in h)
            return sum(b["pocket_shots"] for b in h) / max(shots, 1)
        if self.stage == "S1":
            return sum(b["result"] == "win" for b in h) / len(h)
        if self.stage == "S2":
            g = [b for b in h if str(b["opponent"]).startswith("greedy_k8")]
            if len(g) < self.window // 4:
                return None
            return sum(b["result"] == "win" for b in g) / len(g)
        return None

    def maybe_promote(self, shots: int) -> str | None:
        if not self.enabled or self.stage == "S3":
            return None
        m = self.metric()
        thresholds = {"S0": 0.40, "S1": 0.80, "S2": 0.50}
        if m is not None and m > thresholds[self.stage]:
            self.stage = ORDER[ORDER.index(self.stage) + 1]
            self.promotions.append((self.stage, shots))
            self.history.clear()
            return self.stage
        return None

    def to_dict(self) -> dict:
        return {"window": self.window, "enabled": self.enabled, "stage": self.stage,
                "history": list(self.history), "promotions": self.promotions}

    @staticmethod
    def from_dict(d: dict) -> "Curriculum":
        c = Curriculum(window=d["window"], enabled=d["enabled"], stage=d["stage"], history=deque(d["history"]))
        c.promotions = [tuple(p) for p in d["promotions"]]
        return c


def shaping_coef(shots: int, budget: int, fade_frac: float = 0.6, enabled: bool = True) -> float:
    """1.0 at the start, linearly down to 0.0 at ``fade_frac`` of the budget."""
    if not enabled:
        return 0.0
    end = max(1.0, fade_frac * budget)
    return max(0.0, 1.0 - shots / end)
