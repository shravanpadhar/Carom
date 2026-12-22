/** Mirror of sim/strikerzero/rules.py (v1 Club Rules, docs/rules.md R1..R14). */
import { baselineY, placeStriker, returnToCentre, standardLayout } from './board';
import { shotVelocity } from './actions';
import { BLACK, COINS_PER_SIDE, MAX_SHOTS, N_BODIES, QUEEN, STRIKER, WHITE } from './constants';
import { simulate } from './physics';

export type QueenState = 'board' | 'pending' | 'covered';
export type QueenEvent = 'none' | 'pocketed_pending_cover' | 'covered' | 'returned';

export const ownCoins = (p: number): readonly number[] => (p === 0 ? WHITE : BLACK);

export interface GameDict {
  x: number[];
  y: number[];
  active: number[];
  current: number;
  queen_state: QueenState;
  queen_owner: number;
  shots: number;
  max_shots: number;
  done: boolean;
  winner: number | null;
  practice?: boolean;
}

export interface ShotResult {
  shooter: number;
  x: number; // own-frame striker x used (after nudge)
  angle: number;
  power: number;
  vx: number;
  vy: number;
  strikerXWorld: number;
  pocketed: number[];
  pocketedOwn: number;
  pocketedOpp: number;
  queenPocketed: boolean;
  strikerPocketed: boolean;
  foul: boolean;
  queenEvent: QueenEvent;
  returned: number[];
  earlyFinish: boolean;
  turnContinues: boolean;
  winner: number | null;
  done: boolean;
  draw: boolean;
  frames: Float64Array[];
}

function emptyResult(shooter: number): ShotResult {
  return {
    shooter, x: 0, angle: 0, power: 0, vx: 0, vy: 0, strikerXWorld: 0, pocketed: [], pocketedOwn: 0, pocketedOpp: 0,
    queenPocketed: false, strikerPocketed: false, foul: false, queenEvent: 'none', returned: [], earlyFinish: false,
    turnContinues: false, winner: null, done: false, draw: false, frames: [],
  };
}

export class Game {
  x: number[];
  y: number[];
  active: number[];
  current: number;
  queenState: QueenState = 'board';
  queenOwner = -1;
  shots = 0;
  maxShots = MAX_SHOTS;
  done = false;
  winner: number | null = null;
  practice = false;

  constructor(first = 0) {
    const l = standardLayout();
    this.x = l.x;
    this.y = l.y;
    this.active = l.active;
    this.current = first;
  }

  copy(): Game {
    return Game.fromDict(this.toDict());
  }

  pocketedCount(p: number): number {
    let n = 0;
    for (const i of ownCoins(p)) if (this.active[i] < 0.5) n++;
    return n;
  }

  leftCount(p: number): number {
    return COINS_PER_SIDE - this.pocketedCount(p);
  }

  toDict(): GameDict {
    return {
      x: [...this.x], y: [...this.y], active: [...this.active], current: this.current, queen_state: this.queenState,
      queen_owner: this.queenOwner, shots: this.shots, max_shots: this.maxShots, done: this.done, winner: this.winner,
      practice: this.practice,
    };
  }

  static fromDict(d: GameDict): Game {
    const g = new Game(d.current);
    g.x = [...d.x];
    g.y = [...d.y];
    g.active = [...d.active];
    g.queenState = d.queen_state;
    g.queenOwner = d.queen_owner;
    g.shots = d.shots;
    g.maxShots = d.max_shots ?? MAX_SHOTS;
    g.done = d.done;
    g.winner = d.winner;
    g.practice = d.practice ?? false;
    return g;
  }

  /** Execute a shot for the current player (angle/power already include noise). */
  shoot(ownX: number, angle: number, power: number, recordFrames = false): ShotResult {
    if (this.done) throw new Error('board is over');
    const p = this.current;
    const sx = placeStriker(p, ownX, this.x, this.y, this.active);
    const sign = p === 0 ? 1.0 : -1.0;
    const [vx, vy] = shotVelocity(p, angle, power);
    const res = this.runShot(sign * sx, vx, vy, recordFrames);
    res.x = sx;
    res.angle = angle;
    res.power = power;
    return res;
  }

  /** Replay helper: execute a recorded shot from exact world velocity. */
  applyVelocityShot(strikerXWorld: number, vx: number, vy: number, recordFrames = false): ShotResult {
    const res = this.runShot(strikerXWorld, vx, vy, recordFrames);
    res.x = (this.lastShooter === 0 ? 1 : -1) * strikerXWorld;
    return res;
  }

  private lastShooter = 0;

  private runShot(strikerXWorld: number, vx: number, vy: number, recordFrames: boolean): ShotResult {
    const p = this.current;
    this.lastShooter = p;
    const x = [...this.x];
    const y = [...this.y];
    const act = [...this.active];
    x[0] = strikerXWorld;
    y[0] = baselineY(p);
    act[0] = 1.0;
    const vxs = new Array<number>(N_BODIES).fill(0);
    const vys = new Array<number>(N_BODIES).fill(0);
    vxs[0] = vx;
    vys[0] = vy;
    const sim = simulate({ x, y, vx: vxs, vy: vys, active: act }, recordFrames);
    this.x = sim.x;
    this.y = sim.y;
    this.active = sim.active;
    const res = emptyResult(p);
    res.vx = vx;
    res.vy = vy;
    res.strikerXWorld = strikerXWorld;
    res.pocketed = [...sim.pocketed];
    res.frames = sim.frames;
    this.resolve(res);
    return res;
  }

  /** Apply the rules to a shot whose physics outcome is res.pocketed (bodies already inactive). */
  resolve(res: ShotResult): void {
    const p = res.shooter;
    const o = 1 - p;
    const own = new Set(ownCoins(p));
    const opp = new Set(ownCoins(o));
    const pk = res.pocketed;
    res.strikerPocketed = pk.includes(STRIKER);
    res.pocketedOwn = pk.filter((i) => own.has(i)).length;
    res.pocketedOpp = pk.filter((i) => opp.has(i)).length;
    res.queenPocketed = pk.includes(QUEEN);
    res.foul = res.strikerPocketed; // R7
    this.active[0] = 0.0;
    this.x[0] = 0.0;
    this.y[0] = 0.0;
    const wasPending = this.queenState === 'pending' && this.queenOwner === p;

    if (res.foul) {
      for (const i of pk) {
        if (own.has(i) || i === QUEEN) {
          returnToCentre(i, this.x, this.y, this.active);
          res.returned.push(i);
        }
      }
      if (res.queenPocketed || wasPending) {
        if (wasPending) {
          returnToCentre(QUEEN, this.x, this.y, this.active);
          if (!res.returned.includes(QUEEN)) res.returned.push(QUEEN);
        }
        this.queenState = 'board';
        this.queenOwner = -1;
        res.queenEvent = 'returned';
      }
      const down = ownCoins(p).filter((i) => this.active[i] < 0.5); // R8
      if (down.length) {
        returnToCentre(down[0], this.x, this.y, this.active);
        res.returned.push(down[0]);
      }
      res.turnContinues = false;
    } else {
      if (wasPending) {
        if (res.pocketedOwn > 0) {
          this.queenState = 'covered';
          this.queenOwner = p;
          res.queenEvent = 'covered';
        } else {
          returnToCentre(QUEEN, this.x, this.y, this.active);
          res.returned.push(QUEEN);
          this.queenState = 'board';
          this.queenOwner = -1;
          res.queenEvent = 'returned';
        }
      }
      if (res.queenPocketed) {
        if (res.pocketedOwn > 0) {
          this.queenState = 'covered';
          this.queenOwner = p;
          res.queenEvent = 'covered';
        } else {
          this.queenState = 'pending';
          this.queenOwner = p;
          res.queenEvent = 'pocketed_pending_cover';
        }
      }
      res.turnContinues = res.pocketedOwn > 0 || res.queenEvent === 'pocketed_pending_cover';
    }

    if (this.queenState !== 'covered') {
      // R11
      for (const side of this.practice ? [p] : [p, o]) {
        if (this.pocketedCount(side) === COINS_PER_SIDE) {
          const sideSet = new Set(ownCoins(side));
          const mine = pk.filter((i) => sideSet.has(i));
          const back = mine.length ? mine[mine.length - 1] : ownCoins(side)[0];
          returnToCentre(back, this.x, this.y, this.active);
          res.returned.push(back);
          if (side === p) {
            res.earlyFinish = true;
            res.turnContinues = false;
            if (this.queenState === 'pending') {
              returnToCentre(QUEEN, this.x, this.y, this.active);
              res.returned.push(QUEEN);
              this.queenState = 'board';
              this.queenOwner = -1;
              res.queenEvent = 'returned';
            }
          }
        }
      }
    }

    if (this.queenState === 'covered') {
      // R12
      if (this.pocketedCount(p) === COINS_PER_SIDE) this.winner = p;
      else if (!this.practice && this.pocketedCount(o) === COINS_PER_SIDE) this.winner = o;
    }
    this.shots += 1;
    if (this.winner !== null) this.done = true;
    else if (this.shots >= this.maxShots) {
      this.done = true; // R13
      res.draw = true;
    }
    res.winner = this.winner;
    res.done = this.done;
    if (!this.done && !res.turnContinues) this.current = o;
  }
}

/** Resolve a shot from a scripted pocket list (tests / fixtures). */
export function fakeShot(g: Game, pocketed: number[]): ShotResult {
  for (const i of pocketed) g.active[i] = 0.0;
  const res = emptyResult(g.current);
  res.pocketed = [...pocketed];
  g.resolve(res);
  return res;
}
