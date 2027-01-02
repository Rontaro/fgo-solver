/*
 * Skill rank up (Atlas buff skillRankUp, svt.script.SkillRankUp). Values: Atlas Academy JP, Kiara (Moon Cancer) at lv 10. S1 767650
 * gives herself a selfturnendFunction of 4 turns (skill 964656: a skillRankUp of 4 turns). S2 682450 -> 964647 -> 964648: charge
 * 30 / 40 / 50%. S3 768550 -> 964649 -> 964650: defence down 20 / 25 / 30%. The stronger versions take as many states as their rank
 * (subState Value 1 / 2). Team of Chaldea's Laplace that needs them: 37332.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactMC, CompactServant, Effect } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, nextWave, ranksUp, useSkill, type BattleState, type Enemy, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const func = (funcType: string, target: string, sval: object, more: object = {}) => ({ funcType, funcTargetType: target, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: Array(10).fill({ Rate: 1000, ...sval }), ...more });
const buff = (type: string, target: string, sval: object, ids: number[] = []) => func('addState', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], script: {}, vals: ids.map((id) => ({ id, name: '' })) }] });
const charge = (v: number) => func('gainNp', 'self', { Value: v });
const down = (v: number) => buff('downDefence', 'enemyAll', { Value: v }, [3005]);
const taken = (n: number) => func('subState', 'self', { Rate: 5000, Value: n, Value2: 0 });
const s1 = buff('selfturnendFunction', 'self', { Turn: 4, Value: 964656, Value2: 1 }, [3004]);
const versions: Record<number, object[]> = {
  964656: [buff('skillRankUp', 'self', { Turn: 4, Value: 1 })],
  964647: [charge(4000), taken(1)], 964648: [charge(5000), taken(2)], 964649: [down(250), taken(1)], 964650: [down(300), taken(2)],
};
const triggers = new Map(Object.entries(versions).map(([id, functions]) => [Number(id), { id: Number(id), functions } as any]));
const made = (over: object = {}) => ({ ...(compactServant({
  ...(castoriaRaw as any), id: 9934, collectionNo: 9934, appendPassive: [], classPassive: [], noblePhantasms: [],
  script: { SkillRankUp: { 767650: [], 682450: [964647, 964648, 964648, 964648], 768550: [964649, 964650, 964650, 964650] } },
  skills: [[767650, s1], [682450, charge(3000)], [768550, down(200)]].map(([id, f], i) => ({ id, num: i + 1, priority: 1, coolDown: Array(10).fill(5), functions: [f], script: {} })), ...over,
} as any, triggers) as CompactServant), np: { ...altria.np!, extra: [] } }) as CompactServant;
const foe = (hp: number): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 });
const noMc: CompactMC = { ...mcCombat, skills: [] };
const u = (s: BattleState) => s.front[0]!;

describe('skill rank up', () => {
  const svt = made(), q: Quest = { waves: [[foe(1)], [foe(1)], [foe(1e9)]] };
  const start = initBattle([member(svt, 'u', { append2Lv: 0 })], noMc, 10, q, constants);
  const next = (s: BattleState) => nextWave(endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) }), q, constants);
  const second = next(useSkill(start, 'u', 1)), third = next(second);
  it('one more state at each turn end, which makes the other skills stronger', () => {
    expect([start, second, third].map((s) => [ranksUp(u(s)), u(useSkill(s, 'u', 2)).gauge, useSkill(s, 'u', 3).enemies[0]!.debuffs?.reduce((a, d) => a + d.value, 0)]))
      .toEqual([[0, 3000, 200], [1, 4000, 250], [2, 5000, 300]]);
  });
  it('the skill takes the states off', () => {
    expect([2, 3].map((n) => ranksUp(u(useSkill(third, 'u', n as 2 | 3))))).toEqual([0, 0]);
    expect(u(useSkill(useSkill(third, 'u', 3), 'u', 2)).gauge).toBe(3000);
    // Used when there is one: the next turn end brings another.
    expect(ranksUp(u(next(useSkill(second, 'u', 2))))).toBe(1);
  });
  it('a version that does something else is not followed (Beni-Enma)', () => {
    const other = compactServant({ ...(castoriaRaw as any), script: { SkillRankUp: { 5: [964649] } }, skills: [[767650, s1], [5, charge(3000)]].map(([id, f], i) => ({ id, num: i + 1, priority: 1, coolDown: Array(10).fill(5), functions: [f], script: {} })) } as any, triggers);
    expect(other.skills[1]!.effects.map((e) => e.rank)).toEqual([undefined]);
  });
  it('the solver keeps them for the skill that needs them, bounds or not', () => {
    // Her gauge: full for the first two waves, 50% short for the third.
    const full: Effect = { kind: 'gainNp', target: 'self', lv: [{ value: 5000, turns: -1, count: -1 }] };
    const arm = { ...made(), passives: [full] }, hp = [foe(1), foe(1)];
    const lines = (gauge: number, prune: boolean) => solve([member({ ...arm, passives: [{ ...full, lv: [{ value: gauge, turns: -1, count: -1 }] }], np: { ...arm.np!, npGain: 0 } as any }, 'u', { append2Lv: 0 })], noMc, 10,
      { waves: [hp] }, constants, { maxMs: 5000, maxSolutions: 1, prune }).solutions.length;
    for (const prune of [true, false]) expect([lines(7000, prune), lines(6800, prune)]).toEqual([1, 0]);
    // Last turn of three: with S3 first the 300 of defence down is there, with S2 first it is not. The charge at rank 0 is enough.
    const line = (s: BattleState) => fireNp(useSkill(useSkill({ ...s, front: s.front.map((x) => x && { ...x, gauge: 7000 }) }, 'u', 3), 'u', 2), 'u').state.enemies[0]!.hp;
    expect(1e9 - line(third)).toBeGreaterThan(1e9 - fireNp(useSkill(useSkill({ ...third, front: third.front.map((x) => x && { ...x, gauge: 7000 }) }, 'u', 2), 'u', 3), 'u').state.enemies[0]!.hp);
  });
});
