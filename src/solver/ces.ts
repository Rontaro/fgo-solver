/**
 * CE hints when a team has no 3T: which single CE, on which member, makes the
 * solver find one. Every hint is a real solve, never an estimate from the
 * missing gauge or damage; those only decide what is tried first. Each try is
 * short, so a CE not listed may still work.
 */
import type { CompactMC, Constants, Effect } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { ceEffects, displayValue, groupOf } from '../solverui/ceFilter';
import type { CeFillChoice } from './autocomplete';
import { solve, type Partial } from './solve';

export interface CePool {
  /** The user's copies that the team does not wear, for the user's own servants. */
  own: readonly CeFillChoice[];
  /** Well-known and event CEs at their best (MLB): any friend can bring one on a support, the user may have to get it. */
  any: readonly CeFillChoice[];
}
export interface CeHint { key: string; ceNo: number; lv: number; mlb: boolean; from: 'own' | 'any' }

const PER_SOURCE = 3;
const MAX_TRIES = 20;
/** A copy that is not MLB, as most people have it. */
const plain = (c: CeFillChoice): CeFillChoice => ({ ...c, mlb: false, lv: Math.min(20, c.ce.atkGrowth.length) });

const withCe = (m: TeamMember, c: CeFillChoice): TeamMember =>
  ({ ...m, ce: c.ce, ceLv: Math.min(c.lv, c.ce.atkGrowth.length), ceMlb: c.mlb });

/** The CE's effects that can matter in this quest for this holder. */
function useful(c: CeFillChoice, m: TeamMember, eventId: number): Effect[] {
  return ceEffects(c.ce, c.mlb).filter((e) => {
    const g = groupOf(e);
    if (!g || g === 'stars' || (e.eventId && e.eventId !== eventId)) return false;
    // A holder whose NP does no damage only helps through the party.
    return m.svt.np !== null || e.target !== 'self';
  });
}

/** How much a CE gives of what the team lacks: gauge or damage first, the other counts a little. */
function relevance(effects: readonly Effect[], short: 'gauge' | 'damage' | null): number {
  let gauge = 0, damage = 0;
  for (const e of effects) {
    const g = groupOf(e), v = displayValue(e);
    if (g === 'np') gauge += v;
    else damage += g === 'flat' ? v / 100 : g === 'oc' || g === 'classRel' ? 20 : v;
  }
  return short === 'gauge' ? gauge + damage / 10 : short === 'damage' ? damage + gauge / 10 : gauge + damage;
}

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
    if (m.ce) seen.add(JSON.stringify(ceEffects(m.ce, m.ceMlb)));
    const list = (['own', 'any'] as const).flatMap((from) => {
      if (from === 'own' && !own.has(m.key)) return [];
      const found = pool[from].flatMap((c, i) => {
        const effects = useful(c, m, eventId);
        return c.ce.unsupported.length || !effects.length ? [] : [{ c, i, from, effects, value: relevance(effects, short) }];
      });
      // The user's copies: strongest first. The others keep their order (the usual ones first).
      if (from === 'own') found.sort((a, b) => b.value - a.value || a.i - b.i);
      return found.filter(({ c }) => {
        const sig = JSON.stringify(ceEffects(c.ce, c.mlb));
        return !seen.has(sig) && !!seen.add(sig);
      }).slice(0, MAX_TRIES);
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
    const got = { own: 0, any: 0 }, done = new Set<number>();
    for (const { c, from } of list) {
      if (over() || performance.now() >= until) return;
      if (got[from] >= PER_SOURCE || done.has(c.ce.collectionNo)) continue;
      if (!attempt(swap(withCe(m, c)), per).ok) continue;
      // Tried at its best first (a failure there rules out both): a plain copy may do as well.
      const use = from === 'any' && c.mlb && !over() && attempt(swap(withCe(m, plain(c))), per).ok ? plain(c) : c;
      const h: CeHint = { key: m.key, ceNo: c.ce.collectionNo, lv: Math.min(use.lv, c.ce.atkGrowth.length), mlb: use.mlb, from };
      got[from]++; done.add(h.ceNo); hints.push(h); opts.onHint?.(h);
    }
  });
  return hints;
}
