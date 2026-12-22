import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BoardRenderer, type AimView } from '../game/renderer';

export interface WorldPointer {
  x: number;
  y: number;
  type: string;
  id: number;
}

interface Props {
  /** settled board: [x, y, active] * 20 */
  bodies: Float64Array;
  /** if set, these frames are played back (1/60 s each), then onAnimationDone fires */
  frames?: Float64Array[] | null;
  onAnimationDone?: () => void;
  reducedMotion?: boolean;
  speed?: number;
  striker?: { x: number; y: number; blocked?: boolean } | null;
  aim?: AimView | null;
  label: string;
  onPointerDown?: (p: WorldPointer) => void;
  onPointerMove?: (p: WorldPointer) => void;
  onPointerUp?: (p: WorldPointer) => void;
  className?: string;
  maxSize?: number;
}

/** Square, DPR-aware canvas board. role="img" with a live-updating label. */
export function BoardCanvas({
  bodies, frames, onAnimationDone, reducedMotion, speed = 1, striker, aim, label,
  onPointerDown, onPointerMove, onPointerUp, className = '', maxSize = 720,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<BoardRenderer | null>(null);
  const [size, setSize] = useState(0);
  const anim = useRef<{ frames: Float64Array[]; t0: number; raf: number } | null>(null);
  const doneRef = useRef(onAnimationDone);
  doneRef.current = onAnimationDone;
  const live = useRef({ bodies, striker, aim });
  live.current = { bodies, striker, aim };

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(Math.min(el.clientWidth, maxSize)));
    ro.observe(el);
    setSize(Math.min(el.clientWidth, maxSize));
    return () => ro.disconnect();
  }, [maxSize]);

  useEffect(() => {
    if (!canvas.current || size <= 0) return;
    try {
      renderer.current ??= new BoardRenderer(canvas.current);
    } catch {
      return; // no canvas support (tests): the aria label still describes the board
    }
    renderer.current.resize(size);
    if (!anim.current) renderer.current.draw({ bodies, striker, aim });
  }, [size, bodies, striker, aim]);

  useEffect(() => {
    const r = renderer.current;
    if (!frames || !frames.length) return;
    if (!r || reducedMotion) {
      // reduced motion: jump to the end with a short fade
      if (r) {
        let a = 0;
        const fade = () => {
          a = Math.min(1, a + 0.12);
          r.draw({ bodies: frames[frames.length - 1], opacity: a });
          if (a < 1) requestAnimationFrame(fade);
          else doneRef.current?.();
        };
        requestAnimationFrame(fade);
      } else doneRef.current?.();
      return;
    }
    const state = { frames, t0: performance.now(), raf: 0 };
    anim.current = state;
    const step = (now: number) => {
      const idx = Math.max(0, Math.floor(((now - state.t0) / (1000 / 60)) * speed));
      const f = frames[Math.min(idx, frames.length - 1)];
      r.draw({ bodies: f });
      if (idx >= frames.length - 1) {
        anim.current = null;
        doneRef.current?.();
        return;
      }
      state.raf = requestAnimationFrame(step);
    };
    state.raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(state.raf);
      anim.current = null;
    };
  }, [frames, reducedMotion, speed]);

  const toWorld = (e: React.PointerEvent): WorldPointer | null => {
    const r = renderer.current;
    const c = canvas.current;
    if (!r || !c) return null;
    const rect = c.getBoundingClientRect();
    const [x, y] = r.toWorld(e.clientX - rect.left, e.clientY - rect.top);
    return { x, y, type: e.pointerType, id: e.pointerId };
  };

  return (
    <div ref={wrap} className={`w-full ${className}`}>
      <div className="relative mx-auto rounded-[14px] board-glow" style={{ width: size || '100%', aspectRatio: '1 / 1' }}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={label}
          className="block touch-none rounded-[14px]"
          style={{ width: size, height: size }}
          onPointerDown={(e) => {
            const p = toWorld(e);
            if (!p || !onPointerDown) return;
            (e.target as HTMLCanvasElement).setPointerCapture?.(e.pointerId);
            onPointerDown(p);
          }}
          onPointerMove={(e) => {
            const p = toWorld(e);
            if (p && onPointerMove) onPointerMove(p);
          }}
          onPointerUp={(e) => {
            const p = toWorld(e);
            if (p && onPointerUp) onPointerUp(p);
          }}
          onPointerCancel={(e) => {
            const p = toWorld(e);
            if (p && onPointerUp) onPointerUp({ ...p, type: 'cancel' });
          }}
        />
      </div>
    </div>
  );
}
