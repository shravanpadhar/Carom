/** Grounded project facts, bundled at build time from results.json + the env spec summary. */
import results from './results.generated.js';

type R = {
  is_placeholder: boolean;
  training: { total_shots: number; seeds: number[]; wall_clock_hours: number; hardware: string };
  panel: { agent: string; opponent: string; boards: number; win: number; win_ci95: number[] }[];
  checkpoints: { id: string; shots: number; elo: number }[];
  ablations: { variant: string; win_vs_greedy: number; win_ci95: number[] }[];
};
const r = results as unknown as R;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

const SPEC = `
Project: StrikerZero, a reinforcement learning agent that learned carrom from scratch, playable in the browser.
Environment: custom 2D physics (Python with Numba for training, a TypeScript port for the browser, tested to agree within 1e-6 m). 74 cm board, 9 white and 9 black coins, a red queen, 4 corner pockets.
Rules: pocket your own coin to shoot again; striker in a pocket is a foul (turn ends, a pocketed coin returns); the queen must be covered by pocketing one of your coins on the same or next shot; win by pocketing all 9 coins with the queen covered; 120 shots total is a draw.
Observation: 121 numbers from the shooter's own side (coin positions, what is pocketed, queen state, shots left).
Action: 3 numbers: striker position on the baseline, angle 15-165 degrees, power 0.5-6 m/s. Every shooter gets small random noise on angle and power.
Reward: +1 win, -1 loss, 0 draw. Small shaping hints (+0.10 own coin, -0.10 opponent coin, -0.20 foul, +0.15 covering the queen) fade from full strength to zero over the first 60% of training. Tests prove pocketing opponent coins is never rewarded, fouls always cost, stalling gives a draw, and shaping is zero in evaluation.
Curriculum: S0 pocket practice (promote at >40% pocketing), S1 scattered boards vs a random bot (promote at >80% wins), S2 full break vs random and Greedy-weak (promote at >50% vs Greedy-weak), S3 self-play.
Self-play: 60% past snapshots (sampled more often when the agent loses to them), 20% greedy bots, 10% random bot, 10% its current self.
Algorithm: PPO (Stable-Baselines3), MLP with two layers of 128 units, trained on free Kaggle CPUs with checkpoints and resume.
Bots: Random bot; Greedy bot tries K candidate shots in simulation and plays the best (Greedy-weak K=8, Greedy-strong K=32).
Evaluation: deterministic policy, noise on, shaping off, fixed evaluation seeds, 400 boards per matchup, alternating breaks, Wilson 95% confidence intervals, Elo round robin, ablations at a reduced budget.
In the browser: the policy is a ~100 KB JSON file run with plain matrix maths; physics runs locally; only explanations use a language model (Gemini, then Groq, then a template).
`.trim();

function resultFacts(): string {
  if (r.is_placeholder) return 'Results: training results are not available yet. No win rates or ratings have been published.';
  const lines = [`Training: ${r.training.total_shots} practice shots in total across seeds ${r.training.seeds.join(', ')}, ${r.training.wall_clock_hours} hours on ${r.training.hardware}.`];
  for (const p of r.panel) lines.push(`${p.agent} vs ${p.opponent}: win rate ${pct(p.win)} over ${p.boards} boards (95% CI ${pct(p.win_ci95[0])} to ${pct(p.win_ci95[1])}).`);
  for (const c of r.checkpoints) lines.push(`Checkpoint ${c.id}: ${c.shots} shots, Elo ${Math.round(c.elo)}.`);
  for (const a of r.ablations) lines.push(`Ablation ${a.variant}: win rate vs Greedy-strong ${pct(a.win_vs_greedy)} (95% CI ${pct(a.win_ci95[0])} to ${pct(a.win_ci95[1])}).`);
  return lines.join('\n');
}

export const FACTS = `${SPEC}\n${resultFacts()}`;
export const IS_PLACEHOLDER = r.is_placeholder;

const champ = r.panel.find((p) => p.agent === 'champion' && p.opponent === 'greedy_k32');
export const FAQ: { keys: string[]; a: string }[] = [
  { keys: ['reward', 'score', 'shaping'], a: 'The agent gets +1 for winning a board, −1 for losing and 0 for a draw. Early on it also gets small hints for pocketing its own coins and penalties for fouls, but those fade to zero during training, so in the end only winning counts.' },
  { keys: ['self-play', 'selfplay', 'self play', 'itself'], a: 'Self-play means the agent practises against copies of its earlier selves. It picks the ones it still loses to more often, and keeps some fixed bots in the mix so it doesn’t just learn to beat itself.' },
  { keys: ['good', 'strong', 'win rate', 'really', 'results', 'beat'], a: r.is_placeholder || !champ
      ? 'Training results are not published yet. Once the evaluation notebook runs, the Lab page shows win rates with 95% confidence intervals.'
      : `Against the strongest bot (Greedy-strong) the Champion won ${pct(champ.win)} of ${champ.boards} boards, with a 95% confidence range of ${pct(champ.win_ci95[0])} to ${pct(champ.win_ci95[1])}.` },
  { keys: ['curriculum', 'stage'], a: 'Training moves through four stages: pocket practice, scattered boards against a random bot, the full break against weak bots, then self-play. It moves up automatically when it clears each stage’s bar.' },
  { keys: ['ppo', 'algorithm', 'network', 'neural'], a: 'It uses PPO, a standard reinforcement learning algorithm, with a small neural network of two layers of 128 units. The trained network is tiny enough to run in your browser.' },
  { keys: ['physics', 'engine', 'simulat'], a: 'A custom 2D physics engine handles friction, collisions, cushions and pockets. The training version is in Python and the browser version in TypeScript; tests check they agree to within a micrometre.' },
  { keys: ['evaluat', 'fair', 'confidence', 'test'], a: 'Every published number uses fixed opponents, evaluation seeds never used in training, 400 boards per matchup and Wilson 95% confidence intervals. Reward hints are switched off.' },
  { keys: ['train', 'kaggle', 'how long', 'compute'], a: 'Training ran on free Kaggle CPU notebooks with checkpoints, so sessions could resume after the time limit. No GPU was needed because the work is mostly physics simulation.' },
];
