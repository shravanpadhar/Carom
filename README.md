# StrikerZero: a carrom AI that learned from scratch

<!-- Replace with the hero GIF after ingest: web/public/media/hero.gif -->
![StrikerZero board](web/public/og-image.png)

**Live demo:** _add the Vercel URL here after the first deploy_

## In 30 seconds

StrikerZero is a reinforcement learning agent that learned carrom with no human games and no
hand-written strategy. It saw only the positions of the coins and, at the end of each board,
whether it won. A custom 2D physics engine, a curriculum of easier boards, and self-play against
its own past versions did the rest. The trained policy is a tiny neural network (about 100 KB)
that runs in your browser, so you can play against it with no server doing the thinking.

## Results

Results are **pending**: they appear here after the evaluation notebook runs on Kaggle and
`scripts/ingest_artifacts.py` copies `results.json` into the repo. This README never shows
numbers that weren't produced by that notebook. The tables are generated into
[`docs/results.md`](docs/results.md).

| Matchup | Win rate (95% CI) |
| --- | --- |
| Champion vs Random | _pending_ |
| Champion vs Greedy (k=32) | _pending_ |
| Champion vs Club | _pending_ |

## How it works

```
Kaggle notebook (free CPU)                      Visitor's browser
  Python physics (Numba)  ─┐                      React UI + Canvas board
  Rules R1–R14             ├─ PPO self-play ──►   TypeScript physics (same numbers)
  Gymnasium env            │  + curriculum        Tiny policy network (JSON)
  Bots: Random, Greedy    ─┘        │                     │  "Explain this shot"
                                    ▼                     ▼
                     results.json, models, replays   Vercel Functions ─► Gemini → Groq → template
```

- **Physics** (`sim/strikerzero/physics.py`, `web/src/engine/physics.ts`): circles, friction,
  restitution, sub-stepped collisions, corner pockets. Constants live in one JSON file shared
  by both languages; parity tests check they agree to under 1 µm.
- **Rules** (`docs/rules.md`): fouls, the queen and its cover, penalties, the draw cap.
- **Environment** (`docs/env-spec.md`): 121 observations from the shooter's side, 3 continuous
  actions (striker position, angle, power), execution noise, a sparse win/loss reward with shaping
  that fades to zero.
- **Training** (`sim/scripts/train.py`): SB3 PPO, MLP [128,128], curriculum S0–S3 with automatic
  promotion, a prioritized pool of past snapshots, checkpoints every 250k shots, clean stop before
  Kaggle's 12 h limit and automatic resume.
- **Evaluation** (`sim/scripts/eval_panel.py`): fixed seeds, 400 boards per matchup, Wilson
  intervals, Bradley–Terry Elo anchored at Random = 1000, ablations.
- **Web** (`web/`): Vite, React, TypeScript, Tailwind. Pages: Home, Play, Lab, About.
- **Commentary** (`web/api/`): optional plain-English explanations from a free LLM API, with
  rate limits, caching, and a template fallback, so the site works with no keys at all.

## Reproduce

Nothing heavy runs on your own computer. All training runs on Kaggle's free CPUs.

1. Push this repo to GitHub and replace `YOUR_GITHUB_USER` in `tools/make_notebooks.py`, then run
   `python tools/make_notebooks.py` to refresh the notebooks.
2. On Kaggle, import `notebooks/01_sanity_check.ipynb` and run it (about 10 minutes). It runs the
   tests and prints simulation speed and bot results.
3. Import `notebooks/02_train_selfplay.ipynb`. Set `SEED` and `ABLATION` in the settings cell and
   choose **Save & Run All (Commit)**. Run seeds 0, 1, 2 for the full run, plus one seed each for
   the ablations. A run stops itself at 11 h; add the previous version's output as input and
   commit again to resume.
4. Import `notebooks/03_eval_export.ipynb`, add all training outputs as inputs, and commit it.
   Download `artifacts.zip` into `artifacts/incoming/`.
5. Run `python sim/scripts/ingest_artifacts.py`. It checks every file, then copies models,
   replays, media and `results.json` into `web/public/` and writes `docs/results.md`.

Local checks (light):

```
pip install -e "sim[test,fast]" && pytest -q sim/tests
cd web && npm ci && npm test && npm run build
```

## Deploy (free, no card)

Create a Vercel project from the GitHub repo with **Root Directory = `web`**. Add environment
variables in Vercel (names in `.env.example`): `GEMINI_API_KEY`, `GROQ_API_KEY`, optional model
names, `ALLOWED_ORIGINS`. Keys never go in code, in Git, or in variables starting with `VITE_`.
Without keys the site still works and uses template commentary.

## Limitations

- The physics is a 2D approximation: no spin, no coin jumps, constant friction.
- A few dimensions (coin diameter, baseline offset) are approximate; see `constants.json`.
- Rules follow a simplified reading of the Laws of Carrom; interpretations are in `docs/rules.md`.
- The agent plays one board at a time, not a full match to 25 points.

## Credits

Board dimensions from the Laws of Carrom (International Carrom Federation, as published by
national federations). Built with Stable-Baselines3, Gymnasium, Numba, React, Vite, Tailwind and
Recharts. MIT licence.
