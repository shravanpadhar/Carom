# Decisions log

Short notes on design decisions and why. Newest at the bottom.

## Phase 0–6 (initial build, 2026-12-22)
- **Constants in one JSON** (`sim/strikerzero/constants.json`); `web/src/engine/constants.json` is a byte-identical copy checked by tests in both languages. Avoids Python/TS drift.
- **Dimensions**: 74 cm surface, 4.45 cm pockets, 4.13 cm / 15 g striker are from the Laws of Carrom (ICF) as published by national federations. Coin 3.18 cm and the 10.15 cm baseline offset are approximate (not confirmed from an official ICF PDF); recorded in `constants.json`.
- **Collision pair order**: for each body moving at the start of the collision phase, check every other active body (skip pairs of two resting bodies). Same order in Python and TS. Much faster late in a shot.
- **Physics fixtures use velocities, not angles**: trig (`cos`/`sin`) can differ by 1 ulp between libm and V8, so physics parity is tested from velocity inputs; action mapping is tested separately with a looser tolerance.
- **Replays store executed velocities** (after noise) so the browser re-simulates them exactly without sharing a random number generator.
- **Coin returns use a grid spiral search** (no trig) so returned positions match exactly.
- **Rules interpretations** (confirm in `docs/rules.md`): own coins and queen pocketed on a foul shot come back; finishing before the queen is covered returns the last coin (no board loss); a shot completing both sides goes to the shooter.
- **S0 practice flag** (`Game.practice`): only the shooter's side counts, so the absent opponent coins don't make the opponent "win".
- **GreedyBot** uses ghost-ball cut-shot candidates (75%) plus random ones, and chases the queen when ≤ 2 own coins are left; without this, Greedy-weak drew ~40% of boards vs Random by repeatedly sinking its last coin before the queen.
- **CI installs Numba**: pure-Python simulation is ~25 shots/s on the dev laptop, so the 200-board Greedy-vs-Random test runs with Numba in CI (~3,000 shots/s per core). Locally without Numba the test runs 20 boards.
- **Snapshots and the mirror opponent run as numpy MLPs** (the export JSON), not torch, so SubprocVecEnv workers stay light.
- **Model JSON rounded to 6 decimals** (~300 KB raw, ~110 KB gzip, served gzipped by Vercel). Policy parity fixtures are computed from the rounded model.
- **`--max-hours`** in `train.py`: Kaggle discards the outputs of a commit that hits the 12 h limit, so training stops cleanly at 11 h with a checkpoint and resumes in the next version.
- **Training curve CI band**: pooled Wilson 95% CI over all boards from the 3 seeds at each checkpoint (mean line = mean of per-seed win rates).

## Phases 7–11 (web app and API, 2026-12-22)
- **Canvas 2D board** with a static offscreen layer (wood, lines, pockets) and DPR scaling; coins redrawn per frame. No WebGL needed.
- **Recharts only on /lab** (separate `charts` chunk, ~160 KB gzip) so Home and Play stay light (~28 KB gzip shared JS).
- **Greedy bot fallback**: when the trained models aren't published yet, Play offers the Greedy bot and says so plainly; the Home hero shows Greedy vs Greedy with an honest caption.
- **The human shoots without noise; the AI shoots with training noise**, so the browser AI plays exactly like it was evaluated.
- **Results reach the API as a generated TS module** (`api/_lib/results.generated.ts`, written by `scripts/gen-results-module.mjs` before dev/build/test) instead of a runtime JSON import, which is fragile in Vercel Functions.
- **Dev API middleware** in `vite.config.ts` serves `api/*.ts` during `npm run dev` and loads `.env.local` server-side only.
- **LLM chain** Gemini (OpenAI-compatible endpoint) → Groq → template, 8 s timeouts, LRU cache, per-IP (10/min, 60/day) and global daily caps, and a check that rejects replies containing digits not in the facts.
- **E2E** runs Playwright against `vite preview`; locally `PW_CHANNEL=chrome npm run e2e` uses the installed Chrome instead of downloading browsers.
- **OG image** drawn by `tools/make_og_image.py` (opening layout, no metrics).

## Pending (owner runs)
- Notebook 01 output (shots/s on Kaggle, bot results): _paste here_.
- Lighthouse scores: _Phase 11, recorded after the Vercel preview exists_.
- LLM model IDs chosen: _Phase 10, after the owner creates keys_.
