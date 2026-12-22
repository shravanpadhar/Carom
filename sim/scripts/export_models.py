"""Export one SB3 checkpoint folder to the browser model JSON.

    python -m scripts.export_models --ckpt runs/seed0_none/checkpoints/ckpt_5000000 --id champion --out champion.json
(eval_panel.py already does this for rookie/club/champion; this is for manual use.)
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from strikerzero.export import export_sb3, save_model, validate_model_dict, verify_against_sb3  # noqa: E402


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    from stable_baselines3 import PPO
    from stable_baselines3.common.vec_env import DummyVecEnv, VecNormalize

    from strikerzero.env import CarromEnv

    ck = Path(a.ckpt)
    venv = VecNormalize.load(str(ck / "vecnormalize.pkl"), DummyVecEnv([lambda: CarromEnv(stage="S3")]))
    venv.training = False
    model = PPO.load(str(ck / "model.zip"), device="cpu")
    d = export_sb3(model, venv, model_id=a.id, trained_shots=model.num_timesteps)
    validate_model_dict(d)
    worst = verify_against_sb3(d, model, venv, n=100)
    save_model(d, a.out, decimals=6)
    print(f"exported {a.id} (max diff vs SB3 {worst:.2e}) -> {a.out}")


if __name__ == "__main__":
    main()
