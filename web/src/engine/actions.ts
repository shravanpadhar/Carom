/** Mirror of sim/strikerzero/actions.py. */
import { ANGLE_MAX, ANGLE_MIN, NOISE_ANGLE_DEG, NOISE_POWER_FRAC, POWER_MAX, POWER_MIN, STRIKER_X_MAX } from './constants';

export const clip1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);

export function actionToShot(a: ArrayLike<number>): [number, number, number] {
  const a0 = clip1(a[0]);
  const a1 = clip1(a[1]);
  const a2 = clip1(a[2]);
  const x = a0 * STRIKER_X_MAX;
  const angle = ANGLE_MIN + (a1 + 1.0) * 0.5 * (ANGLE_MAX - ANGLE_MIN);
  const power = POWER_MIN + (a2 + 1.0) * 0.5 * (POWER_MAX - POWER_MIN);
  return [x, angle, power];
}

export function shotToAction(x: number, angle: number, power: number): [number, number, number] {
  return [
    clip1(x / STRIKER_X_MAX),
    clip1(((angle - ANGLE_MIN) / (ANGLE_MAX - ANGLE_MIN)) * 2.0 - 1.0),
    clip1(((power - POWER_MIN) / (POWER_MAX - POWER_MIN)) * 2.0 - 1.0),
  ];
}

export interface Rng {
  random(): number;
  normal(mu: number, sigma: number): number;
}

/** Small seedable RNG (mulberry32) with Box-Muller normals. Not bit-identical to numpy (not needed). */
export function makeRng(seed = Date.now() >>> 0): Rng {
  let s = seed >>> 0;
  const random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    normal(mu: number, sigma: number) {
      let u = 0;
      while (u === 0) u = random();
      const v = random();
      return mu + sigma * Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    },
  };
}

/** Execution noise applied to every AI/bot shot (same sigma as training). */
export function applyNoise(angle: number, power: number, rng: Rng): [number, number] {
  let na = angle + rng.normal(0.0, NOISE_ANGLE_DEG);
  let np = power * (1.0 + rng.normal(0.0, NOISE_POWER_FRAC));
  na = Math.min(Math.max(na, ANGLE_MIN - 5.0), ANGLE_MAX + 5.0);
  np = Math.min(Math.max(np, 0.1), POWER_MAX * 1.1);
  return [na, np];
}

export function shotVelocity(player: number, angleDeg: number, power: number): [number, number] {
  const rad = (angleDeg * Math.PI) / 180.0;
  const vx = power * Math.cos(rad);
  const vy = power * Math.sin(rad);
  return player === 1 ? [-vx, -vy] : [vx, vy];
}
