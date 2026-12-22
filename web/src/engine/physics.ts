/**
 * Mirror of sim/strikerzero/physics.py `_simulate`, operation by operation.
 * Do not reorder arithmetic without changing the Python kernel and
 * regenerating /fixtures in the same commit.
 */
import {
  DT, E_BALL, E_CUSHION, FRAME_EVERY, FRICTION, HALF, INV_MASSES, MAX_SIM_TIME, N_BODIES, POCKETS, POCKET_R,
  RADII, RMIN, STOP_SPEED,
} from './constants';

export interface SimInput {
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  vx: ArrayLike<number>;
  vy: ArrayLike<number>;
  active: ArrayLike<number>;
}

export interface SimResult {
  x: number[];
  y: number[];
  active: number[];
  pocketed: number[];
  simTime: number;
  /** Each frame is [x0, y0, a0, x1, y1, a1, ...] for 20 bodies, every 1/60 s. */
  frames: Float64Array[];
}

export function simulate(input: SimInput, recordFrames = false): SimResult {
  const n = N_BODIES;
  const x = Float64Array.from(input.x);
  const y = Float64Array.from(input.y);
  const vx = Float64Array.from(input.vx);
  const vy = Float64Array.from(input.vy);
  const active = Float64Array.from(input.active);
  const rad = RADII;
  const invm = INV_MASSES;
  const moving = new Int32Array(n);
  const mflag = new Float64Array(n);
  const events: number[] = [];
  const frames: Float64Array[] = [];
  const snap = () => {
    const f = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      f[i * 3] = x[i];
      f[i * 3 + 1] = y[i];
      f[i * 3 + 2] = active[i];
    }
    frames.push(f);
  };
  let t = 0.0;
  let steps = 0;
  if (recordFrames) snap();
  const pr2 = POCKET_R * POCKET_R;
  for (;;) {
    let vmax = 0.0;
    for (let i = 0; i < n; i++) {
      if (active[i] > 0.5) {
        const s = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
        if (s > vmax) vmax = s;
      }
    }
    if (vmax < STOP_SPEED) break;
    if (t >= MAX_SIM_TIME) {
      for (let i = 0; i < n; i++) {
        vx[i] = 0.0;
        vy[i] = 0.0;
      }
      break;
    }
    let nsub = Math.ceil((vmax * DT) / (RMIN * 0.5));
    if (nsub < 1) nsub = 1;
    const h = DT / nsub;
    for (let s = 0; s < nsub; s++) {
      // 1. move
      for (let i = 0; i < n; i++) {
        if (active[i] > 0.5) {
          x[i] = x[i] + vx[i] * h;
          y[i] = y[i] + vy[i] * h;
        }
      }
      // 2. cushions
      for (let i = 0; i < n; i++) {
        if (active[i] > 0.5) {
          const r = rad[i];
          const lo = -HALF + r;
          const hi = HALF - r;
          if (x[i] < lo) {
            x[i] = lo + (lo - x[i]);
            vx[i] = -vx[i] * E_CUSHION;
          } else if (x[i] > hi) {
            x[i] = hi - (x[i] - hi);
            vx[i] = -vx[i] * E_CUSHION;
          }
          if (y[i] < lo) {
            y[i] = lo + (lo - y[i]);
            vy[i] = -vy[i] * E_CUSHION;
          } else if (y[i] > hi) {
            y[i] = hi - (y[i] - hi);
            vy[i] = -vy[i] * E_CUSHION;
          }
        }
      }
      // 3. collisions (same pair order as Python)
      let nmov = 0;
      for (let i = 0; i < n; i++) {
        if (active[i] > 0.5 && (vx[i] !== 0.0 || vy[i] !== 0.0)) {
          moving[nmov] = i;
          nmov++;
          mflag[i] = 1.0;
        } else {
          mflag[i] = 0.0;
        }
      }
      for (let a = 0; a < nmov; a++) {
        const i = moving[a];
        for (let j = 0; j < n; j++) {
          if (j === i || active[j] < 0.5) continue;
          if (mflag[j] > 0.5 && j < i) continue;
          if (active[i] < 0.5) break;
          const dx = x[j] - x[i];
          const dy = y[j] - y[i];
          const d2 = dx * dx + dy * dy;
          const rs = rad[i] + rad[j];
          if (d2 >= rs * rs || d2 <= 0.0) continue;
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const wi = invm[i];
          const wj = invm[j];
          const wsum = wi + wj;
          const overlap = rs - d;
          const ci = overlap * (wi / wsum);
          const cj = overlap * (wj / wsum);
          x[i] = x[i] - nx * ci;
          y[i] = y[i] - ny * ci;
          x[j] = x[j] + nx * cj;
          y[j] = y[j] + ny * cj;
          const vn = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
          if (vn < 0.0) {
            const jimp = (-(1.0 + E_BALL) * vn) / wsum;
            vx[i] = vx[i] - jimp * wi * nx;
            vy[i] = vy[i] - jimp * wi * ny;
            vx[j] = vx[j] + jimp * wj * nx;
            vy[j] = vy[j] + jimp * wj * ny;
          }
        }
      }
      // 4. pockets
      for (let i = 0; i < n; i++) {
        if (active[i] > 0.5) {
          for (let p = 0; p < 4; p++) {
            const ddx = x[i] - POCKETS[p][0];
            const ddy = y[i] - POCKETS[p][1];
            if (ddx * ddx + ddy * ddy < pr2) {
              active[i] = 0.0;
              vx[i] = 0.0;
              vy[i] = 0.0;
              events.push(i);
              break;
            }
          }
        }
      }
    }
    // 5. friction
    for (let i = 0; i < n; i++) {
      if (active[i] > 0.5) {
        const s = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
        if (s > 0.0) {
          const ns = s - FRICTION * DT;
          if (ns <= STOP_SPEED) {
            vx[i] = 0.0;
            vy[i] = 0.0;
          } else {
            const k = ns / s;
            vx[i] = vx[i] * k;
            vy[i] = vy[i] * k;
          }
        }
      }
    }
    t = t + DT;
    steps++;
    if (recordFrames && steps % FRAME_EVERY === 0) snap();
  }
  if (recordFrames) snap();
  return { x: Array.from(x), y: Array.from(y), active: Array.from(active), pocketed: events, simTime: t, frames };
}
