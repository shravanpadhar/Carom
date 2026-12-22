/** Aiming maths and input mapping (mouse, touch slingshot, keyboard). Pure functions: unit tested. */
import {
  ANGLE_MAX, ANGLE_MIN, BASELINE_Y, COIN_R, HALF, N_BODIES, POWER_MAX, POWER_MIN, RADII, STRIKER_R, STRIKER_X_MAX,
} from '../engine/constants';

export interface Aim {
  x: number; // own-frame striker x (human plays white, so own frame = world)
  angle: number; // degrees from baseline
  power: number; // m/s
}

export const DEFAULT_AIM: Aim = { x: 0, angle: 90, power: 3.0 };
export const PULL_FOR_MAX = 0.16; // metres of pull-back for full power

export const clampAim = (a: Aim): Aim => ({
  x: Math.min(Math.max(a.x, -STRIKER_X_MAX), STRIKER_X_MAX),
  angle: Math.min(Math.max(a.angle, ANGLE_MIN), ANGLE_MAX),
  power: Math.min(Math.max(a.power, POWER_MIN), POWER_MAX),
});

export const power01 = (p: number): number => (p - POWER_MIN) / (POWER_MAX - POWER_MIN);

/**
 * Slingshot: pulling back from the striker by vector (dx, dy) (world metres)
 * aims the opposite way; the pull length sets power.
 */
export function slingshot(strikerX: number, wx: number, wy: number, prev: Aim): Aim | null {
  const dx = wx - strikerX;
  const dy = wy - BASELINE_Y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 0.01) return null;
  let angle = (Math.atan2(-dy, -dx) * 180) / Math.PI;
  if (angle < 0) angle = angle < -90 ? ANGLE_MAX : ANGLE_MIN; // pulled forward: clamp to the nearest legal edge
  const power = POWER_MIN + Math.min(1, len / PULL_FOR_MAX) * (POWER_MAX - POWER_MIN);
  return clampAim({ ...prev, angle, power });
}

/** Keyboard: returns the new aim, 'shoot', 'reset', 'help' or null if the key is not ours. */
export function keyToAim(key: string, aim: Aim, fine: boolean): Aim | 'shoot' | 'reset' | 'help' | null {
  const dx = fine ? 0.002 : 0.01;
  const da = fine ? 0.25 : 1.5;
  const dp = fine ? 0.05 : 0.25;
  switch (key) {
    case 'ArrowLeft':
      return clampAim({ ...aim, x: aim.x - dx });
    case 'ArrowRight':
      return clampAim({ ...aim, x: aim.x + dx });
    case 'a':
    case 'A':
      return clampAim({ ...aim, angle: aim.angle + da });
    case 'd':
    case 'D':
      return clampAim({ ...aim, angle: aim.angle - da });
    case 'w':
    case 'W':
      return clampAim({ ...aim, power: aim.power + dp });
    case 's':
    case 'S':
      return clampAim({ ...aim, power: aim.power - dp });
    case ' ':
    case 'Enter':
      return 'shoot';
    case 'r':
    case 'R':
      return 'reset';
    case '?':
      return 'help';
    default:
      return null;
  }
}

/**
 * Aim assist: where the striker centre is when it first touches a coin or a
 * cushion, travelling in a straight line (ignores friction). World frame.
 */
export function firstContact(sx: number, sy: number, angleDeg: number, x: ArrayLike<number>, y: ArrayLike<number>, active: ArrayLike<number>): { x: number; y: number } {
  const ux = Math.cos((angleDeg * Math.PI) / 180);
  const uy = Math.sin((angleDeg * Math.PI) / 180);
  let best = Infinity;
  for (let i = 1; i < N_BODIES; i++) {
    if (active[i] < 0.5) continue;
    const ox = x[i] - sx;
    const oy = y[i] - sy;
    const R = STRIKER_R + RADII[i];
    const b = ox * ux + oy * uy;
    const c = ox * ox + oy * oy - R * R;
    const disc = b * b - c;
    if (b <= 0 || disc < 0) continue;
    const t = b - Math.sqrt(disc);
    if (t > 0 && t < best) best = t;
  }
  const lim = HALF - STRIKER_R;
  if (ux > 1e-9) best = Math.min(best, (lim - sx) / ux);
  if (ux < -1e-9) best = Math.min(best, (-lim - sx) / ux);
  if (uy > 1e-9) best = Math.min(best, (lim - sy) / uy);
  return { x: sx + ux * best, y: sy + uy * best };
}

export const STRIKER_GRAB_RADIUS = STRIKER_R * 2.2;
export const COIN_RADIUS = COIN_R;
