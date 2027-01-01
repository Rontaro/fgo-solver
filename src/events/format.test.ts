import { describe, expect, it } from 'vitest';
import { mainRateUps, type Found } from './format';

const row = (key: string, type: Found['type']) => ({ key, type } as Found);
describe('the rate-ups shown first', () => {
  it('puts its own banner, then the GSSR', () => {
    expect(mainRateUps([row('r', 'rotation'), row('g', 'gssr'), row('b', 'banner'), row('b2', 'banner')]).map((r) => r.key)).toEqual(['b', 'g']);
  });
  it('falls back to a rotation, or to nothing', () => {
    expect(mainRateUps([row('r', 'rotation'), row('r2', 'rotation')]).map((r) => r.key)).toEqual(['r']);
    expect(mainRateUps([])).toEqual([]);
  });
});
