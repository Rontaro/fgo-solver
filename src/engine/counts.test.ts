/*
 * Atlas JP. Habetrot S3 2688650: NP damage for a turn, ParamAddValue 100 for each buff with 3041 / 3043 (maximum HP up) on her, 500 at most.
 * King Ashoka's NP (9943901): NP damage 500 with TriggeredFieldCountTarget 1 and the range "<1"; "when there is 1 enemy on the field".
 */
import { describe, expect, it } from 'vitest';
import { compactServant } from '../data/compact';
import type { CompactMC, CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { withHeals } from './heals';
import { fireNp } from './np';
import { initBattle, mods, useSkill, type BattleState, type Enemy } from './state';
import { constants, mcCombat, member } from './test-helpers';
import { buff, func, made, raw } from './test-skills';

const noMc: CompactMC = { ...mcCombat, skills: [] };
const foe = (hp = 1e9): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 });
const npMod = (s: BattleState) => mods(s.front[0]!, s.enemies[0]!, 'buster').npDmgMod;
const start = (svts: CompactServant[], foes = [foe()]) => initBattle(svts.map((x, i) => member(x, `u${i}`, { append2Lv: 0 })), noMc, 10, { waves: [foes] }, constants);

describe('NP damage for each maximum HP up (Habetrot S3)', () => {
  const more = (target: string) => buff('addMaxhp', target, { Value: 1000 });
  const s3 = [buff('upNpdamage', 'self', { Turn: 1, Value: 0, ParamAddMaxValue: 500, ParamAddMaxCount: 5, ParamAddSelfIndividuality: [3041, 3043], ParamAddValue: 100 })];
  const habetrot = made([s3, [more('ptAll')]]), nurse = made([[more('ptOne'), more('ptAll')], Array(4).fill(more('ptAll'))]);
  it('10% each, 50% at most, and hers only', () => {
    let s = useSkill(start([habetrot, nurse]), 'u0', 1);
    expect(npMod(s)).toBe(0);
    s = useSkill(s, 'u0', 2);
    expect(npMod(s)).toBe(100);
    s = useSkill(s, 'u1', 1, 'u0');
    expect(npMod(s)).toBe(300);
    expect(npMod(useSkill(s, 'u1', 2))).toBe(500);
  });
  it('a party without who counts them is as it was, and one with her takes them once', () => {
    const team = [member(nurse, 'u0')], both = [member(habetrot, 'u0'), member(nurse, 'u1')];
    expect(withHeals(team, noMc).team).toBe(team);
    const once = withHeals(both, noMc).team, copies = once.map((m) => ({ ...m, svt: { ...m.svt } }));
    expect(withHeals(copies, noMc).team.map((m) => m.svt.skills.map((k) => k.effects.length))).toEqual([[1, 1], [2, 4]]);
  });
  it('the solver uses them when they decide', () => {
    const charge = made([[func('gainNp', 'ptOne', { Value: 10_000 })]]), full = (s: BattleState) => ({ ...s, front: s.front.map((u, i) => u && (i ? u : { ...u, gauge: 10_000 })) });
    const dmg = (s: BattleState) => 1e9 - fireNp(full(s), 'u0').state.enemies[0]!.hp, s0 = start([habetrot, charge]);
    const plain = dmg(s0), one = dmg(useSkill(useSkill(s0, 'u0', 1), 'u0', 2));
    expect(one / plain).toBeCloseTo(1.1, 4);
    const r = solve([member(habetrot, 'u0', { append2Lv: 0 }), member({ ...charge, np: null }, 'u1', { append2Lv: 0 })], noMc, 10, { waves: [[foe(Math.floor((plain + one) / 2))]] }, constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns[0]!.filter((x) => x.kind === 'skill' && x.unit === 'u0')).toHaveLength(2);
  });
});

describe('NP damage against a single enemy (King Ashoka)', () => {
  it('only with one enemy on the field', () => {
    const np = { id: 1, num: 1, card: '3', priority: 0, npDistribution: [100], npGain: { np: Array(5).fill(50) }, script: {}, functions: [
      { ...buff('upNpdamage', 'self', { Turn: 1, Value: 500, TriggeredFieldCountTarget: 1, TriggeredFieldCountRange: '<1' }) }, func('damageNp', 'enemyAll', { Value: 7500 })]
      .map((f) => ({ ...f, svals: f.svals.slice(0, 5), ...Object.fromEntries(['svals2', 'svals3', 'svals4', 'svals5'].map((k) => [k, f.svals.slice(0, 5)])) })) };
    const ashoka = compactServant(raw([], { noblePhantasms: [np] }) as any) as CompactServant;
    expect(ashoka.np!.extra).toMatchObject([{ kind: 'npDmgUp', onlyFoe: true, pre: true }]);
    const dmg = (...foes: Enemy[]) => { const s = start([ashoka], foes); return 1e9 - fireNp({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10_000 }) }, 'u0').state.enemies[0]!.hp; };
    expect(dmg(foe()) / dmg(foe(), foe())).toBeCloseTo(1.5, 4);
    // One of the two already dead: one on the field.
    expect(dmg(foe(), foe(0))).toBe(dmg(foe()));
  });
});
