import { describe, expect, it } from 'vitest';
import { bestNodes, daysOf, opensOn, priceOf, readCuts, readNodes, weekday, type Node } from './where';

const NOW = 1_798_300_000, GEM = 6101;
const node = (id: number, ap: number, times: number, more: Partial<Node> = {}): Node => ({ id, phase: 1, ap, runs: 10_000, list: [{ id: GEM, num: 1, times, svt: false }], ...more });
const half = (ids: number[], more = {}) => readCuts({ startedAt: 0, endedAt: NOW + 100, campaigns: [{ target: 'questAp', calcType: 'multiplication', value: 500 }], campaignQuests: ids.map((questId) => ({ questId, phase: 0, isExcepted: false })), ...more });

describe('bestNodes', () => {
  it('puts the cheapest AP per piece first, and a half-AP campaign can change the order', () => {
    const nodes = [node(1, 20, 0.5), node(2, 40, 0.8), node(3, 10, 0.1), node(4, 5, 0)];
    expect(bestNodes(GEM, nodes, [], NOW).map((s) => [s.node.id, s.each])).toEqual([[1, 40], [2, 50], [3, 100]]);
    const cut = bestNodes(GEM, nodes, half([2]), NOW);
    expect(cut.map((s) => s.node.id)).toEqual([2, 1, 3]);
    expect(cut[0]).toMatchObject({ ap: 20, end: NOW + 100, gives: 0.8, each: 25 });
  });
  it('adds up the stacks of the same item, and does not take a face for it', () => {
    const list = [{ id: GEM, num: 1, times: 0.4, svt: false }, { id: GEM, num: 3, times: 0.2, svt: false }, { id: GEM, num: 1, times: 9, svt: true }];
    expect(bestNodes(GEM, [node(1, 40, 0, { list })], [], NOW)[0].gives).toBeCloseTo(1);
  });
  it('does not trust a lucky average made of few runs, and leaves out what cannot be farmed', () => {
    const l = bestNodes(GEM, [node(1, 40, 1.2, { runs: 3 }), node(2, 40, 1), node(3, 5, 2, { once: true }), node(4, 0, 2)], [], NOW);
    expect(l.map((s) => [s.node.id, s.few])).toEqual([[2, false], [1, true]]);
    // sure averages are in plain order, however many more runs the other one has
    expect(bestNodes(GEM, [node(1, 40, 0.51, { runs: 200 }), node(2, 40, 0.5)], [], NOW).map((s) => s.node.id)).toEqual([1, 2]);
  });
});

describe('priceOf', () => {
  const n = { id: 1, phase: 3, ap: 21 };
  it('takes the cheapest campaign still open that is for this node and phase', () => {
    expect(priceOf(n, half([1]), NOW)).toEqual({ ap: 10, end: NOW + 100 });
    expect(priceOf(n, half([2]), NOW)).toEqual({ ap: 21 });
    expect(priceOf(n, half([1]), NOW + 100)).toEqual({ ap: 21 });
    const phase = (p: number) => half([], { campaignQuests: [{ questId: 1, phase: p, isExcepted: false }] });
    expect([priceOf(n, phase(3), NOW).ap, priceOf(n, phase(1), NOW).ap]).toEqual([10, 21]);
    const quarter = half([1], { campaigns: [{ target: 'questAp', calcType: 'multiplication', value: 250 }] });
    expect(priceOf(n, [...half([1]), ...quarter], NOW).ap).toBe(5);
    expect(priceOf(n, half([1], { campaigns: [{ target: 'questAp', calcType: 'fixedValue', value: 0 }] }), NOW).ap).toBe(0);
  });
  it('ignores cuts for the first clear only and the quests a campaign leaves out', () => {
    expect(half([1], { campaigns: [{ target: 'questApFirstTime', calcType: 'multiplication', value: 500 }] })).toEqual([]);
    expect(half([], { campaignQuests: [{ questId: 1, phase: 0, isExcepted: true }] })).toEqual([]);
  });
});

it('readNodes: the first number is the runs', () => {
  expect(readNodes([{ id: 5, phase: 1, ap: 40, days: 134, drops: [900, [GEM, 1, 0.5], [9700100, 1, 0.1, 1]] }])).toEqual([
    { id: 5, phase: 1, ap: 40, days: 134, runs: 900, list: [{ id: GEM, num: 1, times: 0.5, svt: false }, { id: 9700100, num: 1, times: 0.1, svt: true }] }]);
});

it('weekdays: the Archer training ground opens on Monday and at the weekend, by the server\'s midnight', () => {
  expect(daysOf(134)).toEqual([1, 6, 0]);
  expect([opensOn(134, 2), opensOn(undefined, 2)]).toEqual([false, true]);
  const sunday20 = Date.UTC(2026, 11, 27, 20) / 1000;
  expect([weekday('NA', sunday20), weekday('JP', sunday20)]).toEqual([0, 1]);
});
