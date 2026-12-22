"""Evaluation + export pipeline used by notebook 03 (runs on Kaggle).

Reads training run folders (``seed{S}_{ablation}``), evaluates with the fixed
protocol, picks rookie / club / champion, writes everything the website needs
and zips it as artifacts.zip:

    artifacts/
      data/results.json
      models/{rookie,club,champion}.json
      replays/*.json
      media/hero.gif
      results.md

Usage:
    python -m scripts.eval_panel --runs /kaggle/input/... --out /kaggle/working/artifacts --workers 4
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import shutil
import sys
import time
import zlib
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from strikerzero.curriculum import STAGE_INFO  # noqa: E402
from strikerzero.evaluate import fit_elo, play_match, wilson  # noqa: E402
from strikerzero.export import round_model, save_model, validate_model_dict  # noqa: E402
from strikerzero.opponents import SnapshotPolicy, make_bot  # noqa: E402
from strikerzero.replay import record_game, verify_replay  # noqa: E402

BOT_LABEL = {"random": "Random bot", "greedy_k8": "Greedy-weak (K=8)", "greedy_k32": "Greedy-strong (K=32)"}


def find_runs(runs_root: Path) -> dict[str, list[Path]]:
    """Map ablation -> run folders (searches recursively; Kaggle inputs are nested).

    The same run can appear in several notebook versions (resumed sessions);
    for each run name keep the copy with the newest checkpoint.
    """
    best: dict[str, tuple[int, Path]] = {}
    for cfg in runs_root.rglob("config.json"):
        run = cfg.parent
        if not (run / "checkpoints").exists():
            continue
        shots = [int(p.name.split("_")[1]) for p in (run / "checkpoints").glob("ckpt_*") if (p / "policy.json").exists()]
        newest = max(shots) if shots else -1
        if run.name not in best or newest > best[run.name][0]:
            best[run.name] = (newest, run)
    out: dict[str, list[Path]] = {}
    for name, (_, run) in sorted(best.items()):
        abl = name.split("_", 1)[1] if "_" in name else "none"
        out.setdefault(abl, []).append(run)
    return out


def checkpoints(run: Path) -> list[dict]:
    res = []
    for d in (run / "checkpoints").glob("ckpt_*"):
        pj, st = d / "policy.json", d / "state.json"
        if pj.exists() and st.exists():
            s = json.loads(st.read_text())
            res.append({"run": run.name, "shots": s["shots"], "policy": str(pj), "stage": s["curriculum"]["stage"],
                        "promotions": s["curriculum"]["promotions"]})
    return sorted(res, key=lambda c: c["shots"])


def wall_clock_hours(run: Path) -> float:
    p = run / "curves.csv"
    if not p.exists():
        return 0.0
    total, prev = 0.0, 0.0
    with open(p) as f:
        for row in csv.DictReader(f):
            e = float(row["elapsed_s"] or 0)
            if e < prev:  # new session (resume)
                total += prev
            prev = e
    return (total + prev) / 3600.0


def subsample(items: list, k: int) -> list:
    if len(items) <= k:
        return items
    idx = np.unique(np.linspace(0, len(items) - 1, k).round().astype(int))
    return [items[i] for i in idx]


def speed_benchmark(seconds: float = 5.0) -> dict:
    from strikerzero import physics
    from strikerzero.opponents import RandomBot, play_shot
    from strikerzero.rules import Game

    out = {}
    for mode, use in (("python", False), ("numba", True)):
        if use and not physics.HAVE_NUMBA:
            continue
        rng = np.random.default_rng(0)
        bot = RandomBot()
        g = Game()
        # warm-up (JIT compile)
        orig = physics.simulate

        def sim(*a, _u=use, **k):
            k["use_numba"] = _u
            return orig(*a, **k)

        physics.simulate = sim
        import strikerzero.rules as rules_mod
        rules_mod.simulate = sim
        try:
            play_shot(g, bot.act(g, 0, rng), rng)
            n, t0 = 0, time.time()
            while time.time() - t0 < seconds:
                if g.done:
                    g = Game()
                play_shot(g, bot.act(g, g.current, rng), rng)
                n += 1
            out[mode] = n / (time.time() - t0)
        finally:
            physics.simulate = orig
            rules_mod.simulate = orig
    return {k: round(v, 1) for k, v in out.items()}


def main(argv=None) -> Path:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--boards", type=int, default=400)
    ap.add_argument("--elo-boards", type=int, default=200)
    ap.add_argument("--curve-boards", type=int, default=100)
    ap.add_argument("--curve-points", type=int, default=20)
    ap.add_argument("--ablation-shots", type=int, default=2_000_000)
    ap.add_argument("--hardware", default="Kaggle CPU (4 cores)")
    args = ap.parse_args(argv)

    out = Path(args.out)
    if out.exists():
        shutil.rmtree(out)
    for sub in ("data", "models", "replays", "media"):
        (out / sub).mkdir(parents=True)
    runs = find_runs(Path(args.runs))
    main_runs = runs.get("none", [])
    if not main_runs:
        raise SystemExit("no main runs (seed*_none) found under " + args.runs)
    W, B = args.workers, args.boards
    log = lambda *a: print("[eval]", *a, flush=True)  # noqa: E731

    # ---- 1. training curves vs Greedy-strong (pooled across seeds) -----------------
    per_seed = {r.name: checkpoints(r) for r in main_runs}
    common_steps = sorted(set.intersection(*[{c["shots"] for c in v} for v in per_seed.values()]))
    steps = subsample(common_steps, args.curve_points)
    curve_win = {"mean": [], "low": [], "high": []}
    foul, cpt = [], []
    ckpt_scores: dict[str, float] = {}
    for s in steps:
        wins = boards = fouls = shots = coins = turns = 0
        rates = []
        for run, cks in per_seed.items():
            c = next(c for c in cks if c["shots"] == s)
            m = play_match(("model", c["policy"]), ("bot", "greedy_k32"), args.curve_boards, seed=s % 997, workers=W)
            rates.append(m.win / m.boards)
            ckpt_scores[c["policy"]] = m.win / m.boards
            wins += m.win
            boards += m.boards
            fouls += m.fouls
            shots += m.shots
            coins += m.coins
            turns += m.turns
        lo, hi = wilson(wins, boards)
        curve_win["mean"].append(float(np.mean(rates)))
        curve_win["low"].append(lo)
        curve_win["high"].append(hi)
        foul.append(fouls / max(shots, 1))
        cpt.append(coins / max(turns, 1))
        log(f"curve step {s}: win vs greedy_k32 {np.mean(rates):.3f}")

    # ---- 2. choose rookie / club / champion ---------------------------------------
    seed0 = per_seed[main_runs[0].name]
    rookie = next((c for c in seed0 if c["stage"] in ("S2", "S3")), seed0[0])
    club_cands = subsample(seed0, 12)
    best_club, best_gap = None, 9.0
    for c in club_cands:
        m = play_match(("model", c["policy"]), ("bot", "greedy_k8"), args.curve_boards, seed=1, workers=W)
        gap = abs(m.win / m.boards - 0.5)
        if gap < best_gap:
            best_club, best_gap = c, gap
    all_cks = [c for v in per_seed.values() for c in v]
    scored = sorted([c for c in all_cks if c["policy"] in ckpt_scores], key=lambda c: -ckpt_scores[c["policy"]])
    champ_cands = scored[:4] if scored else all_cks[-1:]

    # ---- 3. Elo round robin ----------------------------------------------------------
    entities = {"random": ("bot", "random"), "greedy_k8": ("bot", "greedy_k8"), "greedy_k32": ("bot", "greedy_k32"),
                "rookie": ("model", rookie["policy"]), "club": ("model", best_club["policy"])}
    for i, c in enumerate(champ_cands):
        entities[f"cand{i}"] = ("model", c["policy"])
    names = list(entities)
    pair_results = {}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            m = play_match(entities[a], entities[b], args.elo_boards, seed=zlib.crc32(f'{a}|{b}'.encode()) % 1000, workers=W)
            pair_results[(a, b)] = (m.win + 0.5 * m.draw, m.boards)
    elo = fit_elo(names, pair_results)
    champ_name = max((n for n in names if n.startswith("cand")), key=lambda n: elo[n])
    champion = champ_cands[int(champ_name[4:])]
    log("elo", {k: round(v) for k, v in elo.items()}, "champion", champion["run"], champion["shots"])

    # ---- 4. opponent panel (400 boards each) --------------------------------------------
    panel = []
    agents = {"rookie": rookie, "club": best_club, "champion": champion}
    plan = [("champion", "random"), ("champion", "greedy_k8"), ("champion", "greedy_k32"), ("champion", "rookie"),
            ("champion", "club"), ("club", "greedy_k32"), ("rookie", "greedy_k32")]
    for a, b in plan:
        sb = ("bot", b) if b in BOT_LABEL else ("model", agents[b]["policy"])
        m = play_match(("model", agents[a]["policy"]), sb, B, seed=7, workers=W).summary()
        panel.append({"agent": a, "opponent": b, "boards": m["boards"], "win": m["win"], "loss": m["loss"],
                      "draw": m["draw"], "win_ci95": m["win_ci95"]})
        log("panel", a, b, m["win"], m["win_ci95"])

    # ---- 5. ablations (reduced budget, compared with the main run's 2M checkpoint) ----------
    ablations = []

    def ckpt_at(run_cks, shots):
        under = [c for c in run_cks if c["shots"] <= shots]
        return under[-1] if under else run_cks[0]

    main2m = ckpt_at(seed0, args.ablation_shots)
    variants = [("main_run_at_same_budget", main2m, 1)]
    for abl in ("no_curriculum", "no_shaping", "no_selfplay", "no_prioritized"):
        if runs.get(abl):
            variants.append((abl, ckpt_at(checkpoints(runs[abl][0]), args.ablation_shots), len(runs[abl])))
    notes = {"main_run_at_same_budget": "Main run (seed 0) checkpoint at the same reduced budget, for a fair comparison",
             "no_curriculum": "Starts directly in self-play (S3)", "no_shaping": "Only the win/lose reward",
             "no_selfplay": "S3 uses fixed bots only", "no_prioritized": "Snapshot pool sampled uniformly"}
    for name, c, nseeds in variants:
        m = play_match(("model", c["policy"]), ("bot", "greedy_k32"), B, seed=11, workers=W).summary()
        ablations.append({"variant": name, "shots": c["shots"], "seeds": nseeds, "win_vs_greedy": m["win"],
                          "win_ci95": m["win_ci95"], "note": notes[name]})

    # ---- 6. export models ------------------------------------------------------------------------
    models_meta = []
    for mid, c in agents.items():
        d = json.loads(Path(c["policy"]).read_text())
        d["id"] = mid
        d["trained_shots"] = c["shots"]
        validate_model_dict(d)
        save_model(d, out / "models" / f"{mid}.json", decimals=6)
        elo_key = {"rookie": "rookie", "club": "club", "champion": champ_name}[mid]
        models_meta.append({"id": mid, "shots": c["shots"], "elo": round(elo[elo_key], 1), "run": c["run"]})

    # ---- 7. replays + GIF (from the rounded, shipped models) -------------------------------------------
    shipped = {k: SnapshotPolicy(str(out / "models" / f"{k}.json"), name=k) for k in agents}
    rep_plan = [("rookie_vs_champion", shipped["rookie"], shipped["champion"], ("Rookie", "Champion")),
                ("champion_vs_greedy", shipped["champion"], make_bot("greedy_k32"), ("Champion", "Greedy-strong")),
                ("champion_vs_champion", shipped["champion"], shipped["champion"], ("Champion", "Champion"))]
    replay_index = []
    for name, a, b, labels in rep_plan:
        for k in range(3):
            rep = record_game(a, b, seed=500 + k, first=k % 2, name=f"{name}_{k}", labels=labels)
            assert verify_replay(rep), f"replay {name}_{k} does not re-simulate"
            (out / "replays" / f"{name}_{k}.json").write_text(json.dumps(rep, separators=(",", ":")))
            replay_index.append({"file": f"{name}_{k}.json", "matchup": name, "players": list(labels),
                                 "winner": rep["final"]["winner"], "shots": len(rep["shots"])})
    (out / "replays" / "index.json").write_text(json.dumps(replay_index, indent=1))
    try:
        from strikerzero.render_gif import render
        hero = json.loads((out / "replays" / "champion_vs_champion_0.json").read_text())
        render(hero, out / "media" / "hero.gif")
    except ImportError:
        log("Pillow missing: skipping GIF")

    # ---- 8. results.json -----------------------------------------------------------------------------
    cfg = json.loads((main_runs[0] / "config.json").read_text())
    hp = {k: cfg[k] for k in ("n_envs", "n_steps", "batch_size", "n_epochs", "lr", "ent_coef")}
    hp.update({"gamma": 0.99, "gae_lambda": 0.95, "clip_range": 0.2, "policy": "MLP [128,128] tanh, separate actor/critic",
               "lr_schedule": "linear to 0", "vecnormalize": "observations only"})
    total = sum(max(c["shots"] for c in v) for v in per_seed.values())
    promos = {}
    for c in seed0:
        for stage, shots in c["promotions"]:
            promos.setdefault(stage, shots)
    curriculum = []
    prev = 0
    for info in STAGE_INFO:
        st = info["stage"]
        nxt = {"S0": "S1", "S1": "S2", "S2": "S3"}.get(st)
        end = promos.get(nxt, max(c["shots"] for c in seed0)) if nxt else max(c["shots"] for c in seed0)
        start = promos.get(st, 0) if st != "S0" else 0
        curriculum.append({**info, "shots": max(0, end - start)})
        prev = end
    results = {
        "schema_version": 1, "generated_at": datetime.now(timezone.utc).isoformat(), "is_placeholder": False,
        "training": {"algorithm": "PPO", "total_shots": total,
                     "seeds": [int(r.name.split("_")[0][4:]) for r in main_runs],
                     "wall_clock_hours": round(sum(wall_clock_hours(r) for r in main_runs), 2),
                     "hardware": args.hardware, "hyperparameters": hp, "curriculum": curriculum},
        "curves": {"steps": steps, "win_rate_vs_greedy": curve_win, "foul_rate": foul, "coins_per_turn": cpt,
                   "elo": [{"id": n, "elo": round(v, 1)} for n, v in elo.items()],
                   "boards_per_point": args.curve_boards * len(main_runs), "opponent": "greedy_k32"},
        "panel": panel, "ablations": ablations, "checkpoints": models_meta,
        "speed": {"shots_per_second": speed_benchmark(), "hardware": args.hardware},
        "protocol": {"boards_per_matchup": B, "elo_boards_per_pair": args.elo_boards, "deterministic_actions": True,
                     "execution_noise": True, "shaping": False, "ci": "Wilson 95%"},
    }
    (out / "data" / "results.json").write_text(json.dumps(results, indent=1))
    write_results_md(results, out / "results.md")
    archive = shutil.make_archive(str(out.parent / "artifacts"), "zip", out)
    log("wrote", archive)
    return out


def write_results_md(r: dict, path: Path) -> None:
    lines = ["# Results", "", f"Generated {r['generated_at']} by notebooks/03_eval_export.ipynb. Do not edit by hand.", "",
             "## Opponent panel", "", "| Agent | Opponent | Boards | Win | Loss | Draw | Win 95% CI |", "|---|---|---|---|---|---|---|"]
    for p in r["panel"]:
        lines.append(f"| {p['agent']} | {p['opponent']} | {p['boards']} | {p['win']:.3f} | {p['loss']:.3f} | "
                     f"{p['draw']:.3f} | [{p['win_ci95'][0]:.3f}, {p['win_ci95'][1]:.3f}] |")
    lines += ["", "## Ablations (reduced budget, 1 seed each)", "", "| Variant | Shots | Win vs Greedy-strong | 95% CI |",
              "|---|---|---|---|"]
    for a in r["ablations"]:
        lines.append(f"| {a['variant']} | {a['shots']} | {a['win_vs_greedy']:.3f} | "
                     f"[{a['win_ci95'][0]:.3f}, {a['win_ci95'][1]:.3f}] |")
    lines += ["", "## Checkpoints", "", "| Id | Shots | Elo |", "|---|---|---|"]
    for c in r["checkpoints"]:
        lines.append(f"| {c['id']} | {c['shots']} | {c['elo']} |")
    lines += ["", f"Simulation speed (shots/s): {r['speed']['shots_per_second']}", ""]
    path.write_text("\n".join(lines))


if __name__ == "__main__":
    main()
