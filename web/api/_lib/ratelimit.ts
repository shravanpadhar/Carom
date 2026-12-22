/**
 * Best-effort limits for serverless (per instance): 10 requests/minute and 60/day per IP,
 * plus a global daily soft cap on LLM calls (LLM_DAILY_CAP, default 800).
 */
const minute = new Map<string, number[]>();
const day = new Map<string, { date: string; n: number }>();
let global = { date: '', n: 0 };

const today = () => new Date().toISOString().slice(0, 10);

export function checkIp(ip: string, now = Date.now()): boolean {
  const ts = (minute.get(ip) ?? []).filter((t) => now - t < 60_000);
  const d = day.get(ip);
  const dd = d && d.date === today() ? d : { date: today(), n: 0 };
  if (ts.length >= 10 || dd.n >= 60) {
    minute.set(ip, ts);
    return false;
  }
  ts.push(now);
  minute.set(ip, ts);
  day.set(ip, { date: dd.date, n: dd.n + 1 });
  if (minute.size > 5000) minute.clear();
  if (day.size > 20000) day.clear();
  return true;
}

export function takeGlobal(cap: number): boolean {
  const t = today();
  if (global.date !== t) global = { date: t, n: 0 };
  if (global.n >= cap) return false;
  global.n++;
  return true;
}

export function _resetLimits(): void {
  minute.clear();
  day.clear();
  global = { date: '', n: 0 };
}
