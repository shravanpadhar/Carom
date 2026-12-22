import type { Game } from '../engine/rules';

function Pips({ left, colour }: { left: number; colour: 'white' | 'black' }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full border ${
            i < left
              ? colour === 'white'
                ? 'border-[#CFC6B2] bg-[#F4EEDF]'
                : 'border-[#6A655B] bg-[#1D1B18]'
              : 'border-line bg-transparent'
          }`}
        />
      ))}
    </span>
  );
}

export function queenText(g: Game): string {
  if (g.queenState === 'board') return 'On the board';
  if (g.queenState === 'pending') return g.queenOwner === 0 ? 'Pocketed by you: cover it next shot' : 'Pocketed by the AI: must be covered';
  return g.queenOwner === 0 ? 'Covered by you' : 'Covered by the AI';
}

export function Scoreboard({ game, opponentName }: { game: Game; opponentName: string }) {
  const you = game.leftCount(0);
  const ai = game.leftCount(1);
  return (
    <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 text-sm">
      <dt className="text-human">You (white)</dt>
      <dd><Pips left={you} colour="white" /></dd>
      <dd className="num text-right">{you} left</dd>
      <dt className="text-ai">{opponentName} (black)</dt>
      <dd><Pips left={ai} colour="black" /></dd>
      <dd className="num text-right">{ai} left</dd>
      <dt className="text-muted">Queen</dt>
      <dd className="col-span-2 flex items-center gap-2">
        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-queen" />
        {queenText(game)}
      </dd>
      <dt className="text-muted">Shots</dt>
      <dd className="num col-span-2">{game.shots} of {game.maxShots}</dd>
    </dl>
  );
}
