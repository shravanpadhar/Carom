/** Provider chain: Gemini -> Groq -> null (caller falls back to a template). Plain fetch, OpenAI-compatible APIs. */
export interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_BASE_URL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  ALLOWED_ORIGINS?: string;
  LLM_DAILY_CAP?: string;
}

export type Provider = 'gemini' | 'groq';
export const TIMEOUT_MS = 8000;
const DEFAULT_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const GROQ_BASE = 'https://api.groq.com/openai/v1';

export function providers(env: Env): { name: Provider; base: string; key: string; model: string }[] {
  const out: { name: Provider; base: string; key: string; model: string }[] = [];
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    out.push({ name: 'gemini', base: (env.GEMINI_BASE_URL || DEFAULT_GEMINI_BASE).replace(/\/$/, ''), key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL });
  }
  if (env.GROQ_API_KEY && env.GROQ_MODEL) out.push({ name: 'groq', base: GROQ_BASE, key: env.GROQ_API_KEY, model: env.GROQ_MODEL });
  return out;
}

export async function complete(
  opts: { system: string; user: string; maxTokens: number },
  env: Env,
  fetcher: typeof fetch = fetch,
): Promise<{ text: string; provider: Provider } | null> {
  for (const p of providers(env)) {
    try {
      const res = await fetcher(`${p.base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
        body: JSON.stringify({
          model: p.model,
          temperature: 0.4,
          max_tokens: opts.maxTokens,
          messages: [
            { role: 'system', content: opts.system },
            { role: 'user', content: opts.user },
          ],
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`[llm] ${p.name} HTTP ${res.status}`); // 429 / 5xx -> next provider
        continue;
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return { text, provider: p.name };
      console.warn(`[llm] ${p.name} empty response`);
    } catch (e) {
      console.warn(`[llm] ${p.name} failed: ${(e as Error).name}`);
    }
  }
  return null;
}

/** Trim to a word limit and strip markdown-ish characters. */
export function trimWords(text: string, max: number): string {
  const clean = text.replace(/[*_#`]/g, '').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ');
  if (words.length <= max) return clean;
  return words.slice(0, max).join(' ').replace(/[,;:]$/, '') + '…';
}

/** True if the text contains a number that does not appear in the source JSON (blocks invented numbers). */
export function hasInventedDigits(text: string, source: string): boolean {
  const allowed = new Set(source.match(/\d+(?:\.\d+)?/g) ?? []);
  const found = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return found.some((d) => !allowed.has(d));
}
