import { z } from 'zod';

const count = z.number().int().min(0).max(9);
const side = z.object({ own_left: count, opp_left: count, queen_on_board: z.boolean() }).strict();

export const CommentarySchema = z
  .object({
    shooter: z.enum(['ai', 'human']),
    level: z.enum(['rookie', 'club', 'champion', 'greedy']),
    shot: z.object({ x: z.number().min(-1).max(1), angle_deg: z.number().min(0).max(180), power: z.number().min(0).max(1) }).strict(),
    result: z
      .object({
        pocketed_own: count,
        pocketed_opponent: count,
        queen: z.enum(['none', 'pocketed_pending_cover', 'covered', 'returned']),
        striker_pocketed: z.boolean(),
        foul: z.boolean(),
        turn_continues: z.boolean(),
      })
      .strict(),
    board_before: side,
    board_after: side,
  })
  .strict();
export type Commentary = z.infer<typeof CommentarySchema>;

export const AskSchema = z.object({ question: z.string().trim().min(3).max(300) }).strict();

export const LIMITS = { commentaryBytes: 2048, askBytes: 1024 };
