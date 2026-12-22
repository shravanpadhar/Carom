const RULES: [string, string][] = [
  ['Your coins', 'You play white and shoot from the bottom baseline. The AI plays black.'],
  ['Shoot again', 'Pocket one of your own coins and you shoot again.'],
  ['Opponent coins', 'Pocketing only the opponent’s coins counts for them and ends your turn.'],
  ['Foul', 'Striker in a pocket: your turn ends, coins you pocketed on that shot come back, and one more of your pocketed coins returns to the centre.'],
  ['The queen', 'Pocket the red queen and you must cover it by pocketing one of your coins on the same or the next shot. If you don’t, it goes back to the centre.'],
  ['Finishing', 'Pocket all 9 of your coins after the queen is covered (by anyone) to win. Sinking your last coin first sends it back.'],
  ['Draw', 'After 120 shots in total the board is a draw.'],
];

export function RulesDrawer() {
  return (
    <dl className="space-y-3 text-sm">
      {RULES.map(([t, d]) => (
        <div key={t}>
          <dt className="font-medium text-ink">{t}</dt>
          <dd className="text-muted">{d}</dd>
        </div>
      ))}
    </dl>
  );
}
