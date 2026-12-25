import { describe, expect, it } from 'vitest';
import type { ExpectedItem, Forecast, Live, Servant } from './atlas';
import { ics } from './calendar';
import { joinServer, refreshPin, watchDoc, type Follow, type Pin, type WatchDoc } from './follow';
import { chance, quartzAt, summons, usualRate } from './quartz';

describe('quartz', () => {
  it('counts summons, savings and chances', () => {
    expect(summons(95, 2)).toBe(3 * 11 + 1 + 2);
    expect(quartzAt({ quartz: 100, tickets: 0, monthly: 50 }, 30.44 * 86400 * 2)).toBe(200);
    expect(quartzAt({ quartz: 100, tickets: 0, monthly: 50 }, -5)).toBe(100);
    expect(chance(100, 0.8, true)).toBeCloseTo(0.552, 3);
    expect(chance(330, 0.8, true)).toBe(1);
    expect(chance(330, 0.8, false)).toBeLessThan(1);
    expect([usualRate(5, 1), usualRate(5, 2), usualRate(4, 1), usualRate(4, 2)]).toEqual([0.8, 0.4, 1.5, 1.2]);
  });
});

describe('calendar', () => {
  const e = { uid: 'x', title: 'A, b; c', start: Date.UTC(2027, 0, 1, 4) / 1000, end: Date.UTC(2027, 0, 3, 4) / 1000, note: 'n\nm' };
  it('writes real times and whole days', () => {
    expect(ics({ ...e, allDay: false }, 0)).toContain('DTSTART:20270101T040000Z\r\nDTEND:20270103T040000Z\r\nSUMMARY:A\\, b\\; c\r\nDESCRIPTION:n\\nm\r\n');
    expect(ics({ ...e, allDay: true }, 0)).toContain('DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270103\r\n');
  });
  it('folds long lines by bytes', () => {
    for (const l of ics({ ...e, allDay: true, title: '★'.repeat(90) }, 0).split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe('follow', () => {
  const svt = (id: number) => ({ id, name: `S${id}` }) as Servant;
  const item = (id: number, more: Partial<ExpectedItem> = {}) =>
    ({ kind: 'banner', id, name: `B${id}`, at: 1000, end: 2000, margin: 10, jpAt: 0, svtIds: [], servants: [svt(1)], ...more }) as ExpectedItem;
  const data = { items: [item(10), item(11, { rotation: true }), item(12, { servants: [svt(2)] }),
    item(20, { kind: 'gssr', servants: [], pools: [{ id: 20, name: 'a', svtIds: [], servants: [svt(1)] }, { id: 21, name: 'b', svtIds: [], servants: [svt(3)] }] })] } as unknown as Forecast;
  const pin: Pin = { ids: [10], kind: 'banner', name: 'p', at: 5, margin: 3, svtIds: [1] };
  const f: Follow = { servants: [{ id: 1, name: 'S1' }], pins: [pin], telegram: true, linked: true, updatedAt: '2027-01-01' };

  it('sends the estimates of the followed servants, not the rotations', () => {
    const doc = watchDoc(f, data, (x) => x.name);
    expect(doc.expected.map((x) => [x.ids, x.svtIds])).toEqual([[[10], [1]], [[20, 21], [1]]]);
    expect(doc.pins[0]).toMatchObject({ at: 1000, margin: 10 });
  });
  it("takes NA's date when it is out", () => {
    expect(refreshPin(pin, { banners: [{ id: 10, start: 777 }], gssr: [] } as unknown as Live, data)).toMatchObject({ at: 777, margin: 0 });
    expect(refreshPin({ ...pin, ids: [99] }, null, data)).toMatchObject({ at: 5 });
  });
  it('joins the lists once, then the last change wins', () => {
    const server: WatchDoc = { enabled: true, servants: [{ id: 2, name: 'S2' }], pins: [], expected: [], updatedAt: '2027-02-01' };
    expect(joinServer({ ...f, linked: false }, server).servants.map((s) => s.id)).toEqual([1, 2]);
    expect(joinServer(f, server).servants.map((s) => s.id)).toEqual([2]);
    expect(joinServer({ ...f, updatedAt: '2027-03-01' }, server).servants.map((s) => s.id)).toEqual([1]);
    expect(joinServer({ ...f, updatedAt: '', servants: [], pins: [], linked: false }, server).servants.map((s) => s.id)).toEqual([2]);
  });
});
