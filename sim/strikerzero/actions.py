"""Action mapping: policy output in [-1, 1]^3 -> (striker x, angle, power) -> velocity."""
from __future__ import annotations

import math

from . import constants as C


def clip1(v: float) -> float:
    return -1.0 if v < -1.0 else (1.0 if v > 1.0 else float(v))


def action_to_shot(a) -> tuple[float, float, float]:
    """Map a raw action to (own-frame x [m], angle [deg from baseline], power [m/s])."""
    a0, a1, a2 = clip1(a[0]), clip1(a[1]), clip1(a[2])
    x = a0 * C.STRIKER_X_MAX
    angle = C.ANGLE_MIN + (a1 + 1.0) * 0.5 * (C.ANGLE_MAX - C.ANGLE_MIN)
    power = C.POWER_MIN + (a2 + 1.0) * 0.5 * (C.POWER_MAX - C.POWER_MIN)
    return x, angle, power


def shot_to_action(x: float, angle: float, power: float) -> list[float]:
    """Inverse of action_to_shot (used by bots that plan in shot space)."""
    a0 = x / C.STRIKER_X_MAX
    a1 = (angle - C.ANGLE_MIN) / (C.ANGLE_MAX - C.ANGLE_MIN) * 2.0 - 1.0
    a2 = (power - C.POWER_MIN) / (C.POWER_MAX - C.POWER_MIN) * 2.0 - 1.0
    return [clip1(a0), clip1(a1), clip1(a2)]


def apply_noise(angle: float, power: float, rng) -> tuple[float, float]:
    """Execution noise applied to every shooter (agent, bots, AI in browser)."""
    na = angle + rng.normal(0.0, C.NOISE_ANGLE_DEG)
    np_ = power * (1.0 + rng.normal(0.0, C.NOISE_POWER_FRAC))
    na = min(max(na, C.ANGLE_MIN - 5.0), C.ANGLE_MAX + 5.0)
    np_ = min(max(np_, 0.1), C.POWER_MAX * 1.1)
    return na, np_


def shot_velocity(player: int, angle_deg: float, power: float) -> tuple[float, float]:
    """World-frame striker velocity. 90 degrees = straight up the board for the shooter."""
    rad = angle_deg * math.pi / 180.0
    vx = power * math.cos(rad)
    vy = power * math.sin(rad)
    if player == 1:
        return -vx, -vy
    return vx, vy
