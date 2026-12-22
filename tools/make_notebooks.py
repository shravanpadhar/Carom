"""Generate notebooks/*.ipynb (keeps them small, reviewable and in sync with the scripts)."""
import json
from pathlib import Path

REPO = "https://github.com/YOUR_GITHUB_USER/strikerzero"  # owner: replace YOUR_GITHUB_USER once the repo exists


def nb(cells):
    out = []
    for kind, src in cells:
        c = {"cell_type": kind, "metadata": {}, "source": src.strip("\n").splitlines(keepends=True)}
        if kind == "code":
            c.update({"execution_count": None, "outputs": []})
        out.append(c)
    return {"cells": out, "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                                       "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 5}


INSTALL = f"""
# Settings: Internet ON, Accelerator None (CPU). Phone-verify your Kaggle account if pip fails.
REPO = "{REPO}"
!pip install -q "git+{{REPO}}#subdirectory=sim" "stable-baselines3>=2.3" pandas numba pillow
!rm -rf /kaggle/working/strikerzero && git clone -q --depth 1 {{REPO}} /kaggle/working/strikerzero
import sys; sys.path.insert(0, "/kaggle/working/strikerzero/sim")
import strikerzero, strikerzero.physics as ph
print("strikerzero", strikerzero.__version__, "numba:", ph.HAVE_NUMBA)
"""

n1 = nb([
    ("markdown", "# 01 Sanity check\nBots vs bots and a simulation speed benchmark. **Run All**, then paste the two printed blocks into `docs/decisions.md`."),
    ("code", INSTALL),
    ("code", """
from scripts.eval_panel import speed_benchmark
speed = speed_benchmark(seconds=10)
import os
print("SPEED (shots/s, one core):", speed, "| cores:", os.cpu_count())
print("Estimated shots/s on 4 cores (numba):", round(speed.get("numba", 0) * 4))
"""),
    ("code", """
from strikerzero.evaluate import play_match
for opp in ["greedy_k8", "greedy_k32"]:
    m = play_match(("bot", opp), ("bot", "random"), boards=200, seed=0, workers=4)
    print(f"BOTS: {opp} vs random:", m.summary())
"""),
])

n2 = nb([
    ("markdown", """# 02 Train (PPO + self-play + curriculum)
Run one notebook **version** per run. Change only the SETTINGS cell:

| Run | SEED | ABLATION | BUDGET |
|---|---|---|---|
| main 0 | 0 | none | 5_000_000 |
| main 1 | 1 | none | 5_000_000 |
| main 2 | 2 | none | 5_000_000 |
| ablation | 0 | no_curriculum / no_shaping / no_selfplay / no_prioritized | 2_000_000 |

Use **Save Version → Save & Run All (Commit)** so it runs in the background.
**Resume:** if a run stops at the time limit, open the notebook, **Add Input → Your Work → this notebook's latest version output**, and Save & Run All again. It continues from the newest checkpoint."""),
    ("code", """
# ===== SETTINGS (the only cell you change) =====
SEED = 0
ABLATION = "none"        # none | no_curriculum | no_shaping | no_selfplay | no_prioritized
BUDGET = 5_000_000       # agent shots; use 2_000_000 for ablations
MAX_HOURS = 11.0         # stops cleanly before Kaggle's ~12 h limit
"""),
    ("code", INSTALL),
    ("code", """
# Resume: copy a previous version's run folder (if attached as input) into /kaggle/working
import glob, shutil, os
from pathlib import Path
run_name = f"seed{SEED}_{ABLATION}"
dst = Path("/kaggle/working/runs") / run_name
def newest(run):
    cks = [int(p.split("_")[-1]) for p in glob.glob(str(run / "checkpoints" / "ckpt_*"))]
    return max(cks) if cks else -1
for cand in glob.glob(f"/kaggle/input/**/{run_name}", recursive=True):
    cand = Path(cand)
    if newest(cand) > newest(dst):
        if dst.exists(): shutil.rmtree(dst)
        shutil.copytree(cand, dst)
        print("resuming from", cand, "at", newest(dst), "shots")
print("starting point:", max(newest(dst), 0), "shots")
"""),
    ("code", """
os.chdir("/kaggle/working/strikerzero/sim")
from scripts.train import main
run_dir = main(["--seed", str(SEED), "--ablation", ABLATION, "--budget", str(BUDGET), "--out", "/kaggle/working/runs",
                "--n-envs", "4", "--max-hours", str(MAX_HOURS)])
print("run folder:", run_dir)
"""),
    ("code", """
import pandas as pd
df = pd.read_csv(run_dir / "curves.csv")
print(df.tail(10).to_string())
# Keep the output small: drop all but the latest 3 SB3 checkpoints' model.zip (policy.json is kept for every checkpoint)
cks = sorted((run_dir / "checkpoints").glob("ckpt_*"), key=lambda p: int(p.name.split("_")[1]))
for c in cks[:-3]:
    for f in ("model.zip",):
        if (c / f).exists(): (c / f).unlink()
print("done:", len(cks), "checkpoints")
"""),
])

n3 = nb([
    ("markdown", """# 03 Evaluate and export
1. **Add Input → Your Work**: add the outputs of every notebook-02 version (3 main seeds + 4 ablations).
2. Internet ON, CPU. **Save & Run All**.
3. Download **artifacts.zip** from the Output tab, put it in `artifacts/incoming/` in the repo and run `python sim/scripts/ingest_artifacts.py`.

All published numbers come from this notebook: deterministic policy, execution noise on, shaping off, fixed evaluation seeds, 400 boards per matchup, Wilson 95% CIs."""),
    ("code", INSTALL),
    ("code", """
import os
os.chdir("/kaggle/working/strikerzero/sim")
from scripts.eval_panel import main
out = main(["--runs", "/kaggle/input", "--out", "/kaggle/working/artifacts", "--workers", "4"])
print(open(out / "results.md").read())
"""),
    ("code", """
from IPython.display import Image, display
display(Image(filename="/kaggle/working/artifacts/media/hero.gif"))
print("Download /kaggle/working/artifacts.zip from the Output tab.")
"""),
])

root = Path(__file__).resolve().parents[1] / "notebooks"
for name, book in (("01_sanity_check", n1), ("02_train_selfplay", n2), ("03_eval_export", n3)):
    (root / f"{name}.ipynb").write_text(json.dumps(book, indent=1))
print("ok")
