import numpy as np
import pytest
from gymnasium.utils.env_checker import check_env

from strikerzero import constants as C
from strikerzero.env import CarromEnv, shaping_reward
from strikerzero.opponents import GreedyBot, RandomBot, play_shot
from strikerzero.rules import Game, ShotResult


def _res(**kw):
    base = dict(shooter=0, x=0.0, angle=90.0, power=1.0, vx=0.0, vy=1.0, pocketed=[])
    r = ShotResult(**base)
    for k, v in kw.items():
        setattr(r, k, v)
    return r


@pytest.mark.parametrize("stage", ["S0", "S1", "S2"])
def test_check_env(stage):
    env = CarromEnv(stage=stage, seed=0)
    check_env(env, skip_render_check=True)


def test_episode_runs_and_ends():
    env = CarromEnv(stage="S1", seed=3)
    obs, _ = env.reset(seed=3)
    for _ in range(400):
        obs, r, term, trunc, info = env.step(env.action_space.sample())
        if term or trunc:
            assert info["result"] in ("win", "loss", "draw")
            break
    else:
        raise AssertionError("episode did not end")


def test_anticheat_opponent_coins_never_rewarded():
    for stage in ("S0", "S1", "S2", "S3"):
        assert shaping_reward(_res(pocketed_opp=2), stage, False) < 0
        assert shaping_reward(_res(pocketed_opp=1, pocketed_own=1), stage, False) <= 0


def test_anticheat_fouls_always_cost():
    for stage in ("S0", "S1", "S2", "S3"):
        base = shaping_reward(_res(pocketed_own=1), stage, True)
        assert shaping_reward(_res(pocketed_own=1, foul=True), stage, True) < base
        assert shaping_reward(_res(foul=True), stage, True) < 0


def test_anticheat_stalling_is_a_draw_worth_zero():
    class Staller:  # the opponent taps the striker gently forever
        name = "staller"

        def act(self, game, player, rng):
            return np.array([0.0, 0.0, -1.0])

    env = CarromEnv(stage="S2", shaping_coef=0.0, opponent=Staller(), seed=1)
    env.reset(seed=1, options={"agent": 0, "first": 0, "no_midgame": True})
    env.game.shots = C.MAX_SHOTS - 1
    _, r, term, _, info = env.step(np.array([1.0, -1.0, -1.0]))  # feeble shot into the side
    assert term and info["result"] == "draw" and r == 0.0


def test_anticheat_shaping_is_zero_in_evaluation():
    env = CarromEnv(stage="S2", shaping_coef=0.0, seed=5)
    env.reset(seed=5)
    for _ in range(300):
        _, r, term, trunc, info = env.step(env.action_space.sample())
        if term or trunc:
            assert r in (-1.0, 0.0, 1.0)
            break
        assert r == 0.0


def test_s0_has_no_opponent_and_agent_always_shoots():
    env = CarromEnv(stage="S0", seed=2)
    env.reset(seed=2)
    for _ in range(10):
        _, _, term, trunc, _ = env.step(env.action_space.sample())
        if term or trunc:
            break
        assert env.game.current == env.agent


@pytest.mark.slow
def test_greedy_beats_random():
    from strikerzero import physics
    boards = 200 if physics.HAVE_NUMBA else 20
    rng = np.random.default_rng(7)
    bots = [GreedyBot(8), RandomBot()]  # Greedy-weak
    wins = 0
    for b in range(boards):
        g = Game(first=b % 2)
        while not g.done:
            play_shot(g, bots[g.current].act(g, g.current, rng), rng)
        wins += g.winner == 0
    assert wins / boards > 0.70, wins / boards
