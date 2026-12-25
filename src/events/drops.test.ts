import { describe, expect, it } from 'vitest';
import { bestNode, iconOf, readDrops, readShop, type Drops } from './drops';

const drop = (type: string, objectId: number, num: number, dropExpected: number) => ({ type, objectId, num, runs: 50, dropExpected });

describe('readDrops', () => {
  it("puts the event's currencies first, then materials, then servants, without QP and empty ones", () => {
    const d = readDrops({ consume: 40, consumeType: 'ap', drops: [drop('servant', 9408260, 1, 0.01), drop('item', 6101, 1, 0.3), drop('item', 1, 5000, 1), drop('item', 94138902, 3, 5), drop('item', 94138901, 3, 9), drop('item', 7001, 1, 0)] });
    expect(d).toMatchObject({ ap: 40, runs: 50 });
    expect(d.list.map((x) => x.id)).toEqual([94138901, 94138902, 6101, 9408260]);
  });
  it('knows a node nobody has shared yet, and one that costs no AP', () => {
    expect(readDrops({ consume: 40, consumeType: 'ap' })).toEqual({ ap: 40, runs: 0, list: [] });
    expect(readDrops({ consume: 3, consumeType: 'rp' }).ap).toBe(0);
  });
});

describe('readShop', () => {
  const s = (name: string, pay: number, amount: number, limitNum: number, more = {}) => ({ name, purchaseType: 'item', targetIds: [6101], setNum: 1, limitNum, cost: { item: { id: pay, name: `C${pay}`, icon: `i${pay}` }, amount }, ...more });
  it('groups by currency, counts what has a limit and leaves the rest last', () => {
    const g = readShop([s('QP', 1, 10, 0), s('Bone', 1, 50, 4), s('Card', 2, 300, 5, { purchaseType: 'servant', targetIds: [9408260] }), s('Free', 2, 0, 1), { ...s('x', 3, 1, 1), cost: undefined }]);
    expect(g.map((x) => [x.id, x.total, x.items.map((i) => i.name)])).toEqual([[2, 1500, ['Card']], [1, 200, ['Bone', 'QP']]]);
    expect(g[0]!.items[0]).toMatchObject({ svt: true, limit: 5, price: 300 });
    expect(readShop(undefined)).toEqual([]);
  });
});

describe('bestNode', () => {
  const node = (ap: number, num: number, times: number): Drops => ({ ap, runs: 9, list: [{ id: 7, svt: false, num, times }] });
  it('takes the least AP, and the CE bonus goes on every drop', () => {
    const nodes = new Map([[1, node(40, 3, 10)], [2, node(20, 3, 6)], [3, { ap: 1, runs: 0, list: [] }]]);
    expect(bestNode(7, 300, nodes, 0)).toEqual({ node: 2, each: 18, runs: 17, ap: 340 });
    expect(bestNode(7, 300, nodes, 3)).toEqual({ node: 2, each: 36, runs: 9, ap: 180 });
    expect(bestNode(8, 300, nodes, 0)).toBeNull();
  });
});

it('icons: servants and CEs have a face, items a picture', () => {
  expect(iconOf('NA', true, 9408260)).toBe('https://static.atlasacademy.io/NA/Faces/f_94082600.png');
  expect(iconOf('NA', false, 1)).toBe('https://static.atlasacademy.io/NA/Items/5.png');
  expect(iconOf('JP', false, 6101)).toBe('https://static.atlasacademy.io/JP/Items/6101.png');
});
