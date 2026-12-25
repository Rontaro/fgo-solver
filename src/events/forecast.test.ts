import { describe, expect, it } from 'vitest';
import { delayFor, forecast, lastRateUps, pairs, type RawEvent, type RawGacha } from './forecast';

const DAY = 86400;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 1000;
const ev = (id: number, start: string, more: Partial<RawEvent> = {}): RawEvent =>
  ({ id, type: 'eventQuest', name: `Event ${id}`, startedAt: at(start), endedAt: at(start) + 14 * DAY, warIds: [id], ...more });
const ga = (id: number, start: string, more: Partial<RawGacha> = {}): RawGacha =>
  ({ id, type: 'stone', name: `Banner ${id}`, imageId: id, openedAt: at(start), closedAt: at(start) + 7 * DAY, featuredSvtIds: [100], ...more });

// winter events arrive after 730 days, summer ones after 700
const jpOld = [ev(1, '2023-12-01'), ev(2, '2023-12-20'), ev(3, '2024-01-01'), ev(4, '2024-07-01'), ev(5, '2024-07-20'), ev(6, '2024-08-05')];
const na = jpOld.map((e) => ({ ...e, startedAt: e.startedAt + (e.id <= 3 ? 730 : 700) * DAY }));

describe('pairs', () => {
  it('leaves out worldwide events and early reruns', () => {
    const jp = [ev(1, '2024-01-01'), ev(2, '2024-01-01'), ev(3, '2024-01-01')];
    expect(pairs(jp, [ev(1, '2024-01-01'), ev(2, '2025-07-01'), ev(3, '2025-12-31')])).toEqual([{ jp: at('2024-01-01'), na: at('2025-12-31') }]);
  });
});

describe('delayFor', () => {
  const known = pairs(jpOld, na);
  it('follows the season of the last year known', () => {
    expect(delayFor(at('2024-12-15'), known).days).toBe(730);
    expect(delayFor(at('2025-07-15'), known).days).toBe(700);
    expect(delayFor(at('2025-07-15'), known).margin).toBeGreaterThanOrEqual(10);
  });
  it('falls back to two years when nothing is known', () => {
    expect(delayFor(at('2025-07-15'), [])).toEqual({ days: 730, margin: 30 });
  });
});

describe('forecast', () => {
  const now = at('2026-11-20');
  const run = (jpE: RawEvent[], jpG: RawGacha[] = [], naG: RawGacha[] = [], naE = na) =>
    forecast(now, [...jpOld, ...jpE], naE, jpG, naG).map((x) => x.id);

  it('shifts dates and keeps the length', () => {
    const [x] = forecast(now, [...jpOld, ev(10, '2024-12-15')], na, [], []);
    expect(x.at).toBe(at('2024-12-15') + 730 * DAY);
    expect(x.end - x.at).toBe(14 * DAY);
    expect(x.jpAt).toBe(at('2024-12-15'));
  });
  it('gives a banner the delay of the event it opened during', () => {
    // the season changes between the two dates: on its own the banner would come before the event
    const early = [ev(7, '2024-02-20'), ev(8, '2024-02-25'), ev(9, '2024-03-01')];
    const naE = [...na, ...early.map((e) => ({ ...e, startedAt: e.startedAt + 700 * DAY }))];
    const [event, banner] = forecast(now, [...jpOld, ...early, ev(10, '2024-12-15', { endedAt: at('2025-01-30') })], naE, [ga(20, '2025-01-25')], []);
    expect(banner.eventId).toBe(10);
    expect(banner.at - banner.jpAt).toBe(event.at - event.jpAt);
  });
  it('drops what NA already has, whatever its date', () => {
    expect(run([ev(10, '2024-12-15')], [], [], [...na, ev(10, '2026-06-01')])).toEqual([]);
    expect(run([], [ga(20, '2024-12-15')], [ga(20, '2026-12-01')])).toEqual([]);
  });
  it('drops shops, permanent quests and events without a map, keeps anniversaries', () => {
    expect(run([
      ev(10, '2024-12-15', { name: 'Exchange Shop' }), ev(11, '2024-12-15', { warIds: [] }), ev(12, '2024-12-15', { endedAt: at('2029-12-31') }),
      ev(13, '2024-12-15', { warIds: [], name: '10th Anniversary' }),
    ])).toEqual([13]);
  });
  it('keeps a late event for two weeks', () => {
    expect(run([ev(10, '2024-11-12'), ev(11, '2024-10-30')])).toEqual([10]);
  });
  it('marks rotations and drops banners without a featured servant', () => {
    const together = Array.from({ length: 6 }, (_, i) => ga(30 + i, '2024-12-20'));
    const list = forecast(now, jpOld, na, [...together, ga(20, '2024-12-15'), ga(21, '2024-12-16', { featuredSvtIds: [] }), ga(22, '2024-12-17', { name: '【週替り】X' })], []);
    expect(list.filter((x) => !x.rotation).map((x) => x.id)).toEqual([20]);
    expect(list.filter((x) => x.rotation)).toHaveLength(7);
  });
  it('puts the pools of a GSSR together, a year after the last one on NA', () => {
    const paid = { type: 'chargeStone' };
    const jp = [ga(40, '2023-12-31', paid), ga(50, '2024-12-31', paid), ga(51, '2024-12-31', { ...paid, featuredSvtIds: [200] }), ga(60, '2024-12-31', { ...paid, closedAt: at('2030-01-01') })];
    const [x, ...rest] = forecast(now, jpOld, na, jp, [ga(40, '2026-01-01', paid)]);
    expect(rest).toEqual([]);
    expect(x).toMatchObject({ kind: 'gssr', at: at('2027-01-01'), pools: [{ id: 50, svtIds: [100] }, { id: 51, svtIds: [200] }] });
    // NA announces it with the same ids
    expect(forecast(now, jpOld, na, jp, [ga(40, '2026-01-01', paid), ga(50, '2027-01-01', paid)])).toEqual([]);
  });
});

describe('lastRateUps', () => {
  it('keeps the latest one already started', () => {
    expect(lastRateUps(at('2026-11-20'), [ga(1, '2026-01-01'), ga(2, '2026-05-01'), ga(3, '2026-12-01')]).get(100)).toBe(at('2026-05-01'));
  });
});
