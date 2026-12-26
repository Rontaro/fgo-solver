import { describe, expect, it } from 'vitest';
import type { ExpectedItem, Forecast, Live, Servant } from './atlas';
import { ics } from './calendar';
import { joinServer, refreshPin, watchDoc, type Follow, type Pin, type WatchDoc } from './follow';
import { matGroups, missing, need, rewards, rosterLacks, type Amount } from './mats';
import { inOrder, plan } from './plan';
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
  const f: Follow = { servants: [{ id: 1, name: 'S1' }], pins: [pin], telegram: true, linked: 'me', updatedAt: '2027-01-01' };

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
    expect(joinServer({ ...f, linked: '' }, server, 'me').servants.map((s) => s.id)).toEqual([1, 2]);
    expect(joinServer(f, server, 'me').servants.map((s) => s.id)).toEqual([2]);
    expect(joinServer(f, server, 'someone else').servants.map((s) => s.id)).toEqual([1, 2]);
    expect(joinServer({ ...f, updatedAt: '2027-03-01' }, server, 'me').servants.map((s) => s.id)).toEqual([1]);
    expect(joinServer({ ...f, updatedAt: '', servants: [], pins: [], linked: '' }, server, 'me').servants.map((s) => s.id)).toEqual([2]);
  });
});

describe('quartz plan', () => {
  const DAY = 86400, s = { quartz: 1000, tickets: 0, monthly: 0 };
  it('serves the first choice even when its date is later', () => {
    expect(plan([{ key: 'late', end: 60 * DAY, want: 900 }, { key: 'soon', end: 10 * DAY, want: 900 }], s, 0)).toEqual([900, 100]);
    expect(plan([{ key: 'soon', end: 10 * DAY, want: 900 }, { key: 'late', end: 60 * DAY, want: 900 }], s, 0)).toEqual([900, 100]);
  });
  it('lets a sooner one use what is earned back in time', () => {
    const m = { quartz: 900, tickets: 0, monthly: 300 }, month = 30.44 * DAY;
    expect(plan([{ key: 'late', end: 3 * month, want: 900 }, { key: 'soon', end: 1, want: 900 }], m, 0)).toEqual([900, 900]);
    expect(plan([{ key: 'late', end: 2 * month, want: 900 }, { key: 'soon', end: 1, want: 900 }], m, 0)).toEqual([900, 600]);
    // the middle one cannot take what the last one, more wanted, needs
    expect(plan([{ key: 'c', end: 2 * month, want: 1500 }, { key: 'a', end: 1, want: 100 }, { key: 'b', end: month, want: 100 }], m, 0)).toEqual([1500, 0, 0]);
  });
  it('keeps the saved order and puts new goals after it by date', () => {
    const g = (key: string, end: number) => ({ key, end });
    expect(inOrder([g('a', 1), g('b', 2), g('d', 9), g('c', 3)], ['b', 'a']).map((x) => x.key)).toEqual(['b', 'a', 'c', 'd']);
  });
});

describe('materials', () => {
  it('takes off what is in the bag', () => {
    expect([...missing(new Map([[1, 15], [2, 10], [3, 8]]), { 1: 5, 2: 10, 3: 99, 4: 1 })]).toEqual([[1, 10]]);
    expect([...missing(new Map([[1, 15]]))]).toEqual([[1, 15]]);
  });
  const m = { a: [[[1, 5]], [[1, 10]], [[2, 5]], [[2, 10]]] as Amount[][], s: Array.from({ length: 9 }, (_, i): Amount[] => [[3, i + 1]]) };
  it('counts the ascensions from the level and the skills up to the target', () => {
    expect([...need(m, 5, { lv: 1, skillLv: [9, 9, 9] }, 9)]).toEqual([[1, 15], [2, 15]]);
    expect([...need(m, 5, { lv: 75, skillLv: [9, 8, 10] }, 9)]).toEqual([[2, 10], [3, 8]]);
    expect([...need(m, 5, { lv: 90, skillLv: [9, 9, 10] }, 10)]).toEqual([[3, 18]]);
    expect(need(m, 4, { lv: 80, skillLv: [10, 10, 10] }, 10).size).toBe(0);
  });
  it('adds up what an event gives', () => {
    const gift = (objectId: number, num: number, type = 'item') => ({ type, objectId, num });
    expect(rewards({
      shop: [{ purchaseType: 'item', targetIds: [6512], setNum: 2, limitNum: 5 }, { purchaseType: 'item', targetIds: [6512], setNum: 1, limitNum: 0 },
        { purchaseType: 'item', targetIds: [94138903], setNum: 1, limitNum: 9 }, { purchaseType: 'servant', targetIds: [9401], setNum: 1, limitNum: 4 }],
      warBoards: [{ stages: [{ squares: [{ treasures: [{ gifts: [gift(6503, 6)] }] }, {}] }] }],
      missions: [{ gifts: [gift(6512, 1), gift(6503, 1, 'servant')] }], rewards: [{ gifts: [gift(6512, 1)] }], towers: [{ rewards: [{ gifts: [gift(6503, 1)] }] }],
      lotteries: [{ boxes: [{ maxNum: 3, gifts: [gift(6505, 2)] }] }],
    })).toEqual({ fixed: [[6512, 12], [6503, 7]], lottery: [[6505, 6]] });
    expect(rewards({})).toEqual({ fixed: [], lottery: [] });
  });
});

describe('the materials page', () => {
  it('lists gems and statues apart, the rest by rarity in the game\'s order, without event items', () => {
    const x = (name: string, bg: string, pri: number) => ({ name, icon: '', bg, pri });
    const g = matGroups({ 6001: x('Gem', 'bronze', 100), 7001: x('Piece', 'silver', 150), 6503: x('Bone', 'bronze', 201), 6516: x('Dust', 'bronze', 200), 6505: x('Heart', 'gold', 300), 94000505: x('Candy', 'gold', 1) });
    expect(g.map(([k, l]) => [k, l.map((i) => i.name)])).toEqual([['bronze', ['Dust', 'Bone']], ['gold', ['Heart']], ['gem', ['Gem', 'Piece']]]);
  });
  it('counts what the raised servants of the roster lack, minus the bag', () => {
    const s: Amount[][] = Array.from({ length: 9 }, () => [[6503, 2]]), m = { items: {}, servants: { 1: { a: [], s }, 2: { a: [], s } } };
    const o = (collectionNo: number, lv: number) => ({ collectionNo, lv, skillLv: [9, 9, 8] }) as unknown as Parameters<typeof rosterLacks>[1][number];
    expect([...rosterLacks(m, [o(1, 90), o(2, 1)], () => 5, undefined)]).toEqual([[6503, 2]]);
    expect([...rosterLacks(m, [o(1, 90)], () => 5, { 6503: 2 })]).toEqual([]);
  });
});
