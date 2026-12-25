import { describe, expect, it } from 'vitest';
import { afterCards, cardOdds } from './cards';
import { cardDamage } from './damage';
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
    expect(cardOdds(three, 1)).toBe(0);
    expect(cardOdds(state([foe(100), foe(100)]), 1)).toBe(1);
  });
  it('counts no cards of a stunned servant, nor on an invincible enemy', () => {
    const s = state([foe(100)]), stun = { kind: 'stun', value: 0, turns: 1, count: -1 } as Buff;
    expect(cardOdds({ ...s, front: s.front.map((u) => u && { ...u, buffs: [...u.buffs, stun] }) })).toBe(0);
    expect(cardOdds({ ...s, enemies: [{ ...s.enemies[0]!, invincible: true }] })).toBe(0);
  });
  it('spends the uses of attack buffs', () => {
    const s = state([foe(100)]), b = (kind: Buff['kind'], count: number) => ({ kind, value: 100, turns: 3, count }) as Buff;
    const u = afterCards({ ...s, front: [{ ...s.front[0]!, buffs: [b('atkUp', 1), b('atkUp', 5), b('atkUp', -1), b('npDmgUp', 1)] }] }).front[0]!;
    expect(u.buffs.map((x) => [x.kind, x.count])).toEqual([['atkUp', 2], ['atkUp', -1], ['npDmgUp', 1]]);
  });
});
