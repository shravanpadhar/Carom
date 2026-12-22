import { lazy, Suspense } from 'react';
import { ButtonLink } from '../components/Button';
import { MetricCard } from '../components/MetricCard';
import { ComingSoon, ErrorState, Skeleton } from '../components/States';
import { compact, ciText, pct, signed } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { headline, useResults } from '../lib/results';

const HeroBoard = lazy(() => import('../components/HeroBoard').then((m) => ({ default: m.HeroBoard })));

const STEPS = [
  { t: 'Built a carrom world', d: 'A physics engine for 19 coins, a striker and four pockets, with the club rules written as code and tested rule by rule.' },
  { t: 'Let the AI practise with only a win/lose score', d: 'It began by flicking the striker at random. Through millions of practice shots against bots and its own past selves, it worked out what wins.' },
  { t: 'Tested it fairly', d: 'Fixed opponents it never trained on, hundreds of boards per matchup, and a 95% confidence range on every win rate.' },
];

const SHOWS: [string, string][] = [
  ['Environment design', 'A custom simulator, observations from the shooter’s own chair, and one continuous action per turn: where to place the striker, which angle, how hard.'],
  ['Reward design', 'Win +1, lose −1. Small hints at the start fade to zero, and tests prove they can’t be gamed.'],
  ['Self-play', 'The agent trains against a pool of its earlier selves, weighted toward the ones it still loses to.'],
  ['Honest evaluation', 'Multiple seeds, Wilson confidence intervals, an Elo ladder and ablations that switch each idea off.'],
];

function Metrics() {
  const r = useResults();
  if (r.status === 'loading') return <div className="grid gap-6 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" label="Loading results" />)}</div>;
  if (r.status === 'error') return <ErrorState title="Results couldn’t load.">The Lab page has the full details.</ErrorState>;
  if (r.data.is_placeholder) return <ComingSoon />;
  const h = headline(r.data);
  return (
    <div className="grid gap-8 sm:grid-cols-3">
      <MetricCard
        value={h.strongest ? pct(h.strongest.win) : 'n/a'}
        label="Win rate vs the strongest bot"
        detail={h.strongest ? `95% CI ${ciText(h.strongest.win_ci95)}, ${h.strongest.boards} boards` : undefined}
        source="results.json, opponent panel"
      />
      <MetricCard
        value={h.championShots !== null ? compact(h.championShots) : 'n/a'}
        label="Shots of practice"
        detail={`${compact(h.totalShots)} across ${r.data.training.seeds.length} training seeds`}
        source="results.json, training"
      />
      <MetricCard
        value={h.eloGain !== null ? signed(h.eloGain) : 'n/a'}
        label="Elo gain from Rookie to Champion"
        detail={h.rookieElo !== null && h.championElo !== null ? `${Math.round(h.rookieElo)} to ${Math.round(h.championElo)}` : undefined}
        source="results.json, Elo round robin"
      />
    </div>
  );
}

export function Home() {
  useTitle('');
  return (
    <div>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-16">
        <div>
          <h1 className="max-w-[14ch]">It started knowing nothing about carrom.</h1>
          <p className="mt-5 max-w-[46ch] text-lg text-muted">
            Then it played itself millions of times. StrikerZero is a reinforcement learning agent that learned carrom from a single signal, win or lose. Play it here, in your browser.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/play">Play the AI</ButtonLink>
            <ButtonLink to="/lab" variant="secondary">See how it learned</ButtonLink>
          </div>
        </div>
        <Suspense fallback={<Skeleton className="mx-auto aspect-square w-full max-w-[560px]" label="Loading board" />}>
          <HeroBoard />
        </Suspense>
      </section>

      <section aria-labelledby="metrics-h" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <h2 id="metrics-h" className="sr-only">Results</h2>
        <Metrics />
      </section>

      <section aria-labelledby="thirty-h" className="border-y border-line/70 bg-surface/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="thirty-h">The 30-second version</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.t} className="grid grid-cols-[auto_1fr] gap-x-4">
                <span className="num row-span-2 flex h-9 w-9 items-center justify-center rounded-full border border-accent/60 text-accent">{i + 1}</span>
                <h3 className="font-sans text-lg font-medium">{s.t}</h3>
                <p className="mt-1 text-muted">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="shows-h" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="shows-h">What this project shows</h2>
        <p className="prose-p mt-3">For anyone hiring for reinforcement learning or ML work, these are the parts worth a look. Each one is spelled out on the Lab page.</p>
        <dl className="mt-8 grid gap-x-12 gap-y-6 md:grid-cols-2">
          {SHOWS.map(([t, d]) => (
            <div key={t} className="border-l-2 border-ai/70 pl-4">
              <dt className="font-medium">{t}</dt>
              <dd className="mt-1 text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
