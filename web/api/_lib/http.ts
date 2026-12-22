import type { Env } from './llm.js';

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

/** CORS allowlist from ALLOWED_ORIGINS; same-host requests are always allowed. */
export function corsHeaders(req: Request, env: Env): { ok: boolean; headers: Record<string, string> } {
  const origin = req.headers.get('origin');
  if (!origin) return { ok: true, headers: {} };
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  let sameHost = false;
  try {
    sameHost = new URL(origin).host === (req.headers.get('host') ?? new URL(req.url).host);
  } catch {
    sameHost = false;
  }
  if (!sameHost && !allowed.includes(origin)) return { ok: false, headers: {} };
  return {
    ok: true,
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST, GET, OPTIONS',
      'access-control-allow-headers': 'content-type',
      vary: 'Origin',
    },
  };
}

export function clientIp(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}

export class BodyError extends Error {
  constructor(public status: 400 | 413, msg: string) {
    super(msg);
  }
}

export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > maxBytes) throw new BodyError(413, 'body too large');
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) throw new BodyError(413, 'body too large');
  try {
    return JSON.parse(text);
  } catch {
    throw new BodyError(400, 'invalid JSON');
  }
}

export const getEnv = (): Env => (typeof process !== 'undefined' ? (process.env as Env) : {});
