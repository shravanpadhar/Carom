import type { CommentaryResponse } from '../lib/api';
import { Skeleton } from './States';

export function CommentaryCard({ n, loading, data, error }: { n: number; loading: boolean; data: CommentaryResponse | null; error: string | null }) {
  return (
    <section aria-live="polite" aria-busy={loading} className="rounded-card border border-line bg-surface px-4 py-3.5">
      <h3 className="font-sans text-sm font-medium text-muted">Shot {n}, explained</h3>
      {loading && (
        <div className="mt-2 space-y-2">
          <Skeleton className="h-3.5 w-11/12" label="Loading explanation" />
          <Skeleton className="h-3.5 w-8/12" label="Loading explanation" />
        </div>
      )}
      {!loading && error && <p className="mt-1.5 text-sm text-danger">{error}</p>}
      {!loading && data && (
        <>
          <p className="mt-1.5 max-w-prose">{data.text}</p>
          <p className="mt-2 text-xs text-muted">
            {data.source === 'template' ? 'Quick explanation (AI commentary unavailable right now)' : 'AI commentary, written by a language model from the shot data only'}
          </p>
        </>
      )}
    </section>
  );
}
