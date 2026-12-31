import { describe, expect, it } from 'vitest';
import type { Square } from '../data/boards';
import { costs, planBoard, QP, SAND, without, withPath } from './boardPlan';

const sq = (id: number, prev: number | undefined, sand: number, kind: Square['kind'], value = 0, lock?: Square['lock']): Square =>
  ({ id, x: 0, y: 0, ...(prev !== undefined && { prev }), kind, ...(value && { value }), items: sand ? [[SAND, sand], [QP, sand * 1000]] : [], ...(lock && { lock }) });
const w = { buster: 1, arts: 0, quick: 0, np: 2 };
/** Every reachable set of squares, to check the plan against. */
function best(squares: Square[], cost: number) {
  let top = 0;
  for (let m = 0; m < 1 << squares.length; m++) {
    const set = new Set(squares.filter((_, i) => m & (1 << i)).map((s) => s.id));
    if (withPath(squares, set).size !== set.size || (costs(squares, set).get(SAND) ?? 0) > cost) continue;
    top = Math.max(top, squares.reduce((a, s) => a + (set.has(s.id) ? (s.kind === 'buster' || s.kind === 'np' ? w[s.kind] * (s.value ?? 0) : 0) : 0), 0));
  }
  return top;
}

describe('the plan of a board', () => {
  const tree = [sq(1, undefined, 30, 'crit'), sq(2, 1, 30, 'buster', 20), sq(3, 2, 0, 'lock', 0, [[51, 1]]), sq(4, 3, 80, 'np', 50), sq(5, 1, 40, 'arts', 40), sq(6, undefined, 30, 'buster', 20), sq(7, 6, 100, 'star')];
  it('takes a square with the ones that lead to it, and leaves out what is not needed', () => {
    const plan = planBoard(tree, new Set(), w, 'sand');
    expect(plan.map((s) => s.ids)).toEqual([[1, 2, 3, 4], [6]]);
    expect(plan[0]).toMatchObject({ gives: { buster: 20, np: 50 }, cost: 140 });
    expect(plan[0]!.items.get(51)).toBe(1);
    expect(planBoard(tree, new Set([1, 2]), w, 'sand').map((s) => s.ids)).toEqual([[3, 4], [6]]);
  });
  it('nothing of the same cost gives more, after any step', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let round = 0; round < 25; round++) {
      const squares = Array.from({ length: 10 }, (_, i) => sq(i + 1, i < 2 ? undefined : 1 + rnd(i), 10 * (1 + rnd(9)), (['buster', 'np', 'arts', 'crit'] as const)[rnd(4)]!, 10 * (1 + rnd(5))));
      let cost = 0, worth = 0;
      const got = new Set<number>();
      for (const s of planBoard(squares, new Set(), w, 'sand')) {
        cost += s.cost; worth += s.worth;
        for (const id of s.ids) got.add(id);
        expect(withPath(squares, got).size).toBe(got.size);
        expect(worth).toBe(best(squares, cost));
      }
    }
  });
  it('taking a square takes its path; leaving it leaves the ones after it', () => {
    expect([...withPath(tree, [4])].sort()).toEqual([1, 2, 3, 4]);
    expect([...without(tree, new Set([1, 2, 3, 4, 5, 6]), 2)].sort()).toEqual([1, 5, 6]);
  });
});
