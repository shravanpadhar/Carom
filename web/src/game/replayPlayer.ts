/** Load replay JSON (recorded on Kaggle) and re-simulate it shot by shot with the TS engine. */
import { z } from 'zod';
import { Game, type GameDict, type ShotResult } from '../engine/rules';

const ShotSchema = z.object({
  player: z.number(),
  striker_x: z.number(),
  vx: z.number(),
  vy: z.number(),
  pocketed: z.array(z.number()),
  left: z.tuple([z.number(), z.number()]),
});
export const ReplaySchema = z.object({
  schema_version: z.literal(1),
  name: z.string(),
  players: z.tuple([z.string(), z.string()]),
  initial: z.record(z.unknown()),
  shots: z.array(ShotSchema.passthrough()),
  final: z.object({ winner: z.number().nullable(), left: z.tuple([z.number(), z.number()]) }).passthrough(),
});
export type Replay = z.infer<typeof ReplaySchema>;

export const IndexSchema = z.array(z.object({
  file: z.string(), matchup: z.string(), players: z.tuple([z.string(), z.string()]), winner: z.number().nullable(), shots: z.number(),
}));
export type ReplayIndex = z.infer<typeof IndexSchema>;

export async function loadReplayIndex(): Promise<ReplayIndex> {
  const r = await fetch('/replays/index.json');
  if (!r.ok) throw new Error('no replays');
  return IndexSchema.parse(await r.json());
}

export async function loadReplay(file: string): Promise<Replay> {
  if (!/^[a-z0-9_]+\.json$/.test(file)) throw new Error('bad replay name');
  const r = await fetch(`/replays/${file}`);
  if (!r.ok) throw new Error(`replay ${file}: HTTP ${r.status}`);
  return ReplaySchema.parse(await r.json());
}

export class ReplayCursor {
  game: Game;
  index = 0;
  constructor(public replay: Replay) {
    this.game = Game.fromDict(replay.initial as unknown as GameDict);
  }
  get done(): boolean {
    return this.index >= this.replay.shots.length;
  }
  /** Play the next recorded shot. Returns the result (with frames) and whether it matched the recording. */
  next(recordFrames = true): { result: ShotResult; matches: boolean } | null {
    if (this.done) return null;
    const s = this.replay.shots[this.index++];
    const result = this.game.applyVelocityShot(s.striker_x, s.vx, s.vy, recordFrames);
    const matches =
      JSON.stringify(result.pocketed) === JSON.stringify(s.pocketed) &&
      this.game.leftCount(0) === s.left[0] && this.game.leftCount(1) === s.left[1];
    return { result, matches };
  }
  restart(): void {
    this.game = Game.fromDict(this.replay.initial as unknown as GameDict);
    this.index = 0;
  }
}
