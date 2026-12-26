import { expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant, Effect } from '../data/types';
import { solve } from '../solver/solve';
import { endTurn, initBattle, nextWave, useMc, useSkill, type BattleState, type Quest } from './state';
import { altria, castoria, constants, mcCombat, member } from './test-helpers';

const dead = { hp: 0, className: 'assassin', attribute: 'human', traits: [], tdRate: 900 };
const waves: Quest = { waves: [[dead], [dead], [dead]] };
const aura: Effect = { kind: 'gainNp', target: 'ptAll', lv: Array(10).fill({ value: 1500, turns: -1, count: -1 }), deferred: { at: 'turnEnd', turns: 3, aura: true } };
const holder = { ...castoria, id: 9901, collectionNo: 9901, passives: [], np: null, skills: [{ num: 3, cooldown: Array(10).fill(8), effects: [aura] }] } as CompactServant;
const plain = { ...altria, passives: [] } as CompactServant;
const gauges = (s: BattleState) => [...s.front, ...s.back].map((u) => u!.gauge);

it('charge at the turn end for everybody on the field, from the one who holds it (Barghest S3, Aoko S2)', () => {
  const team = [member(plain, 'a', { append2Lv: 0 }), member(holder, 'h', { append2Lv: 0 }), member(plain, 'b', { append2Lv: 0 }), member(plain, 'c', { append2Lv: 0 })];
  let s = useSkill(initBattle(team, mcCombat, 10, waves, constants), 'h', 3);
  expect(gauges(s)).toEqual([0, 0, 0, 0]);
  s = endTurn(s);
  expect(gauges(s)).toEqual([1500, 1500, 1500, 0]);
  // Off the field it gives nothing, and does not run out.
  s = useMc(nextWave(s, waves, constants), 2, mcCombat, 10, undefined, [1, 0]);
  expect(gauges(endTurn(s))).toEqual([1500, 0, 1500, 1500]);
});
it('the solver counts on it for the turns to come', () => {
  const foe = { ...dead, hp: 1000 };
  const big = { ...holder, skills: [{ ...holder.skills[0]!, effects: [{ ...aura, lv: Array(10).fill({ value: 10000, turns: -1, count: -1 }) }] }] } as CompactServant;
  const start = { ...plain, skills: [{ num: 1, cooldown: Array(10).fill(9), effects: [{ kind: 'gainNp', target: 'self', lv: Array(10).fill({ value: 10000, turns: -1, count: -1 }) }] }] } as CompactServant;
  const r = solve([member(start, 'a', { npLv: 5 }), member(big, 'h')], mcCombat, 10, { waves: [[foe], [foe], [foe]] }, constants, { maxMs: 10_000 });
  expect(r.solutions[0]?.turns[0]!.some((x) => x.unit === 'h' && x.num === 3)).toBe(true);
});
it('a class passive for the others works while its owner is on the field (Tenochtitlan)', () => {
  const lv = Array(1).fill({ Rate: 1000, Turn: -1, Count: -1, Value: 80, OnField: 1 });
  const fn = { funcType: 'addStateShort', funcTargetType: 'ptOtherFull', funcTargetTeam: 'playerAndEnemy', functvals: [], buffs: [{ type: 'upCommandall', ckSelfIndv: [{ id: 4001 }], ckOpIndv: [], script: {} }], svals: lv };
  const city = compactServant({ ...(castoriaRaw as any), id: 9902, collectionNo: 9902, skills: [], appendPassive: [], classPassive: [{ functions: [fn] }] });
  const team = [member(city, 't'), member(plain, 'a'), member(plain, 'b'), member(plain, 'c')];
  const arts = (s: BattleState) => [...s.front, ...s.back].map((u) => u!.buffs.filter((b) => b.kind === 'cardUp').reduce((n, b) => n + b.value, 0));
  const s = initBattle(team, mcCombat, 10, waves, constants);
  expect(arts(s)).toEqual([0, 80, 80, 80]);
  expect(arts(useMc(s, 2, mcCombat, 10, undefined, [0, 0]))).toEqual([0, 0, 0, 0]);
});
