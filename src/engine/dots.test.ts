/*
 * Damage over time at the turn end, traits given to enemies, NPs stronger the
 * less HP is left. Values: Atlas Academy JP: Ashiya Douman S3, curse 2000;
 * Koyanskaya of Dark S3, +100% on curses; Wu Zetian (Caster) NP, undead (1002)
 * for 3 turns, and her S2, +30% on the undead; Hijikata's NP 702502 at NP1,
 * 800% + 800% by the HP lost. That curses finish a wave on its own turn is what
 * the teams of Chaldea's Laplace do: 45 of the 2000 we replay need it, one
 * attack per wave (Douman: 42349; Draco's burn: 42337).
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import hijikataRaw from '../../test/fixtures/jp-hijikata.json';
import { compactServant } from '../data/compact';
import type { CompactServant, Effect } from '../data/types';
import { solve } from '../solver/solve';
import { dotOf } from './dots';
import { fireNp } from './np';
import { initBattle, useSkill, type Enemy, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const buff = (type: string, target: string, sval: object, b: object = {}, funcType = 'addState') => ({ funcType, funcTargetType: target, funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], script: {},
  buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {}, ...b }], svals: Array(10).fill({ Rate: 1000, Turn: 3, Count: -1, ...sval }) });
const curse = (v: number, target = 'enemyAll') => buff('reduceHp', target, { Value: v }, { vals: t(3005, 3026) });
const burn = (v: number) => buff('reduceHp', 'enemyAll', { Value: v }, { vals: t(3005, 3015) });
const worse = buff('upFuncHpReduce', 'enemyAll', { Value: 1000 }, { vals: t(3005, 3046), ckSelfIndv: t(3026) });
const undead = buff('addIndividuality', 'enemyAll', { Value: 1002 }, { vals: t(10056) });
const vsUndead = buff('upDamage', 'self', { Value: 300 }, { ckOpIndv: t(1002) }, 'addStateShort');
const full: Effect = { kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] };
const made = (...skills: object[][]) => ({ ...(compactServant({
  ...(castoriaRaw as any), id: 9932, collectionNo: 9932, appendPassive: [], classPassive: [], noblePhantasms: [],
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} })),
} as any) as CompactServant), np: { ...altria.np!, extra: [] }, passives: [full] }) as CompactServant;
const foe = (hp = 1e9, more: Partial<Enemy> = {}): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000, ...more });
const at = (svt: CompactServant, quest: Quest) => initBattle([member(svt, 'u', { append2Lv: 0 })], mcCombat, 10, quest, constants);
const hit = (svt: CompactServant, ...use: (1 | 2 | 3)[]) => 1e9 - fireNp(use.reduce((s, n) => useSkill(s, 'u', n), at(svt, { waves: [[foe()]] })), 'u').state.enemies[0]!.hp;

describe('damage over time', () => {
  it('adds up by kind, stronger with what makes that kind worse', () => {
    const s = [1, 2, 3].reduce((x, n) => useSkill(x, 'u', n as 1), at(made([curse(2000)], [burn(300)], [worse]), { waves: [[foe()]] }));
    expect(dotOf(s.enemies[0]!.dots)).toBe(2000 * 2 + 300);
  });
  it('takes what the NP leaves standing, up to its amount, with nobody in the reserve', () => {
    const svt = made([curse(2000)]), d = hit(svt);
    const end = (hp: number, more: Partial<Enemy> = {}, rest: Partial<Quest> = {}, skill = true) => { const s = at(svt, { waves: [[foe(hp, more), ...(rest.layouts ? [foe()] : [])]], ...rest }); return fireNp(skill ? useSkill(s, 'u', 1) : s, 'u'); };
    expect([end(d + 2000).killedAll, end(d + 2001).killedAll, end(d + 2000, {}, {}, false).killedAll, end(d + 2000, { noDebuff: true }).killedAll]).toEqual([true, false, false, false]);
    expect(end(d + 2000).state.enemies[0]).toMatchObject({ hp: 0, byDots: true });
    expect(end(d + 2000, {}, { layouts: [{ field: [0], reserve: [1], refill: [0], retarget: [0, 1] } as never] }).state.enemies[0]!.hp).toBe(2000);
    // Long battles: they act before it.
    expect(fireNp({ ...useSkill(at(svt, { waves: [[foe(d + 2000)]] }), 'u', 1), noDots: true }, 'u').killedAll).toBe(false);
  });
  it('the solver counts on it, bounds or not', () => {
    const svt = made([curse(2000)]), d = hit(svt), mc = { ...mcCombat, skills: [] }, q = (hp: number): Quest => ({ waves: [[foe(hp)]] });
    for (const prune of [true, false]) {
      expect(solve([member(svt, 'u', { append2Lv: 0 })], mc, 10, q(d + 2000), constants, { maxMs: 5000, prune }).solutions[0]?.dots, `${prune}`).toEqual([1]);
      expect(solve([member(svt, 'u', { append2Lv: 0 })], mc, 10, q(d + 2001), constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
});

describe('traits given to enemies', () => {
  it('count for what asks for them, and no debuff resistance stops one that is no debuff', () => {
    const svt = made([undead], [vsUndead]);
    expect(svt.skills[0]!.effects[0]).toMatchObject({ kind: 'enemyStatus', buffTraits: [1002] });
    expect(hit(svt, 2)).toBe(hit(svt));
    expect(hit(svt, 1, 2) / hit(svt)).toBeCloseTo(1.3, 4);
    const status = (more: Partial<Enemy>) => useSkill(at(svt, { waves: [[foe(1e9, more)]] }), 'u', 1).enemies[0]!.status;
    expect([status({ noDebuff: true, resist: 500 }), status({ noDebuff: true })]).toEqual([[1002], undefined]);
  });
  it('a special attack NP on that trait hits harder; the solver finds it', () => {
    const svt = { ...made([undead]), np: { ...altria.np!, extra: [], seTraits: [1002], seMult: Array(5).fill(Array(5).fill(1500)) } } as CompactServant, most = hit(svt, 1), mc = { ...mcCombat, skills: [] };
    expect(most / hit(svt)).toBeCloseTo(1.5, 4);
    for (const prune of [true, false]) expect(solve([member(svt, 'u', { append2Lv: 0 })], mc, 10, { waves: [[foe(most)]] }, constants, { maxMs: 5000, prune }).solutions.length, `${prune}`).toBeGreaterThan(0);
  });
});

describe('an NP stronger the less HP is left', () => {
  const raw = hijikataRaw as any, hijikata = compactServant({ ...raw, noblePhantasms: raw.noblePhantasms.filter((n: any) => n.id === 702502) }) as CompactServant;
  it('Hijikata after a guts at 1 HP: almost twice; after 1000 HP of his own: a little', () => {
    expect([hijikata.np!.mult[0]![0], hijikata.np!.low![0]![0]]).toEqual([8000, 8000]);
    const guts: Effect = { kind: 'mark', target: 'self', buffTraits: [3024], lv: Array(10).fill({ value: 1, turns: 3, count: -1, hp: 1 }) };
    const svt = { ...hijikata, passives: [full], skills: [{ num: 1, cooldown: Array(10).fill(7), effects: [guts] }, { num: 2, cooldown: Array(10).fill(7), effects: [], hp: [{ does: 'hurt', target: 'self', lv: Array(10).fill(1000) }] }] } as unknown as CompactServant;
    const killer = { ...altria, passives: [full], skills: [], np: { ...altria.np!, mult: Array(5).fill(Array(5).fill(0)), extra: [{ kind: 'allyDeath', target: 'ptOther', lv: Array(5).fill({ value: 1, turns: -1, count: -1 }) }] } } as unknown as CompactServant;
    const start = initBattle([member(svt, 'u', { append2Lv: 0, npLv: 1 }), member(killer, 'k', { append2Lv: 0 })], mcCombat, 10, { waves: [[foe()]] }, constants);
    const dmg = (s: typeof start) => s.enemies[0]!.hp - fireNp(s, 'u').state.enemies[0]!.hp, base = dmg(start);
    expect(dmg({ ...fireNp(useSkill(start, 'u', 1), 'k').state, npsFired: 0 }) / base).toBeCloseTo(1.999, 2);
    const hurt = dmg(useSkill(start, 'u', 2)) / base;
    expect(hurt).toBeGreaterThan(1.03); expect(hurt).toBeLessThan(1.1);
  });
});
