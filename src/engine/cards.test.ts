import { describe, expect, it } from 'vitest';
import { afterCards, cardOdds, critChances } from './cards';
import { cardDamage, extraDamage } from './damage';
import { altria, castoria, constants, mcCombat, member } from './test-helpers';
import { initBattle, type Buff, type Enemy } from './state';

const foe = (hp: number, over: Partial<Enemy> = {}): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000, ...over });
const state = (enemies: Enemy[], team = [member(altria, 'A')]) => initBattle(team, mcCombat, 10, { waves: [enemies] }, constants);

describe('cardDamage', () => {
  const base = { atk: 10000, card: 'buster' as const, cardMod: 0, classAtk: 1000, triangle: 1000, attribute: 1000, atkMod: 0, defMod: 0, powerMod: 0 };
  it('follows the place in the turn and the first buster', () => {
    // 10000 x 0.23 x 0.9 = 2070 per point of card value
    expect(cardDamage(base, 0, true)).toBeCloseTo(2070 * 2, -1);
    expect(cardDamage(base, 2, false)).toBeCloseTo(2070 * 2.1, -1);
    expect(cardDamage({ ...base, card: 'arts' }, 1, true)).toBeCloseTo(2070 * 1.7, -1);
  });
  it('counts buffs on the card value only, attack and defence after', () => {
    expect(cardDamage({ ...base, cardMod: 500 }, 0, true)).toBeCloseTo(2070 * (1.5 * 1.5 + 0.5), -1);
    expect(cardDamage({ ...base, atkMod: 500, defMod: 200 }, 0, false)).toBeCloseTo(2070 * 1.5 * 1.3, -1);
  });
  it('a critical hit doubles it, and critical damage adds up with special attack', () => {
    expect(cardDamage(base, 0, false, 0)).toBeCloseTo(2070 * 1.5 * 2, -1);
    expect(cardDamage({ ...base, powerMod: 300 }, 0, false, 500)).toBeCloseTo(2070 * 1.5 * 2 * 1.8, -1);
  });
  it('a Buster chain adds 20% of ATK to each Buster, an Extra attack is worth 2 or 3.5', () => {
    expect(cardDamage(base, 0, true, undefined, true) - cardDamage(base, 0, true)).toBe(2000);
    expect(cardDamage({ ...base, card: 'arts' }, 0, true, undefined, true)).toBe(cardDamage({ ...base, card: 'arts' }, 0, true));
    expect(extraDamage({ ...base, cardMod: 500 }, false, false)).toBeCloseTo(2070 * 2, -1);
    expect(extraDamage(base, true, true)).toBeCloseTo(2070 * 1.5 * 3.5, -1);
  });
});

describe('cardOdds', () => {
  it('reads the deck from the game data', () => {
    expect(altria.cards).toEqual(['quick', 'arts', 'arts', 'buster', 'buster']);
    expect(castoria.cards).toHaveLength(5);
  });
  it('is certain, impossible or a share of the hands', () => {
    // alone she always holds all her five cards
    expect(cardOdds(state([foe(1000)]))).toBe(1);
    expect(cardOdds(state([foe(10_000_000)]))).toBe(0);
    const three = [member(altria, 'A'), member(castoria, 'B'), member(castoria, 'C')];
    const odds = [5_000, 15_000, 20_000, 25_000, 30_000].map((hp) => cardOdds(state([foe(hp)], three)));
    expect(odds).toEqual([...odds].sort((a, b) => b - a));
    expect(odds.some((x) => x > 0 && x < 1)).toBe(true);
  });
  it('needs a card per enemy, fewer after an NP', () => {
    const three = state([foe(100), foe(100), foe(100)]);
    expect(cardOdds(three)).toBe(1);
    expect(cardOdds(three, { fired: [{ key: 'B', card: 'arts' }] })).toBe(0);
    expect(cardOdds(state([foe(100), foe(100)]), { fired: [{ key: 'B', card: 'arts' }] })).toBe(1);
  });
  it('counts no cards of a stunned servant, nor on an invincible enemy', () => {
    const s = state([foe(100)]), stun = { kind: 'stun', value: 0, turns: 1, count: -1 } as Buff;
    expect(cardOdds({ ...s, front: s.front.map((u) => u && { ...u, buffs: [...u.buffs, stun] }) })).toBe(0);
    expect(cardOdds({ ...s, enemies: [{ ...s.enemies[0]!, invincible: true }] })).toBe(0);
  });
  const most = (s: ReturnType<typeof state>, turn?: Parameters<typeof cardOdds>[1]) => {
    let lo = 0, hi = 1_000_000;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cardOdds({ ...s, enemies: [{ ...s.enemies[0]!, hp: m }] }, turn) >= 1) lo = m; else hi = m; }
    return lo;
  };
  it('a Brave chain ends with the Extra attack', () => {
    // alone: her best three cards (quick, arts, buster x 2...) and the Extra attack, or the same with an NP of somebody else first
    const s = state([foe(1)]), u = s.front[0]!, a = s.aff.A![0]!;
    const at = (card: 'arts' | 'buster' | 'quick') => ({ atk: u.atk, card, cardMod: 0, classAtk: a.classAtk, triangle: a.triangle, attribute: a.attribute, atkMod: 0, defMod: 0, powerMod: 0 });
    const bare = { ...s, front: [{ ...u, buffs: [] }] };
    const play = (o: readonly ('arts' | 'buster' | 'quick')[]) => {
      const mighty = new Set(o).size === 3, bf = o[0] === 'buster' || mighty;
      return o.reduce((x, c, i) => x + cardDamage(at(c), i, bf), 0) + extraDamage(at(o[2]!), bf, false);
    };
    expect(most(bare)).toBe(Math.max(play(['quick', 'arts', 'buster']), play(['arts', 'buster', 'buster']), play(['buster', 'arts', 'buster'])));
  });
  it('only the cards of one servant when the others stay out of the hand (C.I.E.L S3)', () => {
    const s = state([foe(1)], [member(altria, 'A'), member(castoria, 'B'), member(castoria, 'C')]), out = new Set(['B', 'C']);
    const alone = most(state([foe(1)]));
    expect(most(s)).toBeLessThan(alone);
    expect(most(s, { out })).toBe(alone);
  });
  it('shares the stars by weight, ten to a card at most', () => {
    expect(critChances(50, [2, 3], [10, 200])).toEqual([1, 1]);
    expect(critChances(10, [5], [100])[0]).toBeCloseTo(0.2);
    const [a, b] = critChances(30, [2, 3], [10, 990]);
    expect(a! * 2 + b! * 3).toBeCloseTo(3);
    expect(b!).toBeGreaterThan(a!);
    expect(critChances(40, [2, 3], [1, 1000])).toEqual([expect.closeTo(0.5), 1]);
  });
  it('critical hits: sure with 50 stars, a chance with fewer, none without', () => {
    const s = state([foe(1)]), base = most(s), crits = [{ key: 'A', value: 500 }], sure = most({ ...s, stars: 50 }, { crits });
    expect(most(s, { crits })).toBe(base);
    expect(sure).toBeGreaterThan(base * 1.5);
    const odds = [0, 10, 30, 50].map((stars) => cardOdds({ ...s, stars, enemies: [foe(sure)] }, { crits }));
    expect(odds).toEqual([...odds].sort((a, b) => a - b));
    expect(odds[0]).toBe(0); expect(odds[2]).toBeGreaterThan(0); expect(odds[2]).toBeLessThan(1); expect(odds[3]).toBe(1);
  });
  it('spends the uses of attack buffs', () => {
    const s = state([foe(100)]), b = (kind: Buff['kind'], count: number) => ({ kind, value: 100, turns: 3, count }) as Buff;
    const u = afterCards({ ...s, front: [{ ...s.front[0]!, buffs: [b('atkUp', 1), b('atkUp', 5), b('atkUp', -1), b('npDmgUp', 1)] }] }).front[0]!;
    expect(u.buffs.map((x) => [x.kind, x.count])).toEqual([['atkUp', 2], ['atkUp', -1], ['npDmgUp', 1]]);
  });
});
