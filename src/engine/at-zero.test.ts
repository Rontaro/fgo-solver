/*
 * Aozaki Touko S3 2748650 (Atlas JP): lossNp 2000 for who is at <= 19% and for who is at 20% or more; NP damage +20% (3 turns) when one of
 * the two is the second; at 0% "can use her NP at 0%" and "cannot gain NP" for a turn, off when she fires; else the others +30% and hers to 0%.
 */
import { describe, expect, it } from 'vitest';
import type { CompactMC } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, nextWave, useSkill, type BattleState, type Enemy, type Quest } from './state';
import { constants, mcCombat, member } from './test-helpers';
import { buff, func, made, t } from './test-skills';

const noMc: CompactMC = { ...mcCombat, skills: [] };
const foe = (hp = 1e9): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 });
const state = (type: string, sval: object, id: number) => func('addState', 'self', { Turn: 1, Count: -1, ...sval }, { buffs: [{ type, vals: t(3004, id), ckSelfIndv: [], ckOpIndv: [], script: {} }] });
const loss = (TriggeredTargetNpRange: string) => func('lossNp', 'self', { Rate: 5000, Value: 2000, TriggeredTargetNpRange });
const s3 = [loss('<=19'), loss('20<='), buff('upNpdamage', 'self', { Value: 200, TriggeredFuncPosition: 2 }), buff('upNpdamage', 'self', { Value: 200, TriggeredFuncPosition: 3 }),
  state('bufftype252', { TriggeredTargetNpRange: '<=0' }, 10061), state('limitMaxNp', { Value: 0, TriggeredTargetNpRange: '<=0' }, 10067),
  func('gainNp', 'ptOther', { Value: 3000, TriggeredFuncPosition: 9 }), func('setNp', 'self', { Value: 0, TriggeredFuncPosition: 9 })];
const give = (Value: number) => [func('gainNp', 'ptOne', { Value })];
const touko = made([s3, [func('gainNp', 'self', { Value: 5000 })]]), other = made([give(3000)]);
const quest: Quest = { waves: [[foe()], [foe()]] };
const start = (gauge: number): BattleState => { const s = initBattle([touko, other].map((x, i) => member(x, `u${i}`, { append2Lv: 0 })), noMc, 10, quest, constants); return { ...s, front: s.front.map((u, i) => (u && i === 0 ? { ...u, gauge } : u)) }; };
const look = (s: BattleState) => s.front.slice(0, 2).map((u) => [u!.gauge, !!u!.atZero, u!.buffs.filter((b) => b.kind === 'npDmgUp').length]);

describe('an NP at 0% (Aozaki Touko S3)', () => {
  it('ready from 20% or less, with NP damage up only when 20% was there; above, charge for the others', () => {
    const at = (g: number) => look(useSkill(start(g), 'u0', 1));
    expect(at(0)).toEqual([[10_000, true, 0], [0, false, 0]]);
    expect(at(1900)).toEqual([[10_000, true, 0], [0, false, 0]]);
    expect(at(2000)).toEqual([[10_000, true, 1], [0, false, 0]]);
    expect(at(5000)).toEqual([[0, false, 1], [3000, false, 0]]);
  });
  it('gains nothing until she fires; then as from 100%; gone at the turn end', () => {
    const s = useSkill(start(0), 'u0', 1), more = useSkill(s, 'u1', 1, 'u0');
    expect(look(more)[0]).toEqual([10_000, true, 0]);
    const full = fireNp(start(10_000), 'u0').state.front[0]!, fired = fireNp(more, 'u0').state.front[0]!;
    expect([fired.gauge, fired.atZero]).toEqual([full.gauge, undefined]);
    const dead = (x: BattleState) => ({ ...x, enemies: x.enemies.map((e) => ({ ...e, hp: 0 })) });
    expect(look(nextWave(endTurn(dead(more)), quest, constants))[0]).toEqual([0, false, 0]);
  });
  it('the solver fires it without any charge, and keeps the other use when that is the one', () => {
    const run = (...team: (typeof touko)[]) => solve(team.map((x, i) => member(x, `u${i}`, { append2Lv: 0 })), noMc, 10, { waves: [[foe(5000)]] }, constants, { maxMs: 5000 })
      .solutions[0]?.turns[0]!.map((x) => (x.kind === 'skill' ? `${x.unit}.${x.num}` : x.kind));
    expect(run(touko, made([]))).toEqual(['u0.1', 'np']);
    // An NP of hers too weak: her 50% on herself, then 30% to the other, who has 70%.
    const own = made([[func('gainNp', 'self', { Value: 7000 })]]), steps = run({ ...touko, np: { ...touko.np!, mult: touko.np!.mult.map((r) => r.map(() => 1)) } }, own)!;
    expect(steps.filter((x) => x.startsWith('u0'))).toEqual(['u0.2', 'u0.1']);
    expect([...steps].sort()).toEqual(['np', 'u0.1', 'u0.2', 'u1.1']);
  });
});
