/** Request handlers with injectable env + fetch (unit tested with mocked providers). */
import { LRU, sha } from './cache.js';
import { FACTS } from './facts.js';
import { BodyError, clientIp, corsHeaders, json, readJson } from './http.js';
import { complete, hasInventedDigits, providers, trimWords, type Env } from './llm.js';
import { ASK_SYSTEM, ASK_WORDS, COMMENTARY_SYSTEM, COMMENTARY_WORDS, OFF_TOPIC } from './prompts.js';
import { checkIp, takeGlobal } from './ratelimit.js';
import { AskSchema, CommentarySchema, LIMITS } from './schemas.js';
import { askTemplate, commentaryTemplate } from './templates.js';

const commentaryCache = new LRU<{ text: string; source: string }>(200);
const askCache = new LRU<{ answer: string; source: string }>(200);
export function _clearCaches(): void {
  commentaryCache.clear();
  askCache.clear();
}

const cap = (env: Env) => Number(env.LLM_DAILY_CAP ?? 800) || 800;

export async function handleCommentary(req: Request, env: Env, fetcher: typeof fetch = fetch): Promise<Response> {
  const cors = corsHeaders(req, env);
  if (!cors.ok) return json({ error: 'origin not allowed' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors.headers });
  let body: unknown;
  try {
    body = await readJson(req, LIMITS.commentaryBytes);
  } catch (e) {
    const status = e instanceof BodyError ? e.status : 400;
    return json({ error: status === 413 ? 'body too large' : 'invalid request' }, status, cors.headers);
  }
  const parsed = CommentarySchema.safeParse(body);
  if (!parsed.success) return json({ error: 'invalid request' }, 400, cors.headers);
  const shot = parsed.data;
  const template = commentaryTemplate(shot);
  const source = JSON.stringify(shot);
  const key = await sha(source);
  const hit = commentaryCache.get(key);
  if (hit) return json({ ...hit, cached: true }, 200, cors.headers);
  if (!checkIp(clientIp(req)) || !takeGlobal(cap(env))) {
    return json({ text: template, source: 'template', cached: false, rate_limited: true }, 200, cors.headers);
  }
  const out = await complete({ system: COMMENTARY_SYSTEM, user: source, maxTokens: 120 }, env, fetcher);
  let result = { text: template, source: 'template' };
  if (out) {
    const text = trimWords(out.text, COMMENTARY_WORDS);
    result = hasInventedDigits(text, source) ? { text: template, source: 'template' } : { text, source: out.provider };
  }
  if (result.source !== 'template') commentaryCache.set(key, result);
  return json({ ...result, cached: false }, 200, cors.headers);
}

export async function handleAsk(req: Request, env: Env, fetcher: typeof fetch = fetch): Promise<Response> {
  const cors = corsHeaders(req, env);
  if (!cors.ok) return json({ error: 'origin not allowed' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors.headers });
  let body: unknown;
  try {
    body = await readJson(req, LIMITS.askBytes);
  } catch (e) {
    const status = e instanceof BodyError ? e.status : 400;
    return json({ error: status === 413 ? 'body too large' : 'invalid request' }, status, cors.headers);
  }
  const parsed = AskSchema.safeParse(body);
  if (!parsed.success) return json({ error: 'question must be 3 to 300 characters' }, 400, cors.headers);
  const q = parsed.data.question;
  const template = askTemplate(q);
  if (template === OFF_TOPIC) return json({ answer: OFF_TOPIC, source: 'template' }, 200, cors.headers);
  const key = await sha(q.toLowerCase());
  const hit = askCache.get(key);
  if (hit) return json(hit, 200, cors.headers);
  if (!checkIp(clientIp(req)) || !takeGlobal(cap(env))) return json({ answer: template, source: 'template', rate_limited: true }, 200, cors.headers);
  const out = await complete({ system: ASK_SYSTEM(FACTS), user: q, maxTokens: 300 }, env, fetcher);
  const result = out ? { answer: trimWords(out.text, ASK_WORDS), source: out.provider } : { answer: template, source: 'template' };
  if (out) askCache.set(key, result);
  return json(result, 200, cors.headers);
}

export function handleHealth(env: Env): Response {
  const p = providers(env).map((x) => x.name);
  return json({ ok: true, providers: { gemini: p.includes('gemini'), groq: p.includes('groq') } });
}
