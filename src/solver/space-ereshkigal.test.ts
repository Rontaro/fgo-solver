import { describe, expect, it } from 'vitest';
import raw from '../../test/fixtures/space-ereshkigal.json';
import { compactServant } from '../data/compact';
import { fireNp } from '../engine/np';
import { initBattle, useMc as castMc, useSkill as castSkill, type Enemy, type Quest, type TeamMember } from '../engine/state';
import { castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { supportMember } from '../solverui/members';
import { bruteMinActions } from './brute-reference';
import { simulate, solve, type Step } from './solve';

/** The skills her passive runs (Atlas 9705xx): points for each thing done. */
const points = (value: number, over: object = {}) => ({ funcType: 'addBattlePoint', funcTargetType: 'self', funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: [{ Rate: 1000, BattlePointId: 3300200, BattlePointValue: value, ...over }] });
const triggers = new Map<number, unknown>([
  ...[[970531, 3], [970532, 3], [970533, 2], [970534, 5], [970535, 10], [970536, 10], [970537, 6]].map(([id, v]): [number, unknown] => [id!, { id, functions: [points(v!)] }]),
  [970541, { id: 970541, functions: [1, 2, 3, 4].map((n) => points(n * 5, { CheckOverChargeStageRange: [`${n}<=`, `<=${n}`] })) }],
]);
const eresh = compactServant(raw, triggers as Parameters<typeof compactServant>[1]);
const foe = (hp: number): Enemy => ({ hp, className: 'caster', attribute: 'earth', traits: [], tdRate: 1000 });
const q = (...hp: number[]): Quest => ({ waves: hp.map((x) => [foe(x)]) });
const ks = { ce: kaleidoscope, ceLv: 100, ceMlb: true };
const at = (team: TeamMember[], quest = q(1e9)) => initBattle(team, mcCombat, 10, quest, constants);
const pts = (s: ReturnType<typeof at>) => s.front[0]!.points;

describe('Space Ereshkigal', () => {
  it('can be used, every skill and the NP', () => {
    expect(eresh.unsupported).toEqual([]);
    expect([...eresh.skills.map((k) => k.unsupported), eresh.np!.unsupported]).toEqual([undefined, undefined, undefined, undefined]);
    expect(eresh.points).toEqual({ front: 5, field: { trait: 2039, add: 10 }, skill: 3, mc: 5, oc: [0, 5, 10, 15, 20], phases: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90] });
  });
  it('fills her gauge: starting in front, the shore, her skills, a Mystic Code skill on her', () => {
    const team = [member(eresh, 'E'), member(castoria, 'a')];
    const s = at(team);
    expect(pts(s)).toBe(5);
    expect(pts(at(team, { ...q(1), fieldTraits: [2039] }))).toBe(15);
    expect(pts(castSkill(s, 'E', 1))).toBe(8);
    expect(pts(castSkill(s, 'a', 1))).toBe(5);
    const one = mcCombat.skills.findIndex((k) => k.effects.some((e) => e.target === 'ptOne') && !k.effects.some((e) => e.kind === 'orderChange'));
    if (one >= 0) { expect(pts(castMc(s, one, mcCombat, 10, 'E'))).toBe(10); expect(pts(castMc(s, one, mcCombat, 10, 'a'))).toBe(5); }
  });
  it('the NP hits 10% harder per level, overcharge counts before the damage, and it never goes past level 10', () => {
    const s = at([member(eresh, 'E', ks)]);
    const dealt = (points: number | undefined, gauge = 10000) => { const u = { ...s.front[0]!, buffs: [], gauge, points }; return 1e9 - fireNp({ ...s, front: [u] }, 'E').state.enemies[0]!.hp; };
    const none = dealt(undefined);
    expect(dealt(0) / none).toBeCloseTo(1.1, 3);
    expect(dealt(9) / none).toBeCloseTo(1.1, 3);
    expect(dealt(10) / none).toBeCloseTo(1.2, 3);
    expect(dealt(90) / none).toBeCloseTo(2, 3);
    // 200% of gauge = overcharge 2: +5 points, from level 1 to 2 (the multiplier itself does not change)
    expect(dealt(5, 20000) / none).toBeCloseTo(1.2, 3);
    expect(dealt(90, 30000)).toBe(dealt(90));
  });
  it('a friend\'s support has no gauge', () => {
    for (const k of ['s1', 'p417', 'l2-417']) expect(pts(at([supportMember(eresh, k)]))).toBeUndefined();
    expect(pts(at([supportMember(eresh, 'g417')]))).toBe(5);
  });
  it('the search finds the fewest actions of an exhaustive one, gauge included', () => {
    const team = [member(eresh, 'E', { ...ks, npLv: 5 })];
    // what one NP does after n of her skills: HPs in between need the gauge, not only the buffs
    const hits = (steps: Step[]) => { let lo = 1, hi = 5_000_000; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (simulate(team, mcCombat, 10, q(m), constants, [[...steps, { kind: 'np', unit: 'E' }]]).ok) lo = m; else hi = m; } return lo; };
    const sk = (num: number): Step => ({ kind: 'skill', unit: 'E', num });
    const all = [hits([]), hits([sk(3)]), hits([sk(2), sk(3)]), hits([sk(1)]), hits([sk(1), sk(2)]), hits([sk(1), sk(2), sk(3)])];
    expect(all[2]).toBeGreaterThan(all[0]!);
    expect(all[5]).toBeGreaterThan(all[3]!);
    for (const hp of [...new Set(all.flatMap((x) => [x, x + 1]))]) {
      const r = solve(team, mcCombat, 10, q(hp), constants, { maxMs: 5000 }), least = bruteMinActions(team, mcCombat, 10, q(hp), constants);
      expect([hp, r.solutions.length ? Math.min(...r.solutions.map((x) => x.actions)) : Infinity]).toEqual([hp, least]);
    }
  }, 60_000);
  it('on two turns too', () => {
    const team = [member(eresh, 'E', { ...ks, npLv: 5 }), member(castoria, 'a'), member(castoria, 'b')];
    for (const hp of [150_000, 250_000, 350_000]) {
      const quest = q(20_000, hp), full = solve(team, mcCombat, 10, quest, constants, { maxMs: 8000, maxSolutions: 1 }), plain = solve(team, mcCombat, 10, quest, constants, { maxMs: 8000, maxSolutions: 1, prune: false });
      if (full.exhausted && plain.exhausted) expect(full.solutions.length > 0).toBe(plain.solutions.length > 0);
      for (const s of full.solutions) expect(simulate(team, mcCombat, 10, quest, constants, s.turns).ok).toBe(true);
    }
  }, 60_000);
});
