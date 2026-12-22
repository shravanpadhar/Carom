import type { ReactNode } from 'react';
import { Button } from './Button';

export function Skeleton({ className = '', label = 'Loading' }: { className?: string; label?: string }) {
  return <div role="status" aria-label={label} className={`shimmer rounded-ctl ${className}`} />;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line px-5 py-8 text-center">
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ title, children, onRetry }: { title: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-card border border-danger/40 bg-danger/5 px-5 py-4">
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
      {onRetry && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

/** Shown wherever a training number would go while results.json is a placeholder. */
export function ComingSoon({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`rounded-card border border-dashed border-line ${compact ? 'px-4 py-3' : 'px-5 py-8'} text-muted`}>
      <p className="font-medium text-ink">Training results coming soon</p>
      <p className="mt-1 text-sm">Numbers appear here once the evaluation notebook has run. Nothing is shown until then, so nothing is made up.</p>
    </div>
  );
}
