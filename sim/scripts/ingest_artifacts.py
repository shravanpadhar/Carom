"""Light ingest (safe on a laptop): validate Kaggle artifacts and copy them into web/public.

    python -m scripts.ingest_artifacts            # uses artifacts/incoming/artifacts.zip
    python -m scripts.ingest_artifacts --src path/to/artifacts(.zip)

Refuses placeholder data, malformed models and replays that do not re-simulate.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "sim"))

from strikerzero.export import validate_model_dict  # noqa: E402
from strikerzero.replay import verify_replay  # noqa: E402


class IngestError(Exception):
    pass


def _num(v, name):
    if not isinstance(v, (int, float)) or isinstance(v, bool):
        raise IngestError(f"{name} must be a number")


def _ci(v, name):
    if not (isinstance(v, list) and len(v) == 2 and 0 <= v[0] <= v[1] <= 1):
        raise IngestError(f"{name} must be [low, high] within [0, 1]")


def validate_results(r: dict, allow_placeholder: bool = False) -> None:
    """Schema check for web/public/data/results.json (mirrors web/src/lib/results.ts)."""
    for k in ("schema_version", "generated_at", "is_placeholder", "training", "curves", "panel", "ablations", "checkpoints"):
        if k not in r:
            raise IngestError(f"results.json missing '{k}'")
    if r["schema_version"] != 1:
        raise IngestError("unsupported schema_version")
    if r["is_placeholder"] and not allow_placeholder:
        raise IngestError("refusing placeholder results (is_placeholder is true)")
    t = r["training"]
    for k in ("algorithm", "total_shots", "seeds", "wall_clock_hours", "hardware", "hyperparameters", "curriculum"):
        if k not in t:
            raise IngestError(f"training.{k} missing")
    c = r["curves"]
    n = len(c["steps"])
    for k in ("mean", "low", "high"):
        if len(c["win_rate_vs_greedy"][k]) != n:
            raise IngestError("curve lengths differ")
    if len(c["foul_rate"]) != n or len(c["coins_per_turn"]) != n:
        raise IngestError("curve lengths differ")
    for p in r["panel"]:
        for k in ("win", "loss", "draw"):
            _num(p[k], f"panel.{k}")
        _ci(p["win_ci95"], "panel.win_ci95")
        if abs(p["win"] + p["loss"] + p["draw"] - 1) > 1e-6:
            raise IngestError("panel win+loss+draw must be 1")
    for a in r["ablations"]:
        _num(a["win_vs_greedy"], "ablations.win_vs_greedy")
        _ci(a["win_ci95"], "ablations.win_ci95")
    ids = {c["id"] for c in r["checkpoints"]}
    if not r["is_placeholder"] and ids != {"rookie", "club", "champion"}:
        raise IngestError("checkpoints must be rookie, club, champion")


def ingest(src: Path, web_public: Path, docs: Path) -> list[str]:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        if src.suffix == ".zip":
            with zipfile.ZipFile(src) as z:
                for name in z.namelist():
                    if name.startswith("/") or ".." in Path(name).parts:
                        raise IngestError(f"unsafe path in zip: {name}")
                z.extractall(root)
        else:
            shutil.copytree(src, root / "a")
            root = root / "a"
        results = json.loads((root / "data" / "results.json").read_text())
        validate_results(results)
        for mid in ("rookie", "club", "champion"):
            validate_model_dict(json.loads((root / "models" / f"{mid}.json").read_text()))
        reps = sorted((root / "replays").glob("*.json"))
        for rp in reps:
            if rp.name == "index.json":
                continue
            if not verify_replay(json.loads(rp.read_text())):
                raise IngestError(f"replay {rp.name} does not re-simulate identically")
        copied = []
        for sub in ("data", "models", "replays", "media"):
            if (root / sub).exists():
                (web_public / sub).mkdir(parents=True, exist_ok=True)
                for f in (root / sub).iterdir():
                    shutil.copy2(f, web_public / sub / f.name)
                    copied.append(f"{sub}/{f.name}")
        if (root / "results.md").exists():
            shutil.copy2(root / "results.md", docs / "results.md")
            copied.append("docs/results.md")
        return copied


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=str(ROOT / "artifacts" / "incoming" / "artifacts.zip"))
    a = ap.parse_args(argv)
    copied = ingest(Path(a.src), ROOT / "web" / "public", ROOT / "docs")
    print("ingested:\n  " + "\n  ".join(copied))


if __name__ == "__main__":
    main()
