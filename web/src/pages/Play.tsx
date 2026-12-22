import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AimControls } from '../components/AimControls';
import { BoardCanvas, type WorldPointer } from '../components/BoardCanvas';
import { Button } from '../components/Button';
import { CommentaryCard } from '../components/CommentaryCard';
import { EndOfBoardDialog } from '../components/EndOfBoardDialog';
import { KeyboardHelp } from '../components/KeyboardHelp';
import { RulesDrawer } from '../components/RulesDrawer';
import { Scoreboard, queenText } from '../components/Scoreboard';
import { SegmentedControl, type Segment } from '../components/SegmentedControl';
import { ShotLog } from '../components/ShotLog';
import { ErrorState } from '../components/States';
import { useToast } from '../components/Toast';
import { TurnBanner } from '../components/TurnBanner';
import { GreedyBot, PolicyAgent, type Agent } from '../ai/bots';
import { loadModel, type ModelId } from '../ai/loadModel';
import { BASELINE_Y } from '../engine/constants';
import { strikerBlocked } from '../engine/board';
import { STRIKER_GRAB_RADIUS, firstContact, keyToAim, power01, slingshot, type Aim } from '../game/input';
import { describeShot, type LogEntry } from '../game/machine';
import { bodiesOf } from '../game/renderer';
import { useGame } from '../game/useGame';
import { CooldownError, explainShot, toCommentaryRequest, type CommentaryResponse, type Level } from '../lib/api';
import { store, useReducedMotion, useTitle } from '../lib/hooks';
import { useResults } from '../lib/results';

type Opp = ModelId | 'greedy';
type First = 'human' | 'ai' | 'random';

const OPPONENTS: Segment<Opp>[] = [
  { value: 'rookie', label: 'Rookie', description: 'An early checkpoint: it has just learned to pocket coins on a scattered board.' },
  { value: 'club', label: 'Club', description: 'A middle checkpoint that wins about half its boards against the weaker greedy bot.' },
  { value: 'champion', label: 'Champion', description: 'The checkpoint with the best rating after self-play.' },
  { value: 'greedy', label: 'Greedy bot', description: 'Not a learned AI: it tries 32 shots in its head and plays the best-looking one.' },
];
const NAMES: Record<Opp, string> = { rookie: 'Rookie', club: 'Club', champion: 'Champion', greedy: 'Greedy bot' };

export default function Play() {
  useTitle('Play');
  const toast = useToast();
  const reduced = useReducedMotion();
  const results = useResults();
  const placeholder = results.status === 'ready' && results.data.is_placeholder;

  const [opp, setOpp] = useState<Opp>(() => store.get<Opp>('sz.opp', 'champion'));
  const [first, setFirst] = useState<First>('random');
  const [agent, setAgent] = useState<Agent | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [started, setStarted] = useState(false);
  const [assist, setAssist] = useState(false);
  const [tab, setTab] = useState<'log' | 'rules'>('log');
  const [help, setHelp] = useState(false);
  const [showText, setShowText] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [hint, setHint] = useState(() => !store.get('sz.hint.seen', false));
  const [explain, setExplain] = useState<{ n: number; loading: boolean; data: CommentaryResponse | null; error: string | null } | null>(null);

  const g = useGame(agent);
  const { game, phase, aim, setAim } = g;

  // load the chosen opponent (models are fetched only on this page)
  useEffect(() => {
    store.set('sz.opp', opp);
    if (opp === 'greedy') {
      setAgent(new GreedyBot(32));
      return;
    }
    setAgent(null);
    setModelError(null);
    let live = true;
    loadModel(opp).then(
      (p) => live && setAgent(new PolicyAgent(p)),
      () => {
        if (!live) return;
        setModelError(opp);
        setOpp('greedy');
      },
    );
    return () => {
      live = false;
    };
  }, [opp, retry]);

  const startBoard = useCallback(() => {
    setStarted(true);
    setEndOpen(false);
    setExplain(null);
    g.start(first);
  }, [g, first]);

  // announce shot results and open the end dialog
  const lastN = useRef(0);
  useEffect(() => {
    const e = g.log[g.log.length - 1];
    if (!e || e.n === lastN.current) return;
    lastN.current = e.n;
    setAnnounce(describeShot(e));
  }, [g.log]);
  useEffect(() => {
    if (phase === 'over') setEndOpen(true);
  }, [phase]);

  // keyboard play
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input[type="text"], textarea, select, [role="radiogroup"], dialog')) return;
      if (e.key === 'Enter' && t.closest('button, a')) return;
      if (e.key === ' ' && t.closest('button, a, input')) return;
      const r = keyToAim(e.key, aim, e.shiftKey);
      if (r === null) return;
      if (r === 'help') {
        setHelp(true);
        return;
      }
      if (phase !== 'aiming') return;
      if (t.matches('input[type="range"]') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      if (r === 'shoot') g.shoot();
      else if (r === 'reset') g.reset();
      else setAim(r);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aim, phase, g, setAim]);

  // pointer: drag the striker along the baseline, or pull back (slingshot) to aim
  const drag = useRef<{ mode: 'move' | 'aim'; moved: boolean; aim: Aim } | null>(null);
  const onDown = (p: WorldPointer) => {
    if (phase !== 'aiming') return;
    if (hint) {
      setHint(false);
      store.set('sz.hint.seen', true);
    }
    const dx = p.x - g.placedX;
    const dy = p.y - BASELINE_Y;
    const near = Math.sqrt(dx * dx + dy * dy) < STRIKER_GRAB_RADIUS || Math.abs(dy) < 0.02;
    drag.current = { mode: near && Math.abs(dy) < 0.03 ? 'move' : 'aim', moved: false, aim };
  };
  const onMove = (p: WorldPointer) => {
    const d = drag.current;
    if (!d || phase !== 'aiming') return;
    if (d.mode === 'move') {
      d.aim = { ...d.aim, x: p.x };
      d.moved = true;
      setAim(d.aim);
      // switch to aiming once the pointer leaves the baseline strip downwards
      if (p.y < BASELINE_Y - 0.035) d.mode = 'aim';
      return;
    }
    const a = slingshot(g.placedX, p.x, p.y, d.aim);
    if (a) {
      d.aim = a;
      d.moved = true;
      setAim(a);
    }
  };
  const onUp = (p: WorldPointer) => {
    const d = drag.current;
    drag.current = null;
    if (!d || phase !== 'aiming' || p.type === 'cancel') return;
    if (d.mode === 'aim' && d.moved && p.type === 'touch') g.shoot(d.aim); // touch: release shoots
  };

  // explain this shot
  const onExplain = async (e: LogEntry) => {
    setExplain({ n: e.n, loading: true, data: null, error: null });
    try {
      const level: Level = opp === 'greedy' ? 'greedy' : opp;
      const data = await explainShot(toCommentaryRequest(e, level));
      if (data.rate_limited) toast('Explanations are resting for a minute. Try again shortly.');
      setExplain({ n: e.n, loading: false, data, error: null });
    } catch (err) {
      if (err instanceof CooldownError) {
        toast(`One explanation every few seconds. Try again in ${Math.ceil(err.waitMs / 1000)} s.`);
        setExplain(null);
      } else {
        setExplain({ n: e.n, loading: false, data: { text: describeShot(e), source: 'template' }, error: null });
      }
    }
  };

  const settled = useMemo(() => bodiesOf(game.x, game.y, game.active), [game, g.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const aimingNow = phase === 'aiming';
  const blocked = aimingNow && strikerBlocked(0, g.placedX, game.x, game.y, game.active);
  const ghost = aimingNow && assist ? firstContact(g.placedX, BASELINE_Y, aim.angle, game.x, game.y, game.active) : null;
  const opponentName = NAMES[opp];
  const boardLabel = `Carrom board. You have ${game.leftCount(0)} white coins left, ${opponentName} has ${game.leftCount(1)} black coins left. Queen: ${queenText(game)}. ${
    aimingNow ? `Striker at ${(g.placedX * 100).toFixed(0)} centimetres, aiming ${aim.angle.toFixed(0)} degrees at ${aim.power.toFixed(1)} metres per second.` : ''
  }`;
  const lastLog = g.log[g.log.length - 1];

  return (
    <div className="mx-auto max-w-6xl px-2 pb-16 pt-6 sm:px-6">
      <h1 className="sr-only">Play carrom against the AI</h1>
      <div aria-live="polite" className="sr-only">{announce}</div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between px-2 sm:px-0">
            <TurnBanner phase={started ? phase : 'setup'} waitingForModel={!agent} opponentName={opponentName} />
            <button type="button" onClick={() => setHelp(true)} className="min-h-[44px] rounded-ctl px-3 text-sm text-muted hover:text-ink">
              Shortcuts <kbd className="num ml-1 rounded-[4px] border border-line px-1 text-xs">?</kbd>
            </button>
          </div>
          <div className="relative">
            <BoardCanvas
              bodies={settled}
              frames={g.frames}
              onAnimationDone={g.animationDone}
              reducedMotion={reduced}
              striker={aimingNow ? { x: g.placedX, y: BASELINE_Y, blocked } : null}
              aim={aimingNow ? { x: g.placedX, y: BASELINE_Y, dir: (aim.angle * Math.PI) / 180, power: power01(aim.power), ghost } : null}
              label={boardLabel}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              className="px-2 sm:px-0"
            />
            {hint && started && aimingNow && (
              <div className="pointer-events-none absolute inset-x-6 bottom-6 rounded-card border border-line bg-surface/95 px-4 py-3 text-sm sm:hidden">
                Drag the striker sideways to place it. Then pull back from it like a slingshot and let go to shoot.
              </div>
            )}
          </div>
          {lastLog && lastLog.result.foul && (
            <p className="mt-2 flex items-center gap-2 px-2 text-sm text-danger sm:px-0">
              <svg width="12" height="12" viewBox="0 0 10 10" aria-hidden><path d="M5 0 10 9H0Z" fill="currentColor" /></svg>
              Foul on shot {lastLog.n}: the striker went into a pocket.
            </p>
          )}
          <div className="mt-4 px-2 sm:px-0">
            {started ? (
              <AimControls aim={aim} onChange={setAim} onShoot={() => g.shoot()} disabled={!aimingNow} assist={assist} onAssist={setAssist} />
            ) : (
              <p className="text-muted">Choose an opponent and who breaks, then start the board.</p>
            )}
          </div>
          {explain && <div className="mt-4 px-2 sm:px-0"><CommentaryCard {...explain} /></div>}
          <div className="mt-4 px-2 sm:px-0">
            <button type="button" className="link text-sm text-muted" aria-expanded={showText} onClick={() => setShowText((v) => !v)}>
              {showText ? 'Hide board as text' : 'Show board as text'}
            </button>
            {showText && <p className="mt-2 text-sm">{boardLabel}</p>}
          </div>
        </div>

        <aside className="grid content-start gap-5 px-2 sm:px-0">
          <SegmentedControl name="opp" label="Opponent" value={opp} options={OPPONENTS} onChange={setOpp} />
          {modelError && (
            <ErrorState title="The AI couldn’t load. You can still play the Greedy bot." onRetry={() => { setOpp(modelError as Opp); setRetry((r) => r + 1); }}>
              {placeholder
                ? 'Training hasn’t finished yet, so the Rookie, Club and Champion checkpoints aren’t published. The Greedy bot is ready now.'
                : 'Check your connection and retry.'}
            </ErrorState>
          )}
          {!agent && !modelError && opp !== 'greedy' && <p className="text-sm text-ai" role="status">Warming up the AI… you can already place the striker.</p>}
          <SegmentedControl<First>
            name="first" label="Who breaks first" value={first} onChange={setFirst}
            options={[{ value: 'human', label: 'You' }, { value: 'ai', label: 'AI' }, { value: 'random', label: 'Random' }]}
          />
          <Button onClick={startBoard} variant={started ? 'secondary' : 'primary'}>{started ? 'Restart board' : 'Start board'}</Button>
          <div className="rounded-card border border-line bg-surface p-4">
            <Scoreboard game={game} opponentName={opponentName} />
          </div>
          <div className="rounded-card border border-line bg-surface">
            <div role="tablist" aria-label="Side panel" className="flex border-b border-line">
              {(['log', 'rules'] as const).map((t) => (
                <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} type="button" onClick={() => setTab(t)}
                  className={`min-h-[44px] flex-1 text-sm ${tab === t ? 'border-b-2 border-accent text-ink' : 'text-muted hover:text-ink'}`}>
                  {t === 'log' ? 'Shot log' : 'Rules'}
                </button>
              ))}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="p-4">
              {tab === 'log' ? <ShotLog log={g.log} onExplain={onExplain} explainingN={explain?.loading ? explain.n : null} /> : <RulesDrawer />}
            </div>
          </div>
        </aside>
      </div>
      <KeyboardHelp open={help} onClose={() => setHelp(false)} />
      <EndOfBoardDialog open={endOpen} winner={game.winner} log={g.log} onAgain={startBoard} onClose={() => setEndOpen(false)} opponentName={opponentName} />
    </div>
  );
}
