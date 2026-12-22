import { Dialog } from './Dialog';
import { Button } from './Button';

const KEYS: [string, string][] = [
  ['← →', 'Move the striker (hold Shift for fine steps)'],
  ['A  D', 'Rotate the aim left / right'],
  ['W  S', 'More / less power'],
  ['Space or Enter', 'Shoot'],
  ['R', 'Reset the aim'],
  ['?', 'Show these shortcuts'],
];

export function KeyboardHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {KEYS.map(([k, d]) => (
          <div key={k} className="contents">
            <dt><kbd className="num rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-xs">{k}</kbd></dt>
            <dd className="text-muted">{d}</dd>
          </div>
        ))}
      </dl>
      <Button variant="secondary" className="mt-5" onClick={onClose} autoFocus>Close</Button>
    </Dialog>
  );
}
