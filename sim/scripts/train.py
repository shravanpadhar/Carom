"""PPO self-play training with curriculum, checkpoints and auto-resume.

Usage (Kaggle notebook 02 calls this):
    python -m scripts.train --seed 0 --budget 5000000 --out /kaggle/working/runs
    python -m scripts.train --seed 0 --budget 2000000 --ablation no_curriculum --out ...

Running the same command again resumes from the newest checkpoint in the run
folder (Kaggle sessions stop after ~12 h).

Smoke test (CI): --budget 2000 --n-envs 2 --n-steps 128 --batch-size 64 --checkpoint-every 1000 --dummy
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from strikerzero.curriculum import STAGE_INFO, Curriculum, shaping_coef  # noqa: E402
from strikerzero.env import CarromEnv  # noqa: E402
from strikerzero.export import export_sb3, save_model  # noqa: E402
from strikerzero.selfplay import OpponentPool  # noqa: E402

ABLATIONS = ("none", "no_curriculum", "no_shaping", "no_selfplay", "no_prioritized")


def make_env(rank: int, seed: int, ablation: str, stage: str):
    def _init():
        from stable_baselines3.common.monitor import Monitor

        env = CarromEnv(stage=stage, seed=seed * 1000 + rank, selfplay=(ablation != "no_selfplay"),
                        shaping_coef=0.0 if ablation == "no_shaping" else 1.0)
        return Monitor(env)
    return _init


def latest_checkpoint(run_dir: Path) -> Path | None:
    ck = sorted((run_dir / "checkpoints").glob("ckpt_*"), key=lambda p: int(p.name.split("_")[1]))
    ck = [c for c in ck if (c / "model.zip").exists() and (c / "vecnormalize.pkl").exists() and (c / "state.json").exists()]
    return ck[-1] if ck else None


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser()
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--budget", type=int, default=5_000_000, help="agent shots (RL steps)")
    p.add_argument("--out", type=str, default="runs")
    p.add_argument("--ablation", choices=ABLATIONS, default="none")
    p.add_argument("--n-envs", type=int, default=4)
    p.add_argument("--n-steps", type=int, default=512)
    p.add_argument("--batch-size", type=int, default=256)
    p.add_argument("--n-epochs", type=int, default=10)
    p.add_argument("--lr", type=float, default=3e-4)
    p.add_argument("--ent-coef", type=float, default=0.005)
    p.add_argument("--checkpoint-every", type=int, default=250_000)
    p.add_argument("--snapshot-every", type=int, default=250_000)
    p.add_argument("--fade-frac", type=float, default=0.6)
    p.add_argument("--window", type=int, default=500, help="curriculum rolling window (boards)")
    p.add_argument("--max-hours", type=float, default=0.0,
                   help="stop cleanly (with a checkpoint) after this many hours; Kaggle sessions cap at ~12 h")
    p.add_argument("--dummy", action="store_true", help="DummyVecEnv instead of SubprocVecEnv")
    p.add_argument("--wandb", action="store_true", help="log to Weights & Biases (needs WANDB_API_KEY secret)")
    return p


def main(argv=None) -> Path:
    args = build_parser().parse_args(argv)
    import torch.nn as nn
    from stable_baselines3 import PPO
    from stable_baselines3.common.callbacks import BaseCallback
    from stable_baselines3.common.vec_env import DummyVecEnv, SubprocVecEnv, VecNormalize

    run_dir = Path(args.out) / f"seed{args.seed}_{args.ablation}"
    (run_dir / "checkpoints").mkdir(parents=True, exist_ok=True)
    (run_dir / "pool").mkdir(exist_ok=True)
    (run_dir / "config.json").write_text(json.dumps(vars(args), indent=2))

    resume = latest_checkpoint(run_dir)
    state = json.loads((resume / "state.json").read_text()) if resume else None
    curriculum = (Curriculum.from_dict(state["curriculum"]) if state
                  else Curriculum(window=args.window, enabled=(args.ablation != "no_curriculum")))
    pool = (OpponentPool.from_dict(state["pool"]) if state
            else OpponentPool(prioritized=(args.ablation != "no_prioritized")))
    mirror_version = state["mirror_version"] if state else 0

    fns = [make_env(i, args.seed, args.ablation, curriculum.stage) for i in range(args.n_envs)]
    venv = DummyVecEnv(fns) if args.dummy or args.n_envs == 1 else SubprocVecEnv(fns, start_method="spawn")
    if resume:
        venv = VecNormalize.load(str(resume / "vecnormalize.pkl"), venv)
        venv.training = True
        model = PPO.load(str(resume / "model.zip"), env=venv, device="cpu")
        print(f"[train] resumed from {resume} at {model.num_timesteps} shots, stage {curriculum.stage}")
    else:
        venv = VecNormalize(venv, norm_obs=True, norm_reward=False, clip_obs=10.0)
        lr0 = args.lr
        model = PPO("MlpPolicy", venv, n_steps=args.n_steps, batch_size=args.batch_size, n_epochs=args.n_epochs,
                    learning_rate=lambda progress: lr0 * progress, gamma=0.99, gae_lambda=0.95, clip_range=0.2,
                    ent_coef=args.ent_coef, seed=args.seed, device="cpu", verbose=0,
                    policy_kwargs=dict(net_arch=dict(pi=[128, 128], vf=[128, 128]), activation_fn=nn.Tanh))

    csv_path = run_dir / "curves.csv"
    new_csv = not csv_path.exists()
    csv_f = open(csv_path, "a", newline="")
    writer = csv.writer(csv_f)
    if new_csv:
        writer.writerow(["shots", "stage", "shaping", "boards", "win_rate", "draw_rate", "foul_rate",
                         "coins_per_shot", "pocket_shot_rate", "pool_size", "elapsed_s"])

    wandb_run = None
    if args.wandb and os.environ.get("WANDB_API_KEY"):
        import wandb
        wandb_run = wandb.init(project="strikerzero", name=run_dir.name, config=vars(args), resume="allow")

    def push_pool():
        venv.env_method("set_opponent_pool", [e.path for e in pool.entries], pool.probs())

    def export_now(path: Path, model_id: str):
        save_model(export_sb3(model, venv, model_id=model_id, trained_shots=model.num_timesteps), path)

    class Trainer(BaseCallback):
        def __init__(self):
            super().__init__()
            self.t0 = time.time()
            self.recent: list[dict] = []
            self.next_ckpt = (model.num_timesteps // args.checkpoint_every + 1) * args.checkpoint_every
            self.next_snap = (model.num_timesteps // args.snapshot_every + 1) * args.snapshot_every

        def _on_training_start(self):
            nonlocal mirror_version
            venv.env_method("set_stage", curriculum.stage)
            venv.env_method("set_shaping", shaping_coef(model.num_timesteps, args.budget, args.fade_frac,
                                                        args.ablation != "no_shaping"))
            push_pool()
            mirror = run_dir / "pool" / "mirror.json"
            export_now(mirror, "mirror")
            venv.env_method("set_mirror", str(mirror), mirror_version)

        def _on_step(self) -> bool:
            for info in self.locals["infos"]:
                if "result" in info:
                    curriculum.record(info)
                    self.recent.append(info)
                    opp = str(info.get("opponent", ""))
                    if opp.startswith("snap:"):
                        pool.record(opp[5:], info["result"])
            if args.max_hours and time.time() - self.t0 > args.max_hours * 3600:
                print(f"[train] time limit reached at {self.num_timesteps} shots; saving and stopping")
                return False
            new_stage = curriculum.maybe_promote(self.num_timesteps)
            if new_stage:
                print(f"[train] promoted to {new_stage} at {self.num_timesteps} shots")
                venv.env_method("set_stage", new_stage)
            return True

        def _on_rollout_end(self):
            nonlocal mirror_version
            shots = self.num_timesteps
            coef = shaping_coef(shots, args.budget, args.fade_frac, args.ablation != "no_shaping")
            venv.env_method("set_shaping", coef)
            if shots >= self.next_snap:
                sid = f"snap_{shots}"
                path = run_dir / "pool" / f"{sid}.json"
                export_now(path, sid)
                pool.add(sid, str(path), shots)
                self.next_snap += args.snapshot_every
            mirror_version += 1
            mirror = run_dir / "pool" / "mirror.json"
            export_now(mirror, "mirror")
            venv.env_method("set_mirror", str(mirror), mirror_version)
            push_pool()
            rec, self.recent = self.recent, []
            n = len(rec)
            st = [r["board_stats"] for r in rec]
            agent_shots = sum(s["agent_shots"] for s in st)
            row = [shots, curriculum.stage, round(coef, 4), n,
                   sum(r["result"] == "win" for r in rec) / n if n else "",
                   sum(r["result"] == "draw" for r in rec) / n if n else "",
                   sum(s["fouls"] for s in st) / agent_shots if agent_shots else "",
                   sum(s["pocketed_own"] for s in st) / agent_shots if agent_shots else "",
                   sum(s["pocket_shots"] for s in st) / agent_shots if agent_shots else "",
                   len(pool.entries), round(time.time() - self.t0, 1)]
            writer.writerow(row)
            csv_f.flush()
            if wandb_run is not None:
                wandb_run.log(dict(zip(["shots", "stage", "shaping", "boards", "win_rate", "draw_rate", "foul_rate",
                                        "coins_per_shot", "pocket_shot_rate"], row)), step=shots)
            if shots >= self.next_ckpt:
                save_checkpoint(shots)
                self.next_ckpt += args.checkpoint_every

    def save_checkpoint(shots: int):
        d = run_dir / "checkpoints" / f"ckpt_{shots}"
        d.mkdir(parents=True, exist_ok=True)
        model.save(str(d / "model.zip"))
        venv.save(str(d / "vecnormalize.pkl"))
        export_now(d / "policy.json", f"ckpt_{shots}")
        (d / "state.json").write_text(json.dumps({
            "shots": shots, "curriculum": curriculum.to_dict(), "pool": pool.to_dict(),
            "mirror_version": mirror_version, "stage_info": STAGE_INFO}, indent=1))
        print(f"[train] checkpoint {d.name} stage={curriculum.stage}")

    remaining = args.budget - model.num_timesteps
    if remaining > 0:
        model.learn(total_timesteps=remaining, callback=Trainer(), reset_num_timesteps=resume is None,
                    progress_bar=False)
        save_checkpoint(model.num_timesteps)
    else:
        print("[train] budget already reached")
    csv_f.close()
    venv.close()
    if wandb_run is not None:
        wandb_run.finish()
    return run_dir


if __name__ == "__main__":
    main()
