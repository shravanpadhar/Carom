import { useId, useState } from 'react';
import { askProject, type Source } from '../lib/api';
import { Button } from './Button';
import { Skeleton } from './States';

const SUGGESTED = ['How does the reward work?', 'Why self-play?', 'How good is the AI really?'];
const MAX = 300;

export function AskBox() {
  const id = useId();
  const [q, setQ] = useState('');
  const [state, setState] = useState<{ loading: boolean; answer?: string; source?: Source; error?: string }>({ loading: false });
  const valid = q.trim().length >= 3 && q.length <= MAX;

  const ask = async (question: string) => {
    if (question.trim().length < 3) return;
    setState({ loading: true });
    try {
      const r = await askProject(question.trim());
      setState({ loading: false, answer: r.answer, source: r.source });
    } catch {
      setState({ loading: false, error: 'Couldn’t get an answer right now. The Lab page has the full details.' });
    }
  };

  return (
    <div className="rounded-card border border-line bg-surface p-5">
      <form onSubmit={(e) => { e.preventDefault(); if (valid) ask(q); }}>
        <label htmlFor={id} className="font-medium">Your question</label>
        <textarea
          id={id}
          value={q}
          maxLength={MAX}
          rows={3}
          onChange={(e) => setQ(e.target.value)}
          aria-describedby={`${id}-count`}
          className="mt-2 w-full resize-y rounded-ctl border border-line bg-surface-2 px-3 py-2 text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          placeholder="Ask about the environment, the training or the results"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <span id={`${id}-count`} className="num text-xs text-muted" aria-live="polite">{q.length} / {MAX}</span>
          <Button type="submit" disabled={!valid} loading={state.loading}>Ask</Button>
        </div>
      </form>
      {!q && !state.answer && !state.loading && (
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Suggested questions">
          {SUGGESTED.map((s) => (
            <button key={s} type="button" onClick={() => { setQ(s); ask(s); }}
              className="min-h-[40px] rounded-full border border-line px-3.5 text-sm text-ink hover:border-accent/70">
              {s}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="mt-4">
        {state.loading && <div className="space-y-2"><Skeleton className="h-3.5 w-full" label="Loading answer" /><Skeleton className="h-3.5 w-9/12" label="Loading answer" /></div>}
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        {state.answer && (
          <div className="border-t border-line pt-4">
            <p className="max-w-prose whitespace-pre-line">{state.answer}</p>
            <p className="mt-2 text-xs text-muted">
              {state.source === 'template' ? 'Quick answer from the project facts (AI answers unavailable right now)' : 'Answered by a language model, using only the project facts'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
