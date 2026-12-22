import { useState, type ReactNode } from 'react';

export interface TableSpec {
  columns: string[];
  rows: (string | number)[][];
}

/** Chart + title + plain-language caption + "View data as table" toggle (accessibility). */
export function ChartCard({ title, caption, children, table, note }: { title: string; caption: string; children: ReactNode; table: TableSpec; note?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <figure className="rounded-card border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-sans text-base font-medium">{title}</h3>
        <button type="button" className="link min-h-[36px] text-sm text-muted" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'View as chart' : 'View data as table'}
        </button>
      </div>
      <div className="mt-3">
        {asTable ? (
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{title}</caption>
              <thead className="sticky top-0 bg-surface">
                <tr>{table.columns.map((c) => <th key={c} scope="col" className="py-1.5 pr-4 text-left font-normal text-muted">{c}</th>)}</tr>
              </thead>
              <tbody className="num">
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line/60">{r.map((v, j) => <td key={j} className="py-1.5 pr-4">{v}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div aria-hidden="true">{children}</div>
        )}
      </div>
      <figcaption className="mt-3 max-w-prose text-sm">
        <span className="font-medium text-ink">What this shows: </span>
        <span className="text-muted">{caption}</span>
        {note && <span className="mt-1 block text-xs text-muted">{note}</span>}
      </figcaption>
    </figure>
  );
}
