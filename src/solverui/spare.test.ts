import { expect, it } from 'vitest';
import type { TeamMember } from '../engine/state';
import type { Step } from '../solver/solve';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { simulate, type Solution } from '../solver/solve';
import { lineKey, partyCost, spareMembers } from './spare';

it('the same line is one, whoever sits on the bench without coming in', () => {
  const t = (b: number): Step[][] => [[{ kind: 'mc', num: 3, swap: [2, b] } as Step], [{ kind: 'np', unit: 'a' } as Step]];
  const one = lineKey(['a', 'b', 'c'], ['oberon', 'lady'], ['lady'], t(0));
  expect(lineKey(['a', 'b', 'c'], ['merlin', 'oberon'], ['merlin'], t(1))).toBe(one);
  expect(lineKey(['a', 'b', 'c'], ['lady', 'oberon'], ['oberon'], t(0))).not.toBe(one);
});
it('the cost leaves out the friend and the free places, and is not guessed', () => {
  const m = (key: string, cost?: number, ce?: number) => ({ key, svt: { cost }, ce: ce === undefined ? null : { cost: ce } }) as unknown as TeamMember;
  expect(partyCost([m('r1', 16, 12), m('p2', 16, 12), m('r3', 16)], (k) => k !== 'r1')).toBe(28);
  expect(partyCost([m('r1', 16, 12), m('r2')], () => false)).toBeNull();
});
it('with one Order Change, whoever never comes in is not needed; the friend is never given up', () => {
  const enemy = { hp: 1, className: 'assassin', attribute: 'human', traits: [], tdRate: 900 };
  const quest = { waves: [[enemy]] }, cas = (k: string) => member(castoria, k, { npLv: 1 });
  const team = [member(altria, 'alt', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }), cas('s1'), cas('r2'), cas('in'), cas('idle')];
  // Kaleidoscope gives the gauge: r2 leaves, whoever comes in charges Altria.
  const turns: Step[][] = [[{ kind: 'mc', num: 3, swap: [2, 0] }, { kind: 'skill', unit: 'in', num: 1 }, { kind: 'np', unit: 'alt', targetIndex: 0 }]];
  const sim = simulate(team, mcCombat, 10, quest, constants, turns);
  expect(sim.ok).toBe(true);
  const solution = { turns, margins: [1], actions: 2, usesSwap: true } as Solution;
  expect(spareMembers(team, (k) => k === 's1', { mc: mcCombat, mcLv: 10, quest, constants }, solution)).toEqual(['r2', 'idle']);
});
