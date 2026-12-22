import numpy as np

from strikerzero import constants as C
from strikerzero.observation import OBS_DIM, observation
from strikerzero.rules import Game, QUEEN_COVERED

from conftest import down


def rotated_swapped(g: Game) -> Game:
    """Same board seen from the other chair: rotate 180 degrees and swap colours."""
    h = g.copy()
    for k in range(9):
        w, b = C.WHITE[k], C.BLACK[k]
        h.x[w], h.y[w], h.active[w] = -g.x[b], -g.y[b], g.active[b]
        h.x[b], h.y[b], h.active[b] = -g.x[w], -g.y[w], g.active[w]
    h.x[C.QUEEN], h.y[C.QUEEN] = -g.x[C.QUEEN], -g.y[C.QUEEN]
    if g.queen_owner in (0, 1):
        h.queen_owner = 1 - g.queen_owner
    return h


def test_dimension():
    assert OBS_DIM == 121
    assert observation(Game(), 0).shape == (121,)


def test_same_view_from_either_side(rng):
    g = Game()
    for i in range(1, 20):
        g.x[i] += float(rng.uniform(-0.05, 0.05))
        g.y[i] += float(rng.uniform(-0.05, 0.05))
    down(g, [C.WHITE[2], C.BLACK[5], C.QUEEN])
    g.queen_state, g.queen_owner = QUEEN_COVERED, 0
    g.shots = 17
    h = rotated_swapped(g)
    assert np.allclose(observation(g, 0), observation(h, 1), atol=1e-12)
    assert np.allclose(observation(g, 1), observation(h, 0), atol=1e-12)


def test_own_first_and_queen_state_encoding():
    g = Game()
    down(g, [C.BLACK[0]])
    o = observation(g, 0)
    assert o[2] == 1.0 and o[3] == 1.0  # slot 0 on board, own
    assert o[9 * 6 + 2] == 0.0  # first opponent slot pocketed
    assert o[114] == 0.0 and abs(o[115] - 1 / 9) < 1e-12
    assert list(o[116:120]) == [1, 0, 0, 0]
    assert o[120] == 1.0
    o1 = observation(g, 1)
    assert abs(o1[114] - 1 / 9) < 1e-12  # player 1 sees its own coin pocketed
