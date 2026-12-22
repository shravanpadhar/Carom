import type { LogEntry } from '../game/machine';
import { Button, ButtonLink } from './Button';
import { Dialog } from './Dialog';

export function boardStats(log: LogEntry[]) {
  const s = { you: { coins: 0, fouls: 0, shots: 0 }, ai: { coins: 0, fouls: 0, shots: 0 } };
  for (const e of log) {
    const t = e.shooter === 'ai' ? s.ai : s.you;
    t.shots++;
    t.coins += e.result.pocketedOwn;
    t.fouls += e.result.foul ? 1 : 0;
  }
  return s;
}

export function EndOfBoardDialog({ open, winner, log, onAgain, onClose, opponentName }: {
  open: boolean; winner: number | null; log: LogEntry[]; onAgain: () => void; onClose: () => void; opponentName: string;
}) {
  const s = boardStats(log);
  const title = winner === 0 ? 'You won the board' : winner === 1 ? `${opponentName} won the board` : 'Draw: 120 shots played';
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <table className="w-full text-sm">
        <caption className="sr-only">Board statistics</caption>
        <thead>
          <tr className="text-left text-muted">
            <th scope="col" className="py-1 font-normal" />
            <th scope="col" className="py-1 font-normal">Coins pocketed</th>
            <th scope="col" className="py-1 font-normal">Fouls</th>
            <th scope="col" className="py-1 font-normal">Shots</th>
          </tr>
        </thead>
        <tbody className="num">
          <tr><th scope="row" className="py-1 text-left font-sans font-normal text-human">You</th><td>{s.you.coins}</td><td>{s.you.fouls}</td><td>{s.you.shots}</td></tr>
          <tr><th scope="row" className="py-1 text-left font-sans font-normal text-ai">AI</th><td>{s.ai.coins}</td><td>{s.ai.fouls}</td><td>{s.ai.shots}</td></tr>
        </tbody>
      </table>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={onAgain} autoFocus>Play again</Button>
        <ButtonLink to="/lab" variant="secondary">See how the AI learned</ButtonLink>
      </div>
    </Dialog>
  );
}
