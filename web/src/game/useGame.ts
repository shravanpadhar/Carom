/** React hook driving a human-vs-AI board. Human = White (player 0, bottom); AI = Black (player 1). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyNoise, actionToShot, makeRng, type Rng } from '../engine/actions';
import { baselineY, placeStriker } from '../engine/board';
import { QUEEN } from '../engine/constants';
import { Game, type ShotResult } from '../engine/rules';
import type { Agent } from '../ai/bots';
import { DEFAULT_AIM, clampAim, type Aim } from './input';
import { transition, type Event, type LogEntry, type Phase } from './machine';

export const HUMAN = 0;
export const AI = 1;
export const MIN_THINK_MS = 400;

export interface GameApi {
  game: Game;
  phase: Phase;
  aim: Aim;
  setAim: (a: Aim) => void;
  log: LogEntry[];
  frames: Float64Array[] | null;
  /** striker x after the deterministic nudge (shown while aiming) */
  placedX: number;
  start: (first: 'human' | 'ai' | 'random') => void;
  shoot: (override?: Aim) => void;
  animationDone: () => void;
  reset: () => void;
  version: number;
}

export function useGame(agent: Agent | null, rngSeed?: number): GameApi {
  const gameRef = useRef(new Game(0));
  const rngRef = useRef<Rng>(makeRng(rngSeed));
  const [phase, setPhase] = useState<Phase>('setup');
  const [aim, setAimState] = useState<Aim>(DEFAULT_AIM);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [frames, setFrames] = useState<Float64Array[] | null>(null);
  const [version, setVersion] = useState(0);
  const pending = useRef<LogEntry | null>(null);
  const agentRef = useRef(agent);
  agentRef.current = agent;

  const send = useCallback((e: Event) => setPhase((p) => transition(p, e)), []);
  const setAim = useCallback((a: Aim) => setAimState(clampAim(a)), []);

  const execute = useCallback((shooter: 'human' | 'ai', x: number, angle: number, power: number) => {
    const g = gameRef.current;
    const p = g.current;
    const ownLeftBefore = g.leftCount(p);
    const oppLeftBefore = g.leftCount(1 - p);
    const queenBefore = g.active[QUEEN] > 0.5;
    const res: ShotResult = g.shoot(x, angle, power, true);
    pending.current = {
      n: 0, shooter, result: res, ownLeftBefore, oppLeftBefore, ownLeftAfter: g.leftCount(p), oppLeftAfter: g.leftCount(1 - p),
      queenOnBoardBefore: queenBefore, queenOnBoardAfter: g.active[QUEEN] > 0.5, angle, power, x: res.x,
    };
    setFrames(res.frames);
  }, []);

  const start = useCallback((first: 'human' | 'ai' | 'random') => {
    const humanFirst = first === 'human' || (first === 'random' && rngRef.current.random() < 0.5);
    gameRef.current = new Game(humanFirst ? HUMAN : AI);
    setLog([]);
    setFrames(null);
    pending.current = null;
    setAimState(DEFAULT_AIM);
    setVersion((v) => v + 1);
    setPhase('setup');
    setTimeout(() => send({ type: 'START', humanFirst }), 0);
  }, [send]);

  const shoot = useCallback((override?: Aim) => {
    if (phase !== 'aiming') return;
    const a = clampAim(override ?? aim);
    setAimState(a);
    execute('human', a.x, a.angle, a.power); // humans get no execution noise: their hand is the noise
    send({ type: 'SHOOT' });
  }, [phase, aim, execute, send]);

  const animationDone = useCallback(() => send({ type: 'ANIMATION_DONE' }), [send]);

  // resolving: commit the log entry and decide what comes next
  useEffect(() => {
    if (phase !== 'resolving') return;
    const e = pending.current;
    pending.current = null;
    if (e) setLog((l) => [...l, { ...e, n: l.length + 1 }]);
    setFrames(null);
    setVersion((v) => v + 1);
    const g = gameRef.current;
    send({ type: 'RESOLVED', done: g.done, nextIsHuman: g.current === HUMAN });
  }, [phase, send]);

  // thinking: AI picks a shot (at least MIN_THINK_MS so it feels deliberate)
  useEffect(() => {
    if (phase !== 'thinking') return;
    const a = agentRef.current;
    if (!a) return;
    const t0 = performance.now();
    const id = window.setTimeout(() => {
      const g = gameRef.current;
      const action = a.act(g, AI, rngRef.current);
      const [x, ang, pw] = actionToShot(action);
      const [na, np] = applyNoise(ang, pw, rngRef.current);
      const wait = Math.max(0, MIN_THINK_MS - (performance.now() - t0));
      window.setTimeout(() => {
        execute('ai', x, na, np);
        send({ type: 'AI_READY' });
      }, wait);
    }, 30);
    return () => window.clearTimeout(id);
  }, [phase, execute, send, agent]);

  const reset = useCallback(() => setAimState(DEFAULT_AIM), []);

  const g = gameRef.current;
  const placedX = phase === 'aiming' ? placeStriker(HUMAN, aim.x, g.x, g.y, g.active) : aim.x;

  return { game: g, phase, aim, setAim, log, frames, placedX, start, shoot, animationDone, reset, version };
}

export const strikerY = baselineY(HUMAN);
