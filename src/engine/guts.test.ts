/*
 * Guts against our own sacrifices: Arash after his NP, an ally beside Chen
 * Gong, Habetrot S3 at the turn end. The function that kills and the guts
 * buffs are the ones of Atlas Academy JP (nice_servant 16, 258, 161, 463,
 * 471); that a guts saves from them is what the teams of Chaldea's Laplace do
 * (Hijikata S2, then Chen Gong's NP: teams 23043, 19499, 22702, 24615, 56505).
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant, Effect, EffectKind, TargetKind } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, nextWave, useSkill, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const eff = (kind: EffectKind, target: TargetKind, value: number, turns = -1, more: object = {}): Effect => ({ kind, target, lv: Array(10).fill({ value, turns, count: -1 }), ...more });
const guts = (target: TargetKind, times = 1, turns = 3) => eff('mark', target, times, turns, { buffTraits: [3024] });
const skill = (num: 1 | 2 | 3, ...effects: Effect[]) => ({ num, cooldown: Array(10).fill(7), effects });
const np = (...extra: Effect[]) => ({ ...altria.np!, extra: extra.map((e) => ({ ...e, lv: e.lv.slice(0, 5) })) });
const full = eff('gainNp', 'self', 10000);
const arash = (...skills: Effect[][]) => ({ ...altria, passives: [full], skills: skills.map((e, i) => skill((i + 1) as 1, ...e)), np: np(eff('selfDeath', 'self', 1)) }) as CompactServant;
const ally = { ...altria, passives: [], skills: [skill(1, guts('self'))], np: null } as unknown as CompactServant;
const foe = (hp = 1) => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 });
const quest: Quest = { waves: [[foe()], [foe()], [foe()]] };
const at = (svt: CompactServant) => initBattle([member(svt, 'u', { append2Lv: 0 }), member(ally, 'a', { append2Lv: 0 })], mcCombat, 10, quest, constants);
const keys = (s: { front: readonly ({ key: string } | null)[] }) => s.front.map((u) => u?.key ?? null);

describe('guts', () => {
  it('the one who dies of its own NP comes back once, and fires again later', () => {
    const svt = arash([guts('self')]);
    expect(keys(fireNp(at(svt), 'u').state)).toEqual([null, 'a']);
    const s = fireNp(useSkill(at(svt), 'u', 1), 'u').state;
    expect(keys(s)).toEqual(['u', 'a']);
    expect(s.front[0]!.buffs.some((b) => b.kind === 'mark')).toBe(false);
    const again = nextWave(endTurn(s), quest, constants);
    expect(keys(fireNp({ ...again, front: [{ ...again.front[0]!, gauge: 10000 }, again.front[1]!] as never }, 'u').state)).toEqual([null, 'a']);
  });
  it('works as many times as it says; two of them count as one', () => {
    const left = (...e: Effect[]) => useSkill(at(arash(e)), 'u', 1), value = (s: ReturnType<typeof left>) => fireNp(s, 'u').state.front[0]!.buffs.filter((b) => b.kind === 'mark').map((b) => b.value);
    expect(value(left(guts('self', 3)))).toEqual([2]);
    expect(value(left(guts('self'), guts('self')))).toEqual([]);
  });
  it('an ally with guts stays beside the one who sacrifices it', () => {
    const svt = { ...arash(), np: np(eff('allyDeath', 'ptOther', 1)) } as CompactServant;
    expect(keys(fireNp(at(svt), 'u').state)).toEqual(['u', null]);
    expect(keys(fireNp(useSkill(at(svt), 'a', 1), 'u').state)).toEqual(['u', 'a']);
  });
  it('at the turn end only if the guts is still there; not for a death that ignores it', () => {
    const late = (turns: number, more: object = {}) => keys(endTurn(fireNp(useSkill(at({ ...arash([guts('self', 1, turns), eff('selfDeath', 'self', 1, -1, { deferred: { at: 'delay', turns: 1 }, ...more })]), np: altria.np } as CompactServant), 'u', 1), 'u').state));
    expect([late(5), late(1), late(5, { noGuts: true })]).toEqual([['u', 'a'], [null, 'a'], [null, 'a']]);
  });
  it('reads the times of a guts, and the deaths it does not stop', () => {
    const fn = (funcType: string, sval: object, more: object = {}) => ({ funcType, funcTargetType: 'self', funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], script: {}, ...more, svals: Array(10).fill({ Rate: 1000, ...sval }) });
    const script = { checkIndvType: 2, INDIVIDUALITIE: { id: 3086, name: 'gutsBlock', negative: true } };
    const read = (...functions: object[]) => (compactServant({ ...(castoriaRaw as any), appendPassive: [], classPassive: [], noblePhantasms: [], skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} }] } as any) as CompactServant).skills[0]!.effects;
    const e = read(fn('addState', { Turn: 3, Count: 3, Value: 1 }, { buffs: [{ type: 'guts', buffGroup: 0, ckSelfIndv: [], ckOpIndv: t(-3139), vals: t(3004, 3024), script }] }),
      fn('forceInstantDeath', { Rate: 5000 }, { script: { funcIndividuality: t(3139) } }), fn('forceInstantDeath', { Rate: 5000 }));
    expect(e.map((x) => [x.kind, x.lv[0]!.value, x.noGuts])).toEqual([['mark', 3, undefined], ['selfDeath', 1, true], ['selfDeath', 1, undefined]]);
  });
  it('the solver clears three waves with one servant and its guts, two turns without', () => {
    const svt = arash([guts('self', 3, 5)], [full], [full]), mc = { ...mcCombat, skills: [] };
    for (const prune of [true, false]) {
      expect(solve([member(svt, 'u', { append2Lv: 0 })], mc, 10, quest, constants, { maxMs: 5000, prune }).solutions.length, `${prune}`).toBeGreaterThan(0);
      expect(solve([member({ ...svt, skills: svt.skills.slice(1) } as CompactServant, 'u', { append2Lv: 0 })], mc, 10, quest, constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
});
