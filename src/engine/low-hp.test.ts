/*
 * Buffs for low HP. Values: Atlas Academy JP (nice_servant, skill level 10):
 * Aesc (Caster) S2, 20% ATK for the party, 10% more at 99%, 75%, 50% and 25%
 * HP or less; Koyanskaya of Light S1, 1000 HP less for the party; Cú Chulainn
 * (Caster) S3, who falls at the turn end and comes back with 3000 HP.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import grailRaw from '../../test/fixtures/black-grail.json';
import kaleidoscopeRaw from '../../test/fixtures/kaleidoscope.json';
import { compactCE, compactServant } from '../data/compact';
import type { CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, mods, nextWave, useSkill, type BattleState, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const fn = (funcType: string, funcTargetType: string, sval: object, more: object = {}) => ({ funcType, funcTargetType, funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], script: {}, ...more, svals: Array(10).fill({ Rate: 1000, ...sval }) });
const buff = (type: string, target: string, sval: object, b: object = {}) => fn('addStateShort', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {}, ...b }] });
const atkUp = (v: number, hp?: number) => buff('upAtk', 'ptAll', { Value: v }, hp ? { script: { HP_LOWER: hp } } : {});
const aescS2 = [atkUp(200), atkUp(100, 990), atkUp(100, 750), atkUp(100, 500), atkUp(100, 250)];
const loses = fn('lossHpSafe', 'ptAll', { Rate: 5000, Value: 1000 }, { script: { funcIndividuality: [{ id: 3098, name: '' }] } });
const heals = (target: string) => fn('gainHp', target, { Value: 2000 });
const sacrifice = buff('delayFunction', 'self', { Turn: 1, Value: 966446, Value2: 1 });
const revive = { 966446: [fn('addState', 'self', { Count: 1, Value: 3000 }, { buffs: [{ type: 'guts', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3004, 3024), script: {} }] }), fn('forceInstantDeath', 'self', { Rate: 5000 })] };
const made = (skills: object[][], more: object = {}, triggers: Record<number, object[]> = revive) => compactServant({
  ...(castoriaRaw as any), id: 9930, collectionNo: 9930, appendPassive: [], classPassive: [], noblePhantasms: [],
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} })), ...more,
} as any, new Map(Object.entries(triggers).map(([id, fs]) => [+id, { id: +id, functions: fs }]))) as CompactServant;
const foe = (hp = 1e9) => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 });
const quest = (...hps: number[]): Quest => ({ waves: hps.map((hp) => [foe(hp)]) });
const ally = { ...altria, passives: [], skills: [] } as CompactServant;
const at = (svt: CompactServant, q = quest(1e9, 1e9)) => initBattle([member(svt, 'u', { append2Lv: 0 }), member(ally, 'a', { append2Lv: 0 })], mcCombat, 10, q, constants);
const atk = (s: BattleState) => s.front.slice(0, 2).map((u) => mods(u!, s.enemies[0]!, 'buster').atkMod);
const next = (s: BattleState) => nextWave(endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) }), quest(1e9, 1e9), constants);

describe('ATK up for low HP', () => {
  it('counts only what our own skills take, before or after the buff', () => {
    const svt = made([aescS2, [loses]]);
    expect(atk(useSkill(at(svt), 'u', 1))).toEqual([200, 200]);
    expect(atk(useSkill(useSkill(at(svt), 'u', 1), 'u', 2))).toEqual([300, 300]);
    expect(atk(useSkill(useSkill(at(svt), 'u', 2), 'u', 1))).toEqual([300, 300]);
  });
  it('a heal takes it away, one that goes on does so at each turn end', () => {
    const s = useSkill(useSkill(at(made([aescS2, [loses], [heals('ptOne')]])), 'u', 1), 'u', 2);
    expect(atk(useSkill(s, 'u', 3, 'a'))).toEqual([300, 200]);
    const on = useSkill(useSkill(useSkill(at(made([aescS2, [loses], [buff('regainHp', 'self', { Value: 1000 })]])), 'u', 1), 'u', 3), 'u', 2);
    expect(atk(on)).toEqual([300, 300]);
    expect(atk(next(on))).toEqual([200, 300]);
  });
  it('3000 HP left of more than 12000 are a quarter, of less are not', () => {
    const lv = (hpMax: number) => atk(next(useSkill(useSkill(at(made([aescS2, [heals('self'), sacrifice]], { hpMax, hpBase: 1900 })), 'u', 1), 'u', 2)))[0];
    expect([lv(12500), lv(11500)]).toEqual([600, 500]);
  });
  it('a loss at each turn end, for its turns (Demon King Nobunaga S1, 1000 for 3), and the Black Grail\'s (500, to the end)', () => {
    const curse = buff('reduceHp', 'ptOne', { Rate: 5000, Value: 1000 });
    const cast = useSkill(useSkill(at(made([aescS2.map((x: any) => ({ ...x, svals: x.svals.map((v: any) => ({ ...v, Turn: 9 })) })), [curse]], { hpMax: 10_000 })), 'u', 1), 'u', 2, 'a');
    expect([atk(cast), atk(next(cast))]).toEqual([[200, 200], [200, 300]]);
    // Altria: 15,150 HP at most, and 10,000 more we cannot know: 3 losses of 1000 are 12%, the fourth never comes.
    expect(next(cast).front[1]).toMatchObject({ bleeds: [{ hp: 1000, wait: 2 }] });
    const grail = compactCE(grailRaw as any);
    expect([grail.bleeds, compactCE(kaleidoscopeRaw as any).bleeds]).toEqual([500, undefined]);
    const svt = made([aescS2]), q = quest(1e9, 1e9), s = initBattle([member(svt, 'u', { append2Lv: 0 }), member(ally, 'a', { append2Lv: 0, ce: grail, ceLv: 1 })], mcCombat, 10, q, constants);
    expect([atk(useSkill(s, 'u', 1)), atk(next(useSkill(s, 'u', 1)))]).toEqual([[200, 200], [200, 300]]);
  });
  it('not followed beside somebody who heals all along', () => {
    const svt = made([aescS2, [loses]], { classPassive: [{ id: 9, functions: [buff('regainHp', 'self', { Turn: -1, Value: 100 })] }] });
    expect(svt.mends).toBe(true);
    expect(atk(useSkill(useSkill(at(svt), 'u', 1), 'u', 2))).toEqual([200, 200]);
  });
  it('the solver counts on it, bounds or not', () => {
    const mc = { ...mcCombat, skills: [] }, charged = { ...ally, passives: [{ kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }] } as CompactServant;
    const helper = made([aescS2, [loses, fn('gainStar', 'self', { Value: 1 }), buff('upDropnp', 'ptAll', { Value: 10 })]]);
    const team = [member(helper, 'u', { append2Lv: 0 }), member(charged, 'a', { append2Lv: 0 })];
    const s = useSkill(useSkill(initBattle(team, mc, 10, quest(1e9), constants), 'u', 1), 'u', 2), hp = 1e9 - fireNp(s, 'a').state.enemies[0]!.hp;
    for (const prune of [true, false]) {
      expect(solve(team, mc, 10, quest(hp), constants, { maxMs: 5000, prune }).solutions.length, `${prune}`).toBeGreaterThan(0);
      expect(solve(team, mc, 10, quest(Math.ceil(hp * 1.02)), constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
});
