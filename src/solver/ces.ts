/**
 * CE hints when a team has no 3T: which single CE, on which member, makes the
 * solver find one. Every hint is a real solve, never an estimate from the
 * missing gauge or damage; those only decide what is tried first. Each try is
 * short, so a CE not listed may still work.
 */
import type { CompactCE, CompactMC, Constants, Effect } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { ceEffects, displayValue, groupOf } from '../solverui/ceFilter';
import type { CeFillChoice } from './autocomplete';
import { solve, type Partial } from './solve';

export interface CePool {
  /** The user's copies that the team does not wear, for the user's own servants. */
  own: readonly CeFillChoice[];
  /** The easiest to have, at their best (MLB): CEs the user owns at a lower level, the usual 3T ones, the node's event ones. */
  any: readonly CeFillChoice[];
  /** Every other CE of the game, MLB. */
  rest?: readonly CeFillChoice[];
}
export interface CeHint { key: string; ceNo: number; lv: number; mlb: boolean; from: 'own' | 'any';
  /** The other CE of a pair (findCePairs): neither is enough alone. */ and?: CeHint }

const PER_SOURCE = { own: 3, any: 3, rest: 2 };
const MAX_TRIES = { own: 20, any: 20, rest: 15 };
/** A copy that is not MLB, as most people have it. */
const plain = (c: CeFillChoice): CeFillChoice => ({ ...c, mlb: false, lv: Math.min(20, c.ce.atkGrowth.length) });

const withCe = (m: TeamMember, c: CeFillChoice): TeamMember =>
  ({ ...m, ce: c.ce, ceLv: Math.min(c.lv, c.ce.atkGrowth.length), ceMlb: c.mlb });

/** What an effect is worth to a 3T, about comparable between CEs; null when it is worth nothing. */
function worth(e: Effect): { gauge: number; damage: number } | null {
  const v = displayValue(e), raw = e.lv[0]?.value ?? 0;
  if (e.kind === 'regainNp') return { gauge: raw / 100 * 2, damage: 0 };   // two turn ends before the last turn
  if (e.kind === 'defDown' || e.kind === 'cardResDown') return { gauge: 0, damage: raw / 10 };
  switch (groupOf(e)) {
    case null: case 'stars': return null;
    case 'np': return { gauge: v, damage: 0 };
    case 'flat': return { gauge: 0, damage: v / 100 };
    case 'oc': case 'classRel': return { gauge: 0, damage: 20 };
    default: return { gauge: 0, damage: v };
  }
}
/** Whether a CE has anything a 3T can use. */
export const canHelp = (ce: Pick<CompactCE, 'effectsMlb' | 'unsupported'>): boolean => !ce.unsupported.length && ce.effectsMlb.some((e) => worth(e));

/** The CE's effects that can matter in this quest for this holder. */
function useful(c: CeFillChoice, m: TeamMember, eventId: number): Effect[] {
  return ceEffects(c.ce, c.mlb).filter((e) => {
    if (!worth(e) || (e.eventId && e.eventId !== eventId)) return false;
    if (e.target === 'self' && e.holderTraits && ![m.svt, ...(m.svt.looks ?? [])].some((x) => x.traits.some((t) => e.holderTraits!.includes(t)))) return false;
    // A holder whose NP does no damage only helps through the party.
    return m.svt.np !== null || e.target !== 'self';
  });
}

/** How much a CE gives of what the team lacks: gauge or damage first, the other counts a little. */
function relevance(effects: readonly Effect[], short: 'gauge' | 'damage' | null): number {
  let gauge = 0, damage = 0;
  for (const e of effects) {
    // Against some enemies or on some fields only: the solve decides, but the sure ones go first.
    const w = worth(e), k = e.opTraits?.length || e.fieldTraits?.length ? 0.5 : 1;
    if (w) { gauge += w.gauge * k; damage += w.damage * k; }
  }
  return short === 'gauge' ? gauge + damage / 10 : short === 'damage' ? damage + gauge / 10 : gauge + damage;
}

/** Its effects as condition -> value, and its ATK; null when it does something else too. */
function strength(c: CeFillChoice): { by: Map<string, number>; atk: number } | null {
  const by = new Map<string, number>();
  for (const e of ceEffects(c.ce, c.mlb)) {
    if (!worth(e) || e.lv.length !== 1) return null;
    const { value = 0, ...how } = e.lv[0]!, k = JSON.stringify({ ...e, lv: how });
    by.set(k, (by.get(k) ?? 0) + value);
  }
  return { by, atk: c.ce.atkGrowth[Math.min(c.lv, c.ce.atkGrowth.length) - 1] ?? 0 };
}
type Strength = NonNullable<ReturnType<typeof strength>>;
/** a gives nothing more than b: where b certainly fails, a does too. */
const weaker = (a: ReturnType<typeof strength>, b: Strength) =>
  !!a && a.atk <= b.atk && [...a.by].every(([k, v]) => v <= (b.by.get(k) ?? 0)) && [...b.by.values()].every((v) => v >= 0);

const shortOf = (best: Partial | null) => (!best ? null : best.missingDamagePct !== undefined ? 'damage' as const : 'gauge' as const);

interface Plan { m: TeamMember; list: { c: CeFillChoice; from: 'own' | 'any' | 'rest'; effects: Effect[]; value: number }[] }

/** What to try on each member, likeliest member first; the CEs of each source by what the team lacks. */
function plansFor(team: readonly TeamMember[], own: ReadonlySet<string>, pool: CePool, short: Parameters<typeof relevance>[1], eventId: number): Plan[] {
  return team.flatMap((m) => {
    const seen = new Set<string>();
    if (m.ce) seen.add(JSON.stringify(ceEffects(m.ce, m.ceMlb)));   // the worn CE at MLB is an upgrade (upgrades.ts)
    const list = (['own', 'any', 'rest'] as const).flatMap((from) => {
      if (from === 'own' && !own.has(m.key)) return [];
      const found = (pool[from] ?? []).flatMap((c, i) => {
        const effects = useful(c, m, eventId);
        return c.ce.unsupported.length || !effects.length || c.ce.collectionNo === m.ce?.collectionNo ? [] : [{ c, i, from, effects, value: relevance(effects, short) }];
      });
      // What the team lacks decides the order, not how famous the CE is.
      found.sort((a, b) => b.value - a.value || a.i - b.i);
      return found.filter(({ c }) => {
        const sig = JSON.stringify(ceEffects(c.ce, c.mlb));
        return !seen.has(sig) && !!seen.add(sig);
      }).slice(0, MAX_TRIES[from]);
    });
    return list.length ? [{ m, list, top: Math.max(...list.map((x) => x.value)) }] : [];
  }).sort((a, b) => Number(b.m.svt.np !== null) - Number(a.m.svt.np !== null)
    || Number(own.has(b.m.key)) - Number(own.has(a.m.key)) || b.top - a.top);
}

/** The member with every useful effect at once: when even that is certainly not enough, no CE of the list is. */
function dreamOf({ m, list }: Plan): TeamMember {
  const top = list.reduce((a, b) => (b.c.ce.atkGrowth.length > a.c.ce.atkGrowth.length ? b : a)).c.ce;
  const effects = list.flatMap((x) => x.effects);
  return { ...m, ce: { ...top, atkGrowth: [Math.max(...list.flatMap((x) => x.c.ce.atkGrowth))], effects, effectsMlb: effects }, ceLv: 1, ceMlb: true };
}

/** The user's own CEs worth wearing on one member, by what the team lacks. */
export function ownCesFor(team: readonly TeamMember[], key: string, pool: CePool, best: Partial | null, eventId: number, max: number): TeamMember[][] {
  const plan = plansFor(team, new Set([key]), { own: pool.own, any: [] }, shortOf(best), eventId).find((p) => p.m.key === key);
  return (plan?.list ?? []).slice(0, max).map(({ c }) => wear(team, withCe(plan!.m, c)));
}

const wear = (team: readonly TeamMember[], ...xs: TeamMember[]) => team.map((y) => xs.find((x) => x.key === y.key) ?? y);
const hintOf = (m: TeamMember, c: CeFillChoice, from: Plan['list'][number]['from']): CeHint =>
  ({ key: m.key, ceNo: c.ce.collectionNo, lv: Math.min(c.lv, c.ce.atkGrowth.length), mlb: c.mlb, from: from === 'own' ? 'own' : 'any' });

export interface CeSearchOptions {
  maxMs: number; eventId?: number; perTryMs?: number; cancel?: { cancelled: boolean }; onHint?: (h: CeHint) => void; solveFn?: typeof solve;
}

function clock(mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, opts: CeSearchOptions) {
  const t0 = performance.now(), run = opts.solveFn ?? solve;
  const left = () => opts.maxMs - (performance.now() - t0);
  return {
    left, over: () => left() <= 0 || !!opts.cancel?.cancelled,
    attempt: (t: readonly TeamMember[], ms: number) => {
      const r = run(t, mc, mcLv, quest, constants, { maxMs: Math.min(ms, left()), maxSolutions: 1, cancel: opts.cancel });
      return { ok: r.solutions.length > 0, certain: r.exhausted };
    },
  };
}

/** own: keys of the user's servants. maxMs bounds the whole search, perTryMs each solve. */
export function findCes(team: readonly TeamMember[], own: ReadonlySet<string>, pool: CePool, best: Partial | null,
  mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, opts: CeSearchOptions): CeHint[] {
  const { left, over, attempt } = clock(mc, mcLv, quest, constants, opts);
  const plans = plansFor(team, own, pool, shortOf(best), opts.eventId ?? 0);
  const hints: CeHint[] = [];
  plans.forEach((plan, i) => {
    if (over()) return;
    const { m, list } = plan;
    // Half of what is left to each member, all of it to the last: the likeliest come first.
    const share = left() / (i === plans.length - 1 ? 1 : 2), until = performance.now() + share;
    const per = opts.perTryMs ?? Math.max(500, Math.min(3000, share / 6));
    const dream = attempt(wear(team, dreamOf(plan)), per);
    if (!dream.ok && dream.certain) return;
    const got = { own: 0, any: 0, rest: 0 }, done = new Set<number>(), failed: Strength[] = [];
    for (const { c, from } of list) {
      if (over() || performance.now() >= until) return;
      if (got[from] >= PER_SOURCE[from] || done.has(c.ce.collectionNo)) continue;
      const s = strength(c);
      if (failed.some((f) => weaker(s, f))) continue;
      const r = attempt(wear(team, withCe(m, c)), per);
      if (!r.ok) { if (r.certain && s) failed.push(s); continue; }
      // Tried at its best first (a failure there rules out both): a plain copy may do as well.
      const use = from !== 'own' && c.mlb && !over() && attempt(wear(team, withCe(m, plain(c))), per).ok ? plain(c) : c;
      const h = hintOf(m, use, from);
      got[from]++; done.add(h.ceNo); hints.push(h); opts.onHint?.(h);
    }
  });
  return hints;
}

/** What farming teams usually wear, by collectionNo: Kaleidoscope to charge, The Black Grail to hit. */
export const KALEIDOSCOPE = 34, BLACK_GRAIL = 48;
/** Time for each setup: a quick look at all of them, then a deeper one at those not settled. */
const USUAL_ROUNDS = [1000, 20_000], PLAIN_MS = 1500;

/** The one who hits: damages everyone, stays on the field and helps the others least. */
function attackerOf(team: readonly TeamMember[]): TeamMember | undefined {
  const helps = (m: TeamMember) => m.svt.skills.flatMap((k) => k.effects).filter((e) => e.target === 'ptOne' || e.target === 'ptAll').length;
  return team.filter((m) => m.svt.np?.aoe && !leavesField(m)).sort((a, b) => helps(a) - helps(b))[0];
}
const leavesField = (m: TeamMember) => !!m.svt.np?.extra.some((e) => e.kind === 'selfDeath');

/**
 * The setups any farmer would try first, before the wide search: Kaleidoscope or The Black Grail on the attacker, alone
 * or with a Kaleidoscope on someone whose NP clears an early wave (Arash first). Only on members without a CE.
 */
export function findUsual(team: readonly TeamMember[], own: ReadonlySet<string>, pool: CePool,
  mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, opts: CeSearchOptions & { max?: number }): CeHint[] {
  const { over, attempt } = clock(mc, mcLv, quest, constants, opts), hit = attackerOf(team), max = opts.max ?? 2;
  if (!hit || hit.ce) return [];
  const openers = team.filter((m) => m !== hit && !m.ce && m.svt.np).sort((a, b) => Number(leavesField(b)) - Number(leavesField(a)))
    // the same servant twice is the same setup, unless only one of them can wear the user's own copy
    .filter((m, i, all) => all.findIndex((x) => x.svt.collectionNo === m.svt.collectionNo && own.has(x.key) === own.has(m.key)) === i);
  type Worn = { m: TeamMember; c: CeFillChoice; from: 'own' | 'any' };
  const dress = (copies: boolean, ...xs: [TeamMember, number][]): Worn[] | null => {
    const mine = [...pool.own].sort((a, b) => Number(b.mlb) - Number(a.mlb) || b.lv - a.lv);
    const out = xs.flatMap(([m, no]): Worn[] => {
      const i = copies && own.has(m.key) ? mine.findIndex((c) => c.ce.collectionNo === no) : -1;
      if (i >= 0) return [{ m, c: mine.splice(i, 1)[0]!, from: 'own' }];
      const c = pool.any.find((x) => x.ce.collectionNo === no);
      return c ? [{ m, c, from: 'any' }] : [];
    });
    return out.length === xs.length ? out : null;
  };
  const wants: [TeamMember, number][][] = [[[hit, KALEIDOSCOPE]], [[hit, BLACK_GRAIL]],
    ...openers.map((o): [TeamMember, number][] => [[hit, BLACK_GRAIL], [o, KALEIDOSCOPE]]), ...openers.map((o): [TeamMember, number][] => [[hit, KALEIDOSCOPE], [o, KALEIDOSCOPE]])];
  // The user's own copies first; where one is not MLB, also what an MLB would do.
  const mineFirst = wants.map((w) => dress(true, ...w)), atBest = wants.map((w, i) => (mineFirst[i]?.some((x) => x.from === 'own' && !x.c.mlb) ? dress(false, ...w) : null));
  let setups = [...mineFirst, ...atBest].filter((x) => x !== null);
  const hints: CeHint[] = [], put = (xs: readonly Worn[]) => wear(team, ...xs.map((x) => withCe(x.m, x.c)));
  for (const per of USUAL_ROUNDS) {
    const later: typeof setups = [];
    for (const xs of setups) {
      if (over() || hints.length >= max) return hints;
      // One is enough alone: no need for a second one next to it.
      if (hints.some((h) => h.ceNo === xs[0]!.c.ce.collectionNo && (!h.and || h.and.key === xs[1]?.m.key))) continue;
      const r = attempt(put(xs), per);
      if (!r.ok) { if (!r.certain) later.push(xs); continue; }
      // A copy that is not MLB, as most people have it, may do as well.
      const best = xs.map((x) => ({ ...x }));
      for (const x of best) {
        if (x.from === 'own' || over()) continue;
        const was = x.c;
        x.c = plain(was);
        if (!attempt(put(best), Math.min(per, PLAIN_MS)).ok) x.c = was;
      }
      const [a, b] = best.map((x) => hintOf(x.m, x.c, x.from));
      const h: CeHint = b ? { ...a!, and: b } : a!;
      hints.push(h); opts.onHint?.(h);
    }
    // Two CEs settle more than one: they get the deeper look first (stable: the best opener stays ahead).
    setups = later.sort((a, b) => b.length - a.length);
  }
  return hints;
}

const PAIRS = 3, HEAD = { own: 4, any: 3, rest: 2 };

/**
 * Two CEs on two members, for when no single one is enough. Only the likeliest of each member are paired: the best at
 * charging and the best at damage, since the two holes to fill are often different.
 */
export function findCePairs(team: readonly TeamMember[], own: ReadonlySet<string>, pool: CePool,
  mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, opts: CeSearchOptions): CeHint[] {
  const { left, over, attempt } = clock(mc, mcLv, quest, constants, opts), eventId = opts.eventId ?? 0;
  const by = (['gauge', 'damage'] as const).map((short) => plansFor(team, own, pool, short, eventId));
  const heads = by[0].map((plan) => {
    const pick = new Map<CeFillChoice, Plan['list'][number] & { rank: number }>();
    for (const list of by.map((ps) => ps.find((p) => p.m.key === plan.m.key)!.list)) {
      const max = Math.max(...list.map((x) => x.value), 1);
      for (const from of ['own', 'any', 'rest'] as const) {
        for (const x of list.filter((y) => y.from === from).slice(0, HEAD[from])) {
          const rank = x.value / max + (from === 'own' ? 0.5 : 0);
          if (rank > (pick.get(x.c)?.rank ?? -1)) pick.set(x.c, { ...x, rank });
        }
      }
    }
    return { plan, list: [...pick.values()] };
  });
  const copies = (c: CeFillChoice) => pool.own.filter((x) => x.ce.collectionNo === c.ce.collectionNo && x.mlb === c.mlb).length;

  const hints: CeHint[] = [];
  const couples = heads.flatMap((a, i) => heads.slice(i + 1).map((b) => [a, b] as const));
  couples.forEach(([a, b], n) => {
    if (over() || hints.length >= PAIRS) return;
    const share = left() / (n === couples.length - 1 ? 1 : 2), until = performance.now() + share;
    const per = opts.perTryMs ?? Math.max(500, Math.min(2000, share / 10));
    const dream = attempt(wear(team, dreamOf(a.plan), dreamOf(b.plan)), per);
    if (!dream.ok && dream.certain) return;
    const pairs = a.list.flatMap((x) => b.list.map((y) => ({ x, y, rank: x.rank + y.rank })))
      .filter(({ x, y }) => !(x.from === 'own' && y.from === 'own' && x.c.ce === y.c.ce && x.c.mlb === y.c.mlb && copies(x.c) < 2))
      .sort((p, q) => q.rank - p.rank);
    const failed: [Strength, Strength][] = [], used = new Map<string, number>();
    for (const { x, y } of pairs) {
      if (over() || performance.now() >= until || hints.length >= PAIRS) return;
      const ids = [`a${x.c.ce.collectionNo}`, `b${y.c.ce.collectionNo}`];
      if (ids.some((k) => (used.get(k) ?? 0) >= 2)) continue;   // variety
      const sx = strength(x.c), sy = strength(y.c);
      if (failed.some(([f, g]) => weaker(sx, f) && weaker(sy, g))) continue;
      const r = attempt(wear(team, withCe(a.plan.m, x.c), withCe(b.plan.m, y.c)), per);
      if (!r.ok) { if (r.certain && sx && sy) failed.push([sx, sy]); continue; }
      let cx = x.c, cy = y.c;
      if (x.from !== 'own' && cx.mlb && !over() && attempt(wear(team, withCe(a.plan.m, plain(cx)), withCe(b.plan.m, cy)), per).ok) cx = plain(cx);
      if (y.from !== 'own' && cy.mlb && !over() && attempt(wear(team, withCe(a.plan.m, cx), withCe(b.plan.m, plain(cy))), per).ok) cy = plain(cy);
      const h: CeHint = { ...hintOf(a.plan.m, cx, x.from), and: hintOf(b.plan.m, cy, y.from) };
      for (const k of ids) used.set(k, (used.get(k) ?? 0) + 1);
      hints.push(h); opts.onHint?.(h);
    }
  });
  return hints;
}
