import { describe, expect, it } from 'vitest';
import { transition, describeShot, type LogEntry } from '../src/game/machine';
import { clampAim, firstContact, keyToAim, slingshot, DEFAULT_AIM } from '../src/game/input';
import { ANGLE_MAX, ANGLE_MIN, BASELINE_Y, POWER_MAX, STRIKER_X_MAX } from '../src/engine/constants';
import { Game, fakeShot } from '../src/engine/rules';

describe('play state machine', () => {
  it('follows setup -> aiming -> simulating -> resolving -> thinking -> simulating -> resolving -> over', () => {
    let p = transition('setup', { type: 'START', humanFirst: true });
    expect(p).toBe('aiming');
    p = transition(p, { type: 'SHOOT' });
    expect(p).toBe('simulating');
    p = transition(p, { type: 'ANIMATION_DONE' });
    expect(p).toBe('resolving');
    p = transition(p, { type: 'RESOLVED', done: false, nextIsHuman: false });
    expect(p).toBe('thinking');
    p = transition(p, { type: 'AI_READY' });
    p = transition(p, { type: 'ANIMATION_DONE' });
    p = transition(p, { type: 'RESOLVED', done: true, nextIsHuman: true });
    expect(p).toBe('over');
  });
  it('ignores events that do not apply', () => {
    expect(transition('thinking', { type: 'SHOOT' })).toBe('thinking');
    expect(transition('aiming', { type: 'AI_READY' })).toBe('aiming');
    expect(transition('over', { type: 'SHOOT' })).toBe('over');
    expect(transition('over', { type: 'RESET' })).toBe('setup');
    expect(transition('setup', { type: 'START', humanFirst: false })).toBe('thinking');
  });
});

describe('aiming input', () => {
  it('keyboard moves, rotates, powers and shoots', () => {
    const a = DEFAULT_AIM;
    expect((keyToAim('ArrowRight', a, false) as typeof a).x).toBeGreaterThan(a.x);
    expect((keyToAim('a', a, false) as typeof a).angle).toBeGreaterThan(a.angle);
    expect((keyToAim('W', a, false) as typeof a).power).toBeGreaterThan(a.power);
    expect(keyToAim(' ', a, false)).toBe('shoot');
    expect(keyToAim('Enter', a, false)).toBe('shoot');
    expect(keyToAim('r', a, false)).toBe('reset');
    expect(keyToAim('?', a, false)).toBe('help');
    expect(keyToAim('z', a, false)).toBeNull();
  });
  it('clamps to legal ranges', () => {
    const c = clampAim({ x: 9, angle: 400, power: 99 });
    expect(c).toEqual({ x: STRIKER_X_MAX, angle: ANGLE_MAX, power: POWER_MAX });
    expect(clampAim({ x: 0, angle: -5, power: 1 }).angle).toBe(ANGLE_MIN);
  });
  it('slingshot aims opposite to the pull, longer pull = more power', () => {
    const straight = slingshot(0, 0, BASELINE_Y - 0.05, DEFAULT_AIM)!;
    expect(straight.angle).toBeCloseTo(90, 6);
    const harder = slingshot(0, 0, BASELINE_Y - 0.15, DEFAULT_AIM)!;
    expect(harder.power).toBeGreaterThan(straight.power);
    const left = slingshot(0, 0.05, BASELINE_Y - 0.05, DEFAULT_AIM)!;
    expect(left.angle).toBeGreaterThan(90); // pulled right -> shoots left
  });
  it('aim assist finds the first coin in the way', () => {
    const g = new Game(0);
    const hit = firstContact(0, BASELINE_Y, 90, g.x, g.y, g.active);
    expect(hit.y).toBeLessThan(0);
    expect(hit.y).toBeGreaterThan(BASELINE_Y);
  });
});

describe('shot descriptions', () => {
  it('describes fouls and continuations in plain English', () => {
    const g = new Game(0);
    const r = fakeShot(g, [1]);
    const e: LogEntry = { n: 1, shooter: 'human', result: r, ownLeftBefore: 9, oppLeftBefore: 9, ownLeftAfter: 8, oppLeftAfter: 9, queenOnBoardBefore: true, queenOnBoardAfter: true, angle: 90, power: 3, x: 0 };
    expect(describeShot(e)).toBe('You pocketed 1 white coin; you shoot again.');
    const f = fakeShot(g, [0]);
    expect(describeShot({ ...e, result: f })).toMatch(/foul/);
  });
});
