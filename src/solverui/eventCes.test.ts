import { describe, it, expect } from 'vitest';
import oniRaw from '../../test/fixtures/pioneering-oni.json';
import kscopeRaw from '../../test/fixtures/kaleidoscope.json';
import questRaw from '../../test/fixtures/quest-ghost-invention.json';
import prisonRaw from '../../test/fixtures/quest-prison-ruins.json';
import { compactCE } from '../data/compact';
import type { RawQuest } from '../engine/quest';
import { cePoolFor, ceDropBonus, dropCes, eventCeFill, eventCesFor, eventPicksFor } from './eventCes';

const oni = compactCE(oniRaw as any);
const kscope = compactCE(kscopeRaw as any);

describe('eventCesFor', () => {
  it('Pioneering Oni is an event CE of the Ghost Room node, Kaleidoscope is not', () => {
    const got = eventCesFor([kscope, oni], questRaw as unknown as RawQuest, 80494);
    expect(got.map((c) => c.collectionNo)).toEqual([oni.collectionNo]);
  });
  it('none on a node outside the event', () => {
    expect(eventCesFor([kscope, oni], prisonRaw as unknown as RawQuest, 0)).toEqual([]);
  });
});

describe('eventPicksFor', () => {
  const farm = { ...kscope, id: 950, collectionNo: 950, bonusMlb: [{ eventId: 80494, item: 1, kind: 'point' as const, value: 600 }] };
  it('the CEs for drops and points come after the ones with an effect here, the others of the game do not', () => {
    expect(eventPicksFor([kscope, farm, oni], questRaw as unknown as RawQuest, 80494).map((c) => c.collectionNo)).toEqual([oni.collectionNo, 950]);
    expect(eventPicksFor([kscope, farm, oni], prisonRaw as unknown as RawQuest, 0)).toEqual([]);
  });
});

describe('eventCeFill', () => {
  const ces = eventCesFor([kscope, oni], questRaw as unknown as RawQuest, 80494);
  const ev = 80494;
  it('owned copies, best drop bonus first, minus the copies the team already wears; support gets the best MLB', () => {
    expect(ceDropBonus(oni, true, ev)).toBeGreaterThan(ceDropBonus(oni, false, ev));
    const owned = [
      { collectionNo: oni.collectionNo, lv: 1, mlb: false },
      { collectionNo: kscope.collectionNo, lv: 100, mlb: true },
      { collectionNo: oni.collectionNo, lv: 50, mlb: true },
      { collectionNo: oni.collectionNo, lv: 20, mlb: false },
    ];
    const f = eventCeFill(ces, owned, [oni.collectionNo], ev);
    // Kaleidoscope is no event CE; the first Oni copy is the one a slot wears.
    expect(f.roster.map((c) => [c.ce.collectionNo, c.lv, c.mlb])).toEqual([[oni.collectionNo, 50, true], [oni.collectionNo, 20, false]]);
    expect(f.support).toEqual({ ce: oni, lv: oni.atkGrowth.length, mlb: true });
  });
  it('no event CE: nothing to equip', () => {
    expect(eventCeFill([], [{ collectionNo: oni.collectionNo, lv: 1, mlb: true }], [], ev)).toEqual({ roster: [], support: null });
  });
});

describe('cePoolFor', () => {
  it('every CE of the game that can help, once: owned copies, then the easy ones, then the rest newest first', () => {
    const other = (no: number, unsupported: string[] = []) => ({ ...kscope, id: no, collectionNo: no, unsupported });
    const useless = { ...other(903), effects: [], effectsMlb: [] };
    const p = cePoolFor([kscope, oni, other(900), other(901), other(902, ['x']), useless], [oni], [{ collectionNo: 900, lv: 20, mlb: false }], []);
    expect(p.own.map((c) => [c.ce.collectionNo, c.mlb])).toEqual([[900, false]]);
    expect(p.any.map((c) => [c.ce.collectionNo, c.mlb])).toEqual([[900, true], [kscope.collectionNo, true], [oni.collectionNo, true]]);
    expect(p.rest!.map((c) => c.ce.collectionNo)).toEqual([901]);
  });
});

describe('dropCes', () => {
  it('lists the CEs with a drop bonus in the event, best first', () => {
    const ce = (collectionNo: number, eventId: number, kind: string, value: number) =>
      ({ collectionNo, bonus: [], bonusMlb: [{ eventId, item: 1, kind, value }] }) as never;
    const ces = [ce(1, 9, 'drop', 1), ce(2, 9, 'drop', 2), ce(3, 8, 'drop', 5), ce(4, 9, 'point', 5), ce(5, 9, 'drop', 1)];
    expect(dropCes(ces, 9)).toEqual([2, 5, 1]);
    expect(dropCes(ces, 0)).toEqual([]);
  });
});
