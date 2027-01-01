import { describe, expect, it } from 'vitest';
import type { Node } from '../events/where';
import { cheapest, farmPlan } from './farmPlan';

const node = (id: number, ap: number, drops: [number, number][], x: Partial<Node> = {}): Node =>
  ({ id, phase: 1, ap, runs: 100000, list: drops.map(([i, times]) => ({ id: i, svt: false, num: 1, times })), ...x });
const sum = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);

describe('cheapest', () => {
  it('prefers a node that gives two things over the best one of each', () => {
    const { runs } = cheapest([10, 10, 12], [[1, 0], [0, 1], [0.9, 0.9]], [90, 90]);
    expect(runs.map((x) => Math.round(x * 1e6) / 1e6)).toEqual([0, 0, 100]);
  });
  it('is right on many random cases: enough of everything, and no cheaper way', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 200; k++) {
      const n = 1 + Math.floor(rnd() * 12), m = n + Math.floor(rnd() * 40);
      const cost = Array.from({ length: m }, () => 3 + Math.floor(rnd() * 38));
      const gives = cost.map((_, j) => Array.from({ length: n }, (_, i) => (i === j || rnd() < 0.25 ? 0.05 + rnd() : 0)));
      const want = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 300));
      const { runs, worth } = cheapest(cost, gives, want);
      want.forEach((w, i) => expect(sum(runs, gives.map((g) => g[i]!))).toBeGreaterThan(w - 1e-4));
      // No node is worth more than it costs, and both sides cost the same: this proves that nothing is cheaper.
      gives.forEach((g, j) => expect(sum(g, worth)).toBeLessThan(cost[j]! + 1e-6));
      expect(sum(runs, cost)).toBeCloseTo(sum(want, worth), 3);
    }
  });
  it('takes the real size in little time', () => {
    const m = 400, n = 70, cost = Array.from({ length: m }, (_, j) => 5 + (j * 7) % 36);
    const gives = cost.map((_, j) => Array.from({ length: n }, (_, i) => (i === j % n || (i * 31 + j * 17) % 23 === 0 ? 0.1 + ((i * j) % 10) / 10 : 0)));
    const t = performance.now();
    cheapest(cost, gives, Array.from({ length: n }, (_, i) => 10 + i));
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('farmPlan', () => {
  const now = 1000, always = [node(1, 10, [[5, 1]]), node(2, 10, [[6, 0.5]], { days: 0b10 }), node(3, 40, [[5, 30]], { also: { name: 'Storm Pod', n: 1 } })];
  it('adds up runs and AP, and says what no node gives', () => {
    const p = farmPlan(new Map([[5, 20], [6, 5], [9, 3]]), always, [], [], now, 1);
    expect(p.trips.map((t) => [t.node.id, t.runs, t.ap])).toEqual([[1, 20, 200], [2, 10, 100]]);
    expect([p.ap, p.nowhere]).toEqual([300, [9]]);
  });
  it('ranks what is open today; events, pods and cuts count there only', () => {
    const cut = { end: now + 86400, quests: new Map([[1, 1]]), times: 0.5 };
    const p = farmPlan(new Map([[5, 20]]), always, [node(8, 10, [[5, 3]])], [cut], now, 1);
    expect(p.ap).toBe(200);
    expect(p.today.map((t) => [t.node.id, Math.round(t.value * 10) / 10])).toEqual([[3, 7.5], [8, 3], [1, 2]]);
    expect(farmPlan(new Map([[6, 5]]), always, [], [], now, 1).today).toEqual([]);   // open on Sunday only
    expect(farmPlan(new Map([[6, 5]]), always, [], [], now, 0).today).toHaveLength(1);
  });
  it('has nothing to say when nothing is missing', () => {
    expect(farmPlan(new Map(), always, [], [], now, 1)).toEqual({ trips: [], ap: 0, nowhere: [], today: [] });
  });
});
