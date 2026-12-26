/**
 * 3Ts that need a debuff almost sure to land. The solver only counts what is
 * certain, so an enemy with "Magic Resistance C" (15% to resist each debuff)
 * is never debuffed (Enemy.noDebuff). When a team has no certain 3T, a second
 * search lets the debuffs land on the enemies that resist at most MAX_RESIST,
 * and each line it finds says how often it works.
 */
import type { CompactMC, Constants } from '../data/types';
import type { Enemy, Quest, TeamMember } from '../engine/state';
import { simulate, solve, type Simulation, type Solution, type SolveOptions, type SolveResult, type Step } from './solve';

/** Permille: Magic Resistance A (20%) is the most that counts as "almost sure". */
export const MAX_RESIST = 200;
/** Lines that work less often than this are not shown. */
export const MIN_CHANCE = 0.6;
/** Debuffs weighed one by one; beyond, the most likely failures only (the chance is then rounded down). */
const MAX_TRIES = 10;

const resists = (e: Enemy) => !!e.noDebuff && !!e.resist && e.resist <= MAX_RESIST;
const mapEnemies = (q: Quest, f: (e: Enemy, n: number) => Enemy): Quest => {
  let n = 0;
  return { ...q, waves: q.waves.map((w) => w.map((e) => (resists(e) ? f(e, n++) : e))) };
};
const lands = ({ noDebuff: _, ...e }: Enemy): Enemy => e;

/** The quest with the debuffs landing on the enemies that rarely resist them; null when there is none. */
export function likelyQuest(q: Quest): Quest | null {
  return q.waves.some((w) => w.some(resists)) ? mapEnemies(q, lands) : null;
}

/** How often a line clears the quest (0-1), over every way its debuffs can fail on the enemies that may resist them. */
export function chanceOf(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: readonly (readonly Step[])[]): number {
  if (simulate(team, mc, mcLv, quest, constants, turns).ok) return 1;
  const odds: number[] = [];
  mapEnemies(quest, (e) => { odds.push(e.resist! / 1000); return e; });
  const tried = odds.map(() => 0);
  const play = (fails: readonly number[], count = false): Simulation => {
    const q = mapEnemies(quest, (e, n) => ({ ...lands(e), tries: 0, fails: fails[n]! }));
    let from = 0;
    // The resisting enemies in the order of mapEnemies, wave by wave.
    const at = quest.waves.map((w) => w.map((e) => (resists(e) ? from++ : -1)));
    return simulate(team, mc, mcLv, q, constants, turns, count ? (s, t) => {
      s.enemies.forEach((e, i) => { const n = at[t]?.[i] ?? -1; if (n >= 0) tried[n] = e.tries ?? 0; });
    } : undefined);
  };
  if (!play(odds.map(() => 0), true).ok) return 0;
  const rolls = tried.flatMap((k, n) => Array.from({ length: k }, (_, bit) => ({ n, bit, p: odds[n]! })));
  const most = rolls.length <= MAX_TRIES ? rolls.length : 2;
  let total = 0;
  const walk = (i: number, p: number, fails: number[], failed: number) => {
    if (i === rolls.length) { if (play(fails).ok) total += p; return; }
    const r = rolls[i]!;
    walk(i + 1, p * (1 - r.p), fails, failed);
    if (failed < most) walk(i + 1, p * r.p, fails.map((f, n) => (n === r.n ? f | (1 << r.bit) : f)), failed + 1);
  };
  walk(0, 1, odds.map(() => 0), 0);
  return total;
}

const DEBUFFS = /"kind":"(?:defDown|cardResDown|enemyStatus)"/;
const debuffs = (team: readonly TeamMember[], mc: CompactMC) => DEBUFFS.test(JSON.stringify([team.map((m) => [m.svt, m.ce]), mc]));

/**
 * solve(), then, when nothing certain is found, the lines that work at least MIN_CHANCE of the time (Solution.chance).
 * When such lines are possible the certain search gets a third of the time and theirs all of it: it sees every
 * certain line too, so nothing is lost, and nobody waits a whole search for a team that needs its debuff.
 */
export function solveLikely(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: SolveOptions, run: typeof solve = solve): SolveResult {
  const soft = likelyQuest(quest), likely = soft && debuffs(team, mc) ? soft : null;
  const sure = run(team, mc, mcLv, quest, constants, likely ? { ...opts, maxMs: opts.maxMs / 3 } : opts);
  if (!likely || sure.solutions.length || opts.cancel?.cancelled) return sure;
  const weigh = (s: Solution): Solution => {
    const chance = chanceOf(team, mc, mcLv, quest, constants, s.turns);
    return chance >= 1 ? s : { ...s, chance };
  };
  const good = (s: Solution) => (s.chance ?? 1) >= MIN_CHANCE;
  const r = run(team, mc, mcLv, likely, constants, { ...opts,
    onSolution: opts.onSolution && ((s) => { const w = weigh(s); if (good(w)) opts.onSolution!(w); }) });
  return {
    ...sure, exhausted: r.exhausted,
    solutions: r.solutions.map(weigh).filter(good).sort((a, b) => (b.chance ?? 1) - (a.chance ?? 1)),
    stats: { ...r.stats, nodes: sure.stats.nodes + r.stats.nodes, memoHits: sure.stats.memoHits + r.stats.memoHits, ms: sure.stats.ms + r.stats.ms },
  };
}
