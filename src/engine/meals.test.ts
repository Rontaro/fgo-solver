/*
 * Servants no recorded team has. Values: Atlas Academy JP.
 * Beni-Enma (Berserker) S1 2656550, cooldown 1 at level 10, its versions 2656575 (ATK +20%), 2656600 (maximum HP), 2656625 (NP +20%),
 * each for who is at <= 999 permille of battle point 705300, +2 points; 4 points at most ("gauge limit 4, 8 for a giant"), NP 705301 +4 for 5
 * turns; S2 2655650 -2 points; S3 2657650 NP damage +20%, +20% more at <= 499.
 * Indra passive 2506650 / S1 2507650: functionedFunction 970722 / 970723, +10% NP when he gets a heal (2984) or maximum HP up (2985).
 * Nemo/Noah S3 2554650: Arts +30%, +20% more with one of 2005, 2632, 2821 on the field. Cu Chulainn S1 759550: upAtk Value 200, RatioHPLow 300
 * (the same shape as Hijikata's 200 and 800, "20% to 100%").
 */
import { describe, expect, it } from 'vitest';
import type { CompactMC, CompactServant, Constants } from '../data/types';
import { solve } from '../solver/solve';
import { GAUGE_FULL_FROM, endTurn, initBattle, nextWave, useMc, useSkill, type BattleState, type Enemy, type Quest } from './state';
import { withHeals } from './heals';
import { fireNp } from './np';
import { constants, mcCombat, member } from './test-helpers';
import { buff, func, made, t } from './test-skills';

const foe = (hp = 1e9): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 0 });
const quest = (hp = 1e9): Quest => ({ waves: [[foe(hp)], [foe(hp)], [foe(hp)]] });
const noMc: CompactMC = { ...mcCombat, skills: [] };
const start = (team: CompactServant[], mc = noMc) => initBattle(team.map((s, i) => member(s, `u${i}`, { append2Lv: 0 })), mc, 10, quest(), constants);
const later = (s: BattleState) => nextWave(endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) }), quest(), constants as Constants);
const gauges = (s: BattleState) => s.front.slice(0, 2).map((u) => u!.gauge), fed = (s: BattleState) => s.front.slice(0, 2).map((u) => u!.fed);
const up = (s: BattleState, i: number, kind: string) => s.front[i]!.buffs.reduce((a, b) => a + (b.kind === kind ? b.value : 0), 0);

const food = (range: string) => ({ TriggeredTargetBattlePointRateRange: [{ battlePointId: 705300, range: [range] }] }), hungry = food('<=999');
const points = (funcType: string, target: string, BattlePointValue: number, more: object = {}) => func(funcType, target, { BattlePointId: 705300, BattlePointValue, BattlePointUIUpdateOnTactical: 1, ...more });
const rankUp = func('addState', 'ptFull', { Rate: 5000, Turn: -1, Count: -1, Value: 1, CheckDead: 1, ForceAddState: 1, UnSubState: 1 }, { functvals: t(705300), buffs: [{ type: 'skillRankUp', vals: t(10043), ckSelfIndv: [], ckOpIndv: [], script: {} }] });
const dish = (...given: object[]) => [...given, points('addBattlePoint', 'ptAll', 2, hungry), rankUp];
const set = (ActSet: number) => ({ ActSet, ...(ActSet === 1 ? { ActSetWeight: 95 } : { ActSetWeight: 5 }) });
const atk = buff('upAtk', 'ptAll', { Value: 200, ...hungry, ...set(1) }), np = func('gainNp', 'ptAll', { Value: 2000, ...hungry });
const first = [atk, points('addBattlePoint', 'ptAll', 2, { ...hungry, ...set(1) }), func('gainNp', 'ptAll', { Value: 2000, ...hungry, ...set(2) }), points('addBattlePoint', 'ptAll', 12, { ...hungry, ...set(2) }), rankUp];
const dishes = new Map<number, any>([[11, { id: 11, functions: first }], [12, { id: 12, functions: dish() }], [13, { id: 13, functions: dish(np) }]]);
const s3 = [buff('upNpdamage', 'self', { Value: 200 }), buff('upNpdamage', 'self', { Value: 200, ...food('<=499') })];
const cook = made([first, [points('subBattlePoint', 'self', 2, food('1<='))], s3], { script: { SkillRankUp: { 1: [11, 12, 13] } } }, dishes);
const quick = { ...cook, skills: cook.skills.map((k) => (k.num === 1 ? { ...k, cooldown: Array(10).fill(1) } : k)) } as CompactServant, other = made([]);

describe('Beni-Enma\'s dishes', () => {
  it('a different one each time, for who is not full; the very rare one is not counted on', () => {
    const one = useSkill(start([quick, other]), 'u0', 1);
    expect([up(one, 1, 'atkUp'), gauges(one), fed(one)]).toEqual([200, [0, 0], [2, 2]]);
    const two = useSkill(later(one), 'u0', 1);
    expect([up(two, 1, 'atkUp'), gauges(two), fed(two)]).toEqual([200, [0, 0], [4, 4]]);
    // Full: the third one is for nobody, but for her when she takes two off.
    expect(gauges(useSkill(later(two), 'u0', 1))).toEqual([0, 0]);
    expect(gauges(useSkill(useSkill(later(two), 'u0', 2), 'u0', 1))).toEqual([2000, 0]);
  });
  it('a giant eats twice as much, and her NP makes room for more', () => {
    const giant = { ...other, traits: [2076] }, two = useSkill(later(useSkill(start([quick, giant]), 'u0', 1)), 'u0', 1);
    expect(gauges(useSkill(later(two), 'u0', 1))).toEqual([0, 2000]);
    const big = { ...quick, np: { ...quick.np!, extra: [{ kind: 'mark', target: 'ptAll', lv: Array(5).fill({ value: 1, turns: 5, count: -1 }), buffTraits: [990700] }] } } as CompactServant;
    const fired = useSkill(later(useSkill(start([big, other]), 'u0', 1)), 'u0', 1);
    const s = fireNp({ ...fired, front: fired.front.map((u, i) => u && { ...u, gauge: i ? 1000 : 10_000 }) }, 'u0').state;
    expect(gauges(useSkill(later(s), 'u0', 1))).toEqual([2000, 3000]);
  });
  it('her S3 is stronger before she eats, and the solver finds the order', () => {
    const s = start([quick, other]);
    expect([useSkill(useSkill(s, 'u0', 3), 'u0', 1), useSkill(useSkill(s, 'u0', 1), 'u0', 3)].map((x) => up(x, 0, 'npDmgUp'))).toEqual([400, 200]);
    // One wave, and the HP that only all of them together take: ATK from the dish, both halves of S3.
    const team = [member({ ...quick, skills: [...quick.skills.slice(0, 2), { ...quick.skills[2]!, effects: [...quick.skills[2]!.effects, { kind: 'gainNp', target: 'self', lv: Array(10).fill({ value: GAUGE_FULL_FROM, turns: -1, count: -1 }) }] }] } as CompactServant, 'u0', { append2Lv: 0 })];
    const best = useSkill(useSkill(initBattle(team, noMc, 10, { waves: [[foe()]] }, constants), 'u0', 3), 'u0', 1);
    const hp = 1e9 - fireNp(best, 'u0').state.enemies[0]!.hp;
    const found = (hp: number) => solve(team, noMc, 10, { waves: [[foe(hp)]] }, constants, { maxMs: 5000 }).solutions[0]?.turns[0]?.flatMap((x) => (x.kind === 'skill' ? [x.num] : []));
    expect(found(hp)).toEqual([3, 1]);
    expect(found(hp + 1)).toBeUndefined();
  });
});

describe('NP from heals (Indra)', () => {
  const script = (id: number) => ({ script: { funcIndividuality: t(id) } });
  const heal = (target: string) => func('gainHp', target, { Value: 1000 }, script(2984)), more = (target: string) => func('addState', target, { Value: 1000, Turn: 3, Count: -1 }, { ...script(2985), buffs: [{ type: 'addMaxhp', vals: t(3004, 2986), ckSelfIndv: [], ckOpIndv: [], script: {} }] });
  const on = (id: number, Turn: number) => func('addState', 'self', { Turn, Count: -1, Value: id, Value2: 1, TargetFunctionIndividuality: [2984, 2985], TargetBuffIndividuality: [2986] }, { buffs: [{ type: 'functionedFunction', vals: t(3004), ckSelfIndv: [], ckOpIndv: [], script: {} }] });
  const gives = (id: number) => [id, { id, functions: [{ ...func('gainNp', 'self', {}), svals: [{ Rate: 1000, Value: 1000 }] }] }] as const;
  const indra = made([[on(970723, 1)], [heal('self')]], { classPassive: [{ id: 1, functions: [on(970722, -1)] }] }, new Map<number, any>([gives(970722), gives(970723)]));
  const regen = buff('regainHp', 'ptAll', { Value: 1000 }), nurse = made([[heal('ptOne'), more('ptOne')], [heal('ptAll')], [regen]]);
  it('10% for each heal and maximum HP up he gets, twice that on the turn of his S1; not for the others, nor from regeneration', () => {
    const s = start([indra, nurse]);
    expect(gauges(useSkill(s, 'u1', 1, 'u0'))).toEqual([2000, 0]);
    expect(gauges(useSkill(s, 'u1', 1, 'u1'))).toEqual([0, 0]);
    expect(gauges(useSkill(s, 'u1', 2))).toEqual([1000, 0]);
    expect(gauges(useSkill(s, 'u1', 3))).toEqual([0, 0]);
    expect(gauges(useSkill(useSkill(s, 'u0', 1), 'u1', 1, 'u0'))).toEqual([4000, 0]);
    expect(gauges(useSkill(later(useSkill(s, 'u0', 1)), 'u1', 1, 'u0'))).toEqual([2000, 0]);
    // Nobody gains anything without him.
    expect(gauges(useSkill(start([nurse, nurse]), 'u0', 2))).toEqual([0, 0]);
  });
  it('the Mystic Code\'s too, not by more when it is stronger; the solver uses them', () => {
    const aid: CompactMC = { ...noMc, skills: [{ num: 1, cooldown: Array(10).fill(10), effects: [], heals: [{ target: 'ptOne', times: 1 }] }] };
    const s = start([indra, other], aid), strong = { ...s, front: s.front.map((u, i) => (i === 1 && u ? { ...u, buffs: [...u.buffs, { kind: 'mcValueUp' as const, value: 1000, turns: 3, count: -1 }] } : u)) };
    expect(gauges(useMc(strong, 0, withHeals([member(indra, 'u0')], aid).mc, 10, 'u0'))).toEqual([1000, 0]);
    // His own heal, the other's three and the Mystic Code's at 20% each on the turn of his S1: 100%, with every skill.
    const r = solve([member(indra, 'u0', { append2Lv: 0 }), member(nurse, 'u1')], aid, 10, { waves: [[foe(1)]] }, constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns[0]?.filter((x) => x.kind !== 'np')).toHaveLength(5);
  });
});

describe('ATK by HP, and who is near', () => {
  it('the value at full HP always counts (Cú Chulainn S1)', () => {
    expect(up(useSkill(start([made([[buff('upAtk', 'self', { Value: 200, RatioHPLow: 300 })]])]), 'u0', 1), 0, 'atkUp')).toBe(200);
    expect(up(useSkill(start([made([[buff('upAtk', 'self', { Value: 0, RatioHPLow: 300 }), func('gainNp', 'self', { Value: 1 })]])]), 'u0', 1), 0, 'atkUp')).toBe(0);
  });
  it('Nemo/Noah S3: more Arts with an animal among the allies, until it leaves', () => {
    const link = { AddIndividualty: 10005, AddIndividualtyList: [10005], AddLinkageTargetIndividualty: 10005 };
    const state = (Value: number, trait: number) => func('addState', 'self', { Turn: 3, Count: -1, Value, HideMiss: 1, HideNoEffect: 1, ShowState: -1, ...link }, { buffs: [{ type: 'addIndividuality', vals: [], ckSelfIndv: [], ckOpIndv: [], script: { INDIVIDUALITIE_AND: [...t(trait), ...t(-10000)] } }] });
    const arts = (Value: number, script: object, sval: object = {}) => buff('upCommandall', 'self', { Value, ...sval }, { ckSelfIndv: t(4001), script });
    const nemo = made([[arts(300, {}), state(10002, 2005), state(10003, 2632), arts(200, { INDIVIDUALITIE_OR: t(10002, 10003) }, link)]]), beast = { ...other, traits: [2632] };
    const swap: CompactMC = { ...noMc, skills: [{ num: 1, cooldown: Array(10).fill(10), effects: [{ kind: 'orderChange', target: 'orderChange', lv: Array(10).fill({ value: 1, turns: -1, count: -1 }) }] }] };
    expect([other, beast].map((x) => up(useSkill(start([nemo, x]), 'u0', 1), 0, 'cardUp'))).toEqual([300, 500]);
    const s = useSkill(start([nemo, beast, other, other], swap), 'u0', 1);
    expect(up(useMc(s, 0, swap, 10, undefined, [1, 0]), 0, 'cardUp')).toBe(300);
  });
});
