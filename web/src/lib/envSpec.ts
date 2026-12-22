/** Design facts of the environment (mirrors docs/env-spec.md). These are settings, not results. */
export const OBSERVATION_ROWS: [string, string][] = [
  ['Coin slots (114 numbers)', '19 slots × position, on-board flag and type. Own coins first, then the opponent’s, then the queen'],
  ['Pocketed so far (2)', 'Own and opponent coins pocketed, out of 9'],
  ['Queen state (4)', 'On the board, pending my cover, covered by me, covered by the opponent'],
  ['Time left (1)', 'Shots remaining before the 120-shot draw'],
];

export const ACTION_ROWS: [string, string, string][] = [
  ['Striker position', 'Along your own baseline', '±21.9 cm from the centre, nudged off coins'],
  ['Angle', 'From the baseline', '15° to 165° (forward shots only)'],
  ['Power', 'Striker launch speed', '0.5 to 6.0 m/s'],
];

export const REWARD_ROWS: { term: string; value: string; when: string }[] = [
  { term: 'Win / loss / draw', value: '+1 / −1 / 0', when: 'End of every board' },
  { term: 'Own coin pocketed', value: '+0.10', when: 'Shaping (fades out)' },
  { term: 'Opponent coin pocketed by the agent', value: '−0.10', when: 'Shaping (fades out)' },
  { term: 'Foul (striker pocketed)', value: '−0.20', when: 'Shaping (fades out)' },
  { term: 'Covering the queen', value: '+0.15', when: 'Shaping (fades out)' },
  { term: 'Striker touches a coin', value: '+0.05', when: 'Pocket practice stage only' },
];

export const CURRICULUM_ROWS: { stage: string; name: string; setup: string; opponent: string; promote: string }[] = [
  { stage: 'S0', name: 'Pocket practice', setup: '1 to 3 of its own coins at random spots', opponent: 'None', promote: 'Pockets a coin in more than 40% of shots' },
  { stage: 'S1', name: 'Scattered board', setup: '5 to 9 coins each, random positions', opponent: 'Random bot', promote: 'Beats Random in more than 80% of boards' },
  { stage: 'S2', name: 'Full break', setup: 'Standard starting layout', opponent: 'Random and Greedy-weak', promote: 'Beats Greedy-weak in more than 50% of boards' },
  { stage: 'S3', name: 'Self-play', setup: 'Standard layout, 25% from mid-game positions', opponent: 'Past selves, bots, its current self', promote: 'Runs until the practice budget ends' },
];

export const ANTI_CHEAT = [
  'Pocketing the opponent’s coins is never rewarded.',
  'A foul always costs more than the shot could earn.',
  'Stalling until the 120-shot limit is a draw worth 0, never a win.',
  'Shaping is exactly zero whenever the agent is evaluated.',
];
