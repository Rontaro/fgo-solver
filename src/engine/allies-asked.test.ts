import { expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { initBattle, useSkill, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const SAKURA = 2925, LOW = 403;
const foe = (over: object = {}) => ({ hp: 1000, className: 'assassin', attribute: 'human', traits: [] as number[], tdRate: 900, ...over });
const wave = (...es: ReturnType<typeof foe>[]): Quest => ({ waves: [es] });
const f = (funcType: string, funcTargetType: string, svals: object, over: object = {}) =>
  ({ funcType, funcTargetType, funcTargetTeam: 'player', functvals: [], buffs: [], svals: Array(10).fill({ Rate: 1000, ...svals }), ...over });
const skill = (num: number, functions: object[]) => ({ id: num, num, priority: 1, coolDown: Array(10).fill(8), functions, script: {} });
const raw = (id: number, skills: object[]) => compactServant({ ...(castoriaRaw as any), id, collectionNo: id, skills, classPassive: [], appendPassive: [] });
const atk = (type = 'upAtk') => ({ type, ckSelfIndv: [], ckOpIndv: [], script: {}, vals: [] });
const plain = { ...altria, passives: [] } as CompactServant;
const withTrait = (t: number) => ({ ...plain, traits: [...plain.traits.filter((x) => x < 400 || x > 405), t] }) as CompactServant;
const m = (s: CompactServant, key: string) => member(s, key, { append2Lv: 0 });

const kazura = raw(9911, [skill(2, [f('gainNp', 'self', { Value: 5000 }),
  f('gainNpTargetSum', 'self', { Value: 5000, Value2: 4, GainNpTargetPassiveIndividuality: 1 }, { traitVals: [{ id: SAKURA, name: 'sakuraSeries' }] }),
  f('shortenSkill', 'self', { Value: 1, DisplayLastFuncInvalidType: 1, TriggeredFuncPosition: -2 })])]);
const guard = raw(9912, [skill(1, [f('addState', 'ptAll', { Turn: 1, Count: -1, Value: 0, ShowState: -1 }, { functvals: [{ id: LOW }], buffs: [atk('addIndividuality')] }),
  f('addStateShort', 'self', { Turn: 3, Count: -1, Value: 200, DisplayLastFuncInvalidType: 1, TriggeredFuncPosition: 1 }, { buffs: [atk()] })])]);
const Self = (q: Quest, me: CompactServant, num: 1 | 2 | 3, ...others: CompactServant[]) =>
  useSkill(initBattle([m(me, 'me'), ...others.map((o, i) => m(o, 'o' + i))], mcCombat, 10, q, constants), 'me', num).front[0]!;

it('a charge for each ally with a trait, a shorter wait when there is none (Kazuradrop S2)', () => {
  expect(kazura.skills[0]!.unsupported).toBeUndefined();
  const alone = Self(wave(foe()), kazura, 2, plain, plain);
  const two = Self(wave(foe()), kazura, 2, withTrait(SAKURA), withTrait(SAKURA));
  expect(alone.gauge).toBe(5000);
  expect(two.gauge).toBeGreaterThanOrEqual(10000);
  expect(Self(wave(foe()), kazura, 2, withTrait(SAKURA), plain).gauge).toBe(10000);
  // An enemy with the trait gives nothing for sure, but the wait is not shorter either.
  const foes = Self(wave(foe({ traits: [SAKURA] })), kazura, 2, plain);
  expect(foes.gauge).toBe(5000);
  expect(two.cd[1] - alone.cd[1]).toBe(foes.cd[1] - alone.cd[1]);
});
it('more ATK only with an ally of 3 stars or fewer on the field (UDK-Barghest S1)', () => {
  const up = (...o: CompactServant[]) => Self(wave(foe()), guard, 1, ...o).buffs.filter((b) => b.kind === 'atkUp').length;
  expect([up(plain), up(withTrait(LOW)), up(plain, plain, withTrait(LOW))]).toEqual([0, 1, 0]);
});
it('a charge for each enemy (Mysterious Heroine XX (Alter) S3)', () => {
  const xx = raw(9913, [skill(3, [f('gainNpIndividualSum', 'self', { Value: 1000, Value2: 2, GainNpTargetPassiveIndividuality: 1 }, { traitVals: [{ id: 2924, name: 'canBeInBattle' }] })])]);
  expect(Self(wave(foe(), foe(), foe()), xx, 3).gauge).toBe(3000);
});
it('used before the order change that takes the ally away', () => {
  // The charge needs the ally that leaves for the one with the damage.
  const fighter = { ...kazura, np: plain.np } as CompactServant;
  const giver = { ...withTrait(SAKURA), np: null, skills: [] } as CompactServant;
  const aide = { ...plain, np: null, skills: [{ num: 1, cooldown: Array(10).fill(9), effects: [{ kind: 'atkUp', target: 'ptAll', lv: Array(10).fill({ value: 5000, turns: 3, count: -1 }) }] }] } as unknown as CompactServant;
  const still = { ...plain, id: 9920, np: null, skills: [] } as CompactServant;
  const team = [m(fighter, 'me'), m(giver, 'g'), m(still, 's'), m(aide, 'x')];
  let hp = 1000;
  for (; solve(team.map((y) => y), mcCombat, 10, wave(foe({ hp })), constants, { maxMs: 5000 }).solutions.length && hp < 1e7; hp = Math.round(hp * 1.5));
  const best = solve(team, mcCombat, 10, wave(foe({ hp: Math.round(hp / 1.5) })), constants, { maxMs: 5000 }).solutions[0]!.turns[0]!;
  const swap = best.findIndex((x) => x.swap);
  expect(swap).toBeGreaterThan(-1);
  expect(best.findIndex((x) => x.unit === 'me' && x.num === 2)).toBeLessThan(swap);
});
