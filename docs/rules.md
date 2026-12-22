# StrikerZero v1 "Club Rules" (single board)

These are the exact rules the Python engine (`sim/strikerzero/rules.py`) and the
TypeScript engine (`web/src/engine/rules.ts`) implement. Every rule has an ID;
each ID maps to at least one test in `sim/tests/test_rules.py` and
`web/tests/rules.test.ts`.

**Owner: please read and confirm these rules (Phase 0 "done when").**

| ID | Rule |
|---|---|
| R1 | Two players: **White** (player 0, bottom baseline) and **Black** (player 1, top baseline). Each has 9 coins. The red **queen** belongs to nobody. |
| R2 | Start: standard layout (queen in the centre, a 6-coin inner ring and a 12-coin outer ring, colours alternating). The player who breaks is chosen before the board (You / AI / Random in the app). |
| R3 | The striker is placed on the shooter's own baseline, within the base-circle limits. If it would overlap a coin it is moved to the nearest free spot (tries +2 mm, -2 mm, +4 mm, -4 mm, ...). |
| R4 | Shots go forward only: angle 15° to 165° from the baseline, striker speed 0.5 to 6.0 m/s. Every shooter (human-assist aside) gets the same small random execution noise on angle and power. |
| R5 | Pocketing at least one of **your own** coins (no foul) = you shoot again. |
| R6 | Pocketing only opponent coins: they stay pocketed (they count for the opponent) and your turn ends. Pocketing nothing ends your turn. |
| R7 | **Foul**: the striker goes into a pocket. Your turn ends. Your own coins and the queen pocketed on that shot come back to the centre; opponent coins pocketed on that shot stay pocketed. |
| R8 | Foul penalty: one of your previously pocketed coins also returns to the centre. If you have none pocketed, you just lose the turn. |
| R9 | Pocketing the queen (no foul) gives another shot. If you pocket one of your own coins **in the same shot**, the queen is **covered** immediately. Otherwise the queen is *pending*: your next shot (same turn) must pocket one of your coins to cover it. |
| R10 | If the covering shot fails (no own coin, or a foul), the queen returns to the centre. A failed cover with no own coin also ends the turn. |
| R11 | You may not finish before the queen is covered: if all 9 of a side's coins are down while the queen is not covered, that side's last coin returns to the centre. If it was the shooter's side, the shooter's turn ends. |
| R12 | **Win**: a side with all 9 coins pocketed while the queen is covered (by anyone) wins. If one shot completes both sides, the shooter wins. |
| R13 | **Draw**: after 120 shots in total (both players) with no winner. Stalling therefore earns a draw (reward 0), never a win. |
| R14 | Returned coins go to the free spot nearest the centre (deterministic grid search, 4 mm grid, nearest first). |

Out of scope in v1: thumb/backward shots, "due" penalties carried to later
turns, multi-board points, doubles.
