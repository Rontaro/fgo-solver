/*
 * Conditions by what one does NOT have, a debuff on oneself, a second attack in the NP. Values: Atlas Academy JP.
 * Kondou Isami S3 2566650: gainNp 30% functvals [10009], 10% functvals [not 10009], then the trait 10009 to who lacks it.
 * Charlemagne S1 2055350: invincible on one ally (3022); NP gain +20% functvals [not 3022], NP seal functvals [3022].
 * BB Dubai passive 2399450: upAtk 10%, ckOpIndv [304, 2920, 2922, not 1000], checkIndvType 4. Kingprotea Alter S3 2679550: upDamage 20%
 * ckOpIndv [not 2076]. Amor passive 845650: upAtk 20%, INDIVIDUALITIE 3005 (she has a debuff); Oberon S3 904650 puts one on its target
 * (selfturnendFunction with the trait 3005). Chen Gong NP 504401: damageNp 9000 (15000 at NP5) then damageNp 0/2250/4500/6750/9000 by overcharge;
 * Bhima NP 305401: 6000 then 0 (Rate 0)/2000/3000/4000/5000 with CheckDead. Teams of Chaldea's Laplace that need them: 56165, 24787,
 * 26926, 14774, 55517, 12751, 22563.
 * Kama S3 587650: downTolerance 400 on all enemies, ckOpIndv [3012]; her NP 603702 charms at Rate 800, then damageNpStateIndividualFix 1500 against 3012
 * (team 88856). Mata Hari S2 2523550: 600, Count 1. Chaldea: Rate + chance up - (resistance + what lowers it) >= 1000.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import chenGongRaw from '../../test/fixtures/chen-gong.json';
import oberonRaw from '../../test/fixtures/oberon.json';
import revive from '../../test/fixtures/skill-966458.json';
import { compactServant } from '../data/compact';
import type { CompactMC, CompactServant } from '../data/types';
import { fireNp } from './np';
import { initBattle, useSkill, type Enemy } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id: Math.abs(id), name: '', ...(id < 0 && { negative: true }) }));
const func = (funcType: string, target: string, sval: object, more: object = {}) => ({ funcType, funcTargetType: target, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: Array(10).fill({ Rate: 1000, ...sval }), ...more });
const buff = (type: string, target: string, sval: object, b: object = {}, more: object = {}) => func('addStateShort', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3004), script: {}, ...b }], ...more });
const raw = (skills: object[][], more: object = {}) => ({
  ...(castoriaRaw as any), id: 9935, collectionNo: 9935, appendPassive: [], classPassive: [], noblePhantasms: [],
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(5), functions, script: {} })), ...more,
});
const made = (skills: object[][], more: object = {}) => ({ ...(compactServant(raw(skills, more) as any) as CompactServant), np: { ...altria.np!, extra: [] } }) as CompactServant;
const passive = (...functions: object[]) => ({ classPassive: [{ id: 1, functions }] });
const foe = (hp = 1e9, traits: number[] = []): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits, tdRate: 1000 });
const noMc: CompactMC = { ...mcCombat, skills: [] };
const start = (team: CompactServant[], enemies = [foe()]) => initBattle(team.map((s, i) => member(s, `u${i}`, { append2Lv: 0 })), noMc, 10, { waves: [enemies] }, constants);
const ready = (s: ReturnType<typeof start>) => ({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10_000 }) });
const hit = (s: ReturnType<typeof start>) => 1e9 - fireNp(ready(s), 'u0').state.enemies[0]!.hp;

describe('a trait the target must not have', () => {
  it('30% to who has it, 10% to who does not, and both have it afterwards (Kondou Isami S3)', () => {
    const s3 = [func('gainNp', 'ptAll', { Value: 3000 }, { functvals: t(10009) }), func('gainNp', 'ptAll', { Value: 1000 }, { functvals: t(-10009) }),
      func('addState', 'ptAll', { Turn: 5, Count: -1, Value: 10009 }, { functvals: t(-10009), buffs: [{ type: 'addIndividuality', vals: t(3004), ckSelfIndv: [], ckOpIndv: [], script: {} }] })];
    const kondou = { ...made([s3, s3]), traits: [10009] } as CompactServant, once = useSkill(start([kondou, made([])]), 'u0', 1);
    expect(once.front.slice(0, 2).map((u) => u!.gauge)).toEqual([3000, 1000]);
    expect(useSkill(once, 'u0', 2).front.slice(0, 2).map((u) => u!.gauge)).toEqual([6000, 4000]);
  });
  it('the NP gain only when somebody else is made invincible (Charlemagne S1)', () => {
    const shield = { ...buff('invincible', 'ptOne', { Count: 2 }, { vals: t(3004, 3018, 3022, 3007) }), funcType: 'addState' };
    const s = start([made([[shield, buff('upDropnp', 'self', { Value: 200, Turn: 5 }, {}, { functvals: t(-3022) })]]), made([])]);
    expect(['u0', 'u1'].map((to) => useSkill(s, 'u0', 1, to).front[0]!.buffs.filter((b) => b.kind === 'npGainUp').length)).toEqual([0, 1]);
  });
  it('a bonus against who does not have it: alone, or one of several (Kingprotea Alter S3, BB Dubai)', () => {
    const alter = made([[buff('upDamage', 'self', { Value: 200 }, { ckOpIndv: t(-2076), script: { checkIndvType: 2 } })]]);
    const ratio = (traits: number[]) => hit(useSkill(start([alter], [foe(1e9, traits)]), 'u0', 1)) / hit(start([alter], [foe(1e9, traits)]));
    expect([ratio([]), ratio([2076])].map((x) => Number(x.toFixed(2)))).toEqual([1.2, 1]);
    const bb = made([], passive(buff('upAtk', 'self', { Turn: -1, Value: 100 }, { ckOpIndv: t(304, 2920, 2922, -1000), script: { checkIndvType: 4, ProgressSelfTurn: 1 } }))), bare = made([]);
    const more = (traits: number[]) => hit(start([bb], [foe(1e9, traits)])) / hit(start([bare], [foe(1e9, traits)]));
    expect([more([]), more([1000]), more([1000, 304])].map((x) => Number(x.toFixed(2)))).toEqual([1.1, 1, 1.1]);
  });
});

describe('resistance to debuffs down on enemies', () => {
  const charm = (Rate: number) => func('addState', 'enemyAll', { Rate, Turn: 1, Count: -1 }, { buffs: [{ type: 'donotAct', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3005, 3010, 3012), script: {} }] });
  const weaker = (against: number, Value: number, Count = -1) => buff('downTolerance', 'enemyAll', { Value, Turn: 1, Count }, { ckOpIndv: t(against), vals: t(3005, 3010) });
  const defDown = (Rate = 1000) => buff('downDefence', 'enemyAll', { Rate, Value: 200 }, { vals: t(3005, 3009) });
  const use = (skills: object[][], enemy: Enemy = foe()) => skills.reduce((s, _, i) => useSkill(s, 'u0', (i + 1) as 1), start([made(skills)], [enemy])).enemies[0]!;
  const charmed = (e: Enemy) => !!e.status?.includes(3012), lowered = (e: Enemy) => (e.debuffs ?? []).filter((d) => d.kind === 'defDown').length;
  it('makes up for a low Rate, for the debuffs it is for (Kama S3, then her NP)', () => {
    expect([use([[charm(800)]]), use([[weaker(3012, 400)], [charm(800)]]), use([[weaker(3012, 100)], [charm(800)]])].map(charmed)).toEqual([false, true, false]);
    expect([use([[weaker(3005, 400)], [defDown(800)]]), use([[weaker(3012, 400)], [defDown(800)]])].map(lowered)).toEqual([1, 0]);
  });
  it('and for the resistance of the enemy, when it lands itself', () => {
    const tough = { ...foe(), noDebuff: true, resist: 300 } as Enemy, sure = { ...weaker(3005, 400), svals: Array(10).fill({ Rate: 5000, Value: 400, Turn: 1, Count: -1 }) };
    expect([use([[defDown()]], tough), use([[weaker(3005, 400)], [defDown()]], tough), use([[sure], [defDown()]], tough)].map(lowered)).toEqual([0, 0, 1]);
  });
  it('one that works once is gone after one debuff, not after an attack (Mata Hari S2)', () => {
    expect(lowered(use([[weaker(3005, 600, 1)], [defDown(800), defDown(800)]]))).toBe(1);
    const s = useSkill(start([made([[weaker(3005, 600, 1)]])]), 'u0', 1);
    expect(fireNp(ready(s), 'u0').state.enemies[0]!.debuffs).toEqual([{ kind: 'tolDown', value: 600, count: 1 }]);
  });
});

describe('a debuff on herself', () => {
  it('Oberon S3 wakes Amor\'s passive', () => {
    const amor = made([], passive(buff('upAtk', 'self', { Turn: -1, Value: 200 }, { script: { INDIVIDUALITIE: { id: 3005, name: '' } } })));
    const oberon = compactServant(oberonRaw as any, new Map([[966458, revive as any]])), on = (svt: CompactServant) => hit(useSkill(start([svt, oberon]), 'u1', 3, 'u0'));
    expect(hit(start([amor]))).toBe(hit(start([made([])])));
    expect(on(amor) / on(made([]))).toBeCloseTo(1.2, 2);
  });
});

describe('a second attack in the NP', () => {
  const chen = compactServant(chenGongRaw as any);
  const lv = member(chen, 'u').npLv - 1;
  const gauge = (npsFired: number, hp: number, svt = chen) => fireNp({ ...ready(start([svt, made([])], [foe(hp)])), npsFired }, 'u0').state;
  it('charges the gauge again from overcharge 2 on, for who is still standing', () => {
    expect([chen.np!.mult.map((r) => r[4]), chen.np!.again!.map((r) => r[4])]).toEqual([[15000, 17250, 19500, 21750, 24000], [0, 2250, 4500, 6750, 9000]]);
    const one = gauge(0, 1e9), two = gauge(1, 1e9), got = (s: typeof one) => s.front[0]!.gauge;
    expect(got(one)).toBeGreaterThan(0);
    expect(got(two)).toBe(2 * got(one));
    expect((1e9 - two.enemies[0]!.hp) / (1e9 - one.enemies[0]!.hp)).toBeCloseTo(chen.np!.mult[1]![lv]! / chen.np!.mult[0]![lv]!, 2);
    // Dead after the first one: nothing more. With CheckDead it is struck again, and every hit is an overkill.
    expect(got(gauge(1, 1))).toBe(got(gauge(0, 1)));
    expect(got(gauge(1, 1, { ...chen, np: { ...chen.np!, againDead: true } } as CompactServant))).toBeGreaterThan(got(gauge(0, 1)));
  });
  it('a Rate of 0 where it does nothing does not lose it (Bhima)', () => {
    const np = (chenGongRaw as any).noblePhantasms.at(-1), [first] = np.functions.filter((f: any) => f.funcType === 'damageNp');
    const row = (v: number) => Array(5).fill(v ? { Rate: 1000, Value: v, HideMiss: 1, HideNoEffect: 1, CheckDead: 1 } : { Rate: 0, Value: 0, HideMiss: 1, HideNoEffect: 1 });
    const second = { ...first, svals: row(0), svals2: row(2000), svals3: row(3000), svals4: row(4000), svals5: row(5000) };
    const svt = compactServant({ ...(chenGongRaw as any), noblePhantasms: [{ ...np, functions: [first, second] }] } as any);
    expect([svt.np!.again!.map((r) => r[0]), svt.np!.againDead]).toEqual([[0, 2000, 3000, 4000, 5000], true]);
  });
});
