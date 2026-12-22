"""One or more tests per rule in docs/rules.md (IDs in test names)."""
import numpy as np

from strikerzero import constants as C
from strikerzero.board import place_striker, standard_layout, return_to_centre
from strikerzero.rules import Game, QUEEN_BOARD, QUEEN_COVERED, QUEEN_PENDING

from conftest import down, fake_shot

W, B, Q = list(C.WHITE), list(C.BLACK), C.QUEEN


def test_R1_teams_and_counts():
    g = Game()
    assert len(W) == 9 and len(B) == 9
    assert g.left_count(0) == 9 and g.left_count(1) == 9
    assert g.active[0] == 0.0  # striker starts off the board


def test_R2_standard_layout_no_overlap_and_symmetric():
    x, y, act = standard_layout()
    assert x[Q] == 0.0 and y[Q] == 0.0
    for i in range(1, 20):
        for j in range(i + 1, 20):
            d = ((x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2) ** 0.5
            assert d >= 2 * C.COIN_R
    # rotating 180 degrees maps each white coin onto a black coin spot
    white = {(round(x[i], 12), round(y[i], 12)) for i in W}
    black = {(round(-x[i], 12) + 0.0, round(-y[i], 12) + 0.0) for i in B}
    assert white == black


def test_R2_first_shooter():
    assert Game(first=1).current == 1


def test_R3_striker_clamped_and_nudged():
    g = Game()
    assert place_striker(0, 5.0, g.x, g.y, g.active) == C.STRIKER_X_MAX
    # put a coin on the baseline at x=0 and ask for x=0
    g.x[1], g.y[1] = 0.0, C.BASELINE_Y
    sx = place_striker(0, 0.0, g.x, g.y, g.active)
    assert abs(sx) >= C.COIN_R + C.STRIKER_R - 1e-9
    assert sx > 0  # +step is tried first
    # player 1's frame is mirrored
    g2 = Game()
    g2.x[1], g2.y[1] = 0.0, -C.BASELINE_Y
    sx2 = place_striker(1, 0.0, g2.x, g2.y, g2.active)
    assert abs(sx2) >= C.COIN_R + C.STRIKER_R - 1e-9


def test_R4_angle_and_power_ranges():
    from strikerzero.actions import action_to_shot
    x, a, p = action_to_shot([-1, -1, -1])
    assert a == C.ANGLE_MIN and p == C.POWER_MIN and x == -C.STRIKER_X_MAX
    x, a, p = action_to_shot([1, 1, 1])
    assert a == C.ANGLE_MAX and p == C.POWER_MAX
    x, a, p = action_to_shot([7, -9, 3])  # clipped
    assert a == C.ANGLE_MIN and p == C.POWER_MAX


def test_R4_noise_applies_and_is_small():
    from strikerzero.actions import apply_noise
    rng = np.random.default_rng(0)
    out = [apply_noise(90.0, 3.0, rng) for _ in range(2000)]
    angs = np.array([o[0] for o in out])
    assert 0.5 < angs.std() < 1.0


def test_R5_own_coin_continues():
    g = Game(first=0)
    r = fake_shot(g, [W[0]])
    assert r.turn_continues and g.current == 0 and not r.foul


def test_R6_only_opponent_coins_ends_turn_and_they_count_for_opponent():
    g = Game(first=0)
    r = fake_shot(g, [B[0], B[1]])
    assert not r.turn_continues and g.current == 1
    assert g.pocketed_count(1) == 2


def test_R6_nothing_pocketed_ends_turn():
    g = Game(first=0)
    r = fake_shot(g, [])
    assert not r.turn_continues and g.current == 1


def test_R7_striker_foul_returns_own_and_queen_keeps_opponent():
    g = Game(first=0)
    r = fake_shot(g, [W[0], B[0], Q, 0])
    assert r.foul and not r.turn_continues and g.current == 1
    assert g.active[W[0]] == 1.0 and g.active[Q] == 1.0
    assert g.active[B[0]] == 0.0
    assert g.queen_state == QUEEN_BOARD


def test_R8_foul_penalty_returns_one_pocketed_coin():
    g = Game(first=0)
    down(g, [W[0], W[1]])
    r = fake_shot(g, [0])
    assert r.foul
    assert g.pocketed_count(0) == 1
    assert W[0] in r.returned


def test_R8_foul_with_nothing_pocketed_just_loses_turn():
    g = Game(first=0)
    r = fake_shot(g, [0])
    assert r.foul and g.current == 1 and r.returned == []


def test_R9_queen_and_own_coin_same_shot_is_covered():
    g = Game(first=0)
    r = fake_shot(g, [Q, W[0]])
    assert g.queen_state == QUEEN_COVERED and g.queen_owner == 0
    assert r.queen_event == "covered" and r.turn_continues


def test_R9_queen_alone_is_pending_and_continues():
    g = Game(first=0)
    r = fake_shot(g, [Q])
    assert g.queen_state == QUEEN_PENDING and g.queen_owner == 0
    assert r.turn_continues and g.current == 0


def test_R9_cover_on_next_shot():
    g = Game(first=0)
    fake_shot(g, [Q])
    r = fake_shot(g, [W[2]])
    assert g.queen_state == QUEEN_COVERED and r.queen_event == "covered"


def test_R10_failed_cover_returns_queen_and_ends_turn():
    g = Game(first=0)
    fake_shot(g, [Q])
    r = fake_shot(g, [B[0]])
    assert g.queen_state == QUEEN_BOARD and g.active[Q] == 1.0
    assert r.queen_event == "returned" and g.current == 1


def test_R10_foul_while_pending_returns_queen():
    g = Game(first=0)
    fake_shot(g, [Q])
    r = fake_shot(g, [W[0], 0])
    assert g.queen_state == QUEEN_BOARD and g.active[Q] == 1.0 and r.foul


def test_R11_last_coin_before_queen_returns():
    g = Game(first=0)
    down(g, W[:8])
    r = fake_shot(g, [W[8]])
    assert r.early_finish and not r.turn_continues
    assert g.pocketed_count(0) == 8 and g.active[W[8]] == 1.0
    assert not g.done


def test_R11_opponent_cannot_be_finished_for_them_before_queen():
    g = Game(first=0)
    down(g, B[:8])
    r = fake_shot(g, [B[8]])
    assert g.pocketed_count(1) == 8 and not g.done


def test_R12_win_with_queen_covered_by_anyone():
    g = Game(first=0)
    down(g, W[:8])
    g.active[Q] = 0.0
    g.queen_state, g.queen_owner = QUEEN_COVERED, 1  # opponent covered it earlier
    r = fake_shot(g, [W[8]])
    assert g.done and g.winner == 0 and r.winner == 0


def test_R12_last_coin_plus_queen_same_shot_wins():
    g = Game(first=0)
    down(g, W[:8])
    r = fake_shot(g, [Q, W[8]])
    assert g.done and g.winner == 0


def test_R12_pocketing_opponents_last_coin_makes_them_win():
    g = Game(first=0)
    down(g, B[:8])
    g.active[Q] = 0.0
    g.queen_state, g.queen_owner = QUEEN_COVERED, 0
    fake_shot(g, [B[8]])
    assert g.done and g.winner == 1


def test_R13_shot_cap_is_draw():
    g = Game(first=0)
    g.shots = C.MAX_SHOTS - 1
    r = fake_shot(g, [])
    assert g.done and g.winner is None and r.draw


def test_R14_returned_coin_goes_to_free_spot_near_centre():
    g = Game()
    down(g, [W[0]])
    return_to_centre(W[0], g.x, g.y, g.active)  # centre is occupied by the queen
    assert g.active[W[0]] == 1.0
    for i in range(1, 20):
        if i != W[0] and g.active[i] > 0.5:
            d = ((g.x[i] - g.x[W[0]]) ** 2 + (g.y[i] - g.y[W[0]]) ** 2) ** 0.5
            assert d >= 2 * C.COIN_R - 1e-12


def test_full_board_real_physics_terminates(rng):
    from strikerzero.opponents import RandomBot, play_shot
    g = Game()
    bot = RandomBot()
    while not g.done:
        play_shot(g, bot.act(g, g.current, rng), rng)
    assert g.shots <= C.MAX_SHOTS
