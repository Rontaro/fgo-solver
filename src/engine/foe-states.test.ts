/*
 * HP taken from enemies, terror, and debuffs of ours taken off. Values: Atlas Academy JP: Baobhan Sith S3 (gainHpFromTargets
 * on lossHpSafe, one enemy, 3000 at lv 10), Abigail S2 (selfturnendFunction, Rate 1000, UseRate 500: the state is certain, its
 * stun is not) and S3 (+100% on terror, 3049), Elisabeth (Cinderella) S3 (donotSkill on herself for a turn, 3005) with skill 2
 * of the Atlas Academy Uniform (subState of 3005 on one ally). Teams of Chaldea's Laplace that need them: 68365, 47241, 22736.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactMC, CompactServant, Effect } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, nextWave, useMc, useSkill, type Enemy, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const func = (funcType: string, target: string, sval: object, more: object = {}) => ({ funcType, funcTargetType: target, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], script: {}, buffs: [], svals: Array(10).fill({ Rate: 1000, ...sval }), ...more });
const buff = (type: string, target: string, sval: object, b: object = {}) => func('addState', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {}, ...b }] });
const drink = (target: string, v: number, over: object = {}) => func('gainHpFromTargets', 'self', { DependFuncId: 710, DependFuncVals: { Rate: 1000, Value: v }, DependFunc: { funcId: 710, funcType: 'lossHpSafe', funcTargetType: target, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], buffs: [] }, ...over });
const terror = (Rate = 1000) => buff('selfturnendFunction', 'enemyAll', { Rate, Count: 1, Value: 961269, Value2: 10, UseRate: 500 }, { vals: t(3005, 3010, 3049, 3063) });
const vsTerror = buff('upDamageIndividuality', 'self', { Turn: 1, Value: 1000 }, { ckOpIndv: t(3049), vals: t(3004, 3006, 3028) });
const seal = buff('donotSkill', 'self', { Rate: 5000, Turn: 1 }, { vals: t(3005, 3025), script: { ProgressSelfTurn: 1 } });
// What terror sets off on its holder: a stun.
const triggers = new Map([[961269, { id: 961269, functions: [buff('donotAct', 'self', { Rate: 5000, Turn: 1 }, { vals: t(3005, 3014, 3045) })] } as any]]);
const full: Effect = { kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] };
const made = (...skills: object[][]) => ({ ...(compactServant({
  ...(castoriaRaw as any), id: 9933, collectionNo: 9933, appendPassive: [], classPassive: [], noblePhantasms: [],
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(3), functions, script: {} })),
} as any, triggers) as CompactServant), np: { ...altria.np!, extra: [] }, passives: [full] }) as CompactServant;
const foe = (hp = 1e9, more: Partial<Enemy> = {}): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000, ...more });
const noMc: CompactMC = { ...mcCombat, skills: [] };
const at = (svt: CompactServant, quest: Quest, mc = noMc) => initBattle([member(svt, 'u', { append2Lv: 0 })], mc, 10, quest, constants);
const hit = (svt: CompactServant, ...use: (1 | 2 | 3)[]) => 1e9 - fireNp(use.reduce((s, n) => useSkill(s, 'u', n), at(svt, { waves: [[foe()]] })), 'u').state.enemies[0]!.hp;

describe('HP taken from enemies', () => {
  it('takes it from the one aimed at, and leaves it alive', () => {
    const one = made([drink('enemy', 3000)]), all = made([drink('enemyAll', 2000)]), q = { waves: [[foe(10_000), foe(2500), foe(8000)]] };
    const hp = (svt: CompactServant, aim?: number) => useSkill(at(svt, q), 'u', 1, undefined, undefined, undefined, aim).enemies.map((e) => e.hp);
    expect([hp(one, 1), hp(one, 2), hp(all)]).toEqual([[10_000, 1, 8000], [10_000, 2500, 5000], [8000, 500, 6000]]);
  });
  it('not when it may fail', () => {
    expect(made([drink('enemy', 3000, { DependFuncVals: { Rate: 500, Value: 3000 } })]).skills[0]!.effects).toEqual([]);
  });
  it('the solver counts on it, bounds or not', () => {
    const svt = made([drink('enemy', 3000)]), d = hit(svt);
    for (const prune of [true, false]) for (const [hp, n] of [[d + 3000, 1], [d + 3001, 0]] as const) {
      expect(solve([member(svt, 'u', { append2Lv: 0 })], noMc, 10, { waves: [[foe(hp), foe(1000)]] }, constants, { maxMs: 5000, maxSolutions: 1, prune }).solutions.length, `${prune} ${hp - d}`).toBe(n);
    }
  });
});

describe('terror', () => {
  it('is on them for certain, for what asks for it', () => {
    const svt = made([terror()], [vsTerror]);
    expect(svt.skills[0]!.effects).toMatchObject([{ kind: 'enemyStatus', target: 'enemyAll', buffTraits: [3005, 3010, 3049] }]);
    expect(hit(svt, 2)).toBe(hit(svt));
    expect(hit(svt, 1, 2) / hit(svt)).toBeCloseTo(2, 2);
    // The Rate is that of the state: below 100% it is not counted on.
    expect(hit(made([terror(800)], [vsTerror]), 1, 2)).toBe(hit(svt));
  });
});

describe('a seal on our side, taken off', () => {
  const clean: CompactMC = { ...noMc, skills: [{ cooldown: Array(10).fill(10), effects: [{ kind: 'cleanse', target: 'ptOne', lv: Array(10).fill({ value: 1, turns: -1, count: -1 }) }] }] } as unknown as CompactMC;
  const charge = func('gainNp', 'self', { Value: 10000 });
  it('lets the cooldowns run that turn', () => {
    const q: Quest = { waves: [[foe(1)], [foe(1)]] }, cd = (wash: boolean) => {
      const s = useSkill(at(made([charge, seal]), q, clean), 'u', 1);
      expect(() => useSkill({ ...s, front: s.front.map((u) => u && { ...u, cd: [0, 0, 0] as const }) }, 'u', 1)).toThrow('seal');
      return nextWave(endTurn(fireNp(wash ? useMc(s, 0, clean, 10, 'u') : s, 'u').state), q, constants).front[0]!.cd[0];
    };
    expect([cd(false), cd(true)]).toEqual([3, 2]);
  });
  it('the solver finds it: the charge is back for the last turn only so', () => {
    // The gauge of turn 1 comes from the start of the battle, the others from a charge with a cooldown of one turn.
    const svt = { ...made([charge, seal]), passives: [full] }, one = { ...svt, skills: svt.skills.map((k) => ({ ...k, cooldown: Array(10).fill(1) })) };
    const q: Quest = { waves: [[foe(1)], [foe(1)], [foe(1)]] };
    for (const prune of [false, true]) for (const mc of [clean, noMc]) {
      const r = solve([member(one, 'u', { append2Lv: 0 })], mc, 10, q, constants, { maxMs: 8000, maxSolutions: 1, prune });
      expect([prune, mc === clean, r.solutions.length]).toEqual([prune, mc === clean, mc === clean ? 1 : 0]);
    }
  });
});
