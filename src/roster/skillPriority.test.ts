import { describe, expect, it } from 'vitest';
import type { CompactServant, Effect, Skill } from '../data/types';
import { rosterPlan, skillOrder } from './skillPriority';

const eff = (kind: Effect['kind'], target: Effect['target'], one: number, ten: number, more: Partial<Effect> = {}): Effect =>
  ({ kind, target, lv: Array.from({ length: 10 }, (_, i) => ({ value: one + (ten - one) * i / 9, turns: 3, count: -1 })), ...more }) as Effect;
const skill = (num: number, ...effects: Effect[]): Skill => ({ num, cooldown: Array(10).fill(7), effects }) as unknown as Skill;
const svt = (collectionNo: number, skills: Skill[], np: number | null = 3000): CompactServant => ({
  collectionNo, name: `S${collectionNo}`, unsupported: [], atkGrowth: Array(90).fill(10_000), skills, np: np === null ? null : { card: 'arts', aoe: true, mult: [Array(5).fill(np)], extra: [] },
}) as unknown as CompactServant;
const owned = (collectionNo: number, skillLv: [number, number, number] = [1, 1, 1]) => ({ collectionNo, lv: 90, npLv: 1, skillLv, append2Lv: 0, fou: 1000 });
const map = (...l: CompactServant[]) => new Map(l.map((s) => [s.collectionNo, s]));

const kit = [skill(1, eff('atkUp', 'ptAll', 100, 200)), skill(2, eff('gainNp', 'self', 3000, 5000)), skill(3, eff('gainNp', 'ptOne', 2000, 2000))];

describe('which skills to level first', () => {
  it('charge before damage, and last what gives the same at every level', () => {
    const l = skillOrder(svt(1, kit));
    expect(l.map((s) => [s.num, s.from, s.to])).toEqual([[2, 1, 10], [1, 1, 9], [3, 1, 9]]);
    expect(l[0]!.why).toEqual([{ gain: 'charge', party: false, from: 30, to: 50 }]);
    expect(l[2]!.why).toEqual([]);
  });
  it('from the levels it has: a skill at its goal gives nothing more', () => {
    expect(skillOrder(svt(1, kit), [9, 10, 1]).every((s) => !s.why.length)).toBe(true);
  });
  it('its own buffs count only with an NP that hits, and only for its card', () => {
    const own = [skill(1, eff('cardUp', 'self', 100, 300, { cards: ['quick'] })), skill(2, eff('atkUp', 'self', 100, 200))];
    expect(skillOrder(svt(1, own)).map((s) => [s.num, s.why.length])).toEqual([[2, 1], [1, 0]]);
    expect(skillOrder(svt(1, own, null)).every((s) => !s.why.length)).toBe(true);
  });
  it('charge past 100% is not worth levels', () => {
    expect(skillOrder(svt(1, [skill(1, eff('gainNp', 'self', 10_000, 15_000))]))[0]!.why).toEqual([]);
  });
  it('over a roster: the strongest attacker and the best support first, who has nothing to gain is left out', () => {
    const self = [kit[1]!], help = [skill(1, eff('gainNp', 'ptOne', 3000, 5000))], small = [skill(1, eff('atkUp', 'ptAll', 100, 110))];
    const all = map(svt(1, self, 1000), svt(2, self, 6000), svt(3, help, null), svt(4, small, null), svt(5, help, null));
    const plan = rosterPlan([owned(1), owned(2), owned(3), owned(4), owned(5, [10, 10, 10])], all);
    expect(plan.map((p) => p.svt.collectionNo)).toEqual([2, 3, 1, 4]);
  });
});
