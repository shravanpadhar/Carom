import json

import numpy as np
import pytest

from strikerzero.export import random_model, round_model, validate_model_dict, verify_against_sb3
from strikerzero.observation import OBS_DIM
from strikerzero.opponents import MLP


def test_random_model_valid_and_bounded():
    m = random_model(0)
    validate_model_dict(m)
    out = MLP(m).forward(np.zeros(OBS_DIM))
    assert out.shape == (3,) and np.all(np.abs(out) <= 1.0)


def test_rounding_keeps_policy_close():
    m = random_model(1)
    r = round_model(m, 6)
    obs = np.random.default_rng(0).uniform(-1, 1, OBS_DIM)
    assert np.allclose(MLP(m).forward(obs), MLP(r).forward(obs), atol=1e-4)


def test_policy_fixture_matches_numpy():
    from pathlib import Path
    path = Path(__file__).resolve().parents[2] / "fixtures" / "policy_cases.json"
    if not path.exists():
        pytest.skip("fixtures not generated yet")
    data = json.loads(path.read_text())
    mlp = MLP(data["model"])
    for case in data["cases"]:
        assert np.allclose(mlp.forward(np.array(case["obs"])), case["action"], atol=1e-12)


def test_export_matches_sb3():
    pytest.importorskip("stable_baselines3")
    import torch.nn as nn
    from stable_baselines3 import PPO
    from stable_baselines3.common.vec_env import DummyVecEnv, VecNormalize

    from strikerzero.env import CarromEnv
    from strikerzero.export import export_sb3

    venv = VecNormalize(DummyVecEnv([lambda: CarromEnv(stage="S1", seed=0)]), norm_obs=True, norm_reward=False)
    model = PPO("MlpPolicy", venv, n_steps=64, batch_size=32, n_epochs=1, device="cpu",
                policy_kwargs=dict(net_arch=dict(pi=[128, 128], vf=[128, 128]), activation_fn=nn.Tanh))
    model.learn(128)
    d = export_sb3(model, venv, "t")
    validate_model_dict(d)
    venv.training = False
    assert verify_against_sb3(d, model, venv, n=100) < 1e-5


def test_ingest_validation_rejects_placeholder_and_accepts_sample():
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(root / "sim"))
    from scripts.ingest_artifacts import IngestError, validate_results
    placeholder = json.loads((root / "web" / "public" / "data" / "results.json").read_text())
    with pytest.raises(IngestError):
        validate_results(placeholder)
    validate_results(placeholder, allow_placeholder=True)
    validate_results(json.loads((root / "web" / "tests" / "fixtures" / "results.sample.json").read_text()))


def test_replay_fixture_resimulates():
    from pathlib import Path
    from strikerzero.replay import verify_replay
    rep = json.loads((Path(__file__).resolve().parents[2] / "fixtures" / "replay_case.json").read_text())
    assert verify_replay(rep)
