/** Load + validate web/public/data/results.json (produced by notebook 03, never hand-edited). */
import { useEffect, useState } from 'react';
import { z } from 'zod';

const ci = z.tuple([z.number(), z.number()]);
export const ResultsSchema = z.object({
  schema_version: z.literal(1),
  generated_at: z.string(),
  is_placeholder: z.boolean(),
  training: z.object({
    algorithm: z.string(),
    total_shots: z.number(),
    seeds: z.array(z.number()),
    wall_clock_hours: z.number(),
    hardware: z.string(),
    hyperparameters: z.record(z.unknown()),
    curriculum: z.array(z.object({ stage: z.string(), name: z.string(), shots: z.number(), promotion_rule: z.string() })),
  }),
  curves: z.object({
    steps: z.array(z.number()),
    win_rate_vs_greedy: z.object({ mean: z.array(z.number()), low: z.array(z.number()), high: z.array(z.number()) }),
    foul_rate: z.array(z.number()),
    coins_per_turn: z.array(z.number()),
    elo: z.array(z.union([z.number(), z.object({ id: z.string(), elo: z.number() })])),
    boards_per_point: z.number().optional(),
    opponent: z.string().optional(),
  }),
  panel: z.array(z.object({
    agent: z.string(), opponent: z.string(), boards: z.number(), win: z.number(), loss: z.number(), draw: z.number(), win_ci95: ci,
  })),
  ablations: z.array(z.object({
    variant: z.string(), shots: z.number(), seeds: z.number(), win_vs_greedy: z.number(), win_ci95: ci, note: z.string(),
  })),
  checkpoints: z.array(z.object({ id: z.string(), shots: z.number(), elo: z.number() }).passthrough()),
  speed: z.object({ shots_per_second: z.record(z.number()), hardware: z.string() }).optional(),
  protocol: z.record(z.unknown()).optional(),
});
export type Results = z.infer<typeof ResultsSchema>;

export function parseResults(json: unknown): Results {
  return ResultsSchema.parse(json);
}

let cached: Promise<Results> | null = null;
export function loadResults(): Promise<Results> {
  if (!cached) {
    cached = fetch('/data/results.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(parseResults);
    cached.catch(() => (cached = null));
  }
  return cached;
}

export type ResultsState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; data: Results };

export function useResults(): ResultsState {
  const [s, setS] = useState<ResultsState>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    loadResults().then(
      (data) => live && setS({ status: 'ready', data }),
      (e: unknown) => live && setS({ status: 'error', error: String(e) }),
    );
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** Headline metrics, all derived from results.json (never invented). */
export function headline(r: Results) {
  const strongest = r.panel.find((p) => p.agent === 'champion' && p.opponent === 'greedy_k32') ?? null;
  const rookie = r.checkpoints.find((c) => c.id === 'rookie');
  const champion = r.checkpoints.find((c) => c.id === 'champion');
  return {
    strongest,
    championShots: champion?.shots ?? null,
    totalShots: r.training.total_shots,
    eloGain: rookie && champion ? champion.elo - rookie.elo : null,
    rookieElo: rookie?.elo ?? null,
    championElo: champion?.elo ?? null,
  };
}
