import { describe, it, expect } from 'vitest';
import type { CompactServant, Effect } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { altria, castoria, siegfried, kaleidoscope, mcCombat, constants, member } from '../engine/test-helpers';
import { autocomplete, type AutocompleteRequest, type Slot } from './autocomplete';
import { solve } from './solve';
import { dressTeam, strike, suggestTeams, wavesOf, type SuggestRequest } from './suggest';
import { handleMessage, type OutMsg } from './worker-handler';

const fill = (value: number) => Array.from({ length: 10 }, () => ({ value, turns: 3, count: -1 }));
const effect = (kind: Effect['kind'], value: number, over: Partial<Effect> = {}): Effect => ({ kind, target: 'ptOne', lv: fill(value), ...over });
let no = 0;
/** A support without an NP: every skill does one thing for one ally. */
const helper = (key: string, effects: Effect[], over: Partial<CompactServant> = {}) => {
  no++;
  return member({ ...castoria, id: 80000 + no, collectionNo: 8000 + no, name: key, passives: [], np: null, unsupported: [],
    skills: effects.map((e, i) => ({ num: i + 1, cooldown: Array(10).fill(7), effects: [e] })), ...over } as CompactServant, key);
};
const enemy = (hp: number, className = 'lancer') => ({ hp, className, attribute: 'earth', traits: [], tdRate: 1000 });
const quest: Quest = { waves: [[enemy(40_000)], [enemy(60_000)], [enemy(120_000)]] };
const saber = member(siegfried, 'r-saber'), other = member({ ...altria, id: 1, collectionNo: 1, className: 'rider' } as CompactServant, 'r-other');
const free: Slot[] = [{ free: true }, { free: true }, { free: true }, { support: true }];
const buffer = helper('r-buffer', [effect('atkUp', 500), effect('gainNp', 5000)]), charger = helper('r-charger', [effect('gainNp', 3000)]);
const friend = helper('p-friend', [effect('gainNp', 5000), effect('atkUp', 300)]);
const base: SuggestRequest = { slots: free, roster: [charger, saber, buffer], supportPool: [friend], mc: mcCombat, mcLv: 10, quest, constants };
const names = (t: readonly (TeamMember | null)[]) => t.map((m) => m?.key ?? null);

describe('suggestTeams', () => {
  it('starts from who hits, then the friend and who helps', () => {
    const t = suggestTeams(base);
    expect(names(t[0]!.team)[0]).toBe('r-saber');
    expect(new Set(names(t[0]!.team))).toEqual(new Set(['r-saber', 'r-buffer', 'r-charger', 'p-friend']));
  });
  it('a third helper counts when the Mystic Code swaps one in, and only then', () => {
    const third = helper('r-third', [effect('gainNp', 4000), effect('atkUp', 400)]), run = (helpers: TeamMember[], mc = mcCombat) => strike(saber, helpers, wavesOf(quest), mc, 10, constants)!;
    const two = run([friend, buffer]), three = run([friend, buffer, third]);
    expect(three.charge).toBeCloseTo(two.charge + 0.4);
    three.margins.forEach((x, i) => expect(x).toBeGreaterThan(two.margins[i]!));
    const still = { ...mcCombat, skills: mcCombat.skills.filter((k) => !k.effects.some((e) => e.kind === 'orderChange')) };
    expect(run([friend, buffer, third], still)).toEqual(run([friend, buffer], still));
  });
  it('who only weakens the enemies is a helper too (Mata Hari, Holmes, Qin Shi Huang)', () => {
    const debuffer = helper('r-debuffer', [effect('defDown', 500, { target: 'enemyAll' })]), idle = helper('r-idle', [effect('atkUp', 500, { target: 'self' })]);
    const keys = new Set(suggestTeams({ ...base, roster: [saber, debuffer, idle] }).flatMap((t) => names(t.team)));
    expect([keys.has('r-debuffer'), keys.has('r-idle')]).toEqual([true, false]);
  });
  it('the class against these enemies decides between two attackers', () => {
    const archer = member({ ...siegfried, className: 'archer', id: 7000, collectionNo: 7000 } as CompactServant, 'r-first');
    const twin = member({ ...siegfried, id: 7001, collectionNo: 7001 }, 'r-second');
    // The enemies are lancers, then sabers: the saber is the one the first time, the archer the second.
    const roster = [archer, twin, buffer, charger];
    const alone = (q: Quest) => suggestTeams({ ...base, roster, quest: q }).find((x) => x.team.filter((m) => m?.svt.np).length === 1)!.team[0]!.key;
    expect(alone(quest)).toBe('r-second');
    const sabers: Quest = { waves: [[enemy(40_000, 'saber')], [enemy(60_000, 'saber')], [enemy(120_000, 'saber')]] };
    expect(alone(sabers)).toBe('r-first');
  });
  it('a team with a second attacker comes next to the ones with supports only', () => {
    const t = suggestTeams({ ...base, roster: [...base.roster, other] }), hitters = (x: (typeof t)[number]) => x.team.filter((m) => m?.svt.np).length;
    expect(new Set(t.slice(0, 2).map(hitters))).toEqual(new Set([1, 2]));
  });
  it("puts the user's own CEs on them, a copy never twice", () => {
    const usual = [{ ce: kaleidoscope, lv: 100, mlb: true }, { ce: kaleidoscope, lv: 20, mlb: false }];
    const t = suggestTeams({ ...base, roster: [...base.roster, other], usual });
    expect(t.some((x) => x.loadout.some((l) => l.key === 'r-saber'))).toBe(true);
    for (const x of t) {
      expect(new Set(x.loadout.map((l) => l.ce)).size).toBe(x.loadout.length);
      expect(x.loadout.every((l) => l.key.startsWith('r-'))).toBe(true);
    }
  });
  it('who puts the attacker to sleep waits on the back line', () => {
    const last = helper('r-last', [effect('atkUp', 900), { ...effect('stun', 0), deferred: { on: 'turnEnd', delay: 0 } } as unknown as Effect]);
    const t = suggestTeams({ ...base, roster: [saber, last, buffer] });
    const four = t.filter((x) => x.team.every(Boolean));
    expect(four.length).toBeGreaterThan(0);
    for (const x of four) expect(names(x.team).indexOf('r-last')).toBe(3);
  });
  it('keeps the locked members in their slots and adds nothing to list slots', () => {
    const slots: Slot[] = [{ locked: buffer }, { free: true }, { support: true }];
    const t = suggestTeams({ ...base, slots });
    expect(t.length).toBeGreaterThan(0);
    for (const x of t) { expect(x.team[0]).toBe(buffer); expect(names(x.team).filter((k) => k === 'r-buffer')).toHaveLength(1); }
    expect(suggestTeams({ ...base, slots: [{ pool: [saber] }, { free: true }] })).toEqual([]);
    expect(suggestTeams({ ...base, slots: [{ locked: saber }] })).toEqual([]);
  });
});

describe('waves with one enemy', () => {
  const bolt = member({ ...siegfried, id: 7100, collectionNo: 7100, np: { ...siegfried.np!, aoe: false } } as CompactServant, 'r-bolt');
  const node = (counts: number[]): Quest => ({ waves: counts.map((n) => Array.from({ length: n }, () => enemy(n === 1 ? 300_000 : 50_000))) });
  const on = (counts: number[]) => suggestTeams({ ...base, roster: [saber, bolt, buffer, charger], quest: node(counts) }).flatMap((x) => (x.fire?.['r-bolt'] && x.fire['r-saber'] ? [x.fire] : []));
  for (const counts of [[3, 1, 2], [3, 1, 3], [1, 3, 2], [1, 2, 1], [1, 3, 1]]) it(`${counts.join('-')}: a single-target NP is for the waves with one enemy`, () => {
    const plans = on(counts), alone = counts.flatMap((n, i) => (n === 1 ? [i] : []));
    expect(plans.length).toBeGreaterThan(0);
    // The last wave is open to both: nothing is worth keeping by then.
    for (const f of plans) for (const w of f['r-bolt']!) expect(w === 2 || alone.includes(w)).toBe(true);
    const all = new Set(plans.flatMap((f) => f['r-bolt']!));
    for (const w of alone) expect(all.has(w)).toBe(true);
  });
  it('one enemy on every wave: it may do them all', () => {
    const t = suggestTeams({ ...base, roster: [bolt, buffer, charger], quest: node([1, 1, 1]) });
    expect(t[0]!.fire).toEqual({ 'r-bolt': [0, 1, 2] });
  });
});

describe('autocomplete with suggested teams', () => {
  const easy: Quest = { waves: [[enemy(1000)]] };
  const alt = member(altria, 'r-alt', { npLv: 5 });
  const slots: Slot[] = [{ free: true }, { free: true }];
  const usual = [{ ce: kaleidoscope, lv: 100, mlb: true }];
  const req = (over: Partial<AutocompleteRequest> = {}): AutocompleteRequest =>
    ({ slots, roster: [charger, buffer, alt], supportPool: [], mc: mcCombat, mcLv: 10, quest: easy, constants, opts: { maxMs: 10_000, maxPerTeam: 1000 }, ...over });
  const run = async (r: AutocompleteRequest, s: typeof solve = solve) => {
    const teams: string[][] = [];
    const result = await autocomplete(r, { yieldNow: () => Promise.resolve(), solve: (team, ...rest) => { teams.push(team.map((m) => m.key)); return s(team, ...rest); } });
    return { teams, result };
  };
  const suggested = [{ team: [alt, charger], loadout: [{ key: 'r-alt', ce: 0 }] }, { team: [alt, buffer], loadout: [] }];

  it('tries them first, with the CEs, and no party twice', async () => {
    const { teams, result } = await run(req({ suggested, ceFill: { roster: [], support: null, usual } }));
    expect(teams.slice(0, 2)).toEqual([['r-alt@k0', 'r-charger'], ['r-alt', 'r-buffer']]);
    expect(result.results[0]!.solutions.length).toBeGreaterThan(0);
    const parties = teams.map((t) => [...t].sort().join());
    expect(new Set(parties).size).toBe(parties.length);
    expect(result.triedTeams).toBe(parties.length);
  });
  it('a CE more on a team that already works is not tried', async () => {
    const more = [{ team: [alt, charger], loadout: [{ key: 'r-alt', ce: 0 }] }, { team: [alt, charger], loadout: [{ key: 'r-alt', ce: 0 }, { key: 'r-charger', ce: 1 }] }];
    const { teams } = await run(req({ suggested: more, ceFill: { roster: [], support: null, usual: [...usual, { ce: kaleidoscope, lv: 20, mlb: false }] } }));
    expect(teams.some((t) => t.includes('r-charger@k1'))).toBe(false);
  });
  it('a quick look that settles nothing is followed by a longer one, counted as one team', async () => {
    const times: number[] = [];
    const none: typeof solve = (...a) => { times.push(a[5].maxMs); return { ...solve(...a), solutions: [], exhausted: false }; };
    const { result } = await run(req({ roster: [alt, charger], suggested: [{ team: [alt, charger], loadout: [{ key: 'r-alt', ce: 0 }] }], ceFill: { roster: [], support: null, usual } }), none);
    expect(times[1]!).toBeGreaterThan(times[0]!);
    expect(result.triedTeams).toBe(2); // with the CE, and the plain combination
    expect(result.exhausted).toBe(false);
  });
});

describe("the user's CEs on servants chosen by hand", () => {
  const usual = [{ ce: kaleidoscope, lv: 100, mlb: true }, { ce: kaleidoscope, lv: 20, mlb: false }];
  const common = { mc: mcCombat, mcLv: 10, quest, constants, usual };
  it('a chosen servant of the user without a CE wears one of theirs, a friend or one with a CE does not', () => {
    const slots: Slot[] = [{ locked: saber }, { free: true }, { free: true }, { support: true }], worn = (ownKeys?: string[]) => suggestTeams({ ...base, slots, usual, ownKeys }).some((x) => x.loadout.some((l) => l.key === 'r-saber'));
    expect(worn(['r-saber'])).toBe(true);
    expect(worn()).toBe(false);
  });
  it('one copy each, nothing for who has a CE already', () => {
    const l = dressTeam({ ...common, team: [saber, other, buffer], ownKeys: ['r-saber', 'r-other', 'r-buffer'] });
    expect(l[0]).toHaveLength(1);
    expect(l.some((x) => x.length === 2)).toBe(true);
    for (const x of l) expect(new Set(x.map((y) => y.ce)).size).toBe(x.length);
    expect(dressTeam({ ...common, team: [{ ...saber, ce: kaleidoscope }, buffer], ownKeys: ['r-saber', 'r-buffer'] })).toEqual([]);
    expect(dressTeam({ ...common, team: [saber], ownKeys: [] })).toEqual([]);
  });
  it('a team that needs one gets it, and says so with the key of who wears it', async () => {
    const slow = member({ ...siegfried, skills: [], passives: [], id: 7100, collectionNo: 7100 } as unknown as CompactServant, 'r-slow'), one: Quest = { waves: [[enemy(20_000)]] };
    const run = async (extra: object) => { const out: OutMsg[] = []; await handleMessage({ type: 'solve', id: 1, payload: { kind: 'team', team: [slow], ownKeys: ['r-slow'], maxMs: 2000, mc: mcCombat, mcLv: 10, constants, quest: one, ...extra } }, (m) => out.push(m)); return out.flatMap((m) => (m.type === 'solution' ? [m.team] : [])); };
    expect(await run({})).toEqual([]);
    expect((await run({ usual }))[0]).toEqual(['r-slow@k0']);
  });
});
