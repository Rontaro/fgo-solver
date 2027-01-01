/**
 * 3Ts that work most of the time. The search only counts what is certain: the lowest damage roll (x0.9 of 0.9-1.1),
 * and no debuff on an enemy that may resist it ("Magic Resistance C", 15% each time: Enemy.noDebuff). Players farm with
 * less than that, so when a team has no certain 3T a second search lets the debuffs land on the enemies that resist at
 * most MAX_RESIST and the damage roll a little better, and each line it finds says how often it works. With Space
 * Ereshkigal the cards she is dealt (solver/affection.ts) and the instant deaths of her NP count the same way.
 */
import type { CompactMC, Constants } from '../data/types';
import { npsOf } from '../data/np-types';
import { canSlay } from '../engine/np';
import type { Enemy, Quest, TeamMember } from '../engine/state';
import { cardDeals, gaugeOf, hopedPoints } from './affection';
import { simulate, solve, type Partial, type Solution, type SolveOptions, type SolveResult, type Step } from './solve';

/** Permille: Magic Resistance A (20%) is the most that counts as "almost sure". */
export const MAX_RESIST = 200;
/** Lines that work less often than this are not shown. */
export const MIN_CHANCE = 0.6;
/** The damage roll goes from LOW to HIGH, any value as likely as another. */
const LOW = 0.9, HIGH = 1.1;
/** The roll one enemy may need: a line that needs more works less often than MIN_CHANCE. */
const TOP = HIGH - MIN_CHANCE * (HIGH - LOW);
const SURE_MS = 8_000;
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

/** The same quest, counting on each enemy the debuffs that could have failed (Enemy.tries), for landingOdds. */
export const countingTries = (q: Quest): Quest => mapEnemies(q, (e) => ({ ...lands(e), tries: 0, fails: 0 }));
/** How often every debuff tried on these enemies lands (0-1). */
export const landingOdds = (enemies: readonly Enemy[]): number => enemies.reduce((p, e) => p * (1 - (e.resist ?? 0) / 1000) ** (e.tries ?? 0), 1);

/**
 * The quest as the search sees it when every hit rolls at least `roll(wave)`: the damage is worked out at the lowest roll,
 * and rolling more is the same as having that much less HP (NP gauge from overkill hits included).
 */
const rolled = (q: Quest, roll: (wave: number) => number): Quest =>
  ({ ...q, waves: q.waves.map((w, i) => (roll(i) <= LOW ? w : w.map((e) => ({ ...e, hp: Math.ceil(e.hp * LOW / roll(i)) })))) });

/** How often the damage rolls let this line clear the quest (every debuff as the quest says): 1 = always. Rounded down. */
function rollChance(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, turns: readonly (readonly Step[])[]): number {
  // The instant deaths a line counts on, on the way to clearing it.
  let deaths = 1;
  const note = (s: { enemies: readonly Enemy[] }) => { for (const e of s.enemies) if (e.slain) deaths *= e.deathOdds ?? 1; };
  if (simulate(team, mc, mcLv, quest, constants, turns, note).ok) return deaths;
  deaths = 1;
  const top = rolled(quest, () => TOP);
  /** The roll each enemy needs. Several hits by different NPs average out: one roll for all of them is the harder case. */
  const needs: number[][] = [];
  if (!simulate(team, mc, mcLv, top, constants, turns, (s, t) => {
    note(s);
    needs[t] = s.enemies.map((e, i) => e.slain ? LOW : LOW * (quest.waves[t]?.[i]?.hp ?? 0) / Math.max(1, (top.waves[t]?.[i]?.hp ?? 0) - e.hp));
  }).ok) return 0;
  const worst = needs.map((w) => Math.max(LOW, ...w));
  // Fewer hits overkill at a lower roll: when the gauge then falls short, count the roll it was found with.
  const exact = simulate(team, mc, mcLv, rolled(quest, (w) => Math.min(TOP, worst[w]! + 1e-6)), constants, turns).ok;
  return needs.flat().reduce((p, r) => p * Math.min(1, (HIGH - (exact ? r : TOP)) / (HIGH - LOW)), deaths);
}

/** The quest with the instant deaths of our NPs that are almost sure, for a team that has one. */
const withDeaths = (q: Quest, team: readonly TeamMember[]): Quest =>
  (team.some((m) => npsOf(m.svt).some(canSlay)) ? { ...q, waves: q.waves.map((w) => w.map((e) => (e.death ? { ...e, deathOdds: 1 } : e))) } : q);

/** What the second search of solveLikely sees of a quest for these members, or one team out of them (damage rolls aside). */
export function hopeful(quest: Quest, members: readonly TeamMember[]): Quest {
  const soft = likelyQuest(quest) ?? quest, owner = gaugeOf(members);
  const cardPoints = owner && hopedPoints([owner], quest.waves.length);
  return { ...withDeaths(soft, members), ...(cardPoints && { cardPoints }) };
}

export interface Odds { chance: number; /** What it hangs on, when it is not certain. */ luck?: Solution['luck'] }

/** How often a line clears the quest (0-1): oddsAt, over every way the cards can come when they fill a gauge. */
export function oddsOf(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest0: Quest, constants: Constants,
  turns: readonly (readonly Step[])[]): Odds {
  if (simulate(team, mc, mcLv, quest0, constants, turns).ok) return { chance: 1 };
  const quest = withDeaths(quest0, team);
  if (!gaugeOf(team)) return oddsAt(team, mc, mcLv, quest, constants, turns);
  const deals = cardDeals(team, mc, turns).sort((a, b) => b.odds - a.odds);
  let total = 0, left = 1, top = 0, luck: Solution['luck'];
  const ups: number[] = [];
  for (const d of deals) {
    const o = oddsAt(team, mc, mcLv, { ...quest, cardPoints: d.points }, constants, turns);
    total += d.odds * o.chance; left -= d.odds; ups.push(o.chance);
    if (o.chance > top || (o.chance === top && !o.luck)) { top = o.chance; luck = o.luck; }
    // not worth showing whatever the rest does
    if (total + left < MIN_CHANCE - 1e-9) return { chance: total, luck: 'cards' };
  }
  if (total >= 1 - 1e-9) return { chance: 1 };
  const cards = ups.some((x) => x < top - 1e-9);
  return { chance: total, luck: !cards ? luck : luck && top < 1 ? 'mixed' : 'cards' };
}

/** How often a line clears the quest (0-1), over every way its debuffs can fail on the enemies that may resist them, and its damage rolls. */
function oddsAt(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: readonly (readonly Step[])[]): Odds {
  let sure = true;
  if (simulate(team, mc, mcLv, quest, constants, turns, (s) => { sure &&= !s.enemies.some((e) => e.slain && (e.deathOdds ?? 1) < 1); }).ok && sure) return { chance: 1 };
  const odds: number[] = [];
  mapEnemies(quest, (e) => { odds.push(e.resist! / 1000); return e; });
  const failing = (fails: readonly number[]) => mapEnemies(quest, (e, n) => ({ ...lands(e), tries: 0, fails: fails[n]! }));
  const play = (fails: readonly number[]): number => rollChance(team, mc, mcLv, failing(fails), constants, turns);
  const none = odds.map(() => 0), best = play(none);
  if (!best) return { chance: 0 };
  const tried = odds.map(() => 0);
  if (odds.length) {
    let from = 0;
    // The resisting enemies in the order of mapEnemies, wave by wave.
    const at = quest.waves.map((w) => w.map((e) => (resists(e) ? from++ : -1)));
    simulate(team, mc, mcLv, rolled(failing(none), () => (best < 1 ? TOP : LOW)), constants, turns, (s, t) => {
      s.enemies.forEach((e, i) => { const n = at[t]?.[i] ?? -1; if (n >= 0) tried[n] = e.tries ?? 0; });
    });
  }
  const rolls = tried.flatMap((k, n) => Array.from({ length: k }, (_, bit) => ({ n, bit, p: odds[n]! })));
  const most = rolls.length <= MAX_TRIES ? rolls.length : 2;
  let total = 0;
  const walk = (i: number, p: number, fails: number[], failed: number) => {
    if (i === rolls.length) { total += p * (failed ? play(fails) : best); return; }
    const r = rolls[i]!;
    walk(i + 1, p * (1 - r.p), fails, failed);
    if (failed < most) walk(i + 1, p * r.p, fails.map((f, n) => (n === r.n ? f | (1 << r.bit) : f)), failed + 1);
  };
  walk(0, 1, none, 0);
  // Without any debuff at all the line would do just as well: only the damage rolls matter.
  const debuff = total < best - 1e-9;
  // An instant death that may fail: with anything else, several things at once.
  let slain = false;
  if (best < 1) simulate(team, mc, mcLv, rolled(failing(none), () => TOP), constants, turns, (s) => { slain ||= s.enemies.some((e) => e.slain && (e.deathOdds ?? 1) < 1); });
  if (slain) return { chance: total, luck: simulate(team, mc, mcLv, quest, constants, turns).ok ? 'death' : 'mixed' };
  return { chance: total, luck: best < 1 ? (debuff ? 'both' : 'damage') : 'debuff' };
}

export const chanceOf = (...a: Parameters<typeof oddsOf>): number => oddsOf(...a).chance;

/**
 * solve(), then, when nothing certain is found, the lines that work at least MIN_CHANCE of the time (Solution.chance).
 * The certain search gets a third of the time, SURE_MS at most (all of it once it has found something), theirs what is left: it sees every certain line too, so nothing is lost,
 * and nobody waits a whole search for a team that needs its debuff.
 */
export function solveLikely(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: SolveOptions, run: typeof solve = solve): SolveResult {
  const until = performance.now() + (opts.noSure ? 0 : Math.min(opts.maxMs / 3, SURE_MS));
  let certain = false;
  const sure = run(team, mc, mcLv, quest, constants, { ...opts,
    cancel: { get cancelled() { return !!opts.cancel?.cancelled || (!certain && performance.now() > until); } },
    onSolution: (s) => { certain = true; opts.onSolution?.(s); } });
  if (sure.solutions.length || opts.cancel?.cancelled) return sure;
  const weigh = (s: Solution): Solution => {
    const { chance, luck } = oddsOf(team, mc, mcLv, quest, constants, s.turns);
    if (chance >= 1) return s;
    // The search saw less HP: the margins are given at the lowest roll, like everywhere else.
    return { ...s, chance, ...(luck && { luck }), margins: s.margins.map((m) => m * LOW / TOP) };
  };
  // The lines that work too rarely do not count for maxSolutions.
  const good: Solution[] = [], full = () => good.length >= (opts.maxSolutions ?? Infinity);
  const r = run(team, mc, mcLv, { ...withDeaths(rolled(likelyQuest(quest) ?? quest, () => TOP), team), ...(hopedPoints(team, quest.waves.length) && { cardPoints: hopedPoints(team, quest.waves.length) }) }, constants, {
    ...opts, maxSolutions: undefined, maxMs: Math.max(1, opts.maxMs - sure.stats.ms),
    cancel: { get cancelled() { return !!opts.cancel?.cancelled || full(); } },
    onSolution: (s) => {
      if (full()) return;
      const w = weigh(s);
      if ((w.chance ?? 1) < MIN_CHANCE) return;
      good.push(w);
      opts.onSolution?.(w);
    },
  });
  // How far it got: the second search went on where the first stopped. Its damage is short of less HP than the real one.
  const near = r.best && (r.best.missingDamagePct === undefined ? r.best : { ...r.best, missingDamagePct: 1 - (1 - r.best.missingDamagePct) * LOW / TOP });
  // The first search only tells how much is missing at best with the lowest roll: once the second has failed too, its word is the honest one.
  const best: Partial | null = good.length ? null : near ?? sure.best;
  return {
    ...sure, best, exhausted: r.exhausted,
    solutions: good.sort((a, b) => (b.chance ?? 1) - (a.chance ?? 1)),
    stats: { ...r.stats, nodes: sure.stats.nodes + r.stats.nodes, memoHits: sure.stats.memoHits + r.stats.memoHits, ms: sure.stats.ms + r.stats.ms },
  };
}
