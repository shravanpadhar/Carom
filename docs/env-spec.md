# Environment specification (CarromEnv)

Source: `sim/strikerzero/env.py`, `observation.py`, `actions.py`, `physics.py`. The web app
renders this spec on the Lab page (`web/src/lib/envSpec.ts` mirrors these tables).

## Board and physics
| Part | Value |
|---|---|
| Playing surface | 0.74 m square (half-size 0.37 m) |
| Coin / striker / pocket radius | 0.0159 m / 0.02065 m / 0.02225 m |
| Coin / striker mass | 5.5 g / 15 g |
| Time step | 1/240 s, sub-stepped so no body moves more than half a coin radius per sub-step |
| Friction | constant sliding deceleration 2.4 m/s² |
| Restitution | 0.90 coin-coin, 0.75 cushion |
| Pocketing | a body is pocketed when its centre enters a corner pocket circle |
| Shot ends | all speeds < 1e-3 m/s, or 10 s simulated |

## Perspective
Observations are always from the current shooter's chair: player 1 sees the board rotated
180° and colours swapped, so one policy plays both sides.

## Observation (121 floats)
| Index | Content |
|---|---|
| 0–113 | 19 coin slots × (x, y, on_board, is_own, is_opp, is_queen). Slots 0–8 own coins, 9–17 opponent coins, 18 queen. x, y ÷ 0.37; pocketed coins have x = y = 0 |
| 114, 115 | own coins pocketed ÷ 9, opponent coins pocketed ÷ 9 |
| 116–119 | queen: on board / pending cover by me / covered by me / covered by opponent |
| 120 | shots remaining ÷ 120 |

Normalised by `VecNormalize` (observations only); the stats ship inside every model JSON.

## Action (3 floats in [-1, 1])
| Index | Maps to |
|---|---|
| 0 | striker x along own baseline: a × 0.2191 m (then nudged off coins) |
| 1 | angle from the baseline: 15° + (a+1)/2 × 150° (90° = straight ahead) |
| 2 | striker speed: 0.5 + (a+1)/2 × 5.5 m/s |

Execution noise for every shooter: angle + N(0, 0.75°), power × (1 + N(0, 3%)).

## Episode
One board. One RL step = one agent shot; opponent shots are played inside `step`. 120 total
shots → draw. S0 practice boards end after 30 shots (truncation).

## Rewards
| Term | Value | When |
|---|---|---|
| Win / loss / draw | +1 / −1 / 0 | end of board, always |
| Own coin pocketed | +0.10 each | shaping |
| Opponent coin pocketed by the agent | −0.10 each | shaping |
| Foul (striker pocketed) | −0.20 | shaping |
| Agent covers the queen | +0.15 | shaping |
| Striker touches any coin | +0.05 | shaping, stage S0 only |

Shaping is multiplied by a coefficient that falls linearly from 1.0 to 0.0 over the first 60% of
the budget, and is exactly 0 in evaluation. Anti-cheat tests (`sim/tests/test_env.py`) prove that
pocketing opponent coins is never rewarded, fouls always cost, stalling gives a draw (0) and
shaping is 0 when the coefficient is 0.

## Curriculum (automatic, rolling 500-board window)
| Stage | Setup | Opponent | Promote when |
|---|---|---|---|
| S0 Pocket practice | 1–3 own coins at random spots, agent shoots every turn | none | pockets a coin in > 40% of shots |
| S1 Scattered board | 5–9 random coins each + queen | Random bot | win rate vs Random > 80% |
| S2 Full break | standard layout | Random + Greedy-weak | win rate vs Greedy-weak > 50% |
| S3 Self-play | standard layout | 60% snapshot pool, 20% Greedy, 10% Random, 10% mirror | until the budget ends |

In S2/S3, 25% of boards start from mid-game positions recorded from earlier games.

## Opponents
* **RandomBot**: uniform random action.
* **GreedyBot(K)**: K candidate shots (75% ghost-ball cut shots at own coins / the queen, 25% random),
  each simulated once with execution noise, best immediate score wins
  (own +1, opponent −0.6, foul −2, queen covered +2, pending +0.5, early finish −2, win/loss ±10).
  Greedy-weak K = 8, Greedy-strong K = 32.
* **SnapshotPolicy**: frozen earlier agent; pool sampled ∝ (1 − win rate vs it)² + 0.05.
