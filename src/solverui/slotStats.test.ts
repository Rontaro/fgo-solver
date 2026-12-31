import { describe, expect, it } from 'vitest';
import { okStats, readStats, statsCode, statsOf } from './slotStats';

const s = statsOf({ lv: 100, npLv: 2, skillLv: [10, 9, 8], append2Lv: 10, append5Lv: 1, fou: 2000 });
describe('levels typed by hand', () => {
  it('round trip through a link', () => {
    expect(statsCode(s)).toBe('100-2-10-9-8-10-0-1-2000');
    expect(readStats(statsCode(s))).toEqual(s);
  });
  it('refuses levels that do not exist', () => {
    expect(readStats(statsCode({ ...s, grand: true }))).toEqual({ ...s, grand: true });
    for (const c of ['', '100-6-10-9-8-10-0-1-2000', '100-2-10-9-8-10-0-1', '100-2-10-0-8-10-0-1-2000', '1.5-2-10-9-8-10-0-1-0']) expect(readStats(c)).toBeNull();
    expect(okStats(s)).toBe(true);
    for (const v of [null, {}, { ...s, npLv: 9 }, { ...s, skillLv: [10, 10] }, { ...s, fou: '1000' }]) expect(okStats(v)).toBe(false);
  });
});
