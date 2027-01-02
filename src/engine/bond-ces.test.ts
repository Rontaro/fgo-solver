/*
 * Small things a few kits count on. Values: Atlas Academy JP (nice_servant, nice_equip, skill level 10), the effects as the
 * in-game texts tell them: Frankenstein (Saber) S1, Ibaraki-Douji S2, and the bond CEs of Aoko (2048), Captain Nemo (1312)
 * and Murasaki Shikibu (1893).
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import kaleidoscopeRaw from '../../test/fixtures/kaleidoscope.json';
import { compactCE, compactServant } from '../data/compact';
import type { Card, CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, mods, nextWave, useSkill, type BattleState, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const fn = (funcType: string, funcTargetType: string, sval: object, more: object = {}) => ({ funcType, funcTargetType, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: [{ Rate: 1000, ...sval }], ...more });
const buff = (type: string, target: string, sval: object, b: object = {}) => fn('addStateShort', target, { Turn: -1, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3004), script: {}, ...b }] });
const lookup = (triggers: Record<number, object[]>) => new Map(Object.entries(triggers).map(([id, functions]) => [+id, { id: +id, functions }]));
const kit = (functions: object[], triggers: Record<number, object[]> = {}) => compactServant({
  ...(castoriaRaw as any), id: 9950, collectionNo: 9950, appendPassive: [], classPassive: [], noblePhantasms: [],
  skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(7), script: {}, functions: functions.map((f: any) => ({ ...f, svals: Array(10).fill(f.svals[0]) })) }],
} as any, lookup(triggers)) as CompactServant;
const ce = (functions: object[], triggers: Record<number, object[]> = {}) => compactCE({ ...(kaleidoscopeRaw as any), skills: [{ num: 1, condLimitCount: 0, script: {}, functions }] }, lookup(triggers));
const foe = (hp = 1e9) => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 });
const quest = (fieldTraits: number[] = [], ...hps: number[]): Quest => ({ waves: (hps.length ? hps : [1e9, 1e9, 1e9]).map((hp) => [foe(hp)]), fieldTraits });
const plain = (card: Card, more: object = {}) => ({ ...altria, passives: [], skills: [], np: { ...altria.np!, card, extra: [] }, ...more }) as CompactServant;
const start = (svts: [CompactServant, object?][], q = quest()): BattleState => initBattle(svts.map(([s, more], i) => member(s, 'uab'[i]!, { append2Lv: 0, ...more })), mcCombat, 10, q, constants);
const next = (s: BattleState, q = quest()) => nextWave(endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) }), q, constants);
const charged = (s: BattleState) => ({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10000 }) });

describe('small parts of some kits', () => {
  const corrosion = { 970940: [buff('downDefenceCriticaldamage', 'enemy', { Turn: 3, Value: 100 }, { vals: t(3005, 3009, 10052) })] };
  const fran = kit([buff('attackBeforeFunction', 'self', { Turn: 3, Value: 970940, Value2: 1 }), buff('upDamageIndividualityActiveonly', 'self', { Turn: 3, Value: 200 }, { ckOpIndv: t(10052) })], corrosion);
  it('Frankenstein (Saber) S1: her NP hits what it has just corroded, 20% more', () => {
    const svt = { ...fran, passives: [], np: plain('quick').np } as CompactServant, s = charged(start([[svt]]));
    const took = (x: BattleState) => 1e9 - fireNp(x, 'u').state.enemies[0]!.hp;
    expect(took(useSkill(s, 'u', 1)) / took(s)).toBeCloseTo(1.2, 4);
  });
  it('Ibaraki-Douji S2: 20% NP with Shuten-Douji on the field (Atlas shutenOnField), nothing without', () => {
    const svt = kit([fn('gainNp', 'self', { Value: 2000 }, { functvals: [{ id: 2733, name: 'shutenOnField' }] })]), shuten = plain('arts', { traits: [...altria.traits, 2734] });
    expect(useSkill(start([[svt], [shuten]]), 'u', 1).front[0]!.gauge).toBe(2000);
    expect(useSkill(start([[svt], [plain('arts')]]), 'u', 1).front[0]!.gauge).toBe(0);
  });
});

describe('bond CEs', () => {
  const bullet = { 994270: [buff('addIndividuality', 'self', { Value: 9999, SameBuffLimitTargetIndividuality: 2885, SameBuffLimitNum: 20 }, { vals: t(3004, 2885), script: { ProgressSelfTurn: 1 } })] };
  const sky = ce([buff('selfturnendFunction', 'self', { Value: 994270, Value2: 1 })], bullet);
  const bullets = (s: BattleState, i = 0) => s.front[i]!.buffs.filter((b) => b.buffTraits?.includes(2885)).length;
  it('Waiting in the Sky: one Magic Bullet more at the end of each turn on the field', () => {
    let s = start([[plain('buster'), { ce: sky }], [plain('arts')]]);
    expect(sky.unsupported).toEqual([]);
    const seen = [bullets(s)];
    for (let i = 0; i < 2; i++) { s = next(s); seen.push(bullets(s)); }
    expect([seen, bullets(s, 1)]).toEqual([[0, 1, 2], 0]);
  });
  it('the solver counts on the bullets: 10% of NP damage each on the last turn', () => {
    const one = (v: number) => Array(5).fill(Array(5).fill(v)), base = plain('buster', { passives: [{ kind: 'regainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }, { kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }] });
    const aoko = { ...base, np: { ...base.np!, sum: { traits: [2885], buffs: true, base: one(1000), step: one(100), max: 20 } } } as CompactServant;
    // The same CE without its effect: the ATK is the same.
    const plainCe = ce([]), at = (n: number) => { let s = start([[aoko, { ce: n ? sky : plainCe }]]); for (let i = 0; i < 2; i++) s = next(s); return 1e9 - fireNp(charged(s), 'u').state.enemies[0]!.hp; };
    expect(at(1) / at(0)).toBeCloseTo(1.2, 4);
    const run = (c: object, hp: number) => solve([member(aoko, 'u', { append2Lv: 0, ce: c as any })], { ...mcCombat, skills: [] }, 10, quest([], 1, 1, hp), constants, { maxMs: 5000, maxSolutions: 1 }).solutions.length;
    const hp = Math.floor(at(0) * 1.1);
    expect([run(sky, hp), run(plainCe, hp)]).toEqual([1, 0]);
  });
  const shore = (field: number) => fn('addState', 'ptFull', { Turn: -1, Count: -1, Value: 2732, OnField: 1 }, { buffs: [{ type: 'addIndividuality', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3004), script: { INDIVIDUALITIE: { id: field, name: '' } } }] });
  it('At the Mysterious Wandering Island: 10% Arts for the party on a shore or in imaginary space only', () => {
    const island = ce([shore(2039), shore(2730), buff('upCommandall', 'ptFull', { Value: 100, OnField: 1 }, { ckSelfIndv: t(4001, 2732), script: { checkIndvType: 1 } })]);
    const arts = (fields: number[]) => { const s = start([[plain('arts')], [plain('arts'), { ce: island }]], quest(fields)); return s.front.slice(0, 2).map((u) => mods(u!, s.enemies[0]!, 'arts').cardMod); };
    expect([arts([2039]), arts([2730]), arts([2038])]).toEqual([[100, 100], [100, 100], [0, 0]]);
  });
  it('Summer Castle: 30% NP damage for who has half of its HP or less', () => {
    const castle = ce([buff('upNpdamage', 'ptFull', { Value: 300, OnField: 1 }, { script: { HP_LOWER: 500 } })]);
    const svt = kit([fn('lossHpSafe', 'self', { Rate: 5000, Value: 99999 }, { script: { funcIndividuality: [{ id: 3098, name: '' }] } })]);
    const s = start([[svt], [plain('arts'), { ce: castle }]]), np = (x: BattleState) => x.front.slice(0, 2).map((u) => mods(u!, x.enemies[0]!, 'arts').npDmgMod);
    expect([np(s), np(useSkill(s, 'u', 1))]).toEqual([[0, 0], [300, 0]]);
  });
});
