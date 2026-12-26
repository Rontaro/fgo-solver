import { describe, expect, it } from 'vitest';
import type { CompactCE, CompactServant, Effect } from '../data/types';
import { fireNp } from '../engine/np';
import { initBattle, type Enemy, type Quest } from '../engine/state';
import { altria, constants, mcCombat, member } from '../engine/test-helpers';
import { chanceOf, likelyQuest, solveLikely } from './likely';
import { simulate } from './solve';

// An NP that puts Buster resist down before it hits, and +50% damage against debuffed enemies.
const down: Effect = { kind: 'cardResDown', target: 'enemyAll', cards: ['buster'], pre: true, lv: Array(10).fill({ value: 200, turns: 3, count: -1 }) };
const vs: Effect = { kind: 'powerUp', target: 'self', lv: [{ value: 500, turns: -1, count: -1 }], opTraits: [3005] };
const full: Effect = { kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] };
const ce: CompactCE = { id: 1, collectionNo: 1, name: 'x', face: '', atkGrowth: [0], effects: [vs, full], effectsMlb: [vs, full], unsupported: [] };
const dps = { ...altria, passives: [], skills: altria.skills.map((k) => ({ ...k, effects: [] })), np: { ...altria.np!, extra: [down] } } as CompactServant;
const team = [member(dps, 'a', { ce })];
/** No Mystic Code skill: its ATK up would be worth more than any roll. */
const mc = { ...mcCombat, skills: [] };
const foe = (hp: number, o: Partial<Enemy> = {}): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000, ...o } as Enemy);
const dealt = (o: Partial<Enemy>) => 10_000_000 - fireNp(initBattle(team, mc, 10, { waves: [[foe(10_000_000, o)]] }, constants), 'a').state.enemies[0].hp;
const plain = dealt({ noDebuff: true }), debuffed = dealt({});
const boss = (resist: number, ...rest: Enemy[]): Quest => ({ waves: [[foe(Math.floor((plain + debuffed) / 2), { noDebuff: true, resist }), ...rest]] });
const run = (q: Quest) => solveLikely(team, mc, 10, q, constants, { maxMs: 5000 });

describe('3Ts that need a debuff almost sure to land', () => {
  it('found with its chance, which the certain search does not see', () => {
    const q = boss(150), r = run(q);
    expect(simulate(team, mc, 10, q, constants, r.solutions[0]!.turns).ok).toBe(false);
    expect(r.solutions[0]!.chance).toBeCloseTo(0.85, 6);
  });
  it('two enemies that both must be debuffed: the chances multiply', () => {
    const b = boss(150).waves[0][0];
    expect(run({ waves: [[b, { ...b, resist: 100 }]] }).solutions[0]!.chance).toBeCloseTo(0.85 * 0.9, 6);
  });
  it('not counted on an enemy that resists more, or is immune', () => {
    expect(likelyQuest(boss(300))).toBeNull();
    expect(run(boss(300)).solutions).toEqual([]);
    expect(likelyQuest({ waves: [[foe(1, { noDebuff: true })]] })).toBeNull();
  });
  it('a 3T that works anyway stays certain', () => {
    const q: Quest = { waves: [[foe(1, { noDebuff: true, resist: 150 })]] }, r = run(q);
    expect(r.solutions[0]!.chance).toBeUndefined();
    expect(chanceOf(team, mc, 10, q, constants, r.solutions[0]!.turns)).toBe(1);
  });
});

describe('3Ts that need more than the lowest damage roll', () => {
  const at = (roll: number): Quest => ({ waves: [[foe(Math.floor(plain * roll / 0.9), { noDebuff: true })]] });
  it('says how often the roll is enough', () => {
    const r = run(at(0.93));
    expect(simulate(team, mc, 10, at(0.93), constants, r.solutions[0]!.turns).ok).toBe(false);
    expect(r.solutions[0]).toMatchObject({ luck: 'damage' });
    expect(r.solutions[0]!.chance).toBeCloseTo(0.85, 2);
    expect(r.solutions[0]!.margins[0]).toBeCloseTo(0.9 / 0.93, 2); // at the lowest roll
  });
  it('every enemy needs its own roll', () => {
    const e = at(0.93).waves[0][0];
    expect(run({ waves: [[e, { ...e }]] }).solutions[0]!.chance).toBeCloseTo(0.85 ** 2, 2);
  });
  it('a line that fails too often is not shown', () => {
    expect(run(at(1)).solutions).toEqual([]);
    const e = at(0.96).waves[0][0]; // 70% each
    expect(run({ waves: [[e, { ...e }]] }).solutions).toEqual([]);
  });
  it('a debuff and the roll together', () => {
    const hp = Math.floor(debuffed * 0.93 / 0.9), r = run({ waves: [[foe(hp, { noDebuff: true, resist: 150 })]] });
    expect(r.solutions[0]).toMatchObject({ luck: 'both' });
    expect(r.solutions[0]!.chance).toBeCloseTo(0.85 * 0.85, 2);
  });
  it('the lowest roll is enough: certain', () => {
    expect(run(at(0.899)).solutions[0]!.chance).toBeUndefined();
  });
});
