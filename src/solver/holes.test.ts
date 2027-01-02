/*
 * Lines the search used to miss, from recorded teams that clear while it ended without one (Laplace corpus, team numbers below),
 * each remade with the least it takes. The line is given: HP are what it just clears.
 */
import { describe, expect, it } from 'vitest';
import type { CompactMC, CompactServant, Effect, EffectKind, Skill, TargetKind } from '../data/types';
import { GUTS } from '../data/status';
import type { Quest, TeamMember } from '../engine/state';
import { altria, constants, member } from '../engine/test-helpers';
import { simulate, solve, type Step } from './solve';

const eff = (kind: EffectKind, target: TargetKind, value: number, turns = -1, more: Partial<Effect> = {}): Effect => ({ kind, target, lv: Array.from({ length: 10 }, () => ({ value, turns, count: -1 })), ...more });
const skill = (num: 1 | 2 | 3, cd: number, ...effects: Effect[]): Skill => ({ num, cooldown: Array(10).fill(cd), effects });
const mcOf = (...effects: Effect[]): CompactMC => ({ id: 9990, name: 'MC', unsupported: [], skills: effects.map((e, i) => ({ num: (i + 1) as 1 | 2 | 3, cooldown: Array(10).fill(10), effects: [e] })) });
const shooter = (key: string, id: number, skills: Skill[]) => member({ ...altria, id, passives: [], skills, traits: [], np: { ...altria.np!, extra: [], npRate: Array(5).fill(0) } } as CompactServant, key, { append2Lv: 0 });
const aide = (key: string, id: number, skills: Skill[], traits: number[] = []) => member({ ...altria, id, passives: [], np: null, skills, traits } as CompactServant, key, { append2Lv: 0 });
const use = (unit: string, num: number, target?: string, pick?: string): Step => ({ kind: 'skill', unit, num, ...(target && { target }), ...(pick && { pick }) }) as Step;
const np = (unit: string): Step => ({ kind: 'np', unit });
const quest = (...hp: number[]): Quest => ({ waves: hp.map((h) => [{ hp: h, className: 'assassin', attribute: 'human', traits: [], tdRate: 0 }]) });
const full = (cd = 3) => skill(1, cd, eff('gainNp', 'self', 10_000));

/** The HP the line just clears, and whether the search finds a line for them. */
function finds(team: TeamMember[], mc: CompactMC, line: Step[][], opts = {}) {
  const dealt = simulate(team, mc, 10, quest(...line.map(() => 1)), constants, line);
  if (!dealt.ok) throw new Error(JSON.stringify(dealt));
  const q = quest(...dealt.margins.map((m) => Math.floor(m)));
  expect(simulate(team, mc, 10, q, constants, line).ok).toBe(true);
  return solve(team, mc, 10, q, constants, { maxMs: 5000, ...opts }).solutions.length > 0;
}

describe('lines the search missed', () => {
  it('a choice that works from the next turn is not a wasted charge, nor one to put off (Soujuurou S3: 48792, 44810, 48793 and 3 more)', () => {
    const s3: Skill = { ...skill(3, 6), options: ['quick', 'buster'].map((c) => ({ pick: `${c}Up`, effects: [eff('cardUp', 'self', 300, 1, { cards: [c as 'quick'], deferred: { at: 'delay', turns: 1 } })] })) };
    const team = [shooter('a', 9801, [full()]), shooter('b', 9802, [full(), s3])];
    expect(finds(team, mcOf(), [[use('a', 1), use('b', 3, undefined, 'busterUp'), np('a')], [use('b', 1), np('b')]])).toBe(true);
  });
  it('a skill that asks for a trait somebody has for this turn only is not put off (Tezcatlipoca S1 after a guts from the Mystic Code: 37217)', () => {
    const s1 = () => skill(1, 6, eff('atkUp', 'ptAll', 200, 3), eff('atkUp', 'ptAll', 200, 3, { holderTraits: [GUTS] }));
    const team = [shooter('a', 9803, [full(9)]), shooter('b', 9806, [full()]), aide('c', 9804, [s1(), skill(2, 6, eff('atkUp', 'ptAll', 200, 3), eff('atkUp', 'ptAll', 200, 3, { holderTraits: [GUTS] }))])];
    const mc = mcOf(eff('mark', 'ptOne', 1, 1, { buffTraits: [GUTS] }));
    const line = [[{ kind: 'mc', num: 1, target: 'b' } as Step, use('c', 1), use('c', 2), use('a', 1), np('a')], [use('b', 1), np('b')]];
    // The first wave asks for one of the two, the second for both with the guts.
    const one = simulate(team, mc, 10, quest(1, 1), constants, [[use('c', 1), use('a', 1), np('a')], [use('b', 1), np('b')]]), both = simulate(team, mc, 10, quest(1, 1), constants, line);
    if (!one.ok || !both.ok) throw new Error('the line does not play');
    expect(solve(team, mc, 10, quest(Math.floor(one.margins[0]!), Math.floor(both.margins[1]!)), constants, { maxMs: 5000 }).solutions.length).toBeGreaterThan(0);
  });
  it('one who stays seals the others before the swap, so who comes in can use its skills next turn (Nocnarea S2: 64109)', () => {
    // ATK for a turn: 61% on the first wave, 62% on the second. No other share of the four is enough for both.
    const atk = (v: number) => eff('atkUp', 'ptAll', v, 1);
    const team = [shooter('a', 9807, [skill(1, 6, eff('regainNp', 'self', 10_000, 3), eff('gainNp', 'self', 10_000))]), aide('out', 9808, []), aide('seals', 9809, [skill(1, 6, atk(300), eff('sealSkill', 'ptOther', 1, 3)), skill(2, 6, atk(330))]),
      aide('in', 9810, [skill(1, 6, atk(310)), skill(2, 6, atk(290))])];
    const swap = { kind: 'mc', num: 1, swap: [1, 0] } as Step;
    expect(finds(team, mcOf(eff('orderChange', 'orderChange', 1)), [[use('a', 1), use('seals', 1), swap, use('in', 1), np('a')], [use('seals', 2), use('in', 2), np('a')]])).toBe(true);
  });
  it('a skill with a cooldown of 2 is used again in the same turn after a cut of 2 (Larva/Tiamat S3 and the Atlas uniform: 33678)', () => {
    expect(finds([shooter('a', 9811, [skill(1, 2, eff('gainNp', 'self', 5000))])], mcOf(eff('shortenSkill', 'ptOne', 2)), [[use('a', 1), { kind: 'mc', num: 1, target: 'a' } as Step, use('a', 1), np('a')]])).toBe(true);
  });
  it('its own charge before its own cut, though another skill of it empties the gauge (U-Olga Marie S2, S1, S3: 88456)', () => {
    const team = [shooter('a', 9812, [skill(1, 7, eff('shortenSkill', 'self', 2), eff('atkUp', 'self', 200, 1)), skill(2, 3, eff('gainNp', 'self', 10_000)), skill(3, 7, eff('lossNp', 'self', 30_000), eff('gainNp', 'ptOther', 3000))])];
    expect(finds(team, mcOf(), [[use('a', 2), use('a', 1), np('a')], [use('a', 2), np('a')]])).toBe(true);
  });
  it('a loss of charge goes to who can spare it (Ryougi Shiki S3: 37332)', () => {
    const team = [shooter('a', 9817, [skill(1, 6, eff('gainNp', 'self', 7000)), skill(3, 6, eff('gainNp', 'self', 3000), eff('lossNp', 'ptOne', 1000))]), aide('x', 9818, [])];
    expect(finds(team, mcOf(), [[use('a', 1), use('a', 3, 'x'), np('a')]])).toBe(true);
  });
  it('Skill Reload (append 5) for the skills worth it, not the first in the list (Kazuradrop and the Atlas uniform: 50254)', () => {
    // Two reloads: S1 and S2 back on the second wave (5 - 1 - 2 - 1 and the turn), S3 first would leave S2 out.
    const svt = { ...altria, id: 9819, passives: [], traits: [], append5: [2], np: { ...altria.np!, extra: [], npRate: Array(5).fill(0) },
      skills: [skill(1, 5, eff('gainNp', 'self', 5000)), skill(2, 5, eff('gainNp', 'self', 5000)), skill(3, 5, eff('cardUp', 'self', 500, 3, { cards: ['buster'] }), eff('mark', 'self', 1, 3, { buffTraits: [GUTS] }))] } as CompactServant;
    const team = [member(svt, 'a', { append2Lv: 0, append5Lv: 1 }), aide('x', 9820, [skill(1, 6, eff('atkUp', 'ptOne', 10, 3, { holderTraits: [GUTS] }), eff('shortenSkill', 'ptOne', 1))])];
    const cut = { kind: 'mc', num: 1, target: 'a' } as Step;
    expect(finds(team, mcOf(eff('shortenSkill', 'ptOne', 2)), [[use('a', 1), use('a', 2), use('a', 3), cut, np('a')], [use('x', 1, 'a'), use('a', 1), use('a', 2), np('a')]])).toBe(true);
  });
  it('the one going out cuts a cooldown: after the skill of the one who stays, before the swap (Koyanskaya of Light S1: 68659)', () => {
    const swap = { kind: 'mc', num: 1, swap: [1, 0] } as Step, mc = mcOf(eff('orderChange', 'orderChange', 1)), cut = (by: number) => skill(1, 8, eff('shortenSkill', 'ptOne', by));
    // Who comes in (the stronger buff) is needed on the first wave, the third one on the second; the charge back on the second asks for a cut of 2 on a cooldown of 3.
    const atk = (by: number) => skill(2, 8, eff('atkUp', 'ptAll', by, 1));
    const team = [shooter('a', 9821, [full()]), aide('out', 9822, [cut(2)]), aide('x', 9823, [atk(300)]), aide('in', 9824, [atk(400)])];
    expect(finds(team, mc, [[use('a', 1), use('out', 1, 'a'), swap, use('in', 2), np('a')], [use('a', 1), use('x', 2), np('a')]])).toBe(true);
    // Or 1 from each of the two (26653).
    const both = [team[0]!, aide('out', 9825, [cut(1)]), team[2]!, aide('in', 9826, [cut(1), atk(400)])];
    expect(finds(both, mc, [[use('a', 1), use('out', 1, 'a'), swap, use('in', 1, 'a'), use('in', 2), np('a')], [use('a', 1), use('x', 2), np('a')]])).toBe(true);
  });
  it('skills back after a cut keep their order: the one that gives the trait first (Ozymandias S3, then S2: 24575)', () => {
    const team = [shooter('a', 9827, [full(), skill(2, 3, eff('atkUp', 'self', 400, 1, { holderTraits: [GUTS] })), skill(3, 3, eff('mark', 'self', 1, 1, { buffTraits: [GUTS] }))])], all = [use('a', 1), use('a', 3), use('a', 2), np('a')];
    expect(finds(team, mcOf(eff('shortenSkill', 'ptOne', 2)), [all, [{ kind: 'mc', num: 1, target: 'a' } as Step, ...all]])).toBe(true);
  });
  it('a death that brings the back line in, with the guts on one who gets nothing from it (Habetrot S3: 12844)', () => {
    const s3 = skill(3, 10, eff('mark', 'ptOne', 1, 5, { holderTraits: [2], buffTraits: [GUTS] }), eff('selfDeath', 'self', 1, -1, { deferred: { at: 'delay', turns: 1 } }));
    const team = [shooter('a', 9813, [full()]), aide('h', 9814, [s3], [2]), aide('x', 9815, []), aide('next', 9816, [skill(1, 6, eff('gainNp', 'ptOne', 10_000))])];
    team[0] = { ...team[0]!, svt: { ...team[0]!.svt, skills: [full(9)] } };
    expect(finds(team, mcOf(), [[use('h', 3, 'a'), use('a', 1), np('a')], [use('next', 1, 'a'), np('a')]])).toBe(true);
  });
});
