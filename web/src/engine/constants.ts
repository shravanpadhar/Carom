/** Physics + rules constants, read from the same JSON as the Python engine. */
import raw from './constants.json';

export const HALF = raw.half_size;
export const COIN_R = raw.coin_radius;
export const COIN_M = raw.coin_mass;
export const STRIKER_R = raw.striker_radius;
export const STRIKER_M = raw.striker_mass;
export const POCKET_R = raw.pocket_radius;
export const BASELINE_OFFSET = raw.baseline_offset;
export const BASELINE_HALF_LEN = raw.baseline_half_length;
export const FRICTION = raw.friction_decel;
export const E_BALL = raw.restitution_ball;
export const E_CUSHION = raw.restitution_cushion;
export const DT = raw.dt;
export const FRAME_EVERY = raw.frame_every;
export const STOP_SPEED = raw.stop_speed;
export const MAX_SIM_TIME = raw.max_sim_time;
export const ANGLE_MIN = raw.angle_min_deg;
export const ANGLE_MAX = raw.angle_max_deg;
export const POWER_MIN = raw.power_min;
export const POWER_MAX = raw.power_max;
export const NOISE_ANGLE_DEG = raw.noise_angle_deg;
export const NOISE_POWER_FRAC = raw.noise_power_frac;
export const NUDGE_STEP = raw.nudge_step;
export const LAYOUT_GAP = raw.layout_gap;
export const RETURN_GRID_STEP = raw.return_grid_step;
export const COINS_PER_SIDE = raw.coins_per_side;
export const MAX_SHOTS = raw.max_shots;
export const N_BODIES = raw.n_bodies;

export const STRIKER = 0;
export const WHITE = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const BLACK = [10, 11, 12, 13, 14, 15, 16, 17, 18] as const;
export const QUEEN = 19;

export const BASELINE_Y = -(HALF - BASELINE_OFFSET - COIN_R);
export const STRIKER_X_MAX = BASELINE_HALF_LEN - COIN_R;
const PC = HALF - POCKET_R;
export const POCKETS: ReadonlyArray<readonly [number, number]> = [
  [-PC, -PC],
  [PC, -PC],
  [-PC, PC],
  [PC, PC],
];
export const RADII: number[] = [STRIKER_R, ...Array<number>(19).fill(COIN_R)];
export const MASSES: number[] = [STRIKER_M, ...Array<number>(19).fill(COIN_M)];
export const INV_MASSES: number[] = MASSES.map((m) => 1.0 / m);
export const RMIN = Math.min(COIN_R, STRIKER_R);
