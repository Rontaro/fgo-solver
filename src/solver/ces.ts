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
export interface CeHint { key: string; ceNo: number; lv: number; mlb: boolean; from: 'own' | 'any' }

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
    if (e.target === 'self' && e.holderTraits && !m.svt.traits.some((t) => e.holderTraits!.includes(t))) return false;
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
/** a gives nothing more than b: where b certainly fails, a does too. */
const weaker = (a: ReturnType<typeof strength>, b: NonNullable<ReturnType<typeof strength>>) =>
  !!a && a.atk <= b.atk && [...a.by].every(([k, v]) => v <= (b.by.get(k) ?? 0)) && [...b.by.values()].every((v) => v >= 0);

const shortOf = (best: Partial | null) => (!best ? null : best.missingDamagePct !== undefined ? 'damage' as const : 'gauge' as const);

/** own: keys of the user's servants. maxMs bounds the whole search, perTryMs each solve. */
export function findCes(team: readonly TeamMember[], own: ReadonlySet<string>, pool: CePool, best: Partial | null,
  mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: { maxMs: number; eventId?: number; perTryMs?: number; cancel?: { cancelled: boolean }; onHint?: (h: CeHint) => void; solveFn?: typeof solve }): CeHint[] {
  const t0 = performance.now(), run = opts.solveFn ?? solve, short = shortOf(best), eventId = opts.eventId ?? 0;
  const left = () => opts.maxMs - (performance.now() - t0);
  const over = () => left() <= 0 || !!opts.cancel?.cancelled;
  const attempt = (t: readonly TeamMember[], ms: number) => {
    const r = run(t, mc, mcLv, quest, constants, { maxMs: Math.min(ms, left()), maxSolutions: 1, cancel: opts.cancel });
    return { ok: r.solutions.length > 0, certain: r.exhausted };
  };

  const plans = team.flatMap((m) => {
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

  const hints: CeHint[] = [];
  plans.forEach(({ m, list }, i) => {
    if (over()) return;
    // Half of what is left to each member, all of it to the last: the likeliest come first.
    const share = left() / (i === plans.length - 1 ? 1 : 2), until = performance.now() + share;
    const per = opts.perTryMs ?? Math.max(500, Math.min(3000, share / 6));
    const swap = (x: TeamMember) => team.map((y) => (y.key === m.key ? x : y));
    // Every useful effect at once: when even that is certainly not enough, no single CE is.
    const top = list.reduce((a, b) => (b.c.ce.atkGrowth.length > a.c.ce.atkGrowth.length ? b : a)).c.ce;
    const effects = list.flatMap((x) => x.effects);
    const dream = attempt(swap({ ...m, ce: { ...top, atkGrowth: [Math.max(...list.flatMap((x) => x.c.ce.atkGrowth))], effects, effectsMlb: effects }, ceLv: 1, ceMlb: true }), per);
    if (!dream.ok && dream.certain) return;
    const got = { own: 0, any: 0, rest: 0 }, done = new Set<number>(), failed: NonNullable<ReturnType<typeof strength>>[] = [];
    for (const { c, from } of list) {
      if (over() || performance.now() >= until) return;
      if (got[from] >= PER_SOURCE[from] || done.has(c.ce.collectionNo)) continue;
      const s = strength(c);
      if (failed.some((f) => weaker(s, f))) continue;
      const r = attempt(swap(withCe(m, c)), per);
      if (!r.ok) { if (r.certain && s) failed.push(s); continue; }
      // Tried at its best first (a failure there rules out both): a plain copy may do as well.
      const use = from !== 'own' && c.mlb && !over() && attempt(swap(withCe(m, plain(c))), per).ok ? plain(c) : c;
      const h: CeHint = { key: m.key, ceNo: c.ce.collectionNo, lv: Math.min(use.lv, c.ce.atkGrowth.length), mlb: use.mlb, from: from === 'own' ? 'own' : 'any' };
      got[from]++; done.add(h.ceNo); hints.push(h); opts.onHint?.(h);
    }
  });
  return hints;
}
