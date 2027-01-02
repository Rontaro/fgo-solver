/*
 * Effects that read or move something across the field. Values: Atlas Academy JP
 * (nice_servant, skill level 10), the effects as the in-game texts tell them.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { endTurn, initBattle, mods, nextWave, useSkill, type BattleState, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const fn = (funcType: string, funcTargetType: string, sval: object, more: object = {}) => ({ funcType, funcTargetType, funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], script: {}, ...more, svals: Array(10).fill({ Rate: 1000, ...sval }) });
const buff = (type: string, target: string, sval: object, b: object = {}, more: object = {}) => fn('addStateShort', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], script: {}, ...b }], ...more });
const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
/** A servant with one skill made of these raw functions; triggers: the skills they set off. */
const withSkill = (functions: object[], triggers: Record<number, object[]> = {}, more: object = {}) => ({
  ...compactServant({ ...(castoriaRaw as any), id: 9910, collectionNo: 9910, appendPassive: [], classPassive: [], noblePhantasms: [], skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} }], ...more },
    new Map(Object.entries(triggers).map(([id, fs]) => [+id, { id: +id, functions: fs }]))),
}) as CompactServant;
const foe = (traits: number[] = [], hp = 1e6) => ({ hp, className: 'assassin', attribute: 'human', traits, tdRate: 1000 });
const quest = (...waves: ReturnType<typeof foe>[][]): Quest => ({ waves });
const ally = { ...altria, passives: [], skills: [] } as CompactServant;
const at = (svt: CompactServant, q: Quest, others = 2) => initBattle([member(svt, 'u', { append2Lv: 0 }), ...['a', 'b'].slice(0, others).map((k) => member(ally, k, { append2Lv: 0 }))], mcCombat, 10, q, constants);
const gauged = (s: BattleState, g: number[]): BattleState => ({ ...s, front: s.front.map((u, i) => u && { ...u, gauge: g[i]! }) });
const gauges = (s: BattleState) => s.front.map((u) => u!.gauge);
const over = (s: BattleState) => endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) });

const absorb = (most: number) => fn('gainNpFromTargets', 'self', { DependFuncId: 3962, DependFunc: { funcType: 'lossNp', funcTargetType: 'ptOther' }, DependFuncVals: { Rate: 1000, Value: most } });

describe('NP charge taken from the allies', () => {
  const lambda = withSkill([absorb(3000)]);
  it('Mysterious Alter Ego Λ S3: up to 30% of each, what they have', () => {
    expect(lambda.skills[0]!.effects).toEqual([expect.objectContaining({ kind: 'absorbNp', target: 'self' })]);
    expect(gauges(useSkill(gauged(at(lambda, quest([foe()])), [1000, 10000, 2000]), 'u', 1))).toEqual([6000, 7000, 0]);
  });
  it('Amor (Caren) S1: up to 10% of each at the end of three turns', () => {
    const amor = withSkill([buff('selfturnendFunction', 'self', { Value: 965652, Value2: 1 })], { 965652: [absorb(1000)] });
    const q = quest([foe()], [foe()], [foe()], [foe()]);
    let s = useSkill(gauged(at(amor, q), [0, 5000, 1500]), 'u', 1);
    expect(gauges(s)).toEqual([0, 5000, 1500]);
    const seen = [1, 2, 3].map(() => { s = nextWave(over(s), q, constants); return gauges(s); });
    expect(seen).toEqual([[2000, 4000, 500], [3500, 3000, 0], [4500, 2000, 0]]);
  });
  it('the solver uses it, and knows what it costs the others', () => {
    const mc = { ...mcCombat, skills: [] }, shooter = { ...lambda, np: { ...altria.np! } } as CompactServant;
    // Two allies who bring charge: 20% each at battle start (append 2), and 60% her own.
    const own = { ...shooter, passives: [{ kind: 'gainNp', target: 'self', lv: [{ value: 6000, turns: -1, count: -1 }] }] } as CompactServant;
    const team = (lv: number) => [member(own, 'u', { append2Lv: 0 }), member({ ...ally, np: null } as CompactServant, 'a', { append2Lv: lv }), member({ ...ally, np: null } as CompactServant, 'b', { append2Lv: lv })];
    for (const prune of [true, false]) {
      expect(solve(team(10), mc, 10, quest([foe([], 1000)]), constants, { maxMs: 5000, prune }).solutions[0]?.turns[0]!.map((x) => `${x.unit}${x.num ?? 'NP'}`)).toEqual(['u1', 'uNP']);
      expect(solve(team(0), mc, 10, quest([foe([], 1000)]), constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
});

describe('effects that count who is on the field', () => {
  it('Kurohime S3: 10% for each snake or dragon, allies and herself included', () => {
    const svt = withSkill([fn('gainNpTargetSum', 'self', { Value: 1000, Value2: 3, GainNpTargetPassiveIndividuality: 1 }, { traitVals: t(1110, 2002) })]);
    // Altria is a dragon (2002): two of them, and two of the three enemies.
    expect(gauges(useSkill(at(svt, quest([foe([1110]), foe([2002]), foe()])), 'u', 1))[0]).toBe(1000 * (2 + 2));
  });
  it('Kashin Koji S3: 20% for each enemy his stun has hit', () => {
    const svt = withSkill([buff('donotAct', 'enemyAll', { Rate: 1500, Turn: 1 }, { vals: t(3005, 3087, 3045) }), fn('gainNpTargetSum', 'self', { Value: 2000, Value2: 2 }, { traitVals: t(3087) })]);
    const q = quest([foe(), foe(), { ...foe(), immune: [3045] } as ReturnType<typeof foe>]);
    expect(gauges(useSkill(at(svt, q), 'u', 1))[0]).toBe(4000);
  });
  it('James Moriarty (Ruler) S1: Arts resistance down again on the evil ones', () => {
    const down = (functvals: object[]) => buff('downDefencecommandall', 'enemyAll', { Value: 200 }, { ckOpIndv: t(4001), vals: t(3005, 3009) }, { functvals });
    const s = useSkill(at(withSkill([down([]), down(t(304))]), quest([foe([304]), foe([303])])), 'u', 1);
    expect(s.enemies.map((e) => e.debuffs?.reduce((n, d) => n + d.value, 0))).toEqual([400, 200]);
  });
  it('Amakusa Shirou (Santa) S1: 10% for everybody at the end of three turns, debuffs removed', () => {
    const svt = withSkill([buff('selfturnendFunction', 'self', { Value: 970987, Value2: 1 })], { 970987: [fn('gainNp', 'ptAll', { Value: 1000 }), fn('subState', 'ptAll', { Value: 0, Value2: 1 }, { traitVals: t(3005) })] });
    const q = quest([foe()], [foe()]);
    expect(gauges(over(nextWave(over(useSkill(at(svt, q), 'u', 1)), q, constants)))).toEqual([2000, 2000, 2000]);
  });
});

describe('buffs that change with the turns', () => {
  const atk = (s: BattleState) => mods(s.front[0]!, s.enemies[0]!, 'buster').atkMod;
  it('Demon King Nobunaga S1: ATK up 30%, 50%, 70%, then over', () => {
    const q = quest([foe()], [foe()], [foe()], [foe()]);
    let s = useSkill(at(withSkill([buff('upAtk', 'self', { Value: 300, ParamAdd: 200, ParamMax: 700 })]), q), 'u', 1);
    const seen = [atk(s)];
    for (let i = 0; i < 3; i++) { s = nextWave(over(s), q, constants); seen.push(atk(s)); }
    expect(seen).toEqual([300, 500, 700, 0]);
  });
  it('the step is that of the skill level', () => {
    const f = buff('upAtk', 'self', {});
    const svt = withSkill([{ ...f, svals: Array.from({ length: 10 }, (_, i) => ({ Rate: 1000, Turn: 3, Count: -1, Value: 200 + 10 * i, ParamAdd: 100 + 10 * i, ParamMax: 400 + 30 * i })) }]);
    expect(svt.skills[0]!.effects[0]).toMatchObject({ grow: { add: 190, max: 670 }, lv: expect.arrayContaining([{ value: 200, turns: 3, count: -1, grow: { add: 100, max: 400 } }]) });
  });
  it('the damage bound knows it grows', () => {
    const svt = { ...withSkill([buff('upAtk', 'self', { Value: 100, ParamAdd: 1000, ParamMax: 2100 })]), np: altria.np } as CompactServant;
    const mc = { ...mcCombat, skills: [] }, full = { append2Lv: 0, npLv: 5 as const };
    const charged = { ...svt, skills: [...svt.skills, { num: 2, cooldown: Array(10).fill(1), effects: [{ kind: 'gainNp', target: 'self', lv: Array(10).fill({ value: 10000, turns: -1, count: -1 }) }] }] } as CompactServant;
    const run = (hp: number, prune: boolean) => solve([member(charged, 'u', full)], mc, 10, quest([foe([], 1)], [foe([], hp)]), constants, { maxMs: 5000, prune }).solutions.length > 0;
    // The most HP it can take on wave 2, without pruning.
    let lo = 1, hi = 5e6;
    while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (run(m, false)) lo = m; else hi = m; }
    expect([run(lo, true), run(lo + 1, true)]).toEqual([true, false]);
  });
  it('First Hassan S1: Buster up while the guts of the same skill is there', () => {
    const svt = withSkill([buff('guts', 'self', { Turn: 5, Count: 1, Value: 5000 }, { vals: t(3004, 3024) }), buff('upCommandall', 'self', { Turn: 5, Value: 300 }, { ckSelfIndv: t(4002), script: { INDIVIDUALITIE: t(3024)[0], ProgressSelfTurn: 1 } })]);
    const s = useSkill(at(svt, quest([foe()])), 'u', 1);
    expect(mods(s.front[0]!, s.enemies[0]!, 'buster').cardMod).toBe(300);
  });
});

it('of the damage bonuses of an event for some servants only the biggest counts: each has one', () => {
  const bonus = (Value: number) => ({ ...buff('upDamage', 'self', { Turn: -1, Value, OnlyMaxFuncGroupId: 1 }), funcTargetTeam: 'playerAndEnemy' });
  const svt = compactServant({ ...(castoriaRaw as any), id: 9911, collectionNo: 9911, extraPassive: [{ id: 1, functions: [bonus(500)], extraPassive: [{ eventId: 80634, priority: 1 }] }] });
  expect(svt.eventPassives).toEqual([{ eventIds: [80634], effects: [expect.objectContaining({ kind: 'powerUp', lv: expect.arrayContaining([{ value: 500, turns: -1, count: -1 }]) })] }]);
});
