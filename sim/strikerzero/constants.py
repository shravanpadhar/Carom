"""Physics and rules constants.

All numbers live in ``constants.json`` (shipped with the package) so that the
Python engine and the TypeScript port in ``web/src/engine`` read the *same*
values. Sources for each dimension are recorded in that file's ``_sources``.

Coordinate system (world frame): origin at the board centre, x to the right,
y up, metres. Player 0 (white) shoots from the bottom baseline (y < 0),
player 1 (black) from the top baseline (y > 0).

Body indices: 0 = striker, 1..9 = white coins, 10..18 = black coins, 19 = queen.
"""
from __future__ import annotations

import json
import math
from importlib import resources

_RAW = json.loads(resources.files("strikerzero").joinpath("constants.json").read_text())

HALF = float(_RAW["half_size"])
COIN_R = float(_RAW["coin_radius"])
COIN_M = float(_RAW["coin_mass"])
STRIKER_R = float(_RAW["striker_radius"])
STRIKER_M = float(_RAW["striker_mass"])
POCKET_R = float(_RAW["pocket_radius"])
BASELINE_OFFSET = float(_RAW["baseline_offset"])
BASELINE_HALF_LEN = float(_RAW["baseline_half_length"])
FRICTION = float(_RAW["friction_decel"])
E_BALL = float(_RAW["restitution_ball"])
E_CUSHION = float(_RAW["restitution_cushion"])
DT = float(_RAW["dt"])
FRAME_EVERY = int(_RAW["frame_every"])
STOP_SPEED = float(_RAW["stop_speed"])
MAX_SIM_TIME = float(_RAW["max_sim_time"])
ANGLE_MIN = float(_RAW["angle_min_deg"])
ANGLE_MAX = float(_RAW["angle_max_deg"])
POWER_MIN = float(_RAW["power_min"])
POWER_MAX = float(_RAW["power_max"])
NOISE_ANGLE_DEG = float(_RAW["noise_angle_deg"])
NOISE_POWER_FRAC = float(_RAW["noise_power_frac"])
NUDGE_STEP = float(_RAW["nudge_step"])
LAYOUT_GAP = float(_RAW["layout_gap"])
RETURN_GRID_STEP = float(_RAW["return_grid_step"])
COINS_PER_SIDE = int(_RAW["coins_per_side"])
MAX_SHOTS = int(_RAW["max_shots"])
N_BODIES = int(_RAW["n_bodies"])

STRIKER = 0
WHITE = tuple(range(1, 10))
BLACK = tuple(range(10, 19))
QUEEN = 19

# Striker centre sits in the middle of the 3.18 cm-wide base strip.
BASELINE_Y = -(HALF - BASELINE_OFFSET - COIN_R)
# Striker centre may travel along the base line up to the base circles.
STRIKER_X_MAX = BASELINE_HALF_LEN - COIN_R
# Pocket centres: corner circles touching both cushions.
_PC = HALF - POCKET_R
POCKETS = ((-_PC, -_PC), (_PC, -_PC), (-_PC, _PC), (_PC, _PC))

RADII = [STRIKER_R] + [COIN_R] * 19
MASSES = [STRIKER_M] + [COIN_M] * 19
INV_MASSES = [1.0 / m for m in MASSES]
MAX_FRAMES = int(math.ceil(MAX_SIM_TIME / DT / FRAME_EVERY)) + 2


def raw() -> dict:
    """The raw constants dict (used by fixture generation)."""
    return dict(_RAW)
