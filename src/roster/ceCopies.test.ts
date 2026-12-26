import { describe, expect, it } from 'vitest';
import type { CompactCE, QuestWar } from '../data/types';
import { copiesOf, eventCesNow, eventGain, setCopies, setCopyLevel } from './ceCopies';

const ce = { collectionNo: 34, atkGrowth: Array.from({ length: 100 }, (_, i) => i) };
const other = { collectionNo: 48, lv: 60, mlb: false };

describe('copies of a CE', () => {
  it('adds MLB copies at the top level and the others at 20, leaving other CEs alone', () => {
    const a = setCopies(setCopies([other], ce, true, 1), ce, false, 2);
    expect(a).toEqual([other, { collectionNo: 34, lv: 100, mlb: true }, { collectionNo: 34, lv: 20, mlb: false }, { collectionNo: 34, lv: 20, mlb: false }]);
    expect(copiesOf(a, 34)).toEqual({ mlb: 1, plain: 2 });
  });
  it('keeps the level of the copies already there, and takes the lowest away', () => {
    const own = [{ collectionNo: 34, lv: 20, mlb: false }, { collectionNo: 34, lv: 55, mlb: false }];
    expect(setCopies(own, ce, false, 1)).toEqual([{ collectionNo: 34, lv: 55, mlb: false }]);
    expect(setCopies(own, ce, false, 0)).toEqual([]);
  });
});

describe('CEs of the events open now', () => {
  const NOW = 1_000_000_000, DAY = 86_400;
  const war = (eventId: number, from: number, to: number) => ({ warId: eventId, warName: `W${eventId}`, eventId, quests: [{ openedAt: NOW + from * DAY, closedAt: NOW + to * DAY }] }) as QuestWar;
  const bonus = (no: number, eventId: number) => ({ collectionNo: no, effects: [], effectsMlb: [], bonusMlb: [{ eventId, item: 1, kind: 'drop', value: 2 }] }) as unknown as CompactCE;
  it('only events that are open and not permanent, newest CE first', () => {
    const wars = [war(1, -2, 5), war(2, -9, -1), war(3, 1, 5), war(4, -2, 2000), war(0, -2, 5)];
    const got = eventCesNow([bonus(10, 1), bonus(11, 1), bonus(12, 2), bonus(13, 3), bonus(14, 4)], wars, NOW);
    expect(got.map((e) => [e.name, e.ces.map((c) => c.collectionNo)])).toEqual([['W1', [11, 10]]]);
  });
  it('a CE made for the event by its field trait is there too, first, with what it does', () => {
    const e = { kind: 'powerUp', target: 'self', lv: [{ value: 2000, turns: -1, count: -1 }], fieldTraits: [94000168] };
    const sion = { collectionNo: 9, effects: [], effectsMlb: [e] } as unknown as CompactCE;
    const [ev] = eventCesNow([bonus(10, 1), sion], [{ ...war(1, -2, 5), traits: [94000168] }], NOW);
    expect(ev!.ces.map((c) => [c.collectionNo, eventGain(c, ev!)])).toEqual([[9, { power: 200, drops: 0 }], [10, { power: 0, drops: 2 }]]);
    expect(eventCesNow([sion], [war(1, -2, 5)], NOW)).toEqual([]);
  });
});

describe('setCopyLevel', () => {
  it('changes one copy of that CE only', () => {
    const own = [{ collectionNo: 1, lv: 20, mlb: false }, { collectionNo: 2, lv: 20, mlb: false }, { collectionNo: 1, lv: 20, mlb: true }];
    expect(setCopyLevel(own, 1, 1, 80).map((o) => o.lv)).toEqual([20, 20, 80]);
  });
});
