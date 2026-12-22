/** Client for the Vercel Functions. The browser never talks to an LLM provider directly. */
import { POWER_MAX, POWER_MIN, STRIKER_X_MAX } from '../engine/constants';
import type { LogEntry } from '../game/machine';
import { store } from './hooks';

export type Level = 'rookie' | 'club' | 'champion' | 'greedy';
export type Source = 'gemini' | 'groq' | 'template';

export interface CommentaryRequest {
  shooter: 'ai' | 'human';
  level: Level;
  shot: { x: number; angle_deg: number; power: number };
  result: {
    pocketed_own: number;
    pocketed_opponent: number;
    queen: 'none' | 'pocketed_pending_cover' | 'covered' | 'returned';
    striker_pocketed: boolean;
    foul: boolean;
    turn_continues: boolean;
  };
  board_before: { own_left: number; opp_left: number; queen_on_board: boolean };
  board_after: { own_left: number; opp_left: number; queen_on_board: boolean };
}

export interface CommentaryResponse {
  text: string;
  source: Source;
  cached?: boolean;
  rate_limited?: boolean;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function toCommentaryRequest(e: LogEntry, level: Level): CommentaryRequest {
  const r = e.result;
  return {
    shooter: e.shooter,
    level,
    shot: {
      x: r2(Math.max(-1, Math.min(1, e.x / STRIKER_X_MAX))),
      angle_deg: Math.round(Math.max(0, Math.min(180, e.angle)) * 10) / 10,
      power: r2(Math.max(0, Math.min(1, (e.power - POWER_MIN) / (POWER_MAX - POWER_MIN)))),
    },
    result: {
      pocketed_own: r.pocketedOwn,
      pocketed_opponent: r.pocketedOpp,
      queen: r.queenEvent,
      striker_pocketed: r.strikerPocketed,
      foul: r.foul,
      turn_continues: r.turnContinues,
    },
    board_before: { own_left: e.ownLeftBefore, opp_left: e.oppLeftBefore, queen_on_board: e.queenOnBoardBefore },
    board_after: { own_left: e.ownLeftAfter, opp_left: e.oppLeftAfter, queen_on_board: e.queenOnBoardAfter },
  };
}

export async function hashJson(v: unknown): Promise<string> {
  const s = JSON.stringify(v);
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return (h >>> 0).toString(16);
}

const memory = new Map<string, CommentaryResponse>();
const LS_KEY = 'sz.commentary.v1';
let lastCall = 0;
export const COOLDOWN_MS = 5000;

export class CooldownError extends Error {
  constructor(public waitMs: number) {
    super('cooldown');
  }
}

export async function explainShot(req: CommentaryRequest, fetcher: typeof fetch = fetch): Promise<CommentaryResponse> {
  const key = await hashJson(req);
  const hit = memory.get(key) ?? store.get<Record<string, CommentaryResponse>>(LS_KEY, {})[key];
  if (hit) return { ...hit, cached: true };
  const now = Date.now();
  if (now - lastCall < COOLDOWN_MS) throw new CooldownError(COOLDOWN_MS - (now - lastCall));
  lastCall = now;
  const res = await fetcher('/api/commentary', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as CommentaryResponse;
  memory.set(key, data);
  if (data.source !== 'template') {
    const all = store.get<Record<string, CommentaryResponse>>(LS_KEY, {});
    const keys = Object.keys(all);
    if (keys.length > 100) delete all[keys[0]];
    all[key] = data;
    store.set(LS_KEY, all);
  }
  return data;
}

export async function askProject(question: string, fetcher: typeof fetch = fetch): Promise<{ answer: string; source: Source }> {
  const res = await fetcher('/api/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function _resetApiStateForTests(): void {
  memory.clear();
  lastCall = 0;
}
