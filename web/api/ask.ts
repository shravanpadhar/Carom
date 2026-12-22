import { handleAsk } from './_lib/handlers.js';
import { getEnv } from './_lib/http.js';

export const POST = (req: Request) => handleAsk(req, getEnv());
export const OPTIONS = (req: Request) => handleAsk(req, getEnv());
