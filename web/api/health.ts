import { handleHealth } from './_lib/handlers.js';
import { getEnv } from './_lib/http.js';

export const GET = () => handleHealth(getEnv());
