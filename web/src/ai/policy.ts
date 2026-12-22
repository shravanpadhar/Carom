/** Tiny MLP forward pass from exported JSON weights (mirror of opponents.MLP in Python). */
import { z } from 'zod';

export const ModelSchema = z.object({
  schema_version: z.literal(1),
  id: z.string(),
  obs_dim: z.number().int().positive(),
  act_dim: z.literal(3),
  obs_norm: z.object({
    mean: z.array(z.number()),
    var: z.array(z.number()),
    clip: z.number(),
    epsilon: z.number(),
  }),
  layers: z
    .array(
      z.object({
        W: z.array(z.array(z.number())),
        b: z.array(z.number()),
        activation: z.enum(['tanh', 'relu', 'none']),
      }),
    )
    .min(1),
  action_squash: z.literal('clip'),
  trained_shots: z.number(),
});
export type ModelJson = z.infer<typeof ModelSchema>;

interface Layer {
  W: Float64Array; // row-major [out][in]
  b: Float64Array;
  out: number;
  inp: number;
  act: 'tanh' | 'relu' | 'none';
}

export class Policy {
  readonly id: string;
  readonly trainedShots: number;
  private layers: Layer[];
  private mean: Float64Array;
  private std: Float64Array;
  private clip: number;
  private obsDim: number;

  constructor(m: ModelJson) {
    const parsed = ModelSchema.parse(m);
    this.id = parsed.id;
    this.trainedShots = parsed.trained_shots;
    this.obsDim = parsed.obs_dim;
    if (parsed.obs_norm.mean.length !== this.obsDim || parsed.obs_norm.var.length !== this.obsDim) {
      throw new Error('obs_norm size mismatch');
    }
    this.mean = Float64Array.from(parsed.obs_norm.mean);
    this.std = Float64Array.from(parsed.obs_norm.var, (v) => Math.sqrt(v + parsed.obs_norm.epsilon));
    this.clip = parsed.obs_norm.clip;
    let prev = this.obsDim;
    this.layers = parsed.layers.map((l) => {
      const out = l.W.length;
      const inp = l.W[0]?.length ?? 0;
      if (inp !== prev || l.b.length !== out) throw new Error('layer shape mismatch');
      prev = out;
      const W = new Float64Array(out * inp);
      l.W.forEach((row, r) => row.forEach((v, c) => (W[r * inp + c] = v)));
      return { W, b: Float64Array.from(l.b), out, inp, act: l.activation };
    });
    if (prev !== 3) throw new Error('policy must output 3 actions');
  }

  /** Deterministic action (Gaussian mean), clipped to [-1, 1]. Input is the RAW observation. */
  act(obs: ArrayLike<number>): [number, number, number] {
    let h = new Float64Array(this.obsDim);
    for (let i = 0; i < this.obsDim; i++) {
      const v = (obs[i] - this.mean[i]) / this.std[i];
      h[i] = v < -this.clip ? -this.clip : v > this.clip ? this.clip : v;
    }
    for (const l of this.layers) {
      const o = new Float64Array(l.out);
      for (let r = 0; r < l.out; r++) {
        let s = 0;
        const base = r * l.inp;
        for (let c = 0; c < l.inp; c++) s += l.W[base + c] * h[c];
        s += l.b[r];
        o[r] = l.act === 'tanh' ? Math.tanh(s) : l.act === 'relu' ? Math.max(0, s) : s;
      }
      h = o;
    }
    const c = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v);
    return [c(h[0]), c(h[1]), c(h[2])];
  }
}
