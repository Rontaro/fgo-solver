import { describe, expect, it } from 'vitest';
import type { Drops } from './drops';
import { farmPlan, hardness, type Need } from './farm';

const node = (ap: number, gives: Record<number, number>): Drops => ({ ap, runs: 9, list: Object.entries(gives).map(([id, times]) => ({ id: Number(id), svt: false, num: 3, times })) });
const total = (nodes: Map<number, Drops>, runs: { node: number; times: number }[], n: Need) =>
  runs.reduce((a, r) => a + r.times * nodes.get(r.node)!.list.filter((x) => x.id === n.id).reduce((b, x) => b + (x.num + n.bonus) * x.times, 0), 0);

describe('farmPlan', () => {
  // NA event 80506, "Christmas Eve in Pohjola": the averages of Atlas Academy for three nodes
  const nodes = new Map([[60, node(40, { 1: 2.12, 3: 9.99 })], [75, node(40, { 1: 12.58, 2: 4.76 })], [80, node(40, { 2: 12.51, 3: 4.84 })]]);
  const needs: Need[] = [{ id: 1, need: 5310, bonus: 0 }, { id: 2, need: 5510, bonus: 0 }, { id: 3, need: 6660, bonus: 0 }];

  it('counts every currency a run gives, so it costs less than one currency at a time', () => {
    const p = farmPlan(needs, nodes);
    for (const n of needs) expect(total(nodes, p.runs, n)).toBeGreaterThanOrEqual(n.need);
    const alone = needs.reduce((a, n) => a + farmPlan([n], nodes).ap, 0);
    expect(p.ap).toBeLessThan(alone * 0.8);
    expect(p.missing).toEqual([]);
  });
  it('is never far from the best whole-number answer', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let k = 0; k < 60; k++) {
      const some = new Map([1, 2, 3].map((i) => [i, node(10 + 10 * rnd(3), { 1: rnd(5), 2: rnd(5) + (i === 1 ? 1 : 0), 3: i === 2 ? 1 : 0 })] as const));
      some.get(3)!.list.push({ id: 1, svt: false, num: 3, times: 2 });
      const want: Need[] = [{ id: 1, need: 1 + rnd(120), bonus: rnd(3) }, { id: 2, need: 1 + rnd(120), bonus: 0 }];
      let best = Infinity;
      for (let a = 0; a <= 45; a++) for (let b = 0; b <= 45; b++) for (let c = 0; c <= 25; c++) {
        const ap = a * some.get(1)!.ap + b * some.get(2)!.ap + c * some.get(3)!.ap;
        if (ap < best && want.every((n) => total(some, [{ node: 1, times: a }, { node: 2, times: b }, { node: 3, times: c }], n) >= n.need - 1e-6)) best = ap;
      }
      const p = farmPlan(want, some);
      for (const n of want) expect(total(some, p.runs, n)).toBeGreaterThanOrEqual(n.need - 1e-6);
      expect(p.ap).toBeGreaterThanOrEqual(best);
      expect(p.ap - best).toBeLessThanOrEqual(30);
    }
  });
  it('CE bonus, nothing left to farm, a currency no node gives, nodes that do not cost AP', () => {
    expect(farmPlan([{ id: 1, need: 100, bonus: 3 }], new Map([[1, node(40, { 1: 5 })]]))).toEqual({ runs: [{ node: 1, times: 4, ap: 160 }], ap: 160, missing: [] });
    expect(farmPlan([{ id: 1, need: 0, bonus: 0 }], nodes)).toEqual({ runs: [], ap: 0, missing: [] });
    expect(farmPlan([{ id: 9, need: 5, bonus: 0 }], nodes)).toEqual({ runs: [], ap: 0, missing: [9] });
    expect(farmPlan([{ id: 1, need: 5, bonus: 0 }], new Map([[1, node(0, { 1: 5 })]])).missing).toEqual([1]);
  });
});

it('hardness puts the levels in order', () => {
  expect(['90', '90++', '100', '90+', '', '15'].sort((a, b) => hardness(a) - hardness(b))).toEqual(['', '15', '90', '90+', '90++', '100']);
});
