"""Player-relative observation (121 floats).

Layout:
  19 slots x 6 = 114: slots 0-8 own coins, 9-17 opponent coins, 18 queen;
      each slot = (x, y, on_board, is_own, is_opp, is_queen); x, y divided by
      HALF and rotated 180 degrees for player 1. Pocketed coins have x = y = 0.
  2: own pocketed / 9, opponent pocketed / 9
  4: queen one-hot (on board, pending by me, covered by me, covered by opponent)
  1: shots remaining / max_shots
"""
from __future__ import annotations

import numpy as np

from . import constants as C
from .rules import Game, QUEEN_BOARD, QUEEN_COVERED, QUEEN_PENDING, own_coins

OBS_DIM = 19 * 6 + 2 + 4 + 1


def observation(game: Game, player: int) -> np.ndarray:
    return np.array(observation_list(game.x, game.y, game.active, player, game.queen_state, game.queen_owner,
                                     game.shots, game.max_shots), dtype=np.float64)


def observation_list(x, y, active, player, queen_state, queen_owner, shots, max_shots) -> list[float]:
    sign = 1.0 if player == 0 else -1.0
    out: list[float] = []
    own = own_coins(player)
    opp = own_coins(1 - player)
    for group, kind in ((own, 0), (opp, 1), ((C.QUEEN,), 2)):
        for i in group:
            on = active[i] > 0.5
            out.append(sign * x[i] / C.HALF if on else 0.0)
            out.append(sign * y[i] / C.HALF if on else 0.0)
            out.append(1.0 if on else 0.0)
            out.append(1.0 if kind == 0 else 0.0)
            out.append(1.0 if kind == 1 else 0.0)
            out.append(1.0 if kind == 2 else 0.0)
    own_down = sum(1 for i in own if active[i] < 0.5)
    opp_down = sum(1 for i in opp if active[i] < 0.5)
    out.append(own_down / C.COINS_PER_SIDE)
    out.append(opp_down / C.COINS_PER_SIDE)
    q = [0.0, 0.0, 0.0, 0.0]
    if queen_state == QUEEN_BOARD:
        q[0] = 1.0
    elif queen_state == QUEEN_PENDING and queen_owner == player:
        q[1] = 1.0
    elif queen_state == QUEEN_COVERED:
        q[2 if queen_owner == player else 3] = 1.0
    out.extend(q)
    out.append(max(0, max_shots - shots) / max_shots)
    return out
