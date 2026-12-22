import { useEffect, useState, type ReactNode } from 'react';
import {
  Area, Bar, BarChart, CartesianGrid, ComposedChart, ErrorBar, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { EvalTable } from '../components/EvalTable';
import { ReplayViewer } from '../components/ReplayViewer';
import { ComingSoon, ErrorState, Skeleton } from '../components/States';
import { ACTION_ROWS, ANTI_CHEAT, CURRICULUM_ROWS, OBSERVATION_ROWS, REWARD_ROWS } from '../lib/envSpec';
import { VARIANT_LABEL, compact, label, pct } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { useResults, type Results } from '../lib/results';

const SECTIONS = [
  ['environment', 'The environment'],
  ['reward', 'The reward'],
  ['curriculum', 'The curriculum'],
  ['training', 'Training'],
  ['evaluation', 'Evaluation'],
  ['ablations', 'Ablations'],
  ['watch', 'Watch it improve'],
] as const;

const AXIS = { stroke: '#A3ACA6', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' };
const GRID = '#2A3530';
const tooltipStyle = { background: '#1E2723', border: '1px solid #2A3530', borderRadius: 6, color: '#ECE7DC', fontSize: 13 };

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 border-t border-line/70 py-12 first:border-0 first:pt-0">
      <h2 id={`${id}-h`}>{title}</h2>
      <div className="mt-5 grid gap-6">{children}</div>
    </section>
  );
}

function SpecTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[520px] text-sm">
        <caption className="px-4 pt-3 text-left font-medium">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col" className="px-4 py-2 text-left font-normal text-muted">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-line/60 align-top">
              {r.map((c, i) => (i === 0 ? <th key={i} scope="row" className="px-4 py-2.5 text-left font-medium">{c}</th> : <td key={i} className="px-4 py-2.5 text-muted">{c}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useActiveSection(): string {
  const [active, setActive] = useState<string>(SECTIONS[0][0]);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-20% 0px -70% 0px' },
    );
    SECTIONS.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return active;
}

export function TrainingCharts({ r }: { r: Results }) {
  const c = r.curves;
  const rows = c.steps.map((s, i) => ({
    step: s, mean: c.win_rate_vs_greedy.mean[i], band: [c.win_rate_vs_greedy.low[i], c.win_rate_vs_greedy.high[i]] as [number, number],
    low: c.win_rate_vs_greedy.low[i], high: c.win_rate_vs_greedy.high[i], foul: c.foul_rate[i], cpt: c.coins_per_turn[i],
  }));
  const elo = c.elo.map((e, i) => (typeof e === 'number' ? { id: `#${i + 1}`, elo: e } : e)).sort((a, b) => a.elo - b.elo);
  const nSeeds = r.training.seeds.length;
  const bpp = c.boards_per_point;
  if (!rows.length) return <ComingSoon compact />;
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ChartCard
        title="Win rate against Greedy-strong during training"
        caption={`The solid line is the average win rate over ${nSeeds} independent training runs; the shaded band is the 95% confidence range. A rising line means the agent kept getting better against a fixed opponent it never trained with directly.`}
        note={bpp ? `${bpp} evaluation boards per point, pooled across seeds.` : undefined}
        table={{ columns: ['Practice shots', 'Mean win rate', '95% low', '95% high'], rows: rows.map((d) => [compact(d.step), pct(d.mean, 1), pct(d.low, 1), pct(d.high, 1)]) }}
      >
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 20, left: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="step" tickFormatter={compact} {...AXIS} label={{ value: 'Practice shots', position: 'insideBottom', offset: -12, fill: '#A3ACA6', fontSize: 12 }} />
            <YAxis domain={[0, 1]} tickFormatter={(v) => pct(v)} {...AXIS} width={44} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => (Array.isArray(v) ? `${pct(Number(v[0]), 1)} to ${pct(Number(v[1]), 1)}` : pct(Number(v), 1))} labelFormatter={(l) => `${compact(Number(l))} shots`} />
            <Area dataKey="band" stroke="none" fill="#3FB8A8" fillOpacity={0.18} name="95% CI" isAnimationActive={false} />
            <Line dataKey="mean" stroke="#3FB8A8" strokeWidth={2} dot={false} name="Mean win rate" isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard
        title="Fouls and coins per turn"
        caption="The dashed line is how often the agent pocketed the striker; the solid line is how many of its own coins it pocketed per turn. Fewer fouls and more coins per turn mean cleaner, more productive turns."
        table={{ columns: ['Practice shots', 'Foul rate', 'Coins per turn'], rows: rows.map((d) => [compact(d.step), pct(d.foul, 1), d.cpt.toFixed(2)]) }}
      >
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 20, left: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="step" tickFormatter={compact} {...AXIS} label={{ value: 'Practice shots', position: 'insideBottom', offset: -12, fill: '#A3ACA6', fontSize: 12 }} />
            <YAxis yAxisId="f" tickFormatter={(v) => pct(v)} {...AXIS} width={44} />
            <YAxis yAxisId="c" orientation="right" {...AXIS} width={36} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line yAxisId="f" dataKey="foul" stroke="#E5604E" strokeDasharray="6 4" strokeWidth={2} dot={false} name="Foul rate" isAnimationActive={false} />
            <Line yAxisId="c" dataKey="cpt" stroke="#E0A43A" strokeWidth={2} dot={false} name="Coins per turn" isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      {elo.length > 0 && (
        <ChartCard
          title="Elo rating by player"
          caption="Each bar is a rating from a round-robin tournament between the checkpoints and the bots (Random bot fixed at 1000). A gap of 200 points means the higher-rated player is expected to score about 76%."
          table={{ columns: ['Player', 'Elo'], rows: elo.map((e) => [label(e.id), Math.round(e.elo)]) }}
        >
          <ResponsiveContainer width="100%" height={Math.max(180, elo.length * 34)}>
            <BarChart data={elo.map((e) => ({ ...e, name: label(e.id) }))} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" {...AXIS} domain={['dataMin - 100', 'dataMax + 50']} />
              <YAxis type="category" dataKey="name" {...AXIS} width={150} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => Math.round(Number(v))} />
              <Bar dataKey="elo" fill="#3FB8A8" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}
    </div>
  );
}

export function AblationChart({ r }: { r: Results }) {
  const rows = r.ablations.map((a) => ({
    name: VARIANT_LABEL[a.variant] ?? a.variant, win: a.win_vs_greedy, err: [a.win_vs_greedy - a.win_ci95[0], a.win_ci95[1] - a.win_vs_greedy],
    lo: a.win_ci95[0], hi: a.win_ci95[1], shots: a.shots, note: a.note,
  }));
  if (!rows.length) return <ComingSoon compact />;
  return (
    <ChartCard
      title="What each idea is worth"
      caption="Each bar is the win rate against Greedy-strong when one idea is switched off; whiskers show the 95% confidence range. If a bar is clearly below the full method, that idea mattered."
      note={`Reduced budget: these runs used about ${compact(rows[0].shots)} practice shots and one seed each, so they are compared with the main run at the same budget, not with the final Champion.`}
      table={{ columns: ['Variant', 'Shots', 'Win vs Greedy-strong', '95% CI', 'Note'], rows: rows.map((d) => [d.name, compact(d.shots), pct(d.win, 1), `${pct(d.lo, 1)} to ${pct(d.hi, 1)}`, d.note]) }}
    >
      <ResponsiveContainer width="100%" height={Math.max(200, rows.length * 46)}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" domain={[0, 1]} tickFormatter={(v) => pct(v)} {...AXIS} />
          <YAxis type="category" dataKey="name" {...AXIS} width={190} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => pct(Number(v), 1)} />
          <Bar dataKey="win" fill="#3FB8A8" isAnimationActive={false}>
            <ErrorBar dataKey="err" width={6} stroke="#ECE7DC" direction="x" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function ResultsBlock({ render }: { render: (r: Results) => ReactNode }) {
  const s = useResults();
  if (s.status === 'loading') return <Skeleton className="h-64" label="Loading results" />;
  if (s.status === 'error') return <ErrorState title="Results couldn’t load.">Try reloading the page.</ErrorState>;
  if (s.data.is_placeholder) return <ComingSoon />;
  return <>{render(s.data)}</>;
}

export default function Lab() {
  useTitle('Lab');
  const active = useActiveSection();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6">
      <header className="max-w-prose">
        <h1>How StrikerZero learned</h1>
        <p className="mt-4 text-lg text-muted">
          The environment, the reward, the training plan and every evaluation number, with the data behind each chart. All results come from{' '}
          <a className="link" href="/data/results.json" download>results.json</a>, written by the evaluation notebook.
        </p>
      </header>
      <div className="mt-10 grid gap-10 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="On this page" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
            {SECTIONS.map(([id, t]) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={active === id ? 'location' : undefined}
                  className={`flex min-h-[40px] items-center whitespace-nowrap rounded-ctl px-3 text-sm no-underline ${active === id ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink'}`}>
                  {t}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <Section id="environment" title="The environment">
            <p className="prose-p">
              A custom 2D physics engine simulates the striker, 18 coins and the queen on a 74 cm board, with friction, bouncy cushions and four corner pockets.
              The same engine is ported to TypeScript, and tests check that both versions agree to within a micrometre. That is why the AI you play in the browser behaves exactly as it did in training.
            </p>
            <SpecTable caption="What the agent sees (121 numbers, always from its own side of the board)" head={['Part', 'Meaning']} rows={OBSERVATION_ROWS} />
            <SpecTable caption="What the agent decides each turn (3 numbers)" head={['Choice', 'Measured', 'Range']} rows={ACTION_ROWS} />
            <p className="prose-p">Every shot, by the agent or a bot, gets a little random wobble in angle and power, so no shooter is perfect and luck evens out over hundreds of boards.</p>
          </Section>

          <Section id="reward" title="The reward">
            <p className="prose-p">The only thing that counts in the end is the result of the board. Early on, small hints help the agent find coins at all; they shrink to zero as training goes on.</p>
            <SpecTable caption="Reward terms" head={['Term', 'Value', 'When']} rows={REWARD_ROWS.map((r) => [r.term, r.value, r.when])} />
            <div className="rounded-card border border-line bg-surface p-4">
              <h3 className="font-sans text-base font-medium">Tests that stop the reward being gamed</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">{ANTI_CHEAT.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          </Section>

          <Section id="curriculum" title="The curriculum">
            <p className="prose-p">Instead of facing a full board on day one, the agent moves through four stages. It moves up automatically once it clears the bar on its last 500 boards.</p>
            <ol className="grid gap-3">
              {CURRICULUM_ROWS.map((c, i) => (
                <li key={c.stage} className="grid grid-cols-[auto_1fr] gap-x-4 rounded-card border border-line bg-surface p-4">
                  <span className="num row-span-3 flex h-9 w-9 items-center justify-center rounded-full border border-ai/60 text-ai">{i}</span>
                  <h3 className="font-sans text-base font-medium">{c.name}</h3>
                  <p className="text-sm text-muted">{c.setup}. Opponent: {c.opponent}.</p>
                  <p className="text-sm">Moves on when: {c.promote}.</p>
                </li>
              ))}
            </ol>
            <ResultsBlock render={(r) => r.training.curriculum.length ? (
              <p className="prose-p">
                In the main run:{' '}
                {r.training.curriculum.map((c) => `${c.name} took ${compact(c.shots)} shots`).join(', ')}.
              </p>
            ) : null} />
          </Section>

          <Section id="training" title="Training">
            <p className="prose-p">
              PPO from Stable-Baselines3, with a small neural network (two layers of 128 units). In self-play the agent faces snapshots of its earlier selves 60% of the time, picking more often the ones it still loses to, plus fixed bots and its current self.
            </p>
            <ResultsBlock render={(r) => (
              <>
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div className="border-t border-line pt-3"><dt className="text-sm text-muted">Practice shots, all seeds</dt><dd className="num text-2xl">{compact(r.training.total_shots)}</dd></div>
                  <div className="border-t border-line pt-3"><dt className="text-sm text-muted">Independent seeds</dt><dd className="num text-2xl">{r.training.seeds.length}</dd></div>
                  <div className="border-t border-line pt-3"><dt className="text-sm text-muted">Compute</dt><dd className="num text-2xl">{r.training.wall_clock_hours.toFixed(1)} h</dd><dd className="text-sm text-muted">{r.training.hardware}</dd></div>
                </dl>
                <TrainingCharts r={r} />
                <details className="rounded-card border border-line bg-surface p-4">
                  <summary className="cursor-pointer font-medium">PPO settings</summary>
                  <dl className="num mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    {Object.entries(r.training.hyperparameters).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 border-b border-line/50 py-1"><dt className="text-muted">{k}</dt><dd>{String(v)}</dd></div>
                    ))}
                  </dl>
                </details>
              </>
            )} />
          </Section>

          <Section id="evaluation" title="Evaluation">
            <p className="prose-p">
              Every published number follows one protocol: the agent plays its best guess with no exploration, the shot wobble stays on, hints are off, and the evaluation seeds were never used in training.
              Each matchup is 400 boards with the break alternating, and win rates carry a Wilson 95% confidence interval.
            </p>
            <ResultsBlock render={(r) => (
              <>
                <EvalTable rows={r.panel} />
                {r.speed && (
                  <p className="text-sm text-muted">
                    Simulation speed on {r.speed.hardware}:{' '}
                    {Object.entries(r.speed.shots_per_second).map(([k, v]) => `${Math.round(v).toLocaleString()} shots/s (${k === 'numba' ? 'Numba' : 'pure Python'})`).join(', ')}.
                  </p>
                )}
              </>
            )} />
          </Section>

          <Section id="ablations" title="Ablations">
            <p className="prose-p">To check that each idea earns its place, four shorter runs each switch off one of them: the curriculum, the reward hints, self-play and the prioritised choice of opponents.</p>
            <ResultsBlock render={(r) => <AblationChart r={r} />} />
          </Section>

          <Section id="watch" title="Watch it improve">
            <p className="prose-p">These games were recorded on Kaggle and are re-simulated here by the browser engine, shot for shot.</p>
            <ReplayViewer />
            <p className="text-sm text-muted">
              Want to check the numbers yourself? <a className="link" href="/data/results.json" download>Download results.json</a>.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
