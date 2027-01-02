/*
 * Debuffs on enemies that land below 100%, made sure by the caster's "debuff
 * success rate up" (Chaldea: Rate + up - resist >= 1000). Values from Atlas
 * Academy JP: Charlotte Corday (Caster) S2, a skill seal at 900 at level 9 and
 * 1000 at 10, asked for by her NP (+50%); Locusta's passive, +200 on poison
 * only, beside an enemy that resists 200.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { initBattle, useSkill, type Enemy, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const buff = (type: string, target: string, svals: object[] | object, b: object = {}) => ({ funcType: 'addState', funcTargetType: target, funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], script: {},
  buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {}, ...b }], svals: Array.isArray(svals) ? svals : Array(10).fill({ Rate: 1000, Turn: 3, Count: -1, ...svals }) });
const grant = (v: number, of = 3005, turns = 3) => buff('upGrantstate', 'self', { Turn: turns, Value: v }, { ckSelfIndv: t(of) });
const seal = buff('donotSkill', 'enemy', [500, 550, 600, 650, 700, 750, 800, 850, 900, 1000].map((Rate) => ({ Rate, Turn: 1, Count: -1 })), { vals: t(3005, 3025) });
const poison = buff('reduceHp', 'enemy', { Value: 500 }, { vals: t(3005, 3011) });
const defDown = buff('downDefence', 'enemyAll', { Rate: 800, Value: 200 });
const made = (passives: object[], ...skills: object[][]) => ({ ...(compactServant({
  ...(castoriaRaw as any), id: 9931, collectionNo: 9931, appendPassive: [], classPassive: passives.map((f, i) => ({ id: 90 + i, functions: [f] })), noblePhantasms: [],
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} })),
} as any) as CompactServant), np: { ...altria.np!, extra: [], state: { trait: 3025, mult: Array(5).fill(Array(5).fill(1500)) } } }) as CompactServant;
const quest = (en: Partial<Enemy> = {}): Quest => ({ waves: [[{ hp: 1e9, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000, ...en }]] });
const at = (svt: CompactServant, lv: number, en: Partial<Enemy> = {}) => initBattle([member(svt, 'u', { append2Lv: 0, skillLv: [lv, lv, lv] })], mcCombat, 10, quest(en), constants);
const sealed = (s: { enemies: readonly Enemy[] }) => !!s.enemies[0]!.status?.includes(3025);

describe('debuffs below 100%', () => {
  it('land only with the success rate to make up the rest', () => {
    expect([8, 9, 10].map((lv) => sealed(useSkill(at(made([grant(100, 3005, -1)], [seal]), lv), 'u', 1)))).toEqual([false, true, true]);
    expect(sealed(useSkill(at(made([], [seal]), 9), 'u', 1))).toBe(false);
  });
  it('what the enemy resists comes off too', () => {
    const svt = made([grant(100, 3005, -1)], [seal]);
    expect([0, 100, 110].map((resist) => sealed(useSkill(at(svt, 10, { noDebuff: true, resist }), 'u', 1)))).toEqual([true, true, false]);
  });
  it('a success rate for one kind of status helps that one only', () => {
    const svt = made([grant(200, 3011, -1)], [seal], [poison]), s = at(svt, 10, { noDebuff: true, resist: 200 });
    expect(useSkill(useSkill(s, 'u', 1), 'u', 2).enemies[0]!.status).toEqual([3005, 3011]);
  });
  it('the NP feels the DEF down of a skill after the one that makes it sure; the solver finds it', () => {
    const svt = { ...made([], [defDown], [grant(200)]), passives: [{ kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }] } as CompactServant, team = [member(svt, 'u', { append2Lv: 0 })];
    const s = at(svt, 10), hit = (x: typeof s) => 1e9 - fireNp(x, 'u').state.enemies[0]!.hp;
    const most = hit(useSkill(useSkill(s, 'u', 2), 'u', 1));
    expect(hit(useSkill(s, 'u', 1))).toBe(hit(s));
    expect(most / hit(s)).toBeCloseTo(1.2, 4);
    const q = (hp: number): Quest => ({ waves: [[{ ...quest().waves[0]![0]!, hp }]] }), mc = { ...mcCombat, skills: [] };
    for (const prune of [true, false]) {
      expect(solve(team, mc, 10, q(most), constants, { maxMs: 5000, prune }).solutions.length, `${prune}`).toBeGreaterThan(0);
      expect(solve(team, mc, 10, q(Math.ceil(most * 1.01)), constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
});
