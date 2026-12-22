import numpy as np
import pytest

from strikerzero import constants as C
from strikerzero.rules import Game, ShotResult


@pytest.fixture
def rng():
    return np.random.default_rng(1234)


def fake_shot(g: Game, pocketed: list[int]) -> ShotResult:
    """Resolve a shot whose physics outcome is 'these bodies went in, in this order'."""
    for i in pocketed:
        g.active[i] = 0.0
    res = ShotResult(shooter=g.current, x=0.0, angle=90.0, power=1.0, vx=0.0, vy=1.0, pocketed=list(pocketed))
    g.resolve(res)
    return res


def down(g: Game, ids):
    for i in ids:
        g.active[i] = 0.0
