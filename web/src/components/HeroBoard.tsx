import { useEffect, useMemo, useRef, useState } from 'react';
import { BoardCanvas } from './BoardCanvas';
import { Button } from './Button';
import { GreedyBot, playShot } from '../ai/bots';
import { makeRng } from '../engine/actions';
import { Game } from '../engine/rules';
import { bodiesOf } from '../game/renderer';
import { loadReplay, loadReplayIndex, ReplayCursor } from '../game/replayPlayer';
import { useReducedMotion } from '../lib/hooks';

type Source = { kind: 'replays'; files: string[] } | { kind: 'live' };

/**
 * Home hero: Champion vs Champion replays on loop. Until training artifacts
 * exist, it shows two Greedy bots playing live (and says so).
 */
export function HeroBoard() {
  const reduced = useReducedMotion();
  const [source, setSource] = useState<Source | null>(null);
  const [playing, setPlaying] = useState(!reduced);
  const [visible, setVisible] = useState(true);
  const [frames, setFrames] = useState<Float64Array[] | null>(null);
  const [tick, setTick] = useState(0);
  const holder = useRef<HTMLDivElement>(null);
  const live = useRef<{ game: Game; cursor: ReplayCursor | null; fileIdx: number }>({ game: new Game(0), cursor: null, fileIdx: 0 });
  const rng = useMemo(() => makeRng(11), []);
  const bot = useMemo(() => new GreedyBot(8), []);

  useEffect(() => setPlaying(!reduced), [reduced]);

  useEffect(() => {
    loadReplayIndex().then(
      (idx) => {
        const files = idx.filter((r) => r.matchup === 'champion_vs_champion').map((r) => r.file);
        setSource(files.length ? { kind: 'replays', files } : { kind: 'live' });
      },
      () => setSource({ kind: 'live' }),
    );
  }, []);

  useEffect(() => {
    const el = holder.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // schedule the next shot whenever the previous animation is done
  useEffect(() => {
    if (!source || !playing || !visible || frames) return;
    let cancelled = false;
    const id = window.setTimeout(async () => {
      const L = live.current;
      if (source.kind === 'replays') {
        if (!L.cursor || L.cursor.done) {
          try {
            const rep = await loadReplay(source.files[L.fileIdx % source.files.length]);
            L.fileIdx++;
            L.cursor = new ReplayCursor(rep);
          } catch {
            setSource({ kind: 'live' });
            return;
          }
        }
        const step = L.cursor.next();
        L.game = L.cursor.game;
        if (!cancelled && step) setFrames(step.result.frames);
      } else {
        if (L.game.done) L.game = new Game(rng.random() < 0.5 ? 0 : 1);
        const g = L.game;
        const res = playShot(g, bot.act(g, g.current, rng), rng, true, true);
        if (!cancelled) setFrames(res.frames);
      }
    }, 650);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [source, playing, visible, frames, bot, rng]);

  const g = live.current.game;
  const bodies = useMemo(() => bodiesOf(g.x, g.y, g.active), [g, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const caption =
    source?.kind === 'replays'
      ? 'Champion vs Champion: recorded self-play games, re-simulated live in your browser.'
      : 'Two Greedy bots playing live. The trained Champion appears here once training results are published.';

  return (
    <figure ref={holder} className="w-full">
      <BoardCanvas
        bodies={bodies}
        frames={frames}
        reducedMotion={false}
        onAnimationDone={() => {
          setFrames(null);
          setTick((t) => t + 1);
        }}
        label={`Live carrom board. White has ${g.leftCount(0)} coins left, black has ${g.leftCount(1)}.`}
        maxSize={560}
      />
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>{source ? caption : 'Setting up the board…'}</span>
        <Button variant="ghost" className="min-h-[36px] px-3 text-sm" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
          {playing ? 'Pause' : 'Play animation'}
        </Button>
      </figcaption>
    </figure>
  );
}
