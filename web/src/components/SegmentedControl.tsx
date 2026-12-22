import { useRef, type KeyboardEvent } from 'react';

export interface Segment<T extends string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

/** Radio-group semantics; arrow keys move the selection. */
export function SegmentedControl<T extends string>({
  label, value, options, onChange, name,
}: { label: string; value: T; options: Segment<T>[]; onChange: (v: T) => void; name: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.filter((o) => !o.disabled);
  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const idx = enabled.findIndex((o) => o.value === value);
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const next = enabled[(idx + step + enabled.length) % enabled.length];
    onChange(next.value);
    refs.current[options.indexOf(next)]?.focus();
  };
  const current = options.find((o) => o.value === value);
  return (
    <div>
      <div id={`${name}-label`} className="mb-2 text-sm text-muted">{label}</div>
      <div role="radiogroup" aria-labelledby={`${name}-label`} onKeyDown={onKey} className="flex flex-wrap gap-1 rounded-ctl border border-line bg-surface p-1">
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              ref={(el) => (refs.current[i] = el)}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              disabled={o.disabled}
              onClick={() => onChange(o.value)}
              className={`min-h-[40px] flex-1 rounded-[4px] px-3 text-sm font-medium transition-colors disabled:opacity-40 ${
                on ? 'bg-surface-2 text-ink shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.6)]' : 'text-muted hover:text-ink'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {current?.description && <p className="mt-2 text-sm text-muted">{current.description}</p>}
    </div>
  );
}
