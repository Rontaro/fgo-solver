import { describe, it, expect } from 'vitest';
import type { CompactServant, Effect } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { altria, castoria as castoriaFull, kaleidoscope, mcCombat, constants, member } from '../engine/test-helpers';
import type { RawQuest } from '../engine/quest';
import { solve, type Solution } from './solve';
import { autocomplete, candidateScore, equippedMember, type AutocompleteRequest, type CeFill, type Slot } from './autocomplete';
import { handleMessage, type OutMsg, type SolvePayload, type AutocompletePayload, type HoldPayload } from './worker-handler';
// These tests predate support NPs: Castoria (and what is built from her) without
// her party ATK up NP (CompactServant.supportNp), as they were written.
const castoria = { ...castoriaFull, supportNp: undefined };

const fill = (value: number) => Array.from({ length: 10 }, () => ({ value, turns: -1, count: -1 }));
const gain = (value: number): Effect => ({ kind: 'gainNp', target: 'ptAll', lv: fill(value) });
const svt = (no: number, skills: CompactServant['skills'], extra: Partial<CompactServant> = {}): CompactServant =>
  ({ ...castoria, id: 90000 + no, collectionNo: 9000 + no, name: `S${no}`, passives: [], np: null, skills, unsupported: [], ...extra });
const bat = (no: number, value: number, extra: Partial<CompactServant> = {}) =>
  member(svt(no, [{ num: 1, cooldown: Array(10).fill(7), effects: [gain(value)] }], extra), `m${no}`);

// One wave, one weak enemy: Altria with an MLB Kaleidoscope clears it on turn 1, so each solve takes milliseconds.
const quest: Quest = { waves: [[{ hp: 1000, className: 'assassin', attribute: 'human', traits: [], tdRate: 900 }]] };
const alt = member(altria, 'alt', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true });
const filler = (no: number): Slot => ({ locked: member(svt(no, []), `f${no}`) });
// Scores with ties: 100 x (1..7).
const roster = Array.from({ length: 20 }, (_, i) => bat(i, 100 * ((i % 7) + 1)));

function req(slots: Slot[], over: Partial<AutocompleteRequest> = {}): AutocompleteRequest {
  return { slots, roster, supportPool: [], mc: mcCombat, mcLv: 10, quest, constants, opts: { maxMs: 10_000, maxPerTeam: 1000 }, ...over };
}
function spy() {
  const teams: TeamMember[][] = [];
  const s: typeof solve = (team, ...rest) => { teams.push([...team]); return solve(team, ...rest); };
  return { teams, solve: s };
}
const yieldNow = () => Promise.resolve();
const twoFree: Slot[] = [{ locked: alt }, { free: true }, { free: true }, filler(101), filler(102), filler(103)];

describe('autocomplete', () => {
  it('tries combinations in descending score order, no member twice', async () => {
    const sp = spy();
    const r = await autocomplete(req(twoFree), { solve: sp.solve, yieldNow });
    expect(r.triedTeams).toBe(66); // C(12, 2)
    expect(r.exhausted).toBe(true);
    const scores = sp.teams.map((t) => candidateScore(t[1], true)! + candidateScore(t[2], true)!);
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
    const seen = new Set<string>();
    for (const t of sp.teams) {
      expect(new Set(t.map((m) => m.key)).size).toBe(6);
      const pair = [t[1].key, t[2].key].sort().join('+');
      expect(seen.has(pair)).toBe(false);
      seen.add(pair);
    }
    expect(r.results[0].solutions.length).toBeGreaterThan(0);
    // Stable ties: the two 700s come first, in roster order.
    expect([sp.teams[0][1].key, sp.teams[0][2].key]).toEqual(['m6', 'm13']);
  });

  it('a debuff on the enemies counts; who helps with the NP only comes last, who helps nobody never', () => {
    const one = (effects: Effect[], extra: Partial<CompactServant> = {}) => member(svt(50, [{ num: 1, cooldown: Array(10).fill(7), effects }], extra), 'x');
    const down = (target: Effect['target']): Effect => ({ kind: 'defDown', target, lv: fill(200) });
    const np = { ...castoriaFull.supportNp!, extra: [down('enemyAll')] };
    expect([one([down('enemyAll')]), one([down('enemy')]), one([], { supportNp: np }), one([])].map((m) => candidateScore(m, true))).toEqual([200, 100, 1, null]);
  });
  it('excludes unsupported members', async () => {
    const bad = bat(50, 99_999, { unsupported: ['foo'] });
    const sp = spy();
    await autocomplete(req(twoFree, { roster: [bad, ...roster.slice(0, 4)] }), { solve: sp.solve, yieldNow });
    expect(sp.teams.length).toBe(6);
    expect(sp.teams.flat().some((m) => m.key === bad.key)).toBe(false);
  });

  it('a locked-only request equals a single solve', async () => {
    const slots: Slot[] = [{ locked: alt }, filler(101), filler(102), filler(103), filler(104), filler(105)];
    const sp = spy();
    const r = await autocomplete(req(slots), { solve: sp.solve, yieldNow });
    expect(sp.teams.length).toBe(1);
    const direct = solve(sp.teams[0], mcCombat, 10, quest, constants, { maxMs: 1000 });
    expect(r.results).toHaveLength(1);
    expect(r.results[0].solutions).toEqual(direct.solutions);
  });

  it('the support slot draws only from supportPool', async () => {
    const pool = [bat(200, 5000), bat(201, 50)];
    const slots: Slot[] = [{ locked: alt }, { free: true }, { support: true }, filler(101), filler(102), filler(103)];
    const sp = spy();
    await autocomplete(req(slots, { roster: roster.slice(0, 3), supportPool: pool }), { solve: sp.solve, yieldNow });
    expect(sp.teams.length).toBe(6);
    for (const t of sp.teams) {
      expect(pool).toContain(t[2]);
      expect(pool).not.toContain(t[1]);
    }
    expect(sp.teams[0][2].key).toBe('m200');
  });

  it('list slots try each listed member in turn, never one twice', async () => {
    const a = bat(300, 100), b = bat(301, 100), c = bat(302, 100);
    const slots: Slot[] = [{ locked: alt }, { pool: [a, b] }, { pool: [b, c] }, filler(101), filler(102), filler(103)];
    const sp = spy();
    const r = await autocomplete(req(slots, { roster: [] }), { solve: sp.solve, yieldNow });
    expect(sp.teams.map((t) => [t[1].key, t[2].key])).toEqual([['m300', 'm301'], ['m300', 'm302'], ['m301', 'm302']]);
    expect(r.triedTeams).toBe(3);
  });

  it('cancel stops early', async () => {
    const cancel = { cancelled: false };
    const r = await autocomplete(req(twoFree, { opts: { maxMs: 10_000, maxPerTeam: 1000, cancel, onSolution: () => { cancel.cancelled = true; } } }), { yieldNow });
    expect(r.triedTeams).toBe(1);
    expect(r.exhausted).toBe(false);
  });

  it('stops at the total maxMs', async () => {
    let t = 0;
    const r = await autocomplete(req(twoFree, { opts: { maxMs: 30, maxPerTeam: 1000 } }), { now: () => (t += 10), yieldNow });
    expect(r.triedTeams).toBeLessThan(66);
    expect(r.exhausted).toBe(false);
  });
});

describe('autocomplete event CEs (ceFill)', () => {
  const fillCes: CeFill = {
    roster: [{ ce: kaleidoscope, lv: 100, mlb: true }, { ce: kaleidoscope, lv: 30, mlb: false }],
    support: { ce: kaleidoscope, lv: 999, mlb: true },
  };
  it('equips auto picks only: supports the support CE, roster picks one owned copy each', async () => {
    const sp = spy();
    const slots: Slot[] = [{ locked: alt }, { free: true }, { free: true }, { support: true }, filler(102), filler(103)];
    const sup = [bat(60, 500)];
    await autocomplete(req(slots, { roster: roster.slice(0, 3), supportPool: sup, ceFill: fillCes }), { solve: sp.solve, yieldNow });
    expect(sp.teams.length).toBe(3);
    for (const t of sp.teams) {
      expect(t[0]).toBe(alt);
      expect([t[1].key.split('@')[1], t[1].ceLv, t[1].ceMlb]).toEqual(['0', 100, true]);
      expect([t[2].key.split('@')[1], t[2].ceLv, t[2].ceMlb]).toEqual(['1', 30, false]);
      // Level capped at the CE's max.
      expect([t[3].key, t[3].ceLv, t[3].ceMlb]).toEqual(['m60@s', kaleidoscope.atkGrowth.length, true]);
      expect(t[4].ce).toBeNull();
      // Every equipped key resolves to the same member.
      const base = new Map([...roster, ...sup].map((m) => [m.key, m]));
      for (const m of t.slice(1, 4)) expect(equippedMember(m.key, (k) => base.get(k), fillCes)).toEqual(m);
    }
  });
  it('more free slots than owned copies: the rest stay without a CE', async () => {
    const sp = spy();
    const slots: Slot[] = [{ locked: alt }, { free: true }, { free: true }, filler(101), filler(102), filler(103)];
    await autocomplete(req(slots, { roster: roster.slice(0, 2), ceFill: { roster: [fillCes.roster[0]], support: null } }), { solve: sp.solve, yieldNow });
    expect(sp.teams[0][1].ce).toBe(kaleidoscope);
    expect(sp.teams[0][2].ce).toBeNull();
    expect(sp.teams[0][2].key).not.toContain('@');
  });
  it('a key without suffix or with an unknown tag does not resolve', () => {
    expect(equippedMember('m1', () => roster[1], fillCes)).toBeNull();
    expect(equippedMember('m1@7', () => roster[1], fillCes)).toBeNull();
  });
});

describe('worker handleMessage', () => {
  const common = { mc: mcCombat, mcLv: 10, constants };
  const run = async (payload: SolvePayload | AutocompletePayload | HoldPayload) => {
    const out: OutMsg[] = [];
    await handleMessage({ type: 'solve', id: 7, payload }, (m) => out.push(m), { yieldNow });
    return out;
  };

  it('single team: streams solutions then done', async () => {
    const out = await run({ kind: 'team', team: [alt], quest, maxMs: 1000, ...common });
    expect(out.at(-1)?.type).toBe('done');
    expect(out.filter((m) => m.type === 'solution').length).toBeGreaterThan(0);
    expect(out.every((m) => m.id === 7)).toBe(true);
  });

  it('autocomplete: solutions carry the team keys', async () => {
    const out = await run({ kind: 'autocomplete', slots: twoFree, roster: roster.slice(0, 3), supportPool: [], quest, maxMs: 1000, maxPerTeam: 200, ...common });
    const done = out.at(-1)!;
    expect(done.type === 'done' && 'triedTeams' in done.result && done.result.triedTeams).toBe(3);
    const sol = out.find((m) => m.type === 'solution');
    expect(sol?.type === 'solution' && sol.team?.length).toBe(6);
  });

  it('cancel between combinations', async () => {
    const out: OutMsg[] = [];
    const p = handleMessage({ type: 'solve', id: 8, payload: { kind: 'autocomplete', slots: twoFree, roster, supportPool: [], quest, maxMs: 10_000, maxPerTeam: 200, ...common } },
      (m) => out.push(m), { yieldNow: () => new Promise((r) => setTimeout(r, 0)) });
    await handleMessage({ type: 'cancel', id: 8 }, () => {});
    await p;
    const done = out.at(-1)!;
    expect(done.type === 'done' && 'triedTeams' in done.result && done.result.triedTeams).toBe(1);
  });

  it('hold: the 4-turn search says why a wave cannot be left alive', async () => {
    const enemy = { deck: 'enemy', deckId: 1, name: 'Boss', hp: 1000, svt: { className: 'saber', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 },
      skills: { skill1: { functions: [{ funcType: 'addState', funcTargetType: 'self', funcTargetTeam: 'enemy', buffs: [{ type: 'guts' }], svals: [{ Value: 1 }] }] } } };
    const rawQuest = { stages: [{ wave: 1, enemies: [enemy] }] } as unknown as RawQuest;
    const out = await run({ kind: 'hold', teams: [[alt]], rawQuest, maxMs: 100, ...common });
    expect(out).toMatchObject([{ type: 'holdDone', result: { exhausted: true, blocked: [{ wave: 0, why: { name: 'Boss', what: 'revive' } }] } }]);
  });
  it('unsupported quest: error with reasons', async () => {
    const rawQuest = { stages: [{ wave: 1, call: [{}], enemies: [] }] } as unknown as RawQuest;
    const out = await run({ kind: 'team', team: [alt], rawQuest, maxMs: 100, ...common });
    expect(out).toHaveLength(1);
    expect(out[0].type === 'error' && out[0].reasons).toEqual(['wave 1: call deck']);
  });
});

describe('autocomplete cache (earlier runs)', () => {
  it('a cached team is not solved again, its solutions are reported, new complete solves are added', async () => {
    const first = spy();
    const cache = new Map<string, readonly Solution[]>();
    const r1 = await autocomplete(req(twoFree, { cache }), { solve: first.solve, yieldNow });
    expect(cache.size).toBe(r1.triedTeams);
    const second = spy();
    const seen: unknown[] = [];
    const r2 = await autocomplete(req(twoFree, { cache, opts: { maxMs: 10_000, maxPerTeam: 1000, onSolution: (s) => seen.push(s) } }), { solve: second.solve, yieldNow });
    expect(second.teams.length).toBe(0);
    expect(r2.triedTeams).toBe(r1.triedTeams);
    expect(r2.results.map((x) => x.solutions)).toEqual(r1.results.map((x) => x.solutions));
    expect(seen.length).toBe(r1.results.reduce((a, x) => a + x.solutions.length, 0));
  });
});

it('list slots never give a team with two supports', async () => {
  const own = bat(60, 100), friendA = bat(61, 100), friendB = bat(62, 100);
  const slots: Slot[] = [{ locked: alt }, { pool: [own, friendA] }, { pool: [friendB, bat(63, 100)] }];
  const sp = spy();
  await autocomplete(req(slots, { supportKeys: [friendA.key, friendB.key] }), { solve: sp.solve, yieldNow });
  expect(sp.teams.map((t) => t.slice(1).map((m) => m.key))).toEqual([['m60', 'm62'], ['m60', 'm63'], ['m61', 'm63']]);
});
