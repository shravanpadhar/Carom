/** No-LLM fallbacks. The app must work when both providers fail. */
import type { Commentary } from './schemas.js';
import { FAQ } from './facts.js';
import { OFF_TOPIC } from './prompts.js';

const n = (k: number, word: string) => `${k === 1 ? 'one' : k === 2 ? 'two' : k === 3 ? 'three' : String(k)} ${word}${k === 1 ? '' : 's'}`;

export function commentaryTemplate(c: Commentary): string {
  const who = c.shooter === 'ai' ? 'the AI' : 'you';
  const Who = c.shooter === 'ai' ? 'The AI' : 'You';
  const r = c.result;
  if (r.foul) {
    const back = c.board_after.own_left > c.board_before.own_left ? ' and a pocketed coin returns to the centre' : '';
    return `Foul: the striker went into a pocket, so the turn passes${back}.`;
  }
  if (r.queen === 'covered') return `Strong shot: ${who} covered the queen by pocketing ${n(Math.max(1, r.pocketed_own), 'own coin')} and ${c.shooter === 'ai' ? 'keeps' : 'keep'} the turn.`;
  if (r.queen === 'pocketed_pending_cover') return `${Who} pocketed the queen. The next shot must pocket one of ${c.shooter === 'ai' ? 'its' : 'your'} own coins to cover it.`;
  if (r.queen === 'returned') return `The queen was not covered, so it goes back to the centre${r.turn_continues ? '' : ' and the turn passes'}.`;
  if (r.pocketed_own > 0 && r.pocketed_opponent > 0) return `Mixed result: ${who} pocketed ${n(r.pocketed_own, 'own coin')} but also helped the opponent with ${n(r.pocketed_opponent, 'coin')}.`;
  if (r.pocketed_own > 0) return `Clean shot: ${who} pocketed ${n(r.pocketed_own, 'own coin')} and ${c.shooter === 'ai' ? 'keeps' : 'keep'} the turn.`;
  if (r.pocketed_opponent > 0) return `Costly shot: only the opponent's coins went in, and they count for the opponent. The turn passes.`;
  return `Nothing went in this time, so the turn passes.`;
}

const TOPIC = /carrom|striker|strikerzero|coin|queen|board|pocket|ai\b|agent|reward|train|learn|model|ppo|self-?play|curriculum|result|win|elo|bot|greedy|physics|seed|ablation|evaluat|kaggle|vercel|neural|network|policy|shot|foul|project|lab|rookie|club|champion|data|how good|how does|confidence/i;

export function askTemplate(question: string): string {
  if (!TOPIC.test(question)) return OFF_TOPIC;
  const q = question.toLowerCase();
  let best: { score: number; a: string } = { score: 0, a: '' };
  for (const f of FAQ) {
    const score = f.keys.reduce((s, k) => s + (q.includes(k) ? 1 : 0), 0);
    if (score > best.score) best = { score, a: f.a };
  }
  return best.score > 0 ? best.a : "I don't have that detail in my quick answers. The Lab page and the GitHub repo cover the project in full.";
}
