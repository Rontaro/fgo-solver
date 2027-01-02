import { describe, it, expect } from 'vitest';
import type { CompactMC, CompactServant, Effect, EffectKind, TargetKind } from '../data/types';
import type { Enemy, Quest, TeamMember, Buff } from '../engine/state';
import { altria, castoria as castoriaFull, siegfried, kaleidoscope, mcCombat, prisonRuins, constants, member } from '../engine/test-helpers';
import { Keep, solve, replay, simulate, type Solution, type SolveOptions } from './solve';
import { bruteMinActions } from './brute-reference';
import { initBattle, endTurn, nextWave } from '../engine/state';
import { fireNp } from '../engine/np';
import arashRaw from '../../test/fixtures/arash.json';
import chenGongRaw from '../../test/fixtures/chen-gong.json';
import { compactServant } from '../data/compact';
// These tests predate support NPs: Castoria (and what is built from her) without
// her party ATK up NP (CompactServant.supportNp), as they were written.
const castoria = { ...castoriaFull, supportNp: undefined };

// Stats output only with SOLVER_LOG=1 (like the engine benchmark's BENCH=1).
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const log: (...a: unknown[]) => void = env.SOLVER_LOG ? console.log : () => {};

const fill = (value: number, turns = -1, count = -1) => Array.from({ length: 10 }, () => ({ value, turns, count }));
const eff = (kind: EffectKind, target: TargetKind, value: number, turns = -1): Effect => ({ kind, target, lv: fill(value, turns) });
const skill = (num: 1 | 2 | 3, cd: number, ...effects: Effect[]) => ({ num, cooldown: Array(10).fill(cd), effects });
const enemy = (hp: number, traits: number[] = []): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits, tdRate: 900 });
const quest = (...hps: number[][]): Quest => ({ waves: hps.map((w) => w.map((hp) => enemy(hp))) });
// Trait 1172 makes Castoria S3 (powerUp vs 1172) relevant for Altria.
const humanoidQuest = (...hps: number[][]): Quest => ({ waves: hps.map((w) => w.map((hp) => enemy(hp, [1172]))) });

// Synthetic gauge battery: S1 ptOne 50%, S2 ptAll 30%, S3 ptOne 30%. No damaging NP.
const battery: CompactServant = {
  ...castoria, id: 9001, name: 'Battery', passives: [], np: null,
  skills: [
    skill(1, 7, eff('gainNp', 'ptOne', 5000)),
    skill(2, 7, eff('gainNp', 'ptAll', 3000)),
    skill(3, 7, eff('gainNp', 'ptOne', 3000)),
  ],
};
// Synthetic MC with three useful skills: party atk up, ptOne 20% charge, order change.
const mc3: CompactMC = {
  id: 9002, name: 'Test MC', unsupported: [],
  skills: [
    { num: 1, cooldown: Array(10).fill(10), effects: [eff('atkUp', 'ptAll', 300, 1)] },
    { num: 2, cooldown: Array(10).fill(10), effects: [eff('gainNp', 'ptOne', 2000)] },
    { num: 3, cooldown: Array(10).fill(10), effects: [{ kind: 'orderChange', target: 'orderChange', lv: fill(1) }] },
  ],
};

const altK = (key = 'alt') => member(altria, key, { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true });
const cas = (key: string) => member(castoria, key, { npLv: 1 });

/** Every solution must replay to a clear, and no single skill/MC step may be removable. */
function checkSolutions(team: TeamMember[], mc: CompactMC, q: Quest, sols: Solution[]) {
  for (const sol of sols) {
    const margins = replay(team, mc, 10, q, constants, sol);
    expect(margins).toEqual(sol.margins);
    margins.forEach((m) => expect(m).toBeGreaterThanOrEqual(1));
    expect(sol.turns).toHaveLength(q.waves.length);
    expect(sol.actions).toBe(sol.turns.flat().filter((s) => s.kind !== 'np').length);
    sol.turns.forEach((turn, t) => turn.forEach((st, i) => {
      if (st.kind === 'np') return;
      const cut = sol.turns.map((x, j) => (j === t ? x.filter((_, k) => k !== i) : x));
      expect(simulate(team, mc, 10, q, constants, cut).ok, `step ${t}:${i} is removable`).toBe(false);
    }));
  }
  for (let i = 1; i < sols.length; i++) expect(sols[i - 1].actions).toBeLessThanOrEqual(sols[i].actions);
}

const run = (team: TeamMember[], mc: CompactMC, q: Quest, opts: Partial<SolveOptions> = {}) =>
  solve(team, mc, 10, q, constants, { maxMs: 10_000, ...opts });

describe('solve: trivial quest', () => {
  const team = [altK(), cas('cas'), member(battery, 'bat')];
  const q = quest([5000], [5000], [5000]);
  const r = run(team, mcCombat, q);

  it('finds solutions and exhausts the search', () => {
    expect(r.solutions.length).toBeGreaterThan(0);
    expect(r.exhausted).toBe(true);
    expect(r.best).toBeNull();
  });
  it('solutions replay, are minimal and sorted', () => checkSolutions(team, mcCombat, q, r.solutions));
  it('the best solution fires Altria every turn and uses exactly the needed charge', () => {
    const best = r.solutions[0];
    for (const turn of best.turns) expect(turn.filter((s) => s.kind === 'np')).toEqual([{ kind: 'np', unit: 'alt' }]);
    expect(best.turns[0]).toEqual([{ kind: 'np', unit: 'alt' }]); // Kaleidoscope alone fires turn 1
    // 20% left after each NP: 80% needed on turns 2 and 3; the cheapest covers it with 2 + 3 skills at most.
    expect(best.actions).toBeLessThanOrEqual(5);
    expect(best.usesSwap).toBe(false);
  });
  it('onSolution sees every solution and maxSolutions stops early', () => {
    const got: Solution[] = [];
    const r1 = run(team, mcCombat, q, { onSolution: (s) => got.push(s), maxSolutions: 1 });
    expect(got).toHaveLength(1);
    expect(r1.solutions).toEqual(got);
    expect(r1.exhausted).toBe(false);
  });
});

describe('solve: impossible quest', () => {
  const team = [altK(), cas('cas'), member(battery, 'bat')];
  const q = quest([5000], [5000], [10_000_000]);
  const r = run(team, mcCombat, q);
  it('no solution, exhausted, best partial on wave 3 short of damage', () => {
    expect(r.solutions).toEqual([]);
    expect(r.exhausted).toBe(true);
    // The damage bound already rules wave 3 out at the start.
    expect(r.best).toMatchObject({ wave: 3, turn: 3, reason: 'out of reach even with every remaining buff' });
    expect(r.best!.missingDamagePct).toBeGreaterThan(0.9);
    expect(r.best!.missingDamagePct).toBeLessThan(1);
  });
  it('without prunes the search fires on wave 3 and reports the shortfall of the best attempt', () => {
    const r2 = run(team, mcCombat, q, { prune: false });
    expect(r2.solutions).toEqual([]);
    expect(r2.exhausted).toBe(true);
    expect(r2.best).toMatchObject({ wave: 3, turn: 3, reason: 'not enough damage' });
    // The bound is optimistic: it never claims less missing damage than a real attempt.
    expect(r.best!.missingDamagePct!).toBeLessThanOrEqual(r2.best!.missingDamagePct!);
  });
  it('no charge at all: gaugeShort on wave 1', () => {
    const r2 = run([member(altria, 'alt'), cas('cas')], mcCombat, quest([5000], [5000], [5000]));
    expect(r2.solutions).toEqual([]);
    // Altria S3 + Castoria S1 + S2 give 80%; the MC gives nothing: 20% short (19% fills it: charge).
    expect(r2.best).toMatchObject({ wave: 1, turn: 1, reason: 'no NP charged', gaugeShort: 1900 });
  });
});

describe('solve: Prison Ruins (real data)', () => {
  // Altria NP5 + Kaleidoscope MLB, own Castoria + support Castoria (both NP1, skills 10).
  const team = [altK(), cas('cas'), cas('cas-sup')];
  const r = run(team, mcCombat, prisonRuins);
  it('results are consistent with replay', () => {
    log('Prison Ruins:', JSON.stringify({
      solutions: r.solutions.length, exhausted: r.exhausted, best: r.best, stats: r.stats,
      first: r.solutions[0] && { turns: r.solutions[0].turns, margins: r.solutions[0].margins },
    }));
    expect(r.exhausted).toBe(true);
    checkSolutions(team, mcCombat, prisonRuins, r.solutions);
    if (r.solutions.length === 0) expect(r.best!.wave).toBeGreaterThanOrEqual(1);
  });
  it('the full search without prunes agrees', () => {
    const off = run(team, mcCombat, prisonRuins, { prune: false });
    log('Prison Ruins, no prunes:', JSON.stringify({ solutions: off.solutions.length, best: off.best, stats: off.stats }));
    expect(off.exhausted).toBe(true);
    expect(off.solutions.length > 0).toBe(r.solutions.length > 0);
    checkSolutions(team, mcCombat, prisonRuins, off.solutions);
  });
});

describe('solve: prunes keep the best solutions', () => {
  // Small enough to search without the bounds and dominance prunes, with an order change.
  const team = [altK(), cas('cas'), member(battery, 'bat'), member(siegfried, 'sieg'), cas('cas-sup')];
  const cases: [string, Quest][] = [
    ['feasible', quest([20000, 20000], [30000, 30000], [60000])],
    ['tight', quest([25000, 25000], [35000, 35000], [75000])],
  ];
  for (const [name, q] of cases) {
    it(name, () => {
      const on = run(team, mcCombat, q);
      const off = run(team, mcCombat, q, { prune: false, maxMs: 60_000 });
      log(`prune check ${name}:`, JSON.stringify({ on: on.stats, off: off.stats, nOn: on.solutions.length, nOff: off.solutions.length }));
      expect(on.exhausted && off.exhausted).toBe(true);
      // The prunes under test did fire.
      expect(on.stats.delayPrunes).toBeGreaterThan(0);
      expect(on.stats.boundPrunes).toBeGreaterThan(0);
      expect(on.solutions.length > 0).toBe(off.solutions.length > 0);
      if (off.solutions.length) {
        expect(on.solutions[0].actions).toBe(off.solutions[0].actions);
        expect(Math.min(...on.solutions[0].margins)).toBeGreaterThanOrEqual(1);
      }
      checkSolutions(team, mcCombat, q, on.solutions);
      checkSolutions(team, mcCombat, q, off.solutions);
    }, 120_000);
  }
});

describe('solve: the bound counts what support NPs give', () => {
  // Castoria's NP: party ATK up, wanted for the last wave.
  const castoriaNp = member(castoriaFull, 'cas', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true });
  const team = [altK(), castoriaNp, member(battery, 'bat')];
  const q = (hp: number) => humanoidQuest([1000], [hp]);
  const clears = (hp: number, over: Partial<SolveOptions> = {}, t = team) => run(t, mc3, q(hp), { maxSolutions: 1, maxMs: 20_000, ...over }).solutions.length > 0;
  /** The most HP (roughly) the team clears. */
  const most = (over: Partial<SolveOptions>, t = team) => { let lo = 1000, hi = 400_000; while (hi - lo > 6000) { const mid = (lo + hi) >> 1; if (clears(mid, over, t)) lo = mid; else hi = mid; } return lo; };
  it('reaches as far as the search without bounds, further than without her NP', () => {
    const free = most({ prune: false }), plain = most({}, [altK(), member(castoria, 'cas', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member(battery, 'bat')]);
    expect(most({})).toBe(free);
    expect(free).toBeGreaterThan(plain * 1.05);
  }, 60_000);
  it('a buff that comes again at every turn end counts once per end', () => {
    // As Tametomo S3: NP damage +20% at the end of each turn.
    const grower: CompactServant = { ...altria, id: 9003, skills: [...altria.skills.slice(0, 2), skill(3, 7, { ...eff('npDmgUp', 'self', 200, 5), deferred: { at: 'turnEnd', turns: 5 } })] };
    const t = [member(grower, 'g', { npLv: 1, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member(siegfried, 'sieg', { npLv: 1, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member(battery, 'bat')];
    // 97k is as far as one +20% goes, 107k what the two turn ends give.
    const r = run(t, mc3, humanoidQuest([1000], [1000], [102_000]), { maxSolutions: 1, maxMs: 20_000 });
    expect(r.solutions).toHaveLength(1);
    checkSolutions(t, mc3, humanoidQuest([1000], [1000], [102_000]), r.solutions);
  }, 60_000);
});

describe('solve: performance and cancellation', () => {
  // 6 members: Altria + 2 Castoria in front (9 relevant skills: trait 1172 makes
  // Castoria S3 count), 3 MC skills (atk, charge, order change), 3 in the back.
  const team = [
    altK(), cas('cas'), cas('cas-sup'),
    member(siegfried, 'sieg'), member(altria, 'alt2', { npLv: 5 }), member(battery, 'bat'),
  ];
  // Wave 3 just out of reach: the damage bound passes at the start (only a
  // full search shows it), so this is close to the worst case.
  const hard = humanoidQuest([30000, 30000, 30000], [60000, 60000, 60000], [200000]);

  it('exhausts a near-threshold impossible quest in under 5 s', () => {
    const r = run(team, mc3, hard, { maxMs: 5000 });
    log('perf (impossible):', JSON.stringify(r.stats), JSON.stringify(r.best));
    expect(r.exhausted).toBe(true);
    expect(r.solutions).toEqual([]);
    expect(r.best!.wave).toBe(3);
    expect(r.stats.ms).toBeLessThan(5000);
  });
  it('finds solutions on a feasible version in under 5 s', () => {
    const q = humanoidQuest([30000, 30000, 30000], [60000, 60000, 60000], [150000]);
    const r = run(team, mc3, q, { maxMs: 5000, maxSolutions: 20 });
    log('perf (feasible):', JSON.stringify(r.stats), r.solutions.length, 'solutions; best', JSON.stringify(r.solutions[0]));
    expect(r.solutions.length).toBeGreaterThan(0);
    expect(r.stats.ms).toBeLessThan(5000);
    checkSolutions(team, mc3, q, r.solutions);
  });
  it('cancel.cancelled stops the search quickly', () => {
    const t0 = performance.now();
    const r = run(team, mc3, hard, { cancel: { cancelled: true } });
    expect(r.exhausted).toBe(false);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(r.stats.nodes).toBeLessThan(1000);
  });
  it('cancelling from onSolution stops at once', () => {
    const cancel = { cancelled: false };
    const q = humanoidQuest([30000, 30000, 30000], [60000, 60000, 60000], [150000]);
    const r = run(team, mc3, q, { cancel, onSolution: () => { cancel.cancelled = true; } });
    expect(r.exhausted).toBe(false);
    expect(r.solutions.length).toBeLessThanOrEqual(2);
  });
  it('out of time after the first pass (no support NPs): not every line was tried', () => {
    const q = humanoidQuest([30000], [60000], [9_000_000]), two = [altK(), member(castoriaFull, 'cas')];
    expect([run(two, mc3, q, { maxMs: 0 }), run(two, mc3, q)].map((r) => [r.exhausted, r.solutions.length])).toEqual([[false, 0], [true, 0]]);
  });
  it('maxMs bounds the run time', () => {
    const t0 = performance.now();
    const r = run(team, mc3, hard, { maxMs: 30 });
    expect(r.exhausted).toBe(false);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe('solve: a search that goes on from where it stopped (Keep)', () => {
  const team = [altK(), cas('cas'), cas('cas-sup'), member(battery, 'bat')];
  const wide = [altK(), cas('cas'), cas('cas-sup'), member(siegfried, 'sieg'), member(altria, 'alt2', { npLv: 5 }), member(battery, 'bat')];
  it.each([['feasible', team, 150000], ['just out of reach', wide, 200000], ['two attackers in the back', wide, 175000]])('%s: stopped again and again, it ends like the whole search', (_, who, hp) => {
    const q = humanoidQuest([30000, 30000, 30000], [60000, 60000, 60000], [hp]);
    const whole = run(who, mc3, q, { maxMs: 20_000 });
    expect(whole.exhausted).toBe(true);
    const keep = new Keep(), found = new Set<string>();
    let r = whole, runs = 0, nodes = 0;
    do {
      let polls = 0;
      // Asked once every some hundred nodes: each run is cut after a few (the passes ask too).
      r = run(who, mc3, q, { keep, cancel: { get cancelled() { return ++polls > 8; } }, onSolution: (s) => found.add(JSON.stringify(s.turns)) });
      nodes += r.stats.nodes;
    } while (!r.exhausted && ++runs < 5000);
    log('resumed:', runs, 'runs', nodes, 'nodes instead of', whole.stats.nodes, 'solutions', found.size, whole.solutions.length);
    expect(runs).toBeGreaterThan(3);
    expect(r.exhausted).toBe(true);
    // Nothing is lost. The order the turns are gone on from depends on where it stopped, and so which of several lines
    // as good is kept: for each line of the whole search, one that uses no more skills on any of its turns.
    const turns = [...found].map((x) => JSON.parse(x) as Solution['turns']), spent = (x: Solution['turns']) => x.map((t) => t.filter((s) => s.kind !== 'np').length);
    expect(whole.solutions.filter((s) => !turns.some((x) => spent(x).every((n, i) => n <= spent(s.turns)[i]!)))).toEqual([]);
    expect(turns.every((x) => simulate(who, mc3, 10, q, constants, x).ok)).toBe(true);
    expect(Math.min(...turns.map((x) => x.flat().filter((s) => s.kind !== 'np').length))).toBe(Math.min(...whole.solutions.map((s) => s.actions)));
    if (!whole.solutions.length) expect(r.best).toEqual(whole.best);
  }, 60_000);
  it.each([['feasible', team, 150000], ['just out of reach', wide, 200000]])('%s: three searches with a part of the first turn each are together the whole one', (_, who, hp) => {
    const q = humanoidQuest([30000, 30000, 30000], [60000, 60000, 60000], [hp]), whole = run(who, mc3, q, { maxMs: 20_000 });
    const parts = [0, 1, 2].map((i) => run(who, mc3, q, { maxMs: 20_000, part: { i, n: 3 } })), turns = parts.flatMap((r) => r.solutions.map((s) => s.turns));
    expect(parts.every((r) => r.exhausted)).toBe(true);
    const spent = (x: Solution['turns']) => x.map((t) => t.filter((s) => s.kind !== 'np').length);
    expect(whole.solutions.filter((s) => !turns.some((x) => spent(x).every((n, i) => n <= spent(s.turns)[i]!)))).toEqual([]);
    expect(turns.length > 0).toBe(whole.solutions.length > 0);
    // None does all the work; one without a line goes on with the support NPs, which the whole search had no need of.
    log('parts:', parts.map((r) => r.stats.nodes), 'nodes instead of', whole.stats.nodes);
    if (!whole.solutions.length) for (const r of parts) expect(r.stats.nodes).toBeLessThan(whole.stats.nodes);
  }, 60_000);
});

// --- brute-force reference -------------------------------------------------

// MC for the reference comparisons: party atk up, ptOne 20%, order change.
const mcB: CompactMC = {
  id: 9003, name: 'Brute MC', unsupported: [],
  skills: [
    { num: 1, cooldown: Array(10).fill(5), effects: [eff('atkUp', 'ptAll', 200, 1)] },
    { num: 2, cooldown: Array(10).fill(5), effects: [eff('gainNp', 'ptOne', 2000)] },
    { num: 3, cooldown: Array(10).fill(10), effects: [{ kind: 'orderChange', target: 'orderChange', lv: fill(1) }] },
  ],
};
const supp = (id: number, ...skills: ReturnType<typeof skill>[]): CompactServant =>
  ({ ...castoria, id, name: 'S' + id, passives: [], np: null, skills });

/** Solver (prunes on) vs brute force: same feasibility and minimum action count. */
function againstBrute(team: TeamMember[], q: Quest, mc: CompactMC = mcB): number {
  const t0 = performance.now();
  const b = bruteMinActions(team, mc, 10, q, constants);
  const t1 = performance.now();
  const r = run(team, mc, q, { maxMs: 20_000 });
  log('brute', b, Math.round(t1 - t0), 'ms; solver', r.solutions[0]?.actions, Math.round(r.stats.ms), 'ms', JSON.stringify(r.stats));
  expect(r.exhausted).toBe(true);
  expect(r.stats.replayFailures).toBe(0);
  expect(r.solutions[0]?.actions ?? Infinity).toBe(b);
  checkSolutions(team, mc, q, r.solutions);
  return b;
}

describe('solve: regressions', () => {
  it('fewest actions is exact on the forced last turn (one full charge beats two halves)', () => {
    const bat = supp(9101, skill(1, 7, eff('gainNp', 'ptOne', 10000)), skill(2, 7, eff('gainNp', 'ptAll', 5000)),
      skill(3, 7, eff('gainNp', 'ptOne', 5000)));
    const team = [member({ ...altria, skills: [] }, 'alt', { npLv: 5 }), member(bat, 'bat')];
    const q = quest([1000]);
    for (const prune of [true, false]) {
      const r = run(team, mcCombat, q, { prune });
      expect(r.solutions[0].actions).toBe(1);
      expect(r.solutions[0].turns[0][0]).toMatchObject({ kind: 'skill', unit: 'bat', num: 1, target: 'alt' });
    }
    expect(againstBrute(team, q, mcCombat)).toBe(1);
  });
  it('a skill with a demerit is never forced on the last turn (party ATK up + NP seal)', () => {
    const bat = supp(9111, skill(1, 7, eff('gainNp', 'ptOne', 10000)), skill(2, 7, eff('atkUp', 'ptAll', 100, 1), eff('sealNp', 'ptAll', 1, 1)));
    const team = [member({ ...altria, skills: [] }, 'alt', { npLv: 5 }), member(bat, 'bat')];
    const q = quest([1000]);
    const r = run(team, mcCombat, q);
    expect(r.solutions[0].actions).toBe(1);
    expect(r.solutions[0].turns[0]).not.toContainEqual(expect.objectContaining({ unit: 'bat', num: 2 }));
    expect(againstBrute(team, q, mcCombat)).toBe(1);
  });
  it('a self NP loss demerit is paid: the charge must cover it', () => {
    // S1: 100% charge then -50% (demerit): useless alone; S2 adds the missing 50%.
    const bat = supp(9112, skill(1, 7, eff('gainNp', 'ptOne', 10000), eff('lossNp', 'ptOne', 5000)), skill(2, 7, eff('gainNp', 'ptOne', 5000)));
    const team = [member({ ...altria, skills: [] }, 'alt', { npLv: 5 }), member(bat, 'bat')];
    expect(againstBrute(team, quest([1000]), mcCombat)).toBe(2);
  });
  it('Arash dies with his NP; the back-line unit takes his slot next turn', () => {
    const arash = compactServant(arashRaw as any);
    expect(arash.np?.unsupported).toBeUndefined();
    expect(arash.np?.extra).toContainEqual(expect.objectContaining({ kind: 'selfDeath', target: 'self' }));
    // Wave 1: Arash (Kaleidoscope) clears; waves 2-3: Altria from the back,
    // charged by the battery (S1 100% on turn 2, S2 100% on turn 3).
    const bat = supp(9121, skill(1, 7, eff('gainNp', 'ptOne', 10000)), skill(2, 7, eff('gainNp', 'ptOne', 10000)));
    const team = [
      member(arash, 'arash', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member(bat, 'bat'),
      member({ ...altria, skills: [] }, 'alt', { npLv: 5 }),
    ];
    const q = quest([1000], [1000], [1000]);
    // Arash is front slot 1 (index 0), Altria the first back unit: no third front member.
    const full = [team[0], team[1], member(bat, 'bat2'), team[2]];
    const r = run(full, mcCombat, q);
    expect(r.solutions.length).toBeGreaterThan(0);
    checkSolutions(full, mcCombat, q, r.solutions);
    const sol = r.solutions[0];
    expect(sol.turns[0]).toContainEqual({ kind: 'np', unit: 'arash' });
    expect(sol.turns[1]).toContainEqual({ kind: 'np', unit: 'alt' });
    expect(sol.usesSwap).toBe(false);
  });
  it('Chen Gong sacrifices the first other ally on the field; the back line refills it', () => {
    const chen = compactServant(chenGongRaw as any);
    expect(chen.np?.unsupported).toBeUndefined();
    expect(chen.np?.extra).toContainEqual(expect.objectContaining({ kind: 'allyDeath' }));
    const bat = supp(9131, skill(1, 7, eff('gainNp', 'ptOne', 10000)), skill(2, 7, eff('gainNp', 'ptOne', 10000)));
    // Chen Gong (Kaleidoscope) clears wave 1 and sacrifices 'fodder' (slot 2);
    // Altria enters from the back and clears waves 2-3 with the battery.
    const full = [
      member(chen, 'chen', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }),
      member(supp(9132), 'fodder'), member(bat, 'bat'), member({ ...altria, skills: [] }, 'alt', { npLv: 5 }),
    ];
    const q = quest([1000], [1000], [1000]);
    const r = run(full, mcCombat, q);
    expect(r.solutions.length).toBeGreaterThan(0);
    checkSolutions(full, mcCombat, q, r.solutions);
    expect(r.solutions[0].turns[0]).toContainEqual({ kind: 'np', unit: 'chen' });
    // Engine: after his NP the fodder's slot is empty; next turn Altria takes it.
    const s0 = initBattle(full, mcCombat, 10, q, constants);
    const after = fireNp(s0, 'chen').state;
    expect(after.front.map((u) => u?.key ?? null)).toEqual(['chen', null, 'bat']);
    const next = nextWave(endTurn(after), q, constants);
    expect(next.front.map((u) => u?.key ?? null)).toEqual(['chen', 'alt', 'bat']);
  });
  it('shortenSkill moves come last whatever the slot order', () => {
    const C = supp(9201, skill(1, 3, eff('gainNp', 'ptOne', 5000)));
    const H = supp(9202, skill(1, 9, eff('gainNp', 'ptAll', 5000), eff('shortenSkill', 'ptAll', 2)));
    const alt: CompactServant = { ...altria, skills: [altria.skills[2]] }; // S3: self 30%
    const q = quest([1000], [1000]);
    for (const order of [['C', 'H'], ['H', 'C']]) {
      const team = [...order.map((k) => member(k === 'C' ? C : H, k)), member(alt, 'alt', { npLv: 5 })];
      const r = run(team, mcCombat, q);
      expect(r.solutions.length, order.join(',')).toBeGreaterThan(0);
      // Turn 2 needs C again: H's shorten must come after C's use on turn 1.
      expect(r.solutions[0].turns[1]).toContainEqual({ kind: 'skill', unit: 'C', num: 1, target: 'alt' });
    }
  });
});

describe('solve: targeted cases against brute force', () => {
  it('npGainUp on an arts NP carries charge to the next turn', () => {
    // Arts AoE with 3 hits on 2 enemies: ~21% refund, ~84% under +300% NP gain;
    // with S2's 30% only the buffed refund refills the bar for turn 2.
    const arts: CompactServant = { ...altria, id: 9301, skills: [], np: { ...altria.np!, card: 'arts', hits: [33, 33, 34], extra: [] } };
    const s = supp(9302, skill(1, 7, eff('npGainUp', 'ptAll', 3000, 3)), skill(2, 7, eff('gainNp', 'ptOne', 3000)));
    const team = [member(arts, 'arts', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member(s, 's')];
    const q = quest([3000, 3000], [3000, 3000]);
    expect(againstBrute(team, q)).toBeLessThan(Infinity);
    // Without the NP gain buff the refund is too small.
    const noGain = supp(9303, skill(2, 7, eff('gainNp', 'ptOne', 3000)));
    expect(againstBrute([team[0], member(noGain, 's')], q)).toBe(Infinity);
  });
  it('a vs-trait buff that only matters on wave 3', () => {
    // Altria starts at 100% and refills 20% per NP: S1 and S2 give the next two bars.
    const s = supp(9311, skill(1, 7, eff('gainNp', 'ptOne', 8000)), skill(2, 7, eff('gainNp', 'ptOne', 8000)),
      skill(3, 7, { ...eff('powerUp', 'ptOne', 1000, 3), opTraits: [77] }));
    const team = [member({ ...altria, skills: [] }, 'alt', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member(s, 's')];
    const q: Quest = { waves: [[enemy(10000)], [enemy(10000)], [enemy(35000, [77])]] };
    expect(againstBrute(team, q)).toBeLessThan(Infinity);
    // Without the trait the same wave 3 is out of reach.
    expect(againstBrute(team, { waves: [[enemy(10000)], [enemy(10000)], [enemy(35000)]] })).toBe(Infinity);
  });
  it('a cooldown-2 skill is used on turns 1 and 3', () => {
    // Altria starts empty: S1 (100%, cooldown 2) on turns 1 and 3, S2 (80%) on turn 2.
    const s = supp(9321, skill(1, 2, eff('gainNp', 'ptOne', 10000)), skill(2, 7, eff('gainNp', 'ptOne', 8000)));
    const team = [member({ ...altria, skills: [] }, 'alt', { npLv: 5 }), member(s, 's')];
    expect(againstBrute(team, quest([5000], [5000], [5000]))).toBe(3);
  });
  it('NP regeneration is used on the turn it needs, not put off because it changed nothing there', () => {
    // B needs both turn ends of S1 (10% each) next to S3's 60% and the MC's 20%: S1 on turn 1 only.
    const shot: CompactServant = { ...altria, id: 9325, skills: [], np: { ...altria.np!, extra: [] } };
    const s = supp(9326, skill(1, 7, eff('regainNp', 'ptAll', 1000, 3)), skill(2, 7, eff('gainNp', 'ptOne', 10000)), skill(3, 7, eff('gainNp', 'ptOne', 6000)));
    const team = [member(shot, 'a', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }), member({ ...shot, id: 9327 }, 'b', { npLv: 5 }), member(s, 's')];
    expect(againstBrute(team, quest([5000], [5000], [5000]))).toBe(4);
  });
  it('the enemy an AoE NP puts its debuff on is chosen (Yamato Takeru)', () => {
    const shot: CompactServant = { ...altria, id: 9328, skills: [], np: { ...altria.np!, extra: [{ ...eff('cardResDown', 'enemy', 500, 1), cards: ['buster'], pre: true }] } };
    const team = [member(shot, 'a', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true })];
    const dealt = 1e9 - fireNp(initBattle(team, mcCombat, 10, quest([1000, 1e9]), constants), 'a').state.enemies[1].hp;
    const q = quest([1000, Math.floor(dealt * 1.2)]);
    expect(againstBrute(team, q)).toBe(0);
    expect(run(team, mcB, q).solutions[0].turns[0]).toEqual([{ kind: 'np', unit: 'a', targetIndex: 1 }]);
  });
  it.each(['mark', 'sealSkill'] as const)('a skill that needs a trait another one gives (%s) comes after it (Tezcatlipoca S3, S1; Cnoc na Riabh S2, S1)', (kind) => {
    const shot: CompactServant = { ...altria, id: 9341, skills: [], np: { ...altria.np!, extra: [] } };
    const s = supp(9342, skill(1, 7, { ...eff('gainNp', 'ptAll', 10000), holderTraits: [2873] }), skill(2, 7, { ...eff(kind, 'ptOther', 1, 3), buffTraits: [2873] }));
    // Not against the brute force: it plays the skills in list order.
    expect(run([member(shot, 'a', { npLv: 5 }), member(s, 's')], mcB, quest([5000])).solutions[0]?.actions).toBe(2);
  });
  it('the unit swapped out is charged first and comes back when another one dies (Arash)', () => {
    // A's S1 charges B and C; B or C goes out for S, who charges A; A dies firing
    // and the one that went out, first in line, is back at 100%. Wave 1 needs A's NP,
    // wave 2 both of the others'.
    const swapOnly: CompactMC = { ...mcB, id: 9343, skills: [mcB.skills[2]] };
    const shot: CompactServant = { ...altria, id: 9344, skills: [], np: { ...altria.np!, extra: [] } };
    const arash: CompactServant = { ...shot, id: 9345, skills: [skill(1, 7, eff('gainNp', 'ptOther', 10000))], np: { ...shot.np!, mult: shot.np!.mult.map((x) => x.map((v) => v * 3)), extra: [eff('selfDeath', 'self', 1)] } };
    const s = supp(9346, skill(1, 7, eff('gainNp', 'ptOne', 10000)));
    const team = [member(arash, 'a', { npLv: 5 }), member(shot, 'b', { npLv: 5 }), member({ ...shot, id: 9347 }, 'c', { npLv: 5 }), member(s, 's')];
    const dealt = 1e9 - fireNp(initBattle([member(shot, 'b', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true })], swapOnly, 10, quest([1e9]), constants), 'b').state.enemies[0].hp;
    const q = quest([Math.floor(dealt * 2.5)], [Math.floor(dealt * 1.2)]);
    const r = run(team, swapOnly, q);
    expect(r.solutions[0]?.actions).toBe(3);
    checkSolutions(team, swapOnly, q, r.solutions);
  });
  it('an NP that charges its allies', () => {
    const charger: CompactServant = { ...altria, id: 9331, skills: [],
      np: { ...altria.np!, extra: [eff('gainNp', 'ptOther', 5000)] } };
    const s = supp(9332, skill(1, 7, eff('gainNp', 'ptOne', 10000)));
    const team = [
      member(charger, 'ch', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }),
      member({ ...altria, id: 9333, skills: [] }, 'alt', { npLv: 5 }), member(s, 's'),
    ];
    // Wave 2 needs both NPs: S1 refills the charger, whose extra then tops
    // Altria up from 50% to 100% in the same turn.
    expect(againstBrute(team, quest([5000], [5000, 5000, 40000]))).toBe(1);
  });
  it('NP chain: the 2nd NP of a turn fires at OC2, the 3rd at OC3, and both are needed', () => {
    // NP1 shooters at 100% (OC1 by gauge); damage multiplier 1x / 2x / 3x at OC1 / OC2 / OC3.
    const ocNp = { ...altria.np!, extra: [], mult: [2000, 4000, 6000, 6000, 6000].map((v) => Array(5).fill(v)) };
    const sh = (id: number, key: string) => member({ ...altria, id, skills: [], np: ocNp }, key, { npLv: 1, ce: kaleidoscope, ceLv: 100, ceMlb: true });
    const d1 = fireNp(initBattle([sh(9351, 'a')], mcCombat, 10, quest([1e9]), constants), 'a').minMargin * 1e9;
    // Two NPs: 1x + 2x = 3x clears 2.5x (2x without the chain bonus would not).
    const two = [sh(9351, 'a'), sh(9352, 'b')];
    const q2 = quest([Math.floor(2.5 * d1)]);
    expect(againstBrute(two, q2)).toBe(0);
    expect(run(two, mcB, q2).solutions[0].turns[0].filter((x) => x.kind === 'np')).toHaveLength(2);
    // Three NPs: 1x + 2x + 3x = 6x clears 5.5x; two NPs (3x) do not.
    const three = [...two, sh(9353, 'c')];
    expect(againstBrute(three, quest([Math.floor(5.5 * d1)]))).toBe(0);
    expect(againstBrute(two, quest([Math.floor(5.5 * d1)]))).toBe(Infinity);
  });
  it('a timed CE buff on a back unit and a late swap', () => {
    // The back unit holds a 3-turn atk up from its CE (frozen in the back) and a full bar.
    const ce = { ...kaleidoscope, effectsMlb: [...kaleidoscope.effectsMlb, eff('atkUp', 'self', 1000, 3)] };
    const s = supp(9341, skill(1, 7, eff('gainNp', 'ptOne', 5000)), skill(2, 7, eff('gainNp', 'ptAll', 3000)));
    // Front: alt, s, a skill-less pad; back: late.
    const team = [
      member({ ...altria, skills: [altria.skills[2]] }, 'alt', { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true }),
      member(s, 's'), member(supp(9343), 'pad'),
      member({ ...altria, id: 9342, skills: [] }, 'late', { npLv: 5, ce, ceLv: 100, ceMlb: true }),
    ];
    const q = quest([10000], [10000], [45000]);
    expect(againstBrute(team, q)).toBeLessThan(Infinity);
    expect(run(team, mcB, q).solutions[0].usesSwap).toBe(true);
  });
});

describe('solve: random instances against brute force', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const mk = (kind: EffectKind, target: TargetKind, value: number, turns = -1, count = -1, extra: Partial<Effect> = {}): Effect =>
    ({ kind, target, lv: fill(value, turns, count), ...extra });
  const randEff = (): Effect => {
    const kind = pick(['atkUp', 'gainNp', 'gainNp', 'npDmgUp', 'powerUp', 'cardUp', 'npGainUp', 'ocUp', 'dmgPlus'] as EffectKind[]);
    const target = pick(['self', 'ptOne', 'ptAll', 'ptOther'] as TargetKind[]);
    const v = kind === 'gainNp' ? pick([1000, 2000, 3000, 5000]) : kind === 'ocUp' ? 1 : kind === 'dmgPlus' ? pick([500, 2000])
      : pick([100, 200, 300, 500]);
    const extra: Partial<Effect> = {};
    if (kind === 'cardUp') extra.cards = [pick(['arts', 'buster'] as const)];
    if (kind === 'powerUp' && rnd() < 0.7) extra.opTraits = [pick([1, 2])];
    return mk(kind, target, v, pick([1, 1, 3, -1]), pick([-1, -1, 1]), extra);
  };
  const randSkills = () => ([1, 2] as const).map((num) => ({
    num, cooldown: Array(10).fill(pick([2, 3, 4, 5, 7])),
    effects: num === 1 ? [mk('gainNp', pick(['ptAll', 'ptOne', 'self'] as TargetKind[]), pick([3000, 5000])), randEff()]
      : [randEff(), ...(rnd() < 0.4 ? [randEff()] : [])],
  }));
  const randSvt = (id: number, shooter: boolean): CompactServant => {
    const base = { ...castoria, id, name: 'R' + id, passives: [], skills: randSkills() };
    if (!shooter) return { ...base, np: null };
    const np = { ...altria.np!, card: pick(['arts', 'buster'] as const),
      extra: rnd() < 0.3 ? [mk('gainNp', pick(['self', 'ptOther'] as TargetKind[]), 2000)] : [] };
    return { ...altria, ...base, np };
  };
  const randEnemy = (hp: number, traits: number[]): Enemy => ({ hp, className: 'assassin', attribute: 'human', traits, tdRate: 1000 });

  // MC without the ptOne charge: fewer branches for the brute force.
  const mcR: CompactMC = { ...mcB, skills: [mcB.skills[0], mcB.skills[2]] };
  // Instances are drawn up front (fixed seed), one test each.
  const cases = Array.from({ length: 20 }, (_, c) => {
    // 3 members: with a back unit the brute force takes seconds to minutes per
    // case; the order change is covered by the targeted and prune on/off tests.
    const team = Array.from({ length: 3 }, (_, i) => member(randSvt(9500 + c * 10 + i, i === 0 || rnd() < 0.4), 'u' + i,
      { npLv: pick([1, 3, 5]), ...(i === 0 && { ce: kaleidoscope, ceLv: 100, ceMlb: rnd() < 0.5 }) }));
    const hp = pick([3000, 6000, 10000, 16000]);
    const q: Quest = { waves: [0, 1, 2].map((w) => Array.from({ length: 1 + Math.floor(rnd() * 2) },
      () => randEnemy(Math.floor(hp * (0.5 + rnd()) * (1 + w * 0.5)), rnd() < 0.5 ? [1] : [2]))) };
    return { team, q };
  });
  const results: number[] = [];
  cases.forEach(({ team, q }, c) => {
    it(`case ${c}: same feasibility and minimum action count`, () => { results.push(againstBrute(team, q, mcR)); }, 30_000);
  });
  it('the mix has feasible and infeasible cases', () => {
    log('random minimum actions:', results.join(' '));
    if (results.length < cases.length) return; // filtered run
    expect(results.filter((b) => b < Infinity).length).toBeGreaterThanOrEqual(5);
    expect(results.filter((b) => b === Infinity).length).toBeGreaterThanOrEqual(3);
  });
});

describe('solve: reinforcements', () => {
  const lay = (field: number[], reserve: number[], refill: number[]) => ({ field, reserve, refill });
  const waves = (...hps: number[][]) => hps.map((w) => w.map((hp) => enemy(hp)));
  const st = (key: string) => member({ ...altria, np: { ...altria.np!, aoe: false } }, key, { npLv: 5, ce: kaleidoscope, ceLv: 100, ceMlb: true });

  it('a 4-enemy wave on 3 slots needs 2 AoE NPs in one turn', () => {
    const q: Quest = { waves: waves([3000, 3000, 3000, 3000]), layouts: [lay([0, 1, 2], [3], [0, 1, 2])] };
    const two = [altK('a'), altK('b')];
    expect(againstBrute(two, q, mcCombat)).toBe(0);
    const sol = run(two, mcCombat, q).solutions[0];
    expect(sol.turns[0].map((x) => x.kind)).toEqual(['np', 'np']);
    // One shooter only clears the field: the reserve is still alive.
    expect(againstBrute([altK('a')], q, mcCombat)).toBe(Infinity);
    // Same HP with no reserve: one NP is enough.
    expect(againstBrute([altK('a')], { waves: waves([3000, 3000, 3000]) }, mcCombat)).toBe(0);
  });
  it('charge for a second shooter on a later wave with a reserve', () => {
    // Wave 2: 5 enemies on 3 slots (slot 0 empty until the first refill).
    const q: Quest = {
      waves: waves([3000], [3000, 3000, 3000, 3000]),
      layouts: [undefined, lay([-1, 0, 1], [2, 3], [0, 1, 2])],
    };
    const s = supp(9401, skill(1, 7, eff('gainNp', 'ptOne', 10000)), skill(2, 7, eff('gainNp', 'ptOne', 8000)));
    const team = [altK('a'), member({ ...altria, id: 9402, skills: [] }, 'b', { npLv: 5 }), member(s, 's')];
    expect(againstBrute(team, q, mcCombat)).toBeLessThan(Infinity);
  });
  it('single-target NPs aim at field slots, one per refill', () => {
    // One slot, two in reserve: three ST NPs, slot 0 every time.
    const q: Quest = { waves: waves([3000, 3000, 3000]), layouts: [lay([0], [1, 2], [0])] };
    const team = [st('a'), st('b'), st('c')];
    expect(againstBrute(team, q, mcCombat)).toBe(0);
    const r = run(team, mcCombat, q);
    expect(r.solutions[0].turns[0]).toHaveLength(3);
    // A fourth enemy needs a fourth NP: out of reach, cut by the damage bound.
    const q4: Quest = { waves: waves([3000, 3000, 3000, 3000]), layouts: [lay([0], [1, 2, 3], [0])] };
    expect(againstBrute(team, q4, mcCombat)).toBe(Infinity);
    const r4 = run(team, mcCombat, q4);
    expect(r4.exhausted).toBe(true);
    expect(r4.stats.boundPrunes).toBeGreaterThan(0);
    expect(r4.stats.npFires).toBe(0);
  });
  it('two ST shooters on two slots with a reserve of one, prunes on and off agree', () => {
    const q: Quest = { waves: waves([3000, 3000, 3000]), layouts: [lay([0, 1], [2], [0, 1])] };
    const team = [st('a'), st('b'), st('c')];
    expect(againstBrute(team, q, mcCombat)).toBe(0);
    for (const prune of [true, false]) {
      const r = run(team, mcCombat, q, { prune });
      expect(r.solutions[0].actions).toBe(0);
      checkSolutions(team, mcCombat, q, r.solutions);
    }
  });
});

describe('solve: enemy defence', () => {
  it('defUp and dmgCut can make a wave need a buff; the bound agrees with brute force', () => {
    const s = supp(9501, skill(1, 7, eff('atkUp', 'ptAll', 500, 3)));
    const team = [altK('a'), member(s, 's')];
    const hp = 20000;
    const plain = run(team, mcCombat, { waves: [[enemy(hp)]] }).solutions[0].actions;
    expect(plain).toBe(0);
    const def: Quest = { waves: [[{ ...enemy(hp), defUp: 500, dmgCut: 3000 }]] };
    const b = againstBrute(team, def, mcCombat);
    expect(b).toBeGreaterThan(0);
    expect(b).toBeLessThan(Infinity);
    const tough: Quest = { waves: [[{ ...enemy(hp), defUp: 1000, dmgCut: 100_000 }]] };
    expect(againstBrute(team, tough, mcCombat)).toBe(Infinity);
    expect(run(team, mcCombat, tough).stats.npFires).toBe(0);
  });
});

describe('solve: fuzz regressions against brute force', () => {
  // Generator of the Task 20 review fuzz (same draws, same order), replayed up
  // to the failing case. Before the memo kept the best action count per key
  // (and the turn start inside the last turn), these found one action more.
  function fuzzCase(seed0: number, target: number, maxE: number, layoutsOn: boolean) {
    let seed = seed0;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
    const randLayout = (n: number, first: boolean) => {
      const slots = 1 + Math.floor(rnd() * 3);
      const field: number[] = Array(slots).fill(-1);
      let i = 0;
      for (let s = 0; s < slots && i < n; s++) { if (!first && rnd() < 0.25 && s > 0) continue; field[s] = i++; }
      const reserve: number[] = []; for (; i < n; i++) reserve.push(i);
      let refill = Array.from({ length: slots }, (_, s) => s);
      for (let k = refill.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [refill[k], refill[j]] = [refill[j], refill[k]]; }
      if (refill.length > 1 && rnd() < 0.4) refill = refill.slice(0, 1 + Math.floor(rnd() * (refill.length - 1)));
      if (first) for (const s of refill) if (field[s] < 0 && reserve.length) field[s] = reserve.splice(0, 1)[0];
      return { field, reserve, refill };
    };
    const svt = (id: number, aoe: boolean, g: number): CompactServant => ({
      ...altria, id, name: 'R' + id, passives: [],
      np: { ...altria.np!, aoe, extra: rnd() < 0.3 ? [eff('gainNp', 'ptOther', 2000)] : [] },
      skills: [skill(1, pick([3, 5, 7]), eff('gainNp', pick(['self', 'ptOne', 'ptAll'] as TargetKind[]), g)),
        skill(2, 5, eff(pick(['atkUp', 'npDmgUp'] as EffectKind[]), 'ptAll', pick([200, 500]), 3))],
    });
    for (let c = 0; ; c++) {
      const team = Array.from({ length: 3 }, (_, i) => member(svt(9700 + c * 10 + i, rnd() < 0.5, pick([5000, 10000])), 'u' + i,
        { npLv: pick([1, 5]), ...(i === 0 && { ce: kaleidoscope, ceLv: 100, ceMlb: true }) }));
      const nw = 1 + Math.floor(rnd() * 2);
      const hpBase = pick([3000, 8000, 15000, 25000]);
      const waves = Array.from({ length: nw }, () => Array.from({ length: 1 + Math.floor(rnd() * maxE) },
        () => ({ ...enemy(Math.floor(hpBase * (0.3 + rnd()))), tdRate: 1000 })));
      const layouts = waves.map((w, wi) => randLayout(w.length, wi === 0));
      if (c === target) return { team, q: (layoutsOn ? { waves, layouts } : { waves }) as Quest };
    }
  }
  const mcF: CompactMC = { id: 9, name: 'm', unsupported: [], skills: [{ num: 1, cooldown: Array(10).fill(5), effects: [eff('atkUp', 'ptAll', 200, 1)] }] };
  for (const [seed, c, maxE, lay] of [[777, 28, 5, false], [57, 81, 6, true], [5678, 94, 6, true], [3, 97, 7, true]] as const) {
    it(`seed ${seed} case ${c}`, () => {
      const { team, q } = fuzzCase(seed, c, maxE, lay);
      const b = againstBrute(team, q, mcF);
      expect(run(team, mcF, q, { prune: false }).solutions[0]?.actions ?? Infinity).toBe(b);
    });
  }
});

describe('solve: random instances with per-part marks against brute force', () => {
  // Skills that are unsupported (must never be used: they carry a big charge
  // that would make an otherwise impossible case feasible), last-turn-only,
  // or with deferred effects (a delayed buff next turn, an NP drain at the
  // turn end), plus buff effectiveness up. Same checks as the random instances.
  // PERPART_SEED / PERPART_N: wider offline runs (default: the committed 16 cases).
  let seed = Number(env.PERPART_SEED ?? 4242);
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const mk = (kind: EffectKind, target: TargetKind, value: number, turns = -1, extra: Partial<Effect> = {}): Effect =>
    ({ kind, target, lv: fill(value, turns), ...extra });
  const randEff = (): Effect => {
    const r = rnd();
    if (r < 0.2) return mk(pick(['atkUp', 'npDmgUp'] as EffectKind[]), pick(['self', 'ptOne'] as TargetKind[]), pick([300, 500]), 1,
      { deferred: { at: 'delay', turns: pick([1, 1, 2]) }, buffTraits: [3030] });
    if (r < 0.35) return mk('lossNp', pick(['self', 'ptOne'] as TargetKind[]), pick([2000, 5000]), -1, { deferred: { at: 'turnEnd', turns: pick([1, 2]) } });
    if (r < 0.45) return mk('buffRate', pick(['self', 'ptOne', 'ptAll'] as TargetKind[]), pick([500, 1000]), pick([1, 3]), { rateOf: [3030] });
    const kind = pick(['atkUp', 'gainNp', 'npDmgUp', 'powerUp'] as EffectKind[]);
    const v = kind === 'gainNp' ? pick([2000, 3000, 5000]) : pick([200, 300, 500]);
    return mk(kind, pick(['self', 'ptOne', 'ptAll'] as TargetKind[]), v, pick([1, 3, -1]), kind === 'npDmgUp' ? { buffTraits: [3030] } : {});
  };
  const randSkills = () => ([1, 2, 3] as const).map((num) => {
    const sk: CompactServant['skills'][number] = {
      num, cooldown: Array(10).fill(pick([2, 3, 5, 7])),
      effects: num === 1 ? [mk('gainNp', pick(['ptAll', 'ptOne', 'self'] as TargetKind[]), pick([5000, 10000])), randEff()] : [randEff(), randEff()],
    };
    const m = rnd();
    if (m < 0.15) return { ...sk, effects: [...sk.effects, mk('gainNp', 'ptAll', 10000), mk('atkUp', 'ptAll', 1000, 3)], unsupported: ['test:unsupported'] };
    if (m < 0.3) return { ...sk, lastTurnOnly: ['test:turnEnd'] };
    return sk;
  });
  const randSvt = (id: number, shooter: boolean): CompactServant => {
    const base = { ...castoria, id, name: 'P' + id, passives: [], skills: randSkills() };
    if (!shooter) return { ...base, np: null };
    const np = { ...altria.np!, card: pick(['arts', 'buster'] as const), extra: [],
      // An unsupported NP never fires: a unit with one is not a shooter.
      ...(rnd() < 0.15 && { unsupported: ['test:np'] }) };
    return { ...altria, ...base, np };
  };
  const mcR: CompactMC = { ...mcB, skills: [mcB.skills[0], mcB.skills[2]] };
  const cases = Array.from({ length: Number(env.PERPART_N ?? 16) }, (_, c) => {
    const team = Array.from({ length: 3 }, (_, i) => member(randSvt(9800 + c * 10 + i, i === 0 || rnd() < 0.4), 'u' + i,
      { npLv: pick([1, 3]), ...(i === 0 && { ce: kaleidoscope, ceLv: 100, ceMlb: rnd() < 0.5 }) }));
    const hp = pick([1500, 3000, 5000, 8000]);
    const q: Quest = { waves: [0, 1, 2].map((w) => Array.from({ length: 1 + Math.floor(rnd() * 2) },
      () => ({ hp: Math.floor(hp * (0.5 + rnd()) * (1 + w * 0.5)), className: 'assassin', attribute: 'human', traits: [], tdRate: 1000 }))) };
    return { team, q };
  });
  const results: number[] = [];
  cases.forEach(({ team, q }, c) => {
    it(`case ${c}: same feasibility and minimum action count`, () => {
      results.push(againstBrute(team, q, mcR));
      // Never an unsupported part, never a last-turn-only skill before the last turn.
      const r = run(team, mcR, q, { maxMs: 20_000 });
      for (const sol of r.solutions) sol.turns.forEach((turn, t) => turn.forEach((st) => {
        const svt = team.find((m) => m.key === st.unit)?.svt;
        if (!svt) return;
        if (st.kind === 'np') { expect(svt.np?.unsupported).toBeUndefined(); return; }
        const sk = svt.skills.find((k) => k.num === st.num)!;
        expect(sk.unsupported).toBeUndefined();
        if (sk.lastTurnOnly) expect(t).toBe(q.waves.length - 1);
      }));
    }, 60_000);
  });
  it('the mix has feasible and infeasible cases', () => {
    log('per-part random minimum actions:', results.join(' '));
    if (results.length < cases.length) return; // filtered run
    expect(results.filter((b) => b < Infinity).length).toBeGreaterThanOrEqual(4);
    expect(results.filter((b) => b === Infinity).length).toBeGreaterThanOrEqual(2);
  });
});

describe('solve: move order (shorten, seals)', () => {
  const weak = (): Quest => quest([1000], [1000]);
  it('a shorten on the last turn brings back a skill used on turn 1 (MC shorten, then the skill)', () => {
    // Its only charge: S1, 100% on itself, cooldown 3. Turn 2 has it at 2: the MC's -2 frees it.
    const dps = member({ ...altria, id: 9801, skills: [skill(1, 3, eff('gainNp', 'self', 10000))], passives: [] }, 'alt');
    const mc: CompactMC = { id: 9802, name: 'Shorten MC', unsupported: [], skills: [{ num: 1, cooldown: Array(10).fill(10), effects: [eff('shortenSkill', 'ptOne', 2)] }] };
    const r = solve([dps], mc, 10, weak(), constants, { maxMs: 10_000 });
    expect(r.solutions.length).toBeGreaterThan(0);
    const t2 = r.solutions[0].turns[1];
    expect(t2.map((x) => x.kind)).toEqual(['mc', 'skill', 'np']);
    expect(replay([dps], mc, 10, weak(), constants, r.solutions[0])).toHaveLength(2);
  });
  it('a servant that makes the Mystic Code stronger counts in the damage bound (Tezcatlipoca)', () => {
    const dps = member({ ...altria, skills: [skill(1, 3, eff('gainNp', 'self', 10000))], passives: [eff('mcValueUp', 'self', 500)] }, 'alt');
    const mc: CompactMC = { id: 9803, name: 'ATK MC', unsupported: [], skills: [{ num: 1, cooldown: Array(10).fill(10), effects: [eff('atkUp', 'ptOne', 400, 1)] }] };
    const s0 = initBattle([dps], mc, 10, quest([1e9]), constants);
    const ready = { ...s0, front: s0.front.map((u) => u && { ...u, gauge: 10000 }) };
    const dealt = (value: number) => 1e9 - fireNp({ ...ready, front: ready.front.map((u) => u && { ...u, buffs: [...u.buffs, { kind: 'atkUp', value, turns: 1, count: -1 } as Buff] }) }, 'alt').state.enemies[0].hp;
    // More than +40% ATK gives, less than +60%.
    const q = quest([Math.round((dealt(400) + dealt(600)) / 2)]);
    expect(solve([dps], mc, 10, q, constants, { maxMs: 5_000 }).solutions.length).toBe(1);
  });
  it('two attackers: the one-attacker pass comes first, the lines with both NPs still come out, none twice', () => {
    const a = member(altria, 'a'), b = member({ ...altria, id: 9820 }, 'b');
    const charged = (m: TeamMember): TeamMember => ({ ...m, svt: { ...m.svt, passives: [], skills: [skill(1, 3, eff('gainNp', 'self', 10000))] } });
    const team = [charged(a), charged(b)];
    const seenLines: string[] = [];
    const r = solve(team, mcCombat, 10, weak(), constants, { maxMs: 10_000, onSolution: (x) => seenLines.push(JSON.stringify(x.turns)) });
    expect(new Set(seenLines).size).toBe(seenLines.length);
    expect(r.solutions.length).toBe(seenLines.length);
    expect(r.exhausted).toBe(true);
    // One NP each, and the same servant twice.
    const shooters = r.solutions.map((x) => x.turns.map((t) => t.filter((y) => y.kind === 'np').map((y) => y.unit).join('')).join());
    expect(shooters.some((x) => x.includes('a') && x.includes('b'))).toBe(true);
    for (const x of r.solutions) expect(replay(team, mcCombat, 10, weak(), constants, x)).toHaveLength(2);
  });
  it("a skill that seals its target runs after the target's own skills (Jinako S3)", () => {
    // The supporter (slot 0) gives +100% ATK and seals the target's skills; the shooter's
    // S2 (+100% ATK) must come first. Both buffs are needed.
    const sealer: CompactServant = {
      ...castoria, id: 9811, np: null, passives: [],
      skills: [skill(1, 5, eff('atkUp', 'ptOne', 1000, 1), eff('sealSkill', 'ptOne', 1, 1))],
    };
    const shooter: CompactServant = { ...altria, id: 9812, passives: [], skills: [skill(1, 5, eff('gainNp', 'self', 10000)), skill(2, 5, eff('atkUp', 'self', 1000, 1))] };
    const team = () => [member(sealer, 'jin'), member(shooter, 'alt')];
    const probe = initBattle(team(), mcCombat, 10, quest([1e9]), constants);
    const s1 = { ...probe, front: probe.front.map((u) => (u?.key === 'alt' ? { ...u, gauge: 10000 } : u)) };
    const dmg = 1e9 - fireNp(s1, 'alt').state.enemies[0].hp;
    // One +100% buff gives 2x, both 3x: HP in between.
    const q = quest([Math.round(dmg * 2.5)]);
    const r = solve(team(), mcCombat, 10, q, constants, { maxMs: 10_000 });
    expect(r.solutions.length).toBeGreaterThan(0);
    const steps = r.solutions[0].turns[0].map((x) => `${x.unit ?? 'mc'}${x.num ?? ''}`);
    expect(steps.indexOf('jin1')).toBeGreaterThan(steps.indexOf('alt2'));
  });
});

describe('solve: what the others give', () => {
  const charged = (key: string, over: Partial<CompactServant> = {}) => member({ ...altria, passives: [], skills: [skill(1, 3, eff('gainNp', 'self', 10000))], ...over } as CompactServant, key);
  const aide = (id: number, ...skills: ReturnType<typeof skill>[]) => member({ ...castoria, id, collectionNo: id, passives: [], np: null, skills } as CompactServant, `a${id}`);
  /** What the NP does with this much ATK up on it. */
  const dealt = (value: number) => {
    const s = initBattle([charged('alt')], mcCombat, 10, quest([1e9]), constants);
    return 1e9 - fireNp({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10000, buffs: [...u.buffs, { kind: 'atkUp', value, turns: 1, count: -1 } as Buff] }) }, 'alt').state.enemies[0].hp;
  };
  const between = (a: number, b: number) => quest([Math.round((dealt(a) + dealt(b)) / 2)]);
  it('a mark on an ally of choice goes to the one that needs it, wherever it stands (Habetrot S3, then Tezcatlipoca S1)', () => {
    const guts = { ...eff('mark', 'ptOne', 1, 3), buffTraits: [3024] }, more = { ...eff('atkUp', 'ptAll', 400, 3), holderTraits: [3024] };
    const team = [aide(9831, skill(1, 7, guts), skill(2, 7, more)), charged('alt')];
    const r = run(team, mcCombat, between(0, 400), { maxMs: 5_000 });
    expect(r.solutions.length).toBeGreaterThan(0);
    checkSolutions(team, mcCombat, between(0, 400), r.solutions);
  });
  // Four lines of published teams that were never tried (each was reported as impossible).
  it('the skills that spend stars come after the one that gives them, whatever the slots (Koyanskaya of Light S2, then Kukulcan S1)', () => {
    const spender = { ...skill(2, 5, eff('atkUp', 'self', 100, 1)), starOption: { cost: 10, effects: [eff('atkUp', 'self', 1000, 1)] } };
    const team = [charged('alt', { skills: [skill(1, 3, eff('gainNp', 'self', 10000)), spender] }), aide(9831, skill(1, 5, eff('gainStar', 'self', 10)))];
    const r = solve(team, mcCombat, 10, between(100, 1100), constants, { maxMs: 10_000 });
    expect(r.solutions[0]?.turns[0].map((x) => `${x.unit}${x.num ?? ''}${x.opt ? '*' : ''}`).filter((x) => /2|a9831/.test(x))).toEqual(['a98311', 'alt2*']);
  });
  it('a support NP is charged per enemy too (Lady Avalon S3)', () => {
    const lady = member({ ...castoria, id: 9832, passives: [], np: null, supportNp: { ...altria.np!, noDamage: true, extra: [eff('gainNp', 'ptOther', 10000)] },
      skills: [skill(1, 5, eff('gainNpPerEnemy', 'self', 10000))] } as CompactServant, 'lady');
    const r = solve([charged('alt', { skills: [] }), lady], mcCombat, 10, quest([1000]), constants, { maxMs: 10_000 });
    expect(r.solutions[0]?.turns[0].map((x) => `${x.kind} ${x.unit}`)).toEqual(['skill lady', 'np lady', 'np alt']);
  });
  it('a skill that asks for a state its caster gives itself comes after the one that gives it, whatever the slots (Draco S2, then S3)', () => {
    const cup = skill(2, 5, { ...eff('mark', 'self', 1, 3), buffTraits: [2857] }), crowns = skill(1, 5, { ...eff('atkUp', 'self', 1000, 3), holderTraits: [2857] });
    const team = [charged('alt', { skills: [crowns, cup, skill(3, 5, eff('gainNp', 'self', 10000))] })];
    const r = solve(team, mcCombat, 10, between(0, 1000), constants, { maxMs: 10_000 });
    expect((r.solutions[0]?.turns[0] ?? []).filter((x) => x.kind === 'skill' && x.num !== 3).map((x) => x.num)).toEqual([2, 1]);
  });
  it('a card up of another card counts when an NP asks its targets for one (Yui Shousetsu)', () => {
    const other = altria.np!.card === 'quick' ? 'arts' as const : 'quick' as const, asks = other === 'arts' ? 3092 : 3094;
    const yui = member({ ...castoria, id: 9835, collectionNo: 9835, passives: [], np: null, supportNp: { ...altria.np!, noDamage: true, extra: [{ ...eff('atkUp', 'ptAll', 1000, 3), holderTraits: [asks] }] },
      skills: [skill(1, 5, { ...eff('cardUp', 'ptAll', 200, 3), cards: [other] }), skill(2, 5, eff('gainNp', 'self', 10000))] } as CompactServant, 'yui');
    const r = solve([charged('alt'), yui], mcCombat, 10, between(0, 1000), constants, { maxMs: 10_000 });
    const steps = (r.solutions[0]?.turns[0] ?? []).map((x) => `${x.kind} ${x.unit}${x.num ?? ''}`);
    expect(steps).toContain('skill yui1');
    expect(steps.slice(-2)).toEqual(['np yui', 'np alt']);
  });
  const own = skill(2, 5, eff('atkUp', 'self', 1000, 3)), seal = skill(1, 5, eff('atkUp', 'ptOther', 1000, 3), eff('sealSkill', 'ptOther', 1, 3));
  it('the unit going out seals the others once they have used their skills (Cnoc na Riabh S2, then the swap)', () => {
    const team = [charged('one', { skills: [own] }), charged('two', { skills: [skill(1, 3, eff('gainNp', 'self', 10000)), own] }), aide(9833, seal), aide(9834, skill(1, 5, eff('gainNp', 'ptOne', 10000)))];
    const r = solve(team, mcCombat, 10, quest([Math.round(dealt(2000) * 1.8)]), constants, { maxMs: 10_000 });
    const steps = r.solutions[0]?.turns[0] ?? [];
    expect(steps.find((x) => x.swap)?.swap).toEqual([2, 0]);
    expect(steps.findIndex((x) => x.unit === 'a9833')).toBeGreaterThan(steps.findIndex((x) => x.unit === 'one' && x.num === 2));
  });
  it('a charge for the next turn is not put off when its caster is sealed by then', () => {
    const team = [charged('one'), charged('two', { skills: [skill(1, 3, eff('gainNp', 'self', 5000))] }), aide(9835, seal, skill(2, 5, eff('regainNp', 'ptAll', 5000, 1)))], hp = between(0, 1000).waves[0]![0]!.hp;
    const r = solve(team, mcCombat, 10, quest([hp], [hp]), constants, { maxMs: 10_000 });
    expect(r.solutions[0]?.turns[0].some((x) => x.unit === 'two' && x.num === 1)).toBe(true);
  });
  it('a servant without an NP makes the Mystic Code stronger (Abigail (Santa) S2)', () => {
    const mc: CompactMC = { id: 9832, name: 'ATK MC', unsupported: [], skills: [{ num: 1, cooldown: Array(10).fill(10), effects: [eff('atkUp', 'ptOne', 400, 1)] }] };
    const team = [charged('alt'), aide(9833, skill(1, 7, eff('mcValueUp', 'self', 1000, 3)))];
    const r = run(team, mc, between(400, 800), { maxMs: 5_000 });
    expect(r.solutions[0]?.turns[0]!.map((x) => x.unit ?? 'mc').slice(0, 3)).toContain('a9833');
  });
  it('its own charge comes after what empties its gauge (Aoko: S3 for the other, then S2)', () => {
    const giver = charged('giver', { id: 9834, skills: [skill(1, 7, eff('gainNp', 'self', 10000)), skill(2, 7, eff('lossNp', 'self', 10000), eff('gainNp', 'ptOther', 10000))] });
    const team = [giver, charged('alt', { skills: [] })], q = quest([Math.round(dealt(0) * 1.5)]);
    const r = run(team, mcCombat, q, { maxMs: 5_000 });
    expect(r.solutions.length).toBeGreaterThan(0);
    expect(r.solutions[0]!.turns[0]!.filter((x) => x.kind === 'np')).toHaveLength(2);
  });
  it('a plan: only its lines, all of them real clears of the whole team', () => {
    const team = [charged('a'), charged('b', { id: 9835 })], q = quest([1000], [1000]);
    const fire = { a: [0], b: [1] }, r = run(team, mcCombat, q, { maxMs: 5_000, fire });
    expect(r.solutions.length).toBeGreaterThan(0);
    for (const x of r.solutions) expect(x.turns.map((t) => t.filter((y) => y.kind === 'np').map((y) => y.unit))).toEqual([['a'], ['b']]);
    checkSolutions(team, mcCombat, q, r.solutions);
    expect(run(team, mcCombat, q, { maxMs: 5_000, fire: { a: [0] } }).solutions).toHaveLength(0);
  });
});
