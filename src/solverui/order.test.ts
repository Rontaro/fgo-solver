import { expect, it } from 'vitest';
import type { Solution } from '../solver/solve';
import { spreadTeams } from './order';

const s = (actions: number, team?: string[], chance?: number) => ({ solution: { turns: [], margins: [1], actions, usesSwap: false, ...(chance && { chance }) } as Solution, team });

it('every team shows its best line before any second one, certain lines first', () => {
  const a1 = s(5, ['a']), a2 = s(6, ['a']), b1 = s(9, ['b']), c1 = s(1, ['c'], 0.8);
  expect(spreadTeams([a2, c1, b1, a1])).toEqual([a1, b1, c1, a2]);
});
it('a team that does with any friend comes before one that wants a certain CE', () => {
  const needs = { ...s(3, ['a']), need: [] }, any = { ...s(8, ['b']), need: true as const };
  expect(spreadTeams([needs, any])).toEqual([any, needs]);
});
it('one team only: just the best first', () => {
  const x = s(7), y = s(4), z = s(5);
  expect(spreadTeams([x, y, z])).toEqual([y, z, x]);
});
