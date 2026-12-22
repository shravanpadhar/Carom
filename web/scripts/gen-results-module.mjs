// Writes api/_lib/results.generated.ts from public/data/results.json so Vercel Functions
// never need a runtime JSON import. Runs before dev/build/test; the output is committed.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = JSON.parse(readFileSync(resolve(root, 'public/data/results.json'), 'utf8'));
const out = `// GENERATED from public/data/results.json by scripts/gen-results-module.mjs. Do not edit.\nconst results = ${JSON.stringify(json, null, 1)};\nexport default results;\n`;
const target = resolve(root, 'api/_lib/results.generated.ts');
let prev = '';
try { prev = readFileSync(target, 'utf8'); } catch { /* first run */ }
if (prev !== out) writeFileSync(target, out);
