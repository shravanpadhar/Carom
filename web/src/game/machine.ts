/**
 * Play-page state machine (pure, unit tested):
 *   setup -> aiming -> simulating -> resolving -> (aiming | thinking | over)
 *   thinking -> simulating
 */
import type { ShotResult } from '../engine/rules';

export type Phase = 'setup' | 'aiming' | 'thinking' | 'simulating' | 'resolving' | 'over';
export type Event =
  | { type: 'START'; humanFirst: boolean }
  | { type: 'SHOOT' }
  | { type: 'AI_READY' }
  | { type: 'ANIMATION_DONE' }
  | { type: 'RESOLVED'; done: boolean; nextIsHuman: boolean }
  | { type: 'RESET' };

export function transition(phase: Phase, e: Event): Phase {
  switch (e.type) {
    case 'RESET':
      return 'setup';
    case 'START':
      return phase === 'setup' ? (e.humanFirst ? 'aiming' : 'thinking') : phase;
    case 'SHOOT':
      return phase === 'aiming' ? 'simulating' : phase;
    case 'AI_READY':
      return phase === 'thinking' ? 'simulating' : phase;
    case 'ANIMATION_DONE':
      return phase === 'simulating' ? 'resolving' : phase;
    case 'RESOLVED':
      if (phase !== 'resolving') return phase;
      if (e.done) return 'over';
      return e.nextIsHuman ? 'aiming' : 'thinking';
  }
}

export type Shooter = 'human' | 'ai';

export interface LogEntry {
  n: number;
  shooter: Shooter;
  result: ShotResult;
  ownLeftBefore: number;
  oppLeftBefore: number;
  ownLeftAfter: number;
  oppLeftAfter: number;
  queenOnBoardBefore: boolean;
  queenOnBoardAfter: boolean;
  angle: number;
  power: number;
  x: number;
}

/** One plain-English line describing a shot (also used by aria-live and as the no-LLM fallback). */
export function describeShot(e: LogEntry): string {
  const who = e.shooter === 'ai' ? 'AI' : 'You';
  const r = e.result;
  const parts: string[] = [];
  if (r.foul) parts.push(`${who} pocketed the striker: foul`);
  else if (r.pocketedOwn || r.pocketedOpp || r.queenPocketed) {
    const bits: string[] = [];
    const ownColour = e.shooter === 'human' ? 'white' : 'black';
    const oppColour = e.shooter === 'human' ? 'black' : 'white';
    if (r.pocketedOwn) bits.push(`${r.pocketedOwn} ${ownColour} coin${r.pocketedOwn > 1 ? 's' : ''}`);
    if (r.pocketedOpp) bits.push(`${r.pocketedOpp} ${oppColour} coin${r.pocketedOpp > 1 ? 's' : ''}`);
    if (r.queenPocketed) bits.push('the queen');
    parts.push(`${who} pocketed ${bits.join(' and ')}`);
  } else parts.push(`${who} pocketed nothing`);
  if (r.queenEvent === 'covered') parts.push('queen covered');
  else if (r.queenEvent === 'pocketed_pending_cover') parts.push('the next shot must cover the queen');
  else if (r.queenEvent === 'returned') parts.push('queen back to the centre');
  if (r.earlyFinish) parts.push('last coin returned because the queen is not covered yet');
  if (r.done) parts.push(r.draw ? 'board drawn' : r.winner === 0 ? 'you win the board' : 'the AI wins the board');
  else parts.push(r.turnContinues ? `${who === 'You' ? 'you shoot' : 'AI shoots'} again` : `${e.shooter === 'ai' ? 'your' : 'the AI’s'} turn`);
  const s = parts.join('; ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}
