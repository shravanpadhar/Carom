import { useMemo, useState } from 'react';
import type { Results } from '../lib/results';
import { label, pct } from '../lib/format';

type Row = Results['panel'][number];
type Key = 'opponent' | 'boards' | 'win' | 'loss' | 'draw';

/** Sortable evaluation table; becomes stacked cards under 640 px. */
export function EvalTable({ rows }: { rows: Row[] }) {
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'win', dir: -1 });
  const sorted = useMemo(
    () => [...rows].sort((a, b) => {
      const va = sort.key === 'opponent' ? `${a.agent}${a.opponent}` : a[sort.key];
      const vb = sort.key === 'opponent' ? `${b.agent}${b.opponent}` : b[sort.key];
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    }),
    [rows, sort],
  );
  const head = (k: Key, text: string) => (
    <th scope="col" aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className="py-2 pr-3 text-left font-normal text-muted">
      <button type="button" className="min-h-[36px] hover:text-ink" onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (-s.dir as 1 | -1) : -1 }))}>
        {text}{sort.key === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
      </button>
    </th>
  );
  return (
    <>
      <table className="hidden w-full text-sm sm:table">
        <caption className="sr-only">Evaluation results: each row is a matchup of 400 boards or more</caption>
        <thead>
          <tr>
            {head('opponent', 'Matchup')}
            {head('boards', 'Boards')}
            {head('win', 'Win')}
            {head('loss', 'Loss')}
            {head('draw', 'Draw')}
            <th scope="col" className="py-2 text-left font-normal text-muted">Win rate, 95% CI</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.agent + r.opponent} className="border-t border-line/60">
              <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                <span className="text-ai">{label(r.agent)}</span> <span className="text-muted">vs</span> {label(r.opponent)}
              </th>
              <td className="num pr-3">{r.boards}</td>
              <td className="num pr-3">{pct(r.win, 1)}</td>
              <td className="num pr-3">{pct(r.loss, 1)}</td>
              <td className="num pr-3">{pct(r.draw, 1)}</td>
              <td className="num">{pct(r.win_ci95[0], 1)} to {pct(r.win_ci95[1], 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="grid gap-3 sm:hidden">
        {sorted.map((r) => (
          <li key={r.agent + r.opponent} className="rounded-card border border-line p-3 text-sm">
            <p><span className="text-ai">{label(r.agent)}</span> vs {label(r.opponent)}</p>
            <dl className="num mt-2 grid grid-cols-2 gap-1 text-muted">
              <dt>Boards</dt><dd className="text-ink">{r.boards}</dd>
              <dt>Win / loss / draw</dt><dd className="text-ink">{pct(r.win)} / {pct(r.loss)} / {pct(r.draw)}</dd>
              <dt>Win 95% CI</dt><dd className="text-ink">{pct(r.win_ci95[0], 1)} to {pct(r.win_ci95[1], 1)}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
