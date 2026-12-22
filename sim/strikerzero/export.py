"""Export an SB3 PPO actor (+ VecNormalize stats) to the small JSON format the
browser runs (see web/public/models/*.json and web/src/ai/policy.ts)."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from .observation import OBS_DIM
from .opponents import MLP

SCHEMA_VERSION = 1


def _act_name(module) -> str:
    n = type(module).__name__.lower()
    return {"tanh": "tanh", "relu": "relu"}.get(n, "none")


def export_sb3(model, vecnorm=None, model_id: str = "agent", trained_shots: int = 0) -> dict:
    """Build the model dict from a stable_baselines3 PPO model (MlpPolicy)."""
    import torch.nn as nn  # local import: only needed on the training side

    policy = model.policy
    layers = []
    mods = list(policy.mlp_extractor.policy_net)
    i = 0
    while i < len(mods):
        m = mods[i]
        if isinstance(m, nn.Linear):
            act = "none"
            if i + 1 < len(mods) and not isinstance(mods[i + 1], nn.Linear):
                act = _act_name(mods[i + 1])
                i += 1
            layers.append({"W": m.weight.detach().cpu().double().numpy().tolist(),
                           "b": m.bias.detach().cpu().double().numpy().tolist(), "activation": act})
        i += 1
    an = policy.action_net
    layers.append({"W": an.weight.detach().cpu().double().numpy().tolist(),
                   "b": an.bias.detach().cpu().double().numpy().tolist(), "activation": "none"})
    obs_dim = int(np.prod(model.observation_space.shape))
    if vecnorm is not None and getattr(vecnorm, "norm_obs", False):
        norm = {"mean": vecnorm.obs_rms.mean.astype(np.float64).tolist(),
                "var": vecnorm.obs_rms.var.astype(np.float64).tolist(),
                "clip": float(vecnorm.clip_obs), "epsilon": float(vecnorm.epsilon)}
    else:
        norm = {"mean": [0.0] * obs_dim, "var": [1.0] * obs_dim, "clip": 1e9, "epsilon": 0.0}
    return {"schema_version": SCHEMA_VERSION, "id": model_id, "obs_dim": obs_dim, "act_dim": 3,
            "obs_norm": norm, "layers": layers, "action_squash": "clip", "trained_shots": int(trained_shots)}


def random_model(seed: int = 0, obs_dim: int = OBS_DIM, hidden=(128, 128), model_id: str = "random-init") -> dict:
    """A randomly initialised model in the export format (fixtures, tests, untrained snapshots)."""
    rng = np.random.default_rng(seed)
    dims = [obs_dim, *hidden, 3]
    layers = []
    for k in range(len(dims) - 1):
        fan_in = dims[k]
        W = rng.normal(0.0, 1.0 / np.sqrt(fan_in), size=(dims[k + 1], fan_in))
        b = rng.normal(0.0, 0.05, size=dims[k + 1])
        layers.append({"W": W.tolist(), "b": b.tolist(), "activation": "tanh" if k < len(dims) - 2 else "none"})
    norm = {"mean": rng.normal(0.0, 0.2, size=obs_dim).tolist(), "var": rng.uniform(0.2, 2.0, size=obs_dim).tolist(),
            "clip": 10.0, "epsilon": 1e-8}
    return {"schema_version": SCHEMA_VERSION, "id": model_id, "obs_dim": obs_dim, "act_dim": 3, "obs_norm": norm,
            "layers": layers, "action_squash": "clip", "trained_shots": 0}


def verify_against_sb3(model_dict: dict, model, vecnorm=None, n: int = 100, seed: int = 0, atol: float = 1e-5) -> float:
    """Max abs difference between the exported MLP and SB3 deterministic actions."""
    rng = np.random.default_rng(seed)
    mlp = MLP(model_dict)
    worst = 0.0
    for _ in range(n):
        obs = rng.uniform(-1.0, 1.0, size=model_dict["obs_dim"])
        ours = mlp.forward(obs)
        o = vecnorm.normalize_obs(obs.astype(np.float32)) if vecnorm is not None else obs.astype(np.float32)
        theirs, _ = model.predict(o, deterministic=True)
        worst = max(worst, float(np.max(np.abs(ours - theirs))))
    if worst > atol:
        raise AssertionError(f"exported policy differs from SB3 by {worst}")
    return worst


def validate_model_dict(d: dict) -> None:
    assert d["schema_version"] == SCHEMA_VERSION
    assert d["act_dim"] == 3 and d["obs_dim"] == OBS_DIM
    n = d["obs_norm"]
    assert len(n["mean"]) == d["obs_dim"] and len(n["var"]) == d["obs_dim"]
    prev = d["obs_dim"]
    for layer in d["layers"]:
        W = np.asarray(layer["W"])
        assert W.shape[1] == prev and len(layer["b"]) == W.shape[0]
        assert layer["activation"] in ("tanh", "relu", "none")
        assert np.all(np.isfinite(W))
        prev = W.shape[0]
    assert prev == 3


def save_model(d: dict, path: str | Path, decimals: int | None = None) -> None:
    """Write model JSON. ``decimals`` rounds weights to shrink the browser download
    (the rounded file is what the browser AND the policy parity fixtures use)."""
    if decimals is not None:
        d = round_model(d, decimals)
    Path(path).write_text(json.dumps(d, separators=(",", ":")))


def round_model(d: dict, decimals: int = 6) -> dict:
    out = dict(d)
    out["layers"] = [{"W": np.round(np.asarray(l["W"]), decimals).tolist(),
                      "b": np.round(np.asarray(l["b"]), decimals).tolist(), "activation": l["activation"]}
                     for l in d["layers"]]
    n = d["obs_norm"]
    out["obs_norm"] = {**n, "mean": np.round(np.asarray(n["mean"]), 8).tolist(),
                       "var": np.round(np.asarray(n["var"]), 8).tolist()}
    return out
