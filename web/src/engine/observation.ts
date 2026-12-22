/** Mirror of sim/strikerzero/observation.py (121 floats, player-relative). */
import { COINS_PER_SIDE, HALF, QUEEN } from './constants';
import { Game, ownCoins } from './rules';

export const OBS_DIM = 19 * 6 + 2 + 4 + 1;

export function observation(g: Game, player: number): Float64Array {
  const sign = player === 0 ? 1.0 : -1.0;
  const out = new Float64Array(OBS_DIM);
  let k = 0;
  const own = ownCoins(player);
  const opp = ownCoins(1 - player);
  const groups: [readonly number[], number][] = [[own, 0], [opp, 1], [[QUEEN], 2]];
  for (const [group, kind] of groups) {
    for (const i of group) {
      const on = g.active[i] > 0.5;
      out[k++] = on ? (sign * g.x[i]) / HALF : 0.0;
      out[k++] = on ? (sign * g.y[i]) / HALF : 0.0;
      out[k++] = on ? 1.0 : 0.0;
      out[k++] = kind === 0 ? 1.0 : 0.0;
      out[k++] = kind === 1 ? 1.0 : 0.0;
      out[k++] = kind === 2 ? 1.0 : 0.0;
    }
  }
  let ownDown = 0;
  let oppDown = 0;
  for (const i of own) if (g.active[i] < 0.5) ownDown++;
  for (const i of opp) if (g.active[i] < 0.5) oppDown++;
  out[k++] = ownDown / COINS_PER_SIDE;
  out[k++] = oppDown / COINS_PER_SIDE;
  const q = [0.0, 0.0, 0.0, 0.0];
  if (g.queenState === 'board') q[0] = 1.0;
  else if (g.queenState === 'pending' && g.queenOwner === player) q[1] = 1.0;
  else if (g.queenState === 'covered') q[g.queenOwner === player ? 2 : 3] = 1.0;
  for (const v of q) out[k++] = v;
  out[k++] = Math.max(0, g.maxShots - g.shots) / g.maxShots;
  return out;
}
