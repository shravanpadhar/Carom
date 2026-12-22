"""v1 Club Rules state machine (see docs/rules.md; each rule has an ID R1..R14).

A ``Game`` owns the board state (positions of 20 bodies) and the rules state.
``Game.shoot`` places the striker, simulates the shot and resolves the rules.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from . import constants as C
from .actions import shot_velocity
from .board import place_striker, return_to_centre, standard_layout, baseline_y
from .physics import simulate

QUEEN_BOARD = "board"
QUEEN_PENDING = "pending"
QUEEN_COVERED = "covered"


def own_coins(player: int) -> tuple[int, ...]:
    return C.WHITE if player == 0 else C.BLACK


def opp_coins(player: int) -> tuple[int, ...]:
    return C.BLACK if player == 0 else C.WHITE


@dataclass
class ShotResult:
    shooter: int
    x: float  # own-frame striker x actually used (after nudge)
    angle: float
    power: float
    vx: float  # executed world velocity
    vy: float
    pocketed: list  # body indices in order
    pocketed_own: int = 0
    pocketed_opp: int = 0
    queen_pocketed: bool = False
    striker_pocketed: bool = False
    foul: bool = False
    queen_event: str = "none"  # none | pocketed_pending_cover | covered | returned
    returned: list = field(default_factory=list)  # bodies put back to centre
    early_finish: bool = False  # last coin before queen covered (R11)
    turn_continues: bool = False
    winner: int | None = None
    done: bool = False
    draw: bool = False
    frames: object = None


class Game:
    def __init__(self, first: int = 0):
        self.x, self.y, self.active = standard_layout()
        self.current = first
        self.queen_state = QUEEN_BOARD
        self.queen_owner = -1  # who has it pending / covered
        self.shots = 0
        self.max_shots = C.MAX_SHOTS
        self.done = False
        self.winner: int | None = None
        self.practice = False  # S0 pocket practice: only the shooter's side counts

    # ----- helpers -------------------------------------------------------
    def copy(self) -> "Game":
        g = Game.__new__(Game)
        g.x, g.y, g.active = list(self.x), list(self.y), list(self.active)
        g.current, g.queen_state, g.queen_owner = self.current, self.queen_state, self.queen_owner
        g.shots, g.max_shots, g.done, g.winner = self.shots, self.max_shots, self.done, self.winner
        g.practice = self.practice
        return g

    def pocketed_count(self, player: int) -> int:
        return sum(1 for i in own_coins(player) if self.active[i] < 0.5)

    def left_count(self, player: int) -> int:
        return C.COINS_PER_SIDE - self.pocketed_count(player)

    def to_dict(self) -> dict:
        return {"x": list(self.x), "y": list(self.y), "active": list(self.active), "current": self.current,
                "queen_state": self.queen_state, "queen_owner": self.queen_owner, "shots": self.shots,
                "max_shots": self.max_shots, "done": self.done, "winner": self.winner,
                "practice": self.practice}

    @staticmethod
    def from_dict(d: dict) -> "Game":
        g = Game.__new__(Game)
        g.x, g.y, g.active = list(d["x"]), list(d["y"]), list(d["active"])
        g.current, g.queen_state, g.queen_owner = d["current"], d["queen_state"], d["queen_owner"]
        g.shots, g.max_shots, g.done, g.winner = d["shots"], d.get("max_shots", C.MAX_SHOTS), d["done"], d["winner"]
        g.practice = d.get("practice", False)
        return g

    # ----- one shot --------------------------------------------------------
    def shoot(self, own_x: float, angle: float, power: float, record_frames: bool = False) -> ShotResult:
        """Execute a shot for ``self.current`` (angle/power already include noise)."""
        assert not self.done, "board is over"
        p = self.current
        sx = place_striker(p, own_x, self.x, self.y, self.active)
        sign = 1.0 if p == 0 else -1.0
        vx, vy = shot_velocity(p, angle, power)
        x, y, act = list(self.x), list(self.y), list(self.active)
        x[0], y[0], act[0] = sign * sx, baseline_y(p), 1.0
        vxs = [0.0] * C.N_BODIES
        vys = [0.0] * C.N_BODIES
        vxs[0], vys[0] = vx, vy
        sim = simulate(x, y, vxs, vys, act, record_frames=record_frames)
        self.x, self.y, self.active = sim.x, sim.y, sim.active
        res = ShotResult(shooter=p, x=sx, angle=angle, power=power, vx=vx, vy=vy, pocketed=list(sim.pocketed),
                         frames=sim.frames)
        self.resolve(res)
        return res

    def apply_velocity_shot(self, striker_x_world: float, vx: float, vy: float, record_frames: bool = False) -> ShotResult:
        """Replay helper: execute a recorded shot from exact world velocity."""
        p = self.current
        x, y, act = list(self.x), list(self.y), list(self.active)
        x[0], y[0], act[0] = striker_x_world, baseline_y(p), 1.0
        vxs = [0.0] * C.N_BODIES
        vys = [0.0] * C.N_BODIES
        vxs[0], vys[0] = vx, vy
        sim = simulate(x, y, vxs, vys, act, record_frames=record_frames)
        self.x, self.y, self.active = sim.x, sim.y, sim.active
        sign = 1.0 if p == 0 else -1.0
        res = ShotResult(shooter=p, x=sign * striker_x_world, angle=0.0, power=0.0, vx=vx, vy=vy,
                         pocketed=list(sim.pocketed), frames=sim.frames)
        self.resolve(res)
        return res

    # ----- rules -------------------------------------------------------------
    def resolve(self, res: ShotResult) -> None:
        p = res.shooter
        o = 1 - p
        own = set(own_coins(p))
        opp = set(own_coins(o))
        pk = res.pocketed
        res.striker_pocketed = C.STRIKER in pk
        res.pocketed_own = sum(1 for i in pk if i in own)
        res.pocketed_opp = sum(1 for i in pk if i in opp)
        res.queen_pocketed = C.QUEEN in pk
        res.foul = res.striker_pocketed  # R7
        # striker always leaves the board after the shot
        self.active[0] = 0.0
        self.x[0] = 0.0
        self.y[0] = 0.0
        was_pending = self.queen_state == QUEEN_PENDING and self.queen_owner == p

        if res.foul:
            # R7: own coins and queen pocketed on a foul shot come back; opponent coins stay down.
            for i in pk:
                if i in own or i == C.QUEEN:
                    return_to_centre(i, self.x, self.y, self.active)
                    res.returned.append(i)
            if res.queen_pocketed or was_pending:  # R10
                if was_pending:
                    return_to_centre(C.QUEEN, self.x, self.y, self.active)
                    if C.QUEEN not in res.returned:
                        res.returned.append(C.QUEEN)
                self.queen_state, self.queen_owner = QUEEN_BOARD, -1
                res.queen_event = "returned"
            # R8: penalty, one previously pocketed own coin returns (if any).
            down = [i for i in own_coins(p) if self.active[i] < 0.5]
            if down:
                return_to_centre(down[0], self.x, self.y, self.active)
                res.returned.append(down[0])
            res.turn_continues = False
        else:
            if was_pending:  # R9/R10: this shot must cover
                if res.pocketed_own > 0:
                    self.queen_state, self.queen_owner = QUEEN_COVERED, p
                    res.queen_event = "covered"
                else:
                    return_to_centre(C.QUEEN, self.x, self.y, self.active)
                    res.returned.append(C.QUEEN)
                    self.queen_state, self.queen_owner = QUEEN_BOARD, -1
                    res.queen_event = "returned"
            if res.queen_pocketed:  # R9
                if res.pocketed_own > 0:
                    self.queen_state, self.queen_owner = QUEEN_COVERED, p
                    res.queen_event = "covered"
                else:
                    self.queen_state, self.queen_owner = QUEEN_PENDING, p
                    res.queen_event = "pocketed_pending_cover"
            # R5/R6: continue on own coin or a freshly pocketed queen
            res.turn_continues = res.pocketed_own > 0 or res.queen_event == "pocketed_pending_cover"

        # R11: a side may not finish while the queen is not covered.
        if self.queen_state != QUEEN_COVERED:
            for side in ((p,) if self.practice else (p, o)):
                if self.pocketed_count(side) == C.COINS_PER_SIDE:
                    mine_this_shot = [i for i in pk if i in set(own_coins(side))]
                    back = mine_this_shot[-1] if mine_this_shot else own_coins(side)[0]
                    return_to_centre(back, self.x, self.y, self.active)
                    res.returned.append(back)
                    if side == p:
                        res.early_finish = True
                        res.turn_continues = False
                        if self.queen_state == QUEEN_PENDING:
                            return_to_centre(C.QUEEN, self.x, self.y, self.active)
                            res.returned.append(C.QUEEN)
                            self.queen_state, self.queen_owner = QUEEN_BOARD, -1
                            res.queen_event = "returned"

        # R12: win check (shooter first)
        if self.queen_state == QUEEN_COVERED:
            if self.pocketed_count(p) == C.COINS_PER_SIDE:
                self.winner = p
            elif not self.practice and self.pocketed_count(o) == C.COINS_PER_SIDE:
                self.winner = o
        self.shots += 1
        if self.winner is not None:
            self.done = True
        elif self.shots >= self.max_shots:  # R13
            self.done = True
            res.draw = True
        res.winner = self.winner
        res.done = self.done
        if not self.done and not res.turn_continues:
            self.current = o
