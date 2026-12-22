import { useMemo } from 'react';
import { BoardCanvas } from '../components/BoardCanvas';
import { ButtonLink } from '../components/Button';
import { N_BODIES } from '../engine/constants';
import { useTitle } from '../lib/hooks';

export default function NotFound() {
  useTitle('Page not found');
  const empty = useMemo(() => new Float64Array(N_BODIES * 3), []); // every coin pocketed
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
      <div>
        <h1>This page went in the pocket.</h1>
        <p className="mt-4 text-muted">The address doesn’t match any page here. The board is still set up on the home page.</p>
        <div className="mt-6"><ButtonLink to="/">Back to the home page</ButtonLink></div>
      </div>
      <BoardCanvas bodies={empty} label="An empty carrom board: every coin has been pocketed." maxSize={420} />
    </div>
  );
}
