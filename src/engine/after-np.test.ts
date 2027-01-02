/*
 * What an attack trigger does for others than its holder. Values: Atlas Academy
 * JP (nice_servant, skill level 10), the effects as the in-game texts tell them.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { Card, CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { initBattle, useSkill, type BattleState, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const fn = (funcType: string, funcTargetType: string, sval: object, more: object = {}) => ({ funcType, funcTargetType, funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], script: {}, svals: Array(10).fill({ Rate: 1000, ...sval }), ...more });
const buff = (type: string, target: string, sval: object, b: object = {}) => fn('addStateShort', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {}, ...b }] });
const withSkill = (functions: object[], triggers: Record<number, object[]>, card: Card = 'buster') => ({
  ...compactServant({ ...(castoriaRaw as any), id: 9910, collectionNo: 9910, appendPassive: [], classPassive: [], noblePhantasms: [], skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} }] } as any,
    new Map(Object.entries(triggers).map(([id, fs]) => [+id, { id: +id, functions: fs }]))),
  np: { ...altria.np!, aoe: true, card, extra: [] },
}) as CompactServant;
const foe = (traits: number[] = [], hp = 1e9) => ({ hp, className: 'assassin', attribute: 'human', traits, tdRate: 1000 });
const quest = (...waves: ReturnType<typeof foe>[][]): Quest => ({ waves });
const ally = { ...altria, passives: [], skills: [], np: { ...altria.np!, extra: [] } } as CompactServant;
const start = (svt: CompactServant, q: Quest): BattleState => {
  const s = useSkill(initBattle([member(svt, 'u', { append2Lv: 0 }), member(ally, 'a', { append2Lv: 0 }), member(ally, 'b', { append2Lv: 0 })], mcCombat, 10, q, constants), 'u', 1);
  return { ...s, front: s.front.map((u) => u && { ...u, gauge: 10000 }) };
};
const held = (s: BattleState, kind: string) => s.front.map((u) => u!.buffs.filter((b) => b.kind === kind).map((b) => [b.value, b.turns, b.count]));

describe('what follows an NP', () => {
  const daedalus = [buff('attackAfterFunctionMainOnly', 'self', { Turn: 5, Count: 5, Value: 970953, Value2: 1 }, { ckSelfIndv: t(4003) }), buff('attackAfterFunctionMainOnly', 'self', { Turn: 5, Count: 5, Value: 970954, Value2: 10 }, { ckSelfIndv: t(4001) })];
  const his = { 970953: [buff('upChagetd', 'ptAll', { Turn: 5, Count: 1, Value: 1 })], 970954: [buff('upAtk', 'ptAll', { Turn: 3, Value: 100 })] };
  it('Daedalus S2: overcharge for the party after a Quick one, 10% ATK after an Arts one, once an NP', () => {
    const q = quest([foe(), foe()]);
    const arts = fireNp(start(withSkill(daedalus, his, 'arts'), q), 'u').state;
    expect(held(arts, 'atkUp')).toEqual([[[100, 3, -1]], [[100, 3, -1]], [[100, 3, -1]]]);
    expect(held(arts, 'ocUp')).toEqual([[], [], []]);
    const quick = fireNp(start(withSkill(daedalus, his, 'quick'), q), 'u').state;
    expect(held(quick, 'ocUp')).toEqual([[[1, 5, 1]], [[1, 5, 1]], [[1, 5, 1]]]);
    expect(held(quick, 'atkUp')).toEqual([[], [], []]);
  });
  it('Elisabeth Báthory S2: overcharge for the party for each enemy her Buster hits', () => {
    const svt = withSkill([buff('attackAfterFunction', 'self', { Turn: 3, Count: 3, Value: 970798, Value2: 1 }, { ckSelfIndv: t(4002) })], { 970798: [buff('upChagetd', 'ptAll', { Turn: 3, Count: 1, Value: 1 })] });
    expect(held(fireNp(start(svt, quest([foe(), foe()])), 'u').state, 'ocUp')[1]).toEqual([[1, 3, 1], [1, 3, 1]]);
  });
  it('Kyokutei Bakin S3: 5% ATK for the party after an Arts one, not twice', () => {
    const svt = withSkill([buff('attackAfterFunction', 'self', { Value: 968051, Value2: 1 }, { ckSelfIndv: t(4001) })], { 968051: [buff('upAtk', 'ptAll', { Turn: 3, Value: 50, CheckDuplicate: 1 })] }, 'arts');
    const s = fireNp(start(svt, quest([foe(), foe()])), 'u').state;
    expect(held(s, 'atkUp')).toEqual([[[50, 3, -1]], [[50, 3, -1]], [[50, 3, -1]]]);
    expect(held(fireNp({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10000 }) }, 'u').state, 'atkUp')[1]).toEqual([[50, 3, -1]]);
  });
  const ashwatthama = withSkill([buff('attackAfterFunction', 'self', { Turn: 5, Count: 3, Value: 962670, Value2: 10 }, { ckSelfIndv: t(4002) })], { 962670: [buff('downDefence', 'enemy', { Turn: 3, Value: 200 })] });
  it('Ashwatthama S2: 20% less DEF on each enemy his Buster NP struck, for the ones after', () => {
    const s = fireNp(start(ashwatthama, quest([foe(), foe()])), 'u').state;
    expect(s.enemies.map((e) => e.debuffs)).toEqual([[expect.objectContaining({ kind: 'defDown', value: 200 })], [expect.objectContaining({ kind: 'defDown', value: 200 })]]);
  });
  it('the solver counts on it, its bounds too', () => {
    // What two NPs take with the DEF down between them, and just short of it without.
    const q = quest([foe()]), charged = (c: CompactServant) => ({ ...c, passives: [{ kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }] }) as CompactServant;
    const mc = { ...mcCombat, skills: [] }, after = fireNp(start(ashwatthama, q), 'u').state;
    const hp = 1e9 - fireNp(after, 'a').state.enemies[0]!.hp;
    const team = [member(charged(ashwatthama), 'u', { append2Lv: 0 }), member(charged(ally), 'a', { append2Lv: 0 })];
    for (const prune of [true, false]) {
      expect(solve(team, mc, 10, quest([foe([], hp)]), constants, { maxMs: 5000, prune }).solutions.length, `${prune}`).toBeGreaterThan(0);
      expect(solve(team, mc, 10, quest([foe([], Math.ceil(hp * 1.02))]), constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
  it('Kiyohime S2: 10% NP for each enemy struck that burns, none for the others', () => {
    const svt = withSkill([buff('attackAfterFunction', 'self', { Turn: 3, Count: 5, Value: 970523, Value2: 1 }, { ckOpIndv: t(3015) })], { 970523: [fn('gainNp', 'self', { Value: 1000 })] });
    const gauge = (burning: number) => { const s = start(svt, quest([foe(), foe()])); return fireNp({ ...s, enemies: s.enemies.map((e, i) => (i < burning ? { ...e, status: [3015] } : e)) }, 'u').state.front[0]!.gauge; };
    expect(gauge(0)).toBe(0);
    expect(gauge(1)).toBe(1000);
    expect(gauge(2)).toBe(2000);
  });
});
