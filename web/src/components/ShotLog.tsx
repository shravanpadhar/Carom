import type { LogEntry } from '../game/machine';
import { describeShot } from '../game/machine';

export function ShotLogItem({ e, onExplain, explaining }: { e: LogEntry; onExplain: (e: LogEntry) => void; explaining: boolean }) {
  return (
    <li className="flex items-start gap-3 border-b border-line/60 py-2.5 last:border-0">
      <span className="num w-6 shrink-0 pt-0.5 text-xs text-muted">{e.n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className={e.shooter === 'ai' ? 'text-ai' : 'text-human'}>{e.shooter === 'ai' ? 'AI' : 'You'}</span>
          {e.result.foul && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-[4px] bg-danger/15 px-1.5 py-0.5 text-xs text-danger">
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M5 0 10 9H0Z" fill="currentColor" /></svg>
              Foul
            </span>
          )}
        </p>
        <p className="text-sm text-muted">{describeShot(e)}</p>
      </div>
      <button
        type="button"
        onClick={() => onExplain(e)}
        disabled={explaining}
        className="min-h-[36px] shrink-0 rounded-ctl border border-line px-2.5 text-xs text-ink hover:bg-surface-2 disabled:opacity-50"
        aria-label={`Explain shot ${e.n}`}
      >
        Explain
      </button>
    </li>
  );
}

export function ShotLog({ log, onExplain, explainingN }: { log: LogEntry[]; onExplain: (e: LogEntry) => void; explainingN: number | null }) {
  if (!log.length) return <p className="py-6 text-center text-sm text-muted">Your first shot will show up here.</p>;
  return (
    <ol className="max-h-[420px] overflow-y-auto pr-1" aria-label="Shot log">
      {[...log].reverse().map((e) => (
        <ShotLogItem key={e.n} e={e} onExplain={onExplain} explaining={explainingN === e.n} />
      ))}
    </ol>
  );
}
