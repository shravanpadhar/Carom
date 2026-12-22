export const pct = (v: number, digits = 0): string => `${(v * 100).toFixed(digits)}%`;
export const ciText = (ci: readonly [number, number] | number[], digits = 0): string => `${pct(ci[0], digits)} to ${pct(ci[1], digits)}`;

export function compact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(n));
}

export const signed = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n))}`;

export const OPPONENT_LABEL: Record<string, string> = {
  random: 'Random bot',
  greedy_k8: 'Greedy-weak (K=8)',
  greedy_k32: 'Greedy-strong (K=32)',
  rookie: 'Rookie checkpoint',
  club: 'Club checkpoint',
  champion: 'Champion checkpoint',
};
export const label = (id: string): string => OPPONENT_LABEL[id] ?? id;

export const VARIANT_LABEL: Record<string, string> = {
  main_run_at_same_budget: 'Full method (same budget)',
  no_curriculum: 'No curriculum',
  no_shaping: 'No reward shaping',
  no_selfplay: 'No self-play (bots only)',
  no_prioritized: 'No prioritized sampling',
};
