import { describe, expect, it } from 'vitest';
import { BLACK, MAX_SHOTS, QUEEN, WHITE } from '../src/engine/constants';
import { fakeShot, Game, type GameDict } from '../src/engine/rules';
import { makeRng } from '../src/engine/actions';
import { GreedyBot, RandomBot, playShot } from '../src/ai/bots';
import { loadFixture } from './fixtures';

const down = (g: Game, ids: readonly number[]) => ids.forEach((i) => (g.active[i] = 0));

describe('rules parity with Python (scripted outcomes)', () => {
  const data = loadFixture('rules_cases.json');
  it(`matches every resolved state (${data.cases.length} cases)`, () => {
    for (const c of data.cases) {
      const g = Game.fromDict(c.start as GameDict);
      for (const s of c.shots) {
        const r = fakeShot(g, s.pocketed);
        expect(g.toDict()).toEqual(s.after);
        expect(r.foul).toBe(s.result.foul);
        expect(r.queenEvent).toBe(s.result.queen_event);
        expect(r.returned).toEqual(s.result.returned);
        expect(r.turnContinues).toBe(s.result.turn_continues);
        expect(r.earlyFinish).toBe(s.result.early_finish);
      }
    }
  });
});

describe('rules (docs/rules.md)', () => {
  it('R5 own coin continues', () => {
    const g = new Game(0);
    expect(fakeShot(g, [WHITE[0]]).turnContinues).toBe(true);
    expect(g.current).toBe(0);
  });
  it('R6 only opponent coins ends turn', () => {
    const g = new Game(0);
    fakeShot(g, [BLACK[0]]);
    expect(g.current).toBe(1);
    expect(g.pocketedCount(1)).toBe(1);
  });
  it('R7/R8 foul returns own coins and one penalty coin', () => {
    const g = new Game(0);
    down(g, [WHITE[0]]);
    const r = fakeShot(g, [WHITE[1], 0]);
    expect(r.foul).toBe(true);
    expect(g.pocketedCount(0)).toBe(0);
    expect(g.current).toBe(1);
  });
  it('R9 queen + own coin same shot is covered', () => {
    const g = new Game(0);
    fakeShot(g, [QUEEN, WHITE[0]]);
    expect(g.queenState).toBe('covered');
  });
  it('R10 failed cover returns the queen', () => {
    const g = new Game(0);
    fakeShot(g, [QUEEN]);
    fakeShot(g, []);
    expect(g.queenState).toBe('board');
    expect(g.active[QUEEN]).toBe(1);
  });
  it('R11 last coin before queen returns', () => {
    const g = new Game(0);
    down(g, WHITE.slice(0, 8));
    const r = fakeShot(g, [WHITE[8]]);
    expect(r.earlyFinish).toBe(true);
    expect(g.done).toBe(false);
  });
  it('R12 win with queen covered', () => {
    const g = new Game(0);
    down(g, WHITE.slice(0, 8));
    fakeShot(g, [QUEEN, WHITE[8]]);
    expect(g.winner).toBe(0);
  });
  it('R13 shot cap draw', () => {
    const g = new Game(0);
    g.shots = MAX_SHOTS - 1;
    const r = fakeShot(g, []);
    expect(r.draw && g.done && g.winner === null).toBe(true);
  });
});

describe('bots', () => {
  it('a full board between bots always terminates', () => {
    const rng = makeRng(3);
    const g = new Game(0);
    const bots = [new GreedyBot(4), new RandomBot()];
    while (!g.done) playShot(g, bots[g.current].act(g, g.current, rng), rng);
    expect(g.shots).toBeLessThanOrEqual(MAX_SHOTS);
  });
});
