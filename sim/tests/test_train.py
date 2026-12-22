"""2,000-shot training smoke run: trains, checkpoints, resumes (CI)."""
import json

import pytest

pytest.importorskip("stable_baselines3")


def test_smoke_train_checkpoint_and_resume(tmp_path):
    from scripts.train import latest_checkpoint, main

    common = ["--seed", "0", "--out", str(tmp_path), "--n-envs", "2", "--n-steps", "128", "--batch-size", "64",
              "--n-epochs", "2", "--checkpoint-every", "1000", "--snapshot-every", "500", "--window", "20", "--dummy"]
    run = main(common + ["--budget", "1000"])
    first = latest_checkpoint(run)
    assert first is not None
    shots1 = json.loads((first / "state.json").read_text())["shots"]
    assert shots1 >= 1000
    main(common + ["--budget", "2000"])
    second = latest_checkpoint(run)
    shots2 = json.loads((second / "state.json").read_text())["shots"]
    assert shots2 >= 2000 > shots1
    assert (run / "curves.csv").read_text().count("\n") >= 3
    assert (second / "policy.json").exists()
