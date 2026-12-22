/**
 * Canvas board renderer. The static board (frame, birch surface with grain,
 * markings, pockets) is drawn once to an offscreen canvas; each frame only
 * redraws the pieces and the aim guide. Scaled for devicePixelRatio.
 */
import {
  BASELINE_HALF_LEN, BASELINE_Y, COIN_R, HALF, N_BODIES, POCKETS, POCKET_R, QUEEN, RADII,
} from '../engine/constants';

export interface AimView {
  /** striker centre, world metres */
  x: number;
  y: number;
  /** world-frame direction in radians */
  dir: number;
  /** 0..1 */
  power: number;
  /** first contact point of the striker centre, if aim assist is on */
  ghost?: { x: number; y: number } | null;
  colour?: string;
}

export interface BoardView {
  /** [x, y, active] * 20, world metres */
  bodies: ArrayLike<number>;
  /** striker placed but not yet shot (aiming) */
  striker?: { x: number; y: number; blocked?: boolean } | null;
  aim?: AimView | null;
  opacity?: number;
}

const C = {
  frame: '#6B3F1F',
  frameDark: '#4E2D15',
  board: '#E8D2A6',
  lines: '#8A2E2A',
  white: '#F4EEDF',
  whiteRing: '#CFC6B2',
  black: '#1D1B18',
  blackRing: '#6A655B',
  queen: '#C62F45',
  queenRing: '#F2A2AE',
  striker: '#E9E4D7',
  brass: '#C9962E',
  pocket: '#17120C',
};

export class BoardRenderer {
  private ctx: CanvasRenderingContext2D;
  private staticLayer: HTMLCanvasElement | null = null;
  private size = 0;
  private dpr = 1;
  frame = 0;
  scale = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d unavailable');
    this.ctx = ctx;
  }

  resize(cssSize: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (Math.abs(cssSize - this.size) < 0.5 && dpr === this.dpr && this.staticLayer) return;
    this.size = cssSize;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssSize * dpr);
    this.canvas.height = Math.round(cssSize * dpr);
    this.canvas.style.width = `${cssSize}px`;
    this.canvas.style.height = `${cssSize}px`;
    this.frame = cssSize * 0.055;
    this.scale = (cssSize - 2 * this.frame) / (2 * HALF);
    this.staticLayer = this.drawStatic();
  }

  /** world metres -> css px */
  toPx(x: number, y: number): [number, number] {
    return [this.frame + (x + HALF) * this.scale, this.frame + (HALF - y) * this.scale];
  }

  /** css px -> world metres */
  toWorld(px: number, py: number): [number, number] {
    return [(px - this.frame) / this.scale - HALF, HALF - (py - this.frame) / this.scale];
  }

  private drawStatic(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.canvas.width;
    cv.height = this.canvas.height;
    const g = cv.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    const S = this.size;
    const f = this.frame;
    // frame (rosewood) with a soft bevel
    const fr = g.createLinearGradient(0, 0, S, S);
    fr.addColorStop(0, '#7A4824');
    fr.addColorStop(1, C.frameDark);
    g.fillStyle = fr;
    roundRect(g, 0, 0, S, S, S * 0.02);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1;
    g.strokeRect(f - 0.5, f - 0.5, S - 2 * f + 1, S - 2 * f + 1);
    // birch surface with grain (deterministic)
    g.fillStyle = C.board;
    g.fillRect(f, f, S - 2 * f, S - 2 * f);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.save();
    g.beginPath();
    g.rect(f, f, S - 2 * f, S - 2 * f);
    g.clip();
    for (let i = 0; i < 70; i++) {
      const y0 = f + rnd() * (S - 2 * f);
      g.strokeStyle = `rgba(150, 110, 60, ${0.04 + rnd() * 0.07})`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      g.beginPath();
      g.moveTo(f, y0);
      for (let x = f; x <= S - f; x += S / 24) g.lineTo(x, y0 + Math.sin(x * 0.013 + i) * (2 + rnd() * 3));
      g.stroke();
    }
    const vign = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.75);
    vign.addColorStop(0, 'rgba(255,240,210,0.10)');
    vign.addColorStop(1, 'rgba(90,50,20,0.16)');
    g.fillStyle = vign;
    g.fillRect(f, f, S - 2 * f, S - 2 * f);
    g.restore();

    const k = this.scale;
    g.strokeStyle = C.lines;
    g.fillStyle = C.lines;
    const lw = Math.max(1, S / 480);
    g.lineWidth = lw;
    // base lines on all four sides (two parallel lines + end circles)
    const yb = Math.abs(BASELINE_Y);
    const half = BASELINE_HALF_LEN;
    for (let side = 0; side < 4; side++) {
      g.save();
      g.translate(S / 2, S / 2);
      g.rotate((side * Math.PI) / 2);
      const yo = yb * k;
      const w = COIN_R * k;
      g.beginPath();
      g.moveTo(-half * k + w, yo - w);
      g.lineTo(half * k - w, yo - w);
      g.moveTo(-half * k + w, yo + w);
      g.lineTo(half * k - w, yo + w);
      g.stroke();
      for (const sx of [-half * k + w, half * k - w]) {
        g.beginPath();
        g.arc(sx, yo, w, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(sx, yo, w * 0.62, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    // diagonal arrows from the corners
    for (const [px, py] of POCKETS) {
      const [ax, ay] = this.toPx(px * 0.86, py * 0.86);
      const [bx, by] = this.toPx(px * 0.45, py * 0.45);
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
      const ang = Math.atan2(by - ay, bx - ax);
      const h = S * 0.014;
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx - h * Math.cos(ang - 0.5), by - h * Math.sin(ang - 0.5));
      g.moveTo(bx, by);
      g.lineTo(bx - h * Math.cos(ang + 0.5), by - h * Math.sin(ang + 0.5));
      g.stroke();
    }
    // centre circles
    const [cx, cy] = this.toPx(0, 0);
    g.beginPath();
    g.arc(cx, cy, 0.085 * k, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, COIN_R * k * 1.05, 0, Math.PI * 2);
    g.stroke();
    // pockets
    for (const [px, py] of POCKETS) {
      const [x, y] = this.toPx(px, py);
      const r = POCKET_R * k;
      const pg = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      pg.addColorStop(0, '#050403');
      pg.addColorStop(1, C.pocket);
      g.fillStyle = pg;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(60,35,15,0.8)';
      g.stroke();
    }
    return cv;
  }

  draw(view: BoardView): void {
    const g = this.ctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.size, this.size);
    if (this.staticLayer) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(this.staticLayer, 0, 0);
      g.restore();
    }
    g.globalAlpha = view.opacity ?? 1;
    const b = view.bodies;
    for (let i = 1; i < N_BODIES; i++) {
      if (b[i * 3 + 2] > 0.5) this.piece(i, b[i * 3], b[i * 3 + 1]);
    }
    if (b[2] > 0.5) this.piece(0, b[0], b[1]);
    g.globalAlpha = 1;
    if (view.aim) this.aim(view.aim);
    if (view.striker) this.piece(0, view.striker.x, view.striker.y, view.striker.blocked);
  }

  private piece(i: number, wx: number, wy: number, blocked = false): void {
    const g = this.ctx;
    const [x, y] = this.toPx(wx, wy);
    const r = RADII[i] * this.scale;
    // soft contact shadow
    g.fillStyle = 'rgba(60, 35, 10, 0.28)';
    g.beginPath();
    g.arc(x + r * 0.12, y + r * 0.18, r, 0, Math.PI * 2);
    g.fill();
    let fill = C.white;
    if (i === 0) fill = C.striker;
    else if (i === QUEEN) fill = C.queen;
    else if (i >= 10) fill = C.black;
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = Math.max(1, r * 0.12);
    if (i === 0) {
      g.strokeStyle = blocked ? '#E5604E' : C.brass;
      g.beginPath();
      g.arc(x, y, r * 0.8, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = C.brass;
      g.beginPath();
      g.arc(x, y, r * 0.18, 0, Math.PI * 2);
      g.fill();
    } else if (i === QUEEN) {
      g.strokeStyle = C.queenRing;
      g.beginPath();
      g.arc(x, y, r * 0.55, 0, Math.PI * 2);
      g.stroke();
    } else if (i < 10) {
      // white: two solid concentric rings
      g.strokeStyle = C.whiteRing;
      g.beginPath();
      g.arc(x, y, r * 0.72, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(x, y, r * 0.36, 0, Math.PI * 2);
      g.stroke();
    } else {
      // black: ring of dots (pattern differs, not just colour)
      g.fillStyle = C.blackRing;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.11, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }

  private aim(a: AimView): void {
    const g = this.ctx;
    const [sx, sy] = this.toPx(a.x, a.y);
    const len = (0.12 + a.power * 0.42) * this.scale;
    const ex = sx + Math.cos(a.dir) * len;
    const ey = sy - Math.sin(a.dir) * len;
    g.save();
    g.strokeStyle = a.colour ?? 'rgba(224, 164, 58, 0.95)';
    g.lineWidth = Math.max(1.5, this.size / 300);
    g.setLineDash([6, 6]);
    g.beginPath();
    g.moveTo(sx, sy);
    if (a.ghost) {
      const [gx, gy] = this.toPx(a.ghost.x, a.ghost.y);
      g.lineTo(gx, gy);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.arc(gx, gy, RADII[0] * this.scale, 0, Math.PI * 2);
      g.stroke();
    } else {
      g.lineTo(ex, ey);
      g.stroke();
    }
    g.restore();
  }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Flatten game arrays into the renderer's [x, y, active] layout. */
export function bodiesOf(x: ArrayLike<number>, y: ArrayLike<number>, active: ArrayLike<number>): Float64Array {
  const out = new Float64Array(N_BODIES * 3);
  for (let i = 0; i < N_BODIES; i++) {
    out[i * 3] = x[i];
    out[i * 3 + 1] = y[i];
    out[i * 3 + 2] = active[i];
  }
  return out;
}
