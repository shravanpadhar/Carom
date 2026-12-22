import type { ReactNode } from 'react';

/** A single number with its label, optional CI, and where it came from (always visible, never hover-only). */
export function MetricCard({ value, label, detail, source }: { value: ReactNode; label: string; detail?: ReactNode; source: string }) {
  return (
    <div className="border-t border-line pt-4">
      <p className="num text-[32px] leading-none text-ink">{value}</p>
      <p className="mt-2 font-medium">{label}</p>
      {detail && <p className="num mt-1 text-sm text-muted">{detail}</p>}
      <p className="mt-2 text-xs text-muted">Source: {source}</p>
    </div>
  );
}
