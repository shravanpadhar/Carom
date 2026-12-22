import { handleCommentary } from './_lib/handlers.js';
import { getEnv } from './_lib/http.js';

export const POST = (req: Request) => handleCommentary(req, getEnv());
export const OPTIONS = (req: Request) => handleCommentary(req, getEnv());
