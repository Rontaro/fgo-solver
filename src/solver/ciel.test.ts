import { describe, expect, it } from 'vitest';
import cielRaw from '../../test/fixtures/ciel.json';
import { compactServant } from '../data/compact';
import type { WaveHold } from '../engine/enemy-turn';
import { initBattle, useSkill as castSkill, type Enemy, type Quest } from '../engine/state';
import { castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { simulateHold, solveHold } from './hold';
import { solve, type Step } from './solve';

// Her S2 runs skill 970547 after each Buster attack (Atlas: NP +10%) and 970545 after each Arts one (enemy side only).
const fn = (funcType: string, funcTargetType: string, svals: object) => ({ funcType, funcTargetType, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: [svals] });
const triggers = new Map<number, unknown>([
  [970545, { id: 970545, functions: [fn('delayNpturn', 'enemy', { Rate: 300, Value: 1 })] }],
  [970547, { id: 970547, functions: [fn('gainNp', 'self', { Rate: 1000, Value: 1000 })] }],
]);
const ciel = compactServant(cielRaw, triggers as Parameters<typeof compactServant>[1]);
const foe = (hp: number): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 });
const calm = (q: Quest): WaveHold[] => q.waves.map((w) => ({ after: w.map(() => ({ defUp: 0, dmgCut: 0, heal: 0, healPer: 0 })), risks: [] }));
const start = member(ciel, 'C', { ce: kaleidoscope, ceLv: 100, ceMlb: true });
const team = [start, member(castoria, 'a'), member(castoria, 'b')];

describe('C.I.E.L', () => {
  it('uses all her skills', () => {
    expect(ciel.unsupported).toEqual([]);
    expect(ciel.skills.map((k) => k.unsupported)).toEqual([undefined, undefined, undefined]);
  });
  it('S3 charges 50% of her gauge in a 3T', () => {
    const s = initBattle([member(ciel, 'C'), ...team.slice(1)], mcCombat, 10, { waves: [[foe(1)]] }, constants);
    expect(castSkill(s, 'C', 3).front[0]!.gauge - s.front[0]!.gauge).toBe(5000);
    // 50% on the gauge at the start, S3 does the rest
    const half = { ...start, ce: { ...kaleidoscope, effectsMlb: [{ kind: 'gainNp' as const, target: 'self' as const, lv: [{ value: 5000, turns: -1, count: -1 }] }] } };
    const r = solve([half], mcCombat, 10, { waves: [[foe(1000)]] }, constants, { maxMs: 3000, maxSolutions: 1 });
    expect(r.solutions[0]?.turns[0]).toContainEqual(expect.objectContaining({ kind: 'skill', unit: 'C', num: 3 }));
  });
  it('S3 keeps the cards of the others out, S2 counts its critical damage above half HP, not the one at full HP', () => {
    expect(ciel.skills.map((k) => k.noCards)).toEqual([undefined, undefined, 'ptOther']);
    expect(ciel.skills[1]!.crit).toHaveLength(1);
    expect(ciel.skills[1]!.crit![0]!.lv[9]).toEqual({ value: 500, turns: 3, count: -1 });
    expect(ciel.crit?.[0]).toMatchObject({ target: 'self', lv: expect.arrayContaining([{ value: 120, turns: -1, count: -1 }]) });
  });
  it('on a turn of cards S3 finishes what a mixed hand does not, and the 4-turn search finds it', () => {
    const np: Step = { kind: 'np', unit: 'C' }, s3: Step = { kind: 'skill', unit: 'C', num: 3 };
    const q = (hp: number): Quest => ({ waves: [[foe(hp)]] });
    const plays = (hp: number, second: Step[]) => simulateHold(team, mcCombat, 10, q(hp), constants, [[np], second], 0, calm(q(hp)));
    let lo = 0, hi = 2_000_000; // the most HP her own cards finish whatever the hand
    while (hi - lo > 10) { const m = (lo + hi) >> 1, r = plays(m, [s3]); if (r.ok ? r.hold.odds >= 1 : r.reason.includes('already')) lo = m; else hi = m; }
    const without = plays(lo, []);
    expect(without.ok ? without.hold.odds : 0).toBeLessThan(1);
    const r = solveHold(team, mcCombat, 10, q(lo), constants, calm(q(lo)), { maxMs: 4000 });
    for (const x of r.solutions) expect(simulateHold(team, mcCombat, 10, q(lo), constants, x.turns, 0, calm(q(lo)))).toMatchObject({ ok: true, hold: x.hold });
    expect(r.solutions.some((x) => x.turns[1]!.some((st) => st.unit === 'C' && st.num === 3))).toBe(true);
  }, 20_000);
});
