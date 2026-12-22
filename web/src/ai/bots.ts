/** RandomBot and GreedyBot(K): same algorithm as sim/strikerzero/opponents.py (not bit-identical). */
import {
  COIN_R, FRICTION, POCKETS, POWER_MAX, POWER_MIN, QUEEN, STRIKER_R, STRIKER_X_MAX, ANGLE_MAX, ANGLE_MIN,
} from '../engine/constants';
import { actionToShot, applyNoise, shotToAction, type Rng } from '../engine/actions';
import { baselineY } from '../engine/board';
import { Game, ownCoins, type ShotResult } from '../engine/rules';
import { observation } from '../engine/observation';
import type { Policy } from './policy';

export type Action = [number, number, number];

export interface Agent {
  name: string;
  act(game: Game, player: number, rng: Rng): Action;
}

export function playShot(game: Game, action: ArrayLike<number>, rng: Rng, noise = true, recordFrames = false): ShotResult {
  const [x, a, p] = actionToShot(action);
  const [angle, power] = noise ? applyNoise(a, p, rng) : [a, p];
  return game.shoot(x, angle, power, recordFrames);
}

export class RandomBot implements Agent {
  name = 'random';
  act(_g: Game, _p: number, rng: Rng): Action {
    return [rng.random() * 2 - 1, rng.random() * 2 - 1, rng.random() * 2 - 1];
  }
}

export function shotScore(res: ShotResult, player: number): number {
  let s = 1.0 * res.pocketedOwn - 0.6 * res.pocketedOpp;
  if (res.foul) s -= 2.0;
  if (res.queenEvent === 'covered') s += 2.0;
  else if (res.queenEvent === 'pocketed_pending_cover') s += 0.5;
  else if (res.queenEvent === 'returned') s -= 0.5;
  if (res.earlyFinish) s -= 2.0;
  if (res.done) {
    if (res.winner === player) s += 10.0;
    else if (res.winner !== null) s -= 10.0;
  }
  return s;
}

export function aimedCandidate(game: Game, player: number, rng: Rng): Action | null {
  const sign = player === 0 ? 1 : -1;
  let targets = ownCoins(player).filter((i) => game.active[i] > 0.5);
  const queenP = targets.length <= 2 ? 0.85 : 0.3;
  if (game.active[QUEEN] > 0.5 && game.queenState === 'board' && rng.random() < queenP) targets = [QUEEN];
  if (!targets.length) return null;
  const t = targets[Math.floor(rng.random() * targets.length)];
  const tx = sign * game.x[t];
  const ty = sign * game.y[t];
  const [px, py] = POCKETS[Math.floor(rng.random() * 4)];
  let ux = px - tx;
  let uy = py - ty;
  const dtp = Math.sqrt(ux * ux + uy * uy);
  if (dtp < 1e-9) return null;
  ux /= dtp;
  uy /= dtp;
  const gx = tx - ux * (COIN_R + STRIKER_R);
  const gy = ty - uy * (COIN_R + STRIKER_R);
  const sx = (rng.random() * 2 - 1) * STRIKER_X_MAX;
  const sy = baselineY(0);
  const ax = gx - sx;
  const ay = gy - sy;
  if (ay <= 0) return null;
  const angle = (Math.atan2(ay, ax) * 180) / Math.PI;
  if (angle < ANGLE_MIN || angle > ANGLE_MAX) return null;
  const ds = Math.sqrt(ax * ax + ay * ay);
  const need = Math.sqrt(2.0 * FRICTION * (ds + 2.2 * dtp)) + 0.4;
  const power = Math.min(Math.max(need * (0.9 + rng.random() * 0.6), POWER_MIN), POWER_MAX);
  return shotToAction(sx, angle, power);
}

export class GreedyBot implements Agent {
  readonly name: string;
  constructor(public k = 32, public aimedFrac = 0.75) {
    this.name = `greedy_k${k}`;
  }
  act(game: Game, player: number, rng: Rng): Action {
    let best: Action | null = null;
    let bestS = -1e9;
    for (let i = 0; i < this.k; i++) {
      let cand: Action | null = null;
      if (rng.random() < this.aimedFrac) cand = aimedCandidate(game, player, rng);
      if (!cand) cand = [rng.random() * 2 - 1, rng.random() * 2 - 1, rng.random() * 2 - 1];
      const g = game.copy();
      const s = shotScore(playShot(g, cand, rng), player);
      if (s > bestS) {
        best = cand;
        bestS = s;
      }
    }
    return best!;
  }
}

export class PolicyAgent implements Agent {
  readonly name: string;
  constructor(private policy: Policy) {
    this.name = policy.id;
  }
  act(game: Game, player: number): Action {
    return this.policy.act(observation(game, player));
  }
}
