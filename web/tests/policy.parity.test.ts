import { describe, expect, it } from 'vitest';
import { Policy } from '../src/ai/policy';
import { loadFixture } from './fixtures';

describe('policy parity with Python', () => {
  const data = loadFixture('policy_cases.json');
  it('MLP forward pass matches numpy within 1e-9', () => {
    const p = new Policy(data.model);
    for (const c of data.cases) {
      const a = p.act(c.obs);
      for (let i = 0; i < 3; i++) expect(Math.abs(a[i] - c.action[i])).toBeLessThan(1e-9);
    }
  });
  it('rejects malformed models', () => {
    expect(() => new Policy({ ...data.model, act_dim: 2 })).toThrow();
    const bad = structuredClone(data.model);
    bad.layers[0].W[0].pop();
    expect(() => new Policy(bad)).toThrow();
  });
});
