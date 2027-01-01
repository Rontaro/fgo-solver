import { describe, expect, it } from 'vitest';
import raw from '../../test/fixtures/space-ereshkigal.json';
import { compactServant } from '../data/compact';
import type { CompactMC } from '../data/types';
import { fireNp } from '../engine/np';
import { initBattle, useMc as castMc, useSkill as castSkill, type Enemy, type Quest, type TeamMember } from '../engine/state';
import { castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { supportMember } from '../solverui/members';
import { cardDeals } from './affection';
import { bruteMinActions } from './brute-reference';
import { oddsOf, solveLikely } from './likely';
import { simulate, solve, type Step } from './solve';

/** The skills her passive runs (Atlas 9705xx): points for each thing done. */
const points = (value: number, over: object = {}) => ({ funcType: 'addBattlePoint', funcTargetType: 'self', funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: [{ Rate: 1000, BattlePointId: 3300200, BattlePointValue: value, ...over }] });
const triggers = new Map<number, unknown>([
  ...[[970531, 3], [970532, 3], [970533, 2], [970534, 5], [970535, 10], [970536, 10], [970537, 6]].map(([id, v]): [number, unknown] => [id!, { id, functions: [points(v!)] }]),
  [970541, { id: 970541, functions: [1, 2, 3, 4].map((n) => points(n * 5, { CheckOverChargeStageRange: [`${n}<=`, `<=${n}`] })) }],
]);
const eresh = compactServant(raw, triggers as Parameters<typeof compactServant>[1]);
const foe = (hp: number): Enemy => ({ hp, className: 'caster', attribute: 'earth', traits: [], tdRate: 1000 });
const q = (...hp: number[]): Quest => ({ waves: hp.map((x) => [foe(x)]) });
const ks = { ce: kaleidoscope, ceLv: 100, ceMlb: true };
const at = (team: TeamMember[], quest = q(1e9)) => initBattle(team, mcCombat, 10, quest, constants);
const pts = (s: ReturnType<typeof at>) => s.front[0]!.points;

describe('Space Ereshkigal', () => {
  it('can be used, every skill and the NP', () => {
    expect(eresh.unsupported).toEqual([]);
    expect([...eresh.skills.map((k) => k.unsupported), eresh.np!.unsupported]).toEqual([undefined, undefined, undefined, undefined]);
    expect(eresh.points).toEqual({ id: expect.any(Number), bond: 5, first: 2, card: 3, brave: 6, front: 5, field: { trait: 2039, add: 10 }, skill: 3, mc: 5, oc: [0, 5, 10, 15, 20], phases: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90] });
  });
  it('fills her gauge: starting in front, the shore, her skills, a Mystic Code skill on her', () => {
    const team = [member(eresh, 'E'), member(castoria, 'a')];
    const s = at(team);
    expect(pts(s)).toBe(5);
    expect(pts(at(team, { ...q(1), fieldTraits: [2039] }))).toBe(15);
    expect(pts(castSkill(s, 'E', 1))).toBe(10); // 2 more: nobody else has used one yet
    expect(pts(castSkill(castSkill(s, 'E', 1), 'E', 2))).toBe(15);
    expect(pts(castSkill(castSkill(s, 'a', 1), 'E', 1))).toBe(8);
    expect(pts(at([member(eresh, 'E', { bond5: true }), member(castoria, 'a')]))).toBe(10);
    expect(pts(castSkill(s, 'a', 1))).toBe(5);
    const one = mcCombat.skills.findIndex((k) => k.effects.some((e) => e.target === 'ptOne') && !k.effects.some((e) => e.kind === 'orderChange'));
    if (one >= 0) { expect(pts(castMc(s, one, mcCombat, 10, 'E'))).toBe(10); expect(pts(castMc(s, one, mcCombat, 10, 'a'))).toBe(5); }
  });
  it('S3 cuts its own cooldown too: with 2 from the Mystic Code and Skill Reload it is back on turn 3', () => {
    const s = castSkill(at([member(eresh, 'E')]), 'E', 3);
    expect(s.front[0]!.cd).toEqual([0, 0, 5]); // 7 - 2
    expect(castSkill(at([member({ ...eresh, append5: Array(10).fill(1) }, 'E', { append5Lv: 1 })]), 'E', 3).front[0]!.cd).toEqual([0, 0, 4]);
  });
  it('a Mystic Code skill for the party fills her gauge as well', () => {
    const i = mcCombat.skills.findIndex((k) => k.effects.some((e) => e.target === 'ptAll'));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(pts(castMc(at([member(eresh, 'E'), member(castoria, 'a')]), i, mcCombat, 10))).toBe(10);
  });
  it('the NP hits 10% harder per level, overcharge counts before the damage, and it never goes past level 10', () => {
    const s = at([member(eresh, 'E', ks)]);
    const dealt = (points: number | undefined, gauge = 10000) => { const u = { ...s.front[0]!, buffs: [], gauge, points }; return 1e9 - fireNp({ ...s, front: [u] }, 'E').state.enemies[0]!.hp; };
    const none = dealt(undefined);
    expect(dealt(0) / none).toBeCloseTo(1.1, 3);
    expect(dealt(9) / none).toBeCloseTo(1.1, 3);
    expect(dealt(10) / none).toBeCloseTo(1.2, 3);
    expect(dealt(90) / none).toBeCloseTo(2, 3);
    // 200% of gauge = overcharge 2: +5 points, from level 1 to 2 (the multiplier itself does not change)
    expect(dealt(5, 20000) / none).toBeCloseTo(1.2, 3);
    expect(dealt(90, 30000)).toBe(dealt(90));
  });
  it('a friend\'s support has no gauge', () => {
    for (const k of ['s1', 'p417', 'l2-417']) expect(pts(at([{ ...supportMember(eresh, k), bond5: true }]))).toBeUndefined();
    expect(pts(at([supportMember(eresh, 'g417')]))).toBe(5);
  });
  it('the search finds the fewest actions of an exhaustive one, gauge included', () => {
    const team = [member(eresh, 'E', { ...ks, npLv: 5 })];
    // what one NP does after n of her skills: HPs in between need the gauge, not only the buffs
    const hits = (steps: Step[]) => { let lo = 1, hi = 5_000_000; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (simulate(team, mcCombat, 10, q(m), constants, [[...steps, { kind: 'np', unit: 'E' }]]).ok) lo = m; else hi = m; } return lo; };
    const sk = (num: number): Step => ({ kind: 'skill', unit: 'E', num });
    const all = [hits([]), hits([sk(3)]), hits([sk(2), sk(3)]), hits([sk(1)]), hits([sk(1), sk(2)]), hits([sk(1), sk(2), sk(3)])];
    expect(all[2]).toBeGreaterThan(all[0]!);
    expect(all[5]).toBeGreaterThanOrEqual(all[3]!);
    for (const hp of [...new Set(all.flatMap((x) => [x, x + 1]))]) {
      const r = solve(team, mcCombat, 10, q(hp), constants, { maxMs: 5000 }), least = bruteMinActions(team, mcCombat, 10, q(hp), constants);
      expect([hp, r.solutions.length ? Math.min(...r.solutions.map((x) => x.actions)) : Infinity]).toEqual([hp, least]);
    }
  }, 60_000);
  it('on two turns too', () => {
    const team = [member(eresh, 'E', { ...ks, npLv: 5 }), member(castoria, 'a'), member(castoria, 'b')];
    for (const hp of [150_000, 250_000, 350_000]) {
      const quest = q(20_000, hp), full = solve(team, mcCombat, 10, quest, constants, { maxMs: 8000, maxSolutions: 1 }), plain = solve(team, mcCombat, 10, quest, constants, { maxMs: 8000, maxSolutions: 1, prune: false });
      if (full.exhausted && plain.exhausted) expect(full.solutions.length > 0).toBe(plain.solutions.length > 0);
      for (const s of full.solutions) expect(simulate(team, mcCombat, 10, quest, constants, s.turns).ok).toBe(true);
    }
  }, 60_000);
  it('from level 7 the NP ignores defence and invincible, at 10 it gives 50 stars', () => {
    expect(eresh.np!.levels).toEqual({ pierce: 7, stars: { from: 10, value: 50 }, death: { rate: 600, up: 1000, from: 4 } });
    const shot = (points: number, over: Partial<Enemy>) => {
      const s = at([member(eresh, 'E', ks)], { waves: [[{ ...foe(1e9), ...over }]] }), r = fireNp({ ...s, front: [{ ...s.front[0]!, buffs: [], points }] }, 'E').state;
      return { dealt: 1e9 - r.enemies[0]!.hp, stars: r.starsNext };
    };
    expect(shot(59, { defUp: 300 }).dealt).toBeLessThan(shot(59, {}).dealt);
    expect(shot(60, { defUp: 300 }).dealt).toBe(shot(60, {}).dealt);
    expect(shot(59, { invincible: true }).dealt).toBe(0);
    expect(shot(60, { invincible: true }).dealt).toBe(shot(60, {}).dealt);
    expect([shot(80, {}).stars, shot(90, {}).stars]).toEqual([0, 50]);
  });
  it('instant death: certain only when the chance reaches 100%, else with its odds', () => {
    const left = (points: number | undefined, over: Partial<Enemy>) => { const s = at([member(eresh, 'E', ks)], { waves: [[{ ...foe(1e9), ...over }]] }); return fireNp({ ...s, front: [{ ...s.front[0]!, points }] }, 'E').state.enemies[0]!; };
    expect(left(30, { death: 1000 })).toMatchObject({ hp: 0, slain: true });
    expect(left(29, { death: 1000 }).hp).toBeGreaterThan(0);
    expect(left(undefined, { death: 1000 }).hp).toBeGreaterThan(0);
    expect(left(30, { death: 800 }).hp).toBeGreaterThan(0);
    expect(left(30, { death: 800, deathOdds: 1 })).toMatchObject({ hp: 0, deathOdds: 0.96 });
    expect(left(30, { death: 500, deathOdds: 1 }).hp).toBeGreaterThan(0);
    // a whole line: she starts at 15 on the shore, three skills (11) and the Mystic Code on her (5) make 31
    const team = [member(eresh, 'E', ks)], quest: Quest = { waves: [[{ ...foe(1e8), death: 800 }, { ...foe(1e8), death: 800 }]], fieldTraits: [2039] };
    const r = solveLikely(team, mcCombat, 10, quest, constants, { maxMs: 5000 });
    if (mcCombat.skills.some((k) => k.effects.some((e) => e.target === 'ptOne'))) expect(r.solutions[0]!.chance).toBeCloseTo(0.96 ** 2, 6);
  });
  it('the cards she is dealt: every way they can come, as often as a shuffled deck gives them', () => {
    const team = [member(eresh, 'E'), member(castoria, 'a'), member(castoria, 'b')], np = (...u: string[]): Step[] => u.map((unit) => ({ kind: 'np', unit }));
    const sum = (ds: ReturnType<typeof cardDeals>) => ds.reduce((a, d) => a + d.odds, 0);
    const one = cardDeals(team, mcCombat, [np('E')]), odds = (points: number) => one.find((d) => d.points[0] === points)?.odds ?? 0;
    expect(sum(one)).toBeCloseTo(1, 9);
    expect(odds(0)).toBeCloseTo(252 / 3003, 9);
    expect(odds(3)).toBeCloseTo(5 * 210 / 3003, 9);
    expect(odds(12)).toBeCloseTo(1 - 1302 / 3003, 9); // two of her cards and her NP: a Brave Chain
    const three = cardDeals(team, mcCombat, [np('E'), np('E'), np('E', 'a')]);
    expect(sum(three)).toBeCloseTo(1, 9);
    expect(three.every((d) => d.points[2]! <= 3)).toBe(true);
    // the same by dealing 200,000 decks
    let x = 11, high = 0; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, N = 200_000;
    for (let i = 0; i < N; i++) {
      const deck = Array.from({ length: 15 }, (_, k): number => (k < 5 ? 1 : 0));
      for (let k = 14; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [deck[k], deck[j]] = [deck[j]!, deck[k]!]; }
      const h = [0, 5, 10].map((o) => deck.slice(o, o + 5).reduce((a, c) => a + c, 0));
      if (h.reduce((a, n, t) => a + (t < 2 ? (n >= 2 ? 12 : n * 3) : Math.min(n, 1) * 3), 0) >= 15) high++;
    }
    expect(three.filter((d) => d.points.reduce((a, b) => a + b, 0) >= 15).reduce((a, d) => a + d.odds, 0)).toBeCloseTo(high / N, 2);
    expect(cardDeals([{ ...team[0]!, support: true }], mcCombat, [np('E')])).toEqual([{ points: [0], odds: 1 }]);
  });
  it('a 3T that needs some of her cards is found with how often they come', () => {
    const team = [member(eresh, 'E', ks), member(castoria, 'a'), member(castoria, 'b')];
    const all: Step[] = [1, 2, 3].map((num) => ({ kind: 'skill', unit: 'E', num })), line = [[...all, ...(['a', 'b'].flatMap((unit) => [1, 2, 3].map((num) => ({ kind: 'skill', unit, num, target: 'E' })))) as Step[], { kind: 'np', unit: 'E' } as Step]];
    const works = (hp: number, cards?: number[]) => simulate(team, { ...mcCombat, skills: [] }, 10, { ...q(hp), ...(cards && { cardPoints: cards }) }, constants, line).ok;
    const most = (cards?: number[]) => { let lo = 1, hi = 5_000_000; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (works(m, cards)) lo = m; else hi = m; } return lo; };
    const sure = most(), hoped = most([12]);
    expect(hoped).toBeGreaterThan(sure);
    expect(oddsOf(team, { ...mcCombat, skills: [] }, 10, q(sure), constants, line)).toEqual({ chance: 1 });
    const o = oddsOf(team, { ...mcCombat, skills: [] }, 10, q(hoped), constants, line);
    expect(o.chance).toBeLessThan(1);
    expect(o.chance).toBeGreaterThan(0.56);
  });
  it('a skill back thanks to a Mystic Code cut still goes before the others\' ones, for its extra points', () => {
    // Like mystic code 40: 1 and 3 on an ally, 3 cuts its cooldowns by 2.
    const on = (kind: string, value: number) => ({ cooldown: Array(10).fill(13), effects: [{ kind, target: 'ptOne', turns: -1, count: -1, lv: Array(10).fill({ value }) }] });
    const mc = { id: 40, name: 'cut', skills: [on('mark', 1), { cooldown: Array(10).fill(13), effects: [] }, on('shortenSkill', 2)].map((k, i) => ({ num: i + 1, name: '', ...k })) } as unknown as CompactMC;
    const team = (npLv: number) => [member({ ...eresh, append5: Array(10).fill(1) }, 'E', { ...ks, npLv, append5Lv: 10, append2Lv: 10 }), member(castoria, 'a')];
    const wave = (n: number, hp: number, ...death: number[]) => Array.from({ length: n }, (_, i) => ({ ...foe(hp), ...(death.includes(i) && { death: 1000 }) }));
    for (const [npLv, waves] of [[3, [wave(2, 1500, 0), wave(3, 84082)]], [2, [wave(2, 37362, 0, 1), wave(3, 77647, 2)]]] as const) {
      const quest: Quest = { waves: waves.map((w) => [...w]) }, go = (prune: boolean) => solve(team(npLv), mc, 10, quest, constants, { maxMs: 20_000, prune });
      const best = go(true).solutions[0]!;
      expect(best.actions).toBe(go(false).solutions[0]!.actions);
      expect(simulate(team(npLv), mc, 10, quest, constants, best.turns).ok).toBe(true);
    }
  });
  it('uses S1 twice in one turn when the cuts pay for it', () => {
    // 6 turns: -1 Skill Reload, -2 her S3, -3 the Mystic Code.
    const mc = { id: 1, name: 'cut', skills: [{ num: 1, name: '', cooldown: Array(10).fill(13), effects: [{ kind: 'shortenSkill', target: 'ptOne', lv: Array(10).fill({ value: 3, turns: -1, count: -1 }) }] }] } as unknown as CompactMC;
    const team = [member({ ...eresh, append5: Array(10).fill(1) }, 'E', { npLv: 1, append5Lv: 10, append2Lv: 10 })]; // 20 + 20 + 50, and 20 again
    const go = (hp: number, prune = true) => solve(team, mc, 10, q(hp), constants, { maxMs: 20_000, prune }).solutions[0];
    const best = go(1000)!;
    expect(best.turns[0]!.filter((x) => x.unit === 'E' && x.num === 1)).toHaveLength(2);
    expect(best.actions).toBe(go(1000, false)!.actions);
    expect(simulate(team, mc, 10, q(1000), constants, best.turns).ok).toBe(true);
  });
});
