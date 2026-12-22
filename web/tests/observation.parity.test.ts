import { describe, expect, it } from 'vitest';
import { observation, OBS_DIM } from '../src/engine/observation';
import { Game } from '../src/engine/rules';
import { loadFixture } from './fixtures';

describe('observation parity with Python', () => {
  const data = loadFixture('observation_cases.json');
  it(`matches within 1e-9 (${data.cases.length} cases)`, () => {
    expect(data.cases.length).toBeGreaterThanOrEqual(50);
    for (const c of data.cases) {
      const o = observation(Game.fromDict(c.state), c.player);
      expect(o.length).toBe(OBS_DIM);
      for (let i = 0; i < OBS_DIM; i++) expect(Math.abs(o[i] - c.obs[i])).toBeLessThan(1e-9);
    }
  });
});
