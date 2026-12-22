/** Mirror of sim/strikerzero/board.py. */
import {
  BASELINE_Y, COIN_R, LAYOUT_GAP, NUDGE_STEP, N_BODIES, QUEEN, RADII, RETURN_GRID_STEP, STRIKER_R, STRIKER_X_MAX,
  WHITE, BLACK,
} from './constants';

export function standardLayout(): { x: number[]; y: number[]; active: number[] } {
  const x = new Array<number>(N_BODIES).fill(0);
  const y = new Array<number>(N_BODIES).fill(0);
  const active = [0, ...new Array<number>(19).fill(1)];
  const d = 2.0 * COIN_R + LAYOUT_GAP;
  const s3 = Math.sqrt(3.0);
  const hex6: [number, number][] = [[1.0, 0.0], [0.5, s3 / 2.0], [-0.5, s3 / 2.0], [-1.0, 0.0], [-0.5, -s3 / 2.0], [0.5, -s3 / 2.0]];
  const hex6b: [number, number][] = [[s3 / 2.0, 0.5], [0.0, 1.0], [-s3 / 2.0, 0.5], [-s3 / 2.0, -0.5], [0.0, -1.0], [s3 / 2.0, -0.5]];
  const white = [...WHITE];
  const black = [...BLACK];
  const spots: [number, number, number][] = [];
  hex6.forEach(([ux, uy], k) => spots.push([ux * d, uy * d, k % 2]));
  for (let k = 0; k < 12; k++) {
    let ox: number;
    let oy: number;
    if (k % 2 === 0) {
      const [ux, uy] = hex6[k / 2];
      ox = ux * 2.0 * d;
      oy = uy * 2.0 * d;
    } else {
      const [ux, uy] = hex6b[(k - 1) / 2];
      ox = ux * s3 * d;
      oy = uy * s3 * d;
    }
    spots.push([ox, oy, Math.floor(k / 2) % 2]);
  }
  for (const [sx, sy, colour] of spots) {
    const idx = colour === 0 ? white.shift()! : black.shift()!;
    x[idx] = sx;
    y[idx] = sy;
  }
  x[QUEEN] = 0.0;
  y[QUEEN] = 0.0;
  return { x, y, active };
}

export const baselineY = (player: number): number => (player === 0 ? BASELINE_Y : -BASELINE_Y);

function overlaps(px: number, py: number, r: number, x: ArrayLike<number>, y: ArrayLike<number>, active: ArrayLike<number>, skip = -1): boolean {
  for (let i = 1; i < N_BODIES; i++) {
    if (i === skip || active[i] < 0.5) continue;
    const dx = x[i] - px;
    const dy = y[i] - py;
    const rs = r + RADII[i];
    if (dx * dx + dy * dy < rs * rs) return true;
  }
  return false;
}

/** Legal striker x in the player's own frame after clamping and nudging (R3). */
export function placeStriker(player: number, ownX: number, x: ArrayLike<number>, y: ArrayLike<number>, active: ArrayLike<number>): number {
  const xm = STRIKER_X_MAX;
  const cx = Math.min(Math.max(ownX, -xm), xm);
  const by = baselineY(player);
  const sign = player === 0 ? 1.0 : -1.0;
  if (!overlaps(sign * cx, by, STRIKER_R, x, y, active)) return cx;
  const maxK = Math.floor((2.0 * xm) / NUDGE_STEP) + 1;
  for (let k = 1; k <= maxK; k++) {
    for (const cand of [cx + k * NUDGE_STEP, cx - k * NUDGE_STEP]) {
      if (cand >= -xm && cand <= xm && !overlaps(sign * cand, by, STRIKER_R, x, y, active)) return cand;
    }
  }
  return cx;
}

/** True if the striker at own-frame x would overlap a coin (used by the UI). */
export function strikerBlocked(player: number, ownX: number, x: ArrayLike<number>, y: ArrayLike<number>, active: ArrayLike<number>): boolean {
  return overlaps((player === 0 ? 1 : -1) * ownX, baselineY(player), STRIKER_R, x, y, active);
}

const RETURN_OFFSETS: [number, number][] = (() => {
  const n = 40;
  const pts: [number, number, number][] = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) pts.push([i * i + j * j, j, i]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return pts.map(([, j, i]) => [i * RETURN_GRID_STEP, j * RETURN_GRID_STEP]);
})();

/** R14: return body idx to the nearest free spot to the centre. Mutates arrays. */
export function returnToCentre(idx: number, x: number[], y: number[], active: number[]): void {
  for (const [ox, oy] of RETURN_OFFSETS) {
    if (!overlaps(ox, oy, RADII[idx], x, y, active, idx)) {
      x[idx] = ox;
      y[idx] = oy;
      active[idx] = 1.0;
      return;
    }
  }
  throw new Error('no free spot to return coin');
}
