import { describe, it, expect } from 'vitest';
import type { CompactMC } from '../data/types';
import type { Step } from '../solver/solve';
import type { RawQuest } from '../engine/quest';
import { altria } from '../engine/test-helpers';
import { en } from '../i18n/en';
import { describeTurns, formatTurns, friendPool, mcPartial, otherSwapMcs, slotEnemyNames } from './members';

const mc = { id: 1, name: 'MC', skills: [{ num: 1 }, { num: 2 }, { num: 3, name: 'Order Change' }], unsupported: [] } as unknown as CompactMC;
const turns: Step[][] = [
  [{ kind: 'skill', unit: 'a', num: 1, target: 'b' }, { kind: 'mc', num: 2 }, { kind: 'np', unit: 'a' }],
  [{ kind: 'mc', num: 3, swap: [0, 0] }, { kind: 'np', unit: 'd', targetIndex: 1 }],
];

describe('describeTurns', () => {
  it('resolves steps, MC names and order-change units', () => {
    expect(describeTurns(turns, ['a', 'b', 'c'], ['d'], mc)).toEqual([
      [{ kind: 'skill', unit: 'a', num: 1, target: 'b' }, { kind: 'mc', num: 2 }, { kind: 'np', unit: 'a' }],
      [{ kind: 'swap', out: 'a', inn: 'd' }, { kind: 'target', slot: 1 }, { kind: 'np', unit: 'd' }],
    ]);
  });
  it('says where each of two equal servants stands, also after an order change', () => {
    const who = (k: string) => ({ a: 7, b: 7, c: 1, d: 7 })[k];
    const t = describeTurns([...turns, [{ kind: 'np', unit: 'a' }]], ['a', 'b', 'c'], ['d'], mc, who);
    expect(t[0][0]).toMatchObject({ unit: 'a', target: 'b', pos: { a: '1', b: '2', d: 'B1' } });
    expect(t[1].map((x) => x.pos)).toEqual([{ a: '1', b: '2', d: 'B1' }, { a: 'B1', b: '2', d: '1' }, { a: 'B1', b: '2', d: '1' }]);
    expect(t[2][0].pos).toEqual({ b: '2', d: '1' });
    expect(formatTurns(turns, ['a', 'b', 'c'], ['d'], (k) => (k ?? '?').toUpperCase(), mc, en.turns, who)[0]).toBe('T1: A (1) S1 → B (2) · MC 2 · NP A (1)');
    expect(describeTurns(turns, ['a', 'b', 'c'], ['d'], mc, (k) => k.charCodeAt(0))[0][0]).not.toHaveProperty('pos');
  });
  it('formatTurns keeps the text form', () => {
    expect(formatTurns(turns, ['a', 'b', 'c'], ['d'], (k) => (k ?? '?').toUpperCase(), mc, en.turns)).toEqual([
      'T1: A S1 → B · MC 2 · NP A',
      'T2: Order change: A ↔ D · target: enemy 2 · NP D',
    ]);
  });
});

describe('turn target', () => {
  it('one target chip per turn, before the first NP that carries it, the later NPs plain', () => {
    const t: Step[][] = [[{ kind: 'np', unit: 'a', targetIndex: 2 }, { kind: 'np', unit: 'b' }]];
    expect(describeTurns(t, ['a', 'b', 'c'], [], mc)[0])
      .toEqual([{ kind: 'target', slot: 2 }, { kind: 'np', unit: 'a' }, { kind: 'np', unit: 'b' }]);
  });
});

describe('slotEnemyNames', () => {
  const e = (deckId: number, name: string, deck = 'enemy') => ({ deck, deckId, name });
  it('slot i holds the enemy with deckId i + 1; reserves and missing slots are undefined', () => {
    const raw = { stages: [
      { wave: 2, enemyFieldPosCount: 2, enemies: [e(1, 'C'), e(3, 'R')] },
      { wave: 1, enemies: [e(2, 'B'), e(1, 'A'), e(1, 'S', 'shift')] },
    ] } as unknown as RawQuest;
    expect(slotEnemyNames(raw)).toEqual([['A', 'B', undefined], ['C', undefined]]);
  });
});

describe('who a friend may lend', () => {
  it('every servant the solver can use, the last ones in the list too', () => {
    // There were 478 in JP in January 2027, and only the first 400 were ever proposed: Oberon and Lady Avalon were not.
    const all = Array.from({ length: 600 }, (_, i) => ({ ...altria, collectionNo: i + 1, unsupported: i === 5 ? ['func:x'] : [] }));
    const pool = friendPool(all);
    expect([pool.length, pool.at(-1)?.svt.collectionNo, pool.some((m) => m.svt.collectionNo === 6)]).toEqual([599, 600, false]);
  });
});

describe('Mystic Codes to try next', () => {
  const code = (id: number, kind: string, unsupported: string[] = []) => ({ id, name: `MC${id}`, skills: [{ num: 3, effects: [{ kind }] }], unsupported }) as unknown as CompactMC;
  const mcs = [code(20, 'orderChange'), code(30, 'gainNp'), code(210, 'orderChange', ['func:subState']), code(500, 'orderChange', ['func:other'])];
  it('the ones with Order Change not tried yet', () => {
    expect(otherSwapMcs(mcs, [20]).map((m) => m.id)).toEqual([210]);
    expect(otherSwapMcs(mcs, [20, 210])).toEqual([]);
  });
  it('taking debuffs off the party is nothing the solver misses', () => expect(mcs.map(mcPartial)).toEqual([false, false, false, true]));
});
