import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { simulate } from '../src/engine/physics';
import { standardLayout } from '../src/engine/board';
import { Game, type GameDict } from '../src/engine/rules';
import { actionToShot } from '../src/engine/actions';
import { loadFixture } from './fixtures';

const phys = loadFixture('physics_cases.json');

describe('constants', () => {
  it('web copy of constants.json is identical to the Python one', () => {
    const a = readFileSync(resolve(__dirname, '../../sim/strikerzero/constants.json'), 'utf8');
    const b = readFileSync(resolve(__dirname, '../src/engine/constants.json'), 'utf8');
    expect(b).toBe(a);
  });
});

describe('physics parity with Python', () => {
  it('standard layout matches exactly', () => {
    const l = standardLayout();
    expect(l.x).toEqual(phys.layout.x);
    expect(l.y).toEqual(phys.layout.y);
  });

  it(`final positions within 1e-6 m and identical pocket sets (${phys.cases.length} cases)`, () => {
    expect(phys.cases.length).toBeGreaterThanOrEqual(50);
    let worst = 0;
    for (const c of phys.cases) {
      const r = simulate(c);
      expect(r.pocketed).toEqual(c.out.pocketed);
      expect(r.active).toEqual(c.out.active);
      for (let i = 0; i < 20; i++) {
        worst = Math.max(worst, Math.abs(r.x[i] - c.out.x[i]), Math.abs(r.y[i] - c.out.y[i]));
      }
    }
    expect(worst).toBeLessThan(1e-6);
  });
});

describe('full shot parity (placement + trig + physics + rules)', () => {
  const rules = loadFixture('rules_cases.json');
  it('matches Python on every shot case', () => {
    for (const c of rules.shot_cases) {
      const g = Game.fromDict(c.start as GameDict);
      const [x, a, p] = actionToShot(c.action);
      expect(Math.abs(x - c.shot[0])).toBeLessThan(1e-12);
      expect(Math.abs(a - c.shot[1])).toBeLessThan(1e-9);
      expect(Math.abs(p - c.shot[2])).toBeLessThan(1e-12);
      const r = g.shoot(c.shot[0], c.shot[1], c.shot[2]);
      expect(Math.abs(r.vx - c.vx)).toBeLessThan(1e-9);
      expect(Math.abs(r.vy - c.vy)).toBeLessThan(1e-9);
      expect(r.x).toBeCloseTo(c.striker_x, 12);
      expect(r.pocketed).toEqual(c.pocketed);
      const after = c.after as GameDict;
      expect(g.current).toBe(after.current);
      expect(g.queenState).toBe(after.queen_state);
      for (let i = 0; i < 20; i++) {
        expect(Math.abs(g.x[i] - after.x[i])).toBeLessThan(1e-6);
        expect(Math.abs(g.y[i] - after.y[i])).toBeLessThan(1e-6);
      }
    }
  });
});

describe('replay parity', () => {
  it('a Python-recorded replay re-simulates identically in TS', () => {
    const rep = loadFixture('replay_case.json');
    const g = Game.fromDict(rep.initial);
    for (const s of rep.shots) {
      expect(g.current).toBe(s.player);
      const r = g.applyVelocityShot(s.striker_x, s.vx, s.vy);
      expect(r.pocketed).toEqual(s.pocketed);
      expect([g.leftCount(0), g.leftCount(1)]).toEqual(s.left);
    }
    expect(g.winner).toBe(rep.final.winner);
    expect([g.leftCount(0), g.leftCount(1)]).toEqual(rep.final.left);
  });
});
