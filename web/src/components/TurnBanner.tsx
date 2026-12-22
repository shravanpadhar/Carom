import type { Phase } from '../game/machine';

export function TurnBanner({ phase, waitingForModel, opponentName }: { phase: Phase; waitingForModel: boolean; opponentName: string }) {
  let text = 'Pick your opponent to start';
  let tone = 'text-muted';
  if (phase === 'aiming') {
    text = 'Your turn';
    tone = 'text-human';
  } else if (phase === 'thinking') {
    text = waitingForModel ? 'Warming up the AI…' : `${opponentName} is thinking…`;
    tone = 'text-ai';
  } else if (phase === 'simulating' || phase === 'resolving') {
    text = 'Shot in play';
    tone = 'text-ink';
  } else if (phase === 'over') {
    text = 'Board over';
  }
  return (
    <p className={`font-display text-2xl ${tone}`} aria-live="off">
      {text}
    </p>
  );
}
