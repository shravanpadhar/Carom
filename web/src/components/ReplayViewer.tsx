import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoardCanvas } from './BoardCanvas';
import { Button } from './Button';
import { SegmentedControl } from './SegmentedControl';
import { EmptyState, ErrorState, Skeleton } from './States';
import { bodiesOf } from '../game/renderer';
import { loadReplay, loadReplayIndex, ReplayCursor, type ReplayIndex } from '../game/replayPlayer';
import { useReducedMotion } from '../lib/hooks';

const MATCHUPS: { value: string; label: string }[] = [
  { value: 'rookie_vs_champion', label: 'Rookie vs Champion' },
  { value: 'champion_vs_greedy', label: 'Champion vs Greedy-strong' },
];

export function ReplayViewer() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState<ReplayIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [matchup, setMatchup] = useState(MATCHUPS[0].value);
  const [game, setGame] = useState(0);
  const [cursor, setCursor] = useState<ReplayCursor | null>(null);
  const [frames, setFrames] = useState<Float64Array[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('1');
  const [tick, setTick] = useState(0);
  const [mismatch, setMismatch] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    loadReplayIndex().then(setIndex, () => setFailed(true));
  }, []);

  const files = useMemo(() => (index ?? []).filter((r) => r.matchup === matchup), [index, matchup]);
  useEffect(() => {
    const f = files[game % Math.max(files.length, 1)];
    setCursor(null);
    setFrames(null);
    setPlaying(false);
    if (!f) return;
    loadReplay(f.file).then((r) => setCursor(new ReplayCursor(r)), () => setFailed(true));
  }, [files, game]);

  const step = useCallback(() => {
    if (!cursor || busy.current || cursor.done) return;
    const r = cursor.next();
    if (!r) return;
    if (!r.matches) setMismatch(true);
    busy.current = true;
    setFrames(r.result.frames);
  }, [cursor]);

  useEffect(() => {
    if (!playing || frames || !cursor) return;
    if (cursor.done) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(step, 350 / Number(speed));
    return () => window.clearTimeout(id);
  }, [playing, frames, cursor, speed, step, tick]);

  if (failed) return <EmptyState title="Replays appear after training.">The evaluation notebook records them; nothing to show yet.</EmptyState>;
  if (!index) return <Skeleton className="aspect-square w-full max-w-md" label="Loading replays" />;
  if (!files.length) return <EmptyState title="No replays for this matchup yet." />;

  const g = cursor?.game;
  const bodies = g ? bodiesOf(g.x, g.y, g.active) : new Float64Array(60);
  const meta = files[game % files.length];

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
      <BoardCanvas
        bodies={bodies}
        frames={frames}
        speed={Number(speed)}
        reducedMotion={reduced}
        onAnimationDone={() => {
          busy.current = false;
          setFrames(null);
          setTick((t) => t + 1);
        }}
        label={g ? `Replay: ${meta.players[0]} (white) ${g.leftCount(0)} coins left, ${meta.players[1]} (black) ${g.leftCount(1)} left.` : 'Loading replay'}
        maxSize={480}
      />
      <div className="grid content-start gap-4">
        <SegmentedControl name="matchup" label="Matchup" value={matchup} options={MATCHUPS} onChange={(v) => { setMatchup(v); setGame(0); }} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPlaying((p) => !p)} disabled={!cursor || cursor.done}>{playing ? 'Pause' : 'Play'}</Button>
          <Button variant="secondary" onClick={step} disabled={!cursor || cursor.done || playing}>Next shot</Button>
          <Button variant="ghost" onClick={() => { cursor?.restart(); setTick((t) => t + 1); setPlaying(false); }} disabled={!cursor}>Restart</Button>
        </div>
        <SegmentedControl name="speed" label="Speed" value={speed} onChange={setSpeed}
          options={[{ value: '0.5', label: '0.5×' }, { value: '1', label: '1×' }, { value: '2', label: '2×' }]} />
        {cursor && (
          <dl className="grid grid-cols-2 gap-1 text-sm">
            <dt className="text-muted">Shot</dt><dd className="num">{cursor.index} of {cursor.replay.shots.length}</dd>
            <dt className="text-muted">White</dt><dd>{meta.players[0]}</dd>
            <dt className="text-muted">Black</dt><dd>{meta.players[1]}</dd>
            <dt className="text-muted">Result</dt><dd>{meta.winner === null ? 'Draw' : `${meta.players[meta.winner]} won`}</dd>
          </dl>
        )}
        {files.length > 1 && (
          <Button variant="ghost" onClick={() => setGame((n) => n + 1)}>Another game ({(game % files.length) + 1} of {files.length})</Button>
        )}
        {mismatch && <ErrorState title="This replay drifted from the recording.">The browser physics no longer matches the training engine for this file.</ErrorState>}
      </div>
    </div>
  );
}
