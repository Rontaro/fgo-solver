import { expect, it } from 'vitest';
import type { CompactCE, CompactServant } from '../data/types';
import { farmOf } from '../data/compact';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import type { OwnedServant } from '../roster/types';
import type { Solution, Step } from '../solver/solve';
import { fillPlaces, homeCes, type Bag, type Pin } from './fill';

const enemy = { hp: 1, className: 'assassin', attribute: 'human', traits: [], tdRate: 900 };
const fight = { mc: mcCombat, mcLv: 10, quest: { waves: [[enemy]] }, constants };
const own = (no: number, lv = 80): OwnedServant => ({ collectionNo: no, lv, npLv: 1, skillLv: [1, 1, 1], append2Lv: 0, fou: 0 });
const svt = (no: number, cost: number, rarity: number) => ({ ...castoria, id: no, collectionNo: no, name: `s${no}`, cost, rarity, skills: [], passives: [], np: null, unsupported: [] }) as CompactServant;
const ce = (no: number, cost: number, more: Partial<CompactCE>) => ({ id: no, collectionNo: no, name: `c${no}`, face: '', cost, atkGrowth: Array(100).fill(0), effects: [], effectsMlb: [], unsupported: [], ...more }) as CompactCE;
const alt = { ...member(altria, 'alt', { npLv: 5, ce: { ...kaleidoscope, cost: 12 }, ceLv: 100, ceMlb: true }) };
const team = [{ ...alt, svt: { ...alt.svt, cost: 16 } }, member(castoria, 's1'), member(castoria, 'r2')];
const turns: Step[][] = [[{ kind: 'np', unit: 'alt', targetIndex: 0 }]];
const solution = { turns, margins: [1], actions: 0, usesSwap: false } as Solution;
const bag: Bag = {
  servants: new Map([[901, svt(901, 16, 5)], [902, svt(902, 3, 1)], [903, svt(903, 12, 4)]]), owned: [own(901), own(902), own(903)],
  ces: new Map([[1, ce(1, 12, { farmMlb: [{ kind: 'bond', value: 100 }] })], [2, ce(2, 5, { farm: [{ kind: 'qp', value: 20 }] })], [3, ce(3, 9, { bonus: [{ eventId: 7, item: 1, kind: 'drop', value: 1 }] })]]),
  ownedCes: [{ collectionNo: 1, lv: 100, mlb: true }, { collectionNo: 2, lv: 20, mlb: false }, { collectionNo: 3, lv: 20, mlb: false }],
};
const fill = (maxCost: number, eventId = 0, first: 'qp' | null = null, b = bag) => {
  const f = fillPlaces(team, ['r2'], (k) => k === 's1', b, { maxCost, eventId, first }, fight, solution);
  return f && { team: f.team, ce: f.members.get(f.team[2]!)?.ce?.collectionNo ?? null, cost: f.cost };
};

it('a free place takes the bond CE first, then the best servant the cost left pays for', () => {
  expect(fill(113)).toEqual({ team: ['alt', 's1', 'r901'], ce: 1, cost: 56 });
  // 28 + 12 leaves 5: only the 1★.
  expect(fill(45)).toEqual({ team: ['alt', 's1', 'r902'], ce: 1, cost: 43 });
  // No room for the bond CE: the next one.
  expect(fill(40)).toEqual({ team: ['alt', 's1', 'r902'], ce: 2, cost: 36 });
  expect(fill(30)).toBeNull();
});
it('the event items come before bond on its node, QP when asked for', () => {
  expect(fill(113, 7)?.ce).toBe(3);
  expect(fill(113, 8)?.ce).toBe(1);
  expect(fill(113, 7, 'qp')?.ce).toBe(2);
  expect(homeCes([...bag.ces.values()], bag.ownedCes.slice(0, 2), 0, null).map((c) => c.collectionNo)).toEqual([1, 2]);
});
it('a servant already in the party or a CE already worn is not used twice', () => {
  const inside = team.map((m) => (m.key === 'alt' ? { ...m, svt: { ...m.svt, collectionNo: 901 }, ce: { ...m.ce!, collectionNo: 1 } } : m));
  const f = fillPlaces(inside, ['r2'], (k) => k === 's1', bag, { maxCost: 113, eventId: 0, first: null }, fight, solution)!;
  expect(f.team[2]).toBe('r903');
  expect(f.members.get('r903')!.ce!.collectionNo).toBe(2);
});
it('a member who needs no CE gets one too, under the same key', () => {
  const bare = team.map((m) => (m.key === 'alt' ? { ...m, ce: null, append2Lv: 0 } : m));
  // Nothing gives the gauge any more: the turns no longer work, so nothing is proposed.
  expect(fillPlaces(bare, ['r2'], (k) => k === 's1', bag, { maxCost: 113, eventId: 0, first: null }, fight, solution)).toBeNull();
  const with2 = [...team, { ...member(castoria, 'r4'), svt: { ...castoria, cost: 16 } as CompactServant }];
  const f = fillPlaces(with2, ['r2'], (k) => k === 's1', bag, { maxCost: 113, eventId: 0, first: null }, fight, solution)!;
  expect(f.seated).toEqual(['r901']);
  expect(f.changed).toEqual(['r901', 'r4']);
  expect(f.members.get('r4')!.ce!.collectionNo).toBe(2);
});
it('what the user picked for a place stays, and the rest is worked out around it', () => {
  const pick = (pins: [string, Pin][], maxCost = 113, b = bag, t = team) => fillPlaces(t, ['r2'], (k) => k === 's1', b, { maxCost, eventId: 0, first: null }, fight, solution, new Map(pins))!;
  const a = pick([['r2', { no: 903 }]]);
  expect([a.team[2], a.members.get('r903')!.ce!.collectionNo, a.cost]).toEqual(['r903', 1, 52]);
  const b = pick([['r2', { ce: { ce: bag.ces.get(2)!, lv: 20, mlb: false } }]]);
  expect([b.team[2], b.members.get('r901')!.ce!.collectionNo, b.cost]).toEqual(['r901', 2, 49]);
  // No CE on purpose; over the cost all the same; somebody the user does not have.
  expect(pick([['r2', { ce: null }]]).members.get('r901')!.ce).toBeNull();
  expect(pick([['r2', { no: 901, ce: { ce: bag.ces.get(1)!, lv: 100, mlb: true } }]], 30).cost).toBe(56);
  expect(pick([['r2', { no: 903 }]], 113, { ...bag, owned: [] }).team[2]).toBe('g903');
});
it('a choice that breaks the turns is said, not hidden', () => {
  const noCharge = { ...solution, turns: [[{ kind: 'np', unit: 's1', targetIndex: 0 }]] } as Solution;
  const f = fillPlaces(team, ['r2'], (k) => k === 's1', bag, { maxCost: 113, eventId: 0, first: null }, fight, noCharge, new Map([['r2', { no: 903 }]]))!;
  expect(f.broken).toBe(true);
});
it('what a CE brings home, from its functions', () => {
  const f = (funcType: string, funcTargetType: string, sv: object, functvals: object[] = []) => ({ funcType, funcTargetType, functvals, svals: [sv] });
  expect(farmOf([f('servantFriendshipUp', 'ptFull', { RateCount: 100, Individuality: 0 }, [{ id: 5 }]), f('servantFriendshipUp', 'self', { RateCount: 10 }), f('friendPointUpDuplicate', 'self', { AddCount: 10 }), f('qpDropUp', 'self', { RateCount: 20 }), f('gainNp', 'self', { Value: 1 })]))
    .toEqual([{ kind: 'bond', value: 100, traits: [5] }, { kind: 'fp', value: 10, flat: true }, { kind: 'qp', value: 20 }]);
});
