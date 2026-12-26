/**
 * Upgrade hints when a team has no 3T: which single investment (skills to 10,
 * a higher NP level, level, Fou, append 2, the CE at MLB / max level) makes
 * the solver find one. Each try is a short solve, so a missing hint never
 * proves that the upgrade cannot work.
 */
import type { CompactMC, Constants } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { solve } from './solve';

export type UpgradeKind = 'skills' | 'np' | 'lv' | 'fou' | 'append2' | 'ce';
/** One member's upgrade: np carries the NP level reached. */
export interface Upgrade { key: string; kind: UpgradeKind; npLv?: number; /** kind skills: this one alone is enough (absent: all three). */ skill?: 1 | 2 | 3 }
export interface UpgradeHints {
  /** Single upgrades that each give a 3T (ordered as tried). */
  hints: Upgrade[];
  /** No single upgrade was enough, but every upgrade of this member together is. */
  member: string | null;
  /** Only upgrades on several members together give a 3T. */
  several: boolean;
  /** Even the whole team fully upgraded found no 3T within the time. */
  hopeless: boolean;
}

const MAX_FOU = 2000;

/** The member with one upgrade applied; null when it is already there. */
export function upgraded(m: TeamMember, u: Omit<Upgrade, 'key'>, stats: boolean): TeamMember | null {
  const maxLv = m.svt.atkGrowth.length;
  switch (u.kind) {
    case 'skills': return stats && (u.skill ? m.skillLv[u.skill - 1]! < 10 : m.skillLv.some((l) => l < 10)) ? { ...m, skillLv: m.skillLv.map((l, i) => (!u.skill || i === u.skill - 1 ? 10 : l)) as TeamMember['skillLv'] } : null;
    case 'np': return stats && u.npLv! > m.npLv && u.npLv! <= 5 ? { ...m, npLv: u.npLv! } : null;
    case 'lv': return stats && m.lv < maxLv ? { ...m, lv: maxLv } : null;
    case 'fou': return stats && m.fou < MAX_FOU ? { ...m, fou: MAX_FOU } : null;
    case 'append2': return stats && m.append2Lv < m.svt.append2.length ? { ...m, append2Lv: m.svt.append2.length } : null;
    case 'ce': {
      if (!m.ce) return null;
      const lv = m.ce.atkGrowth.length;
      return m.ceMlb && m.ceLv >= lv ? null : { ...m, ceMlb: true, ceLv: lv };
    }
  }
}

/** Every upgrade of a member, NP levels one at a time (the lowest that works is reported). */
function upgradesOf(m: TeamMember, stats: boolean): Omit<Upgrade, 'key'>[] {
  const out: Omit<Upgrade, 'key'>[] = [];
  for (const kind of ['ce', 'skills', 'append2', 'lv', 'fou'] as const) if (upgraded(m, { kind }, stats)) out.push({ kind });
  if (stats) for (let np = m.npLv + 1; np <= 5; np++) out.push({ kind: 'np', npLv: np });
  return out;
}

/** A member with every upgrade at once. */
export function maxed(m: TeamMember, stats: boolean): TeamMember {
  let x = m;
  for (const u of upgradesOf(m, stats)) x = upgraded(x, u, stats) ?? x;
  return x;
}

/**
 * stats: keys of the members whose own stats can be upgraded (the user's
 * servants); the others (supports) only get the CE upgrade. maxMs bounds the
 * whole search, perTryMs each solve.
 */
export function findUpgrades(team: readonly TeamMember[], stats: ReadonlySet<string>, mc: CompactMC, mcLv: number,
  quest: Quest, constants: Constants,
  opts: { maxMs: number; perTryMs?: number; cancel?: { cancelled: boolean }; solveFn?: typeof solve }): UpgradeHints {
  const t0 = performance.now();
  const per = opts.perTryMs ?? Math.max(1000, Math.min(5000, opts.maxMs / 6));
  const run = opts.solveFn ?? solve;
  const left = () => opts.maxMs - (performance.now() - t0);
  /** Whether t has a 3T; complete: the search ran to the end (a false is then certain). */
  let complete = false;
  const works = (t: readonly TeamMember[]) => {
    complete = false;
    const ms = Math.min(per, left());
    if (ms <= 0 || opts.cancel?.cancelled) return false;
    const r = run(t, mc, mcLv, quest, constants, { maxMs: ms, maxSolutions: 1, cancel: opts.cancel });
    complete = r.exhausted;
    return r.solutions.length > 0;
  };
  const out: UpgradeHints = { hints: [], member: null, several: false, hopeless: false };
  const can = (m: TeamMember) => stats.has(m.key);
  const candidates = team.filter((m) => upgradesOf(m, can(m)).length > 0);
  if (!candidates.length) return out;
  // The whole team at its best: no 3T there means none for any single upgrade.
  const best = works(team.map((m) => maxed(m, can(m))));
  if (!best && complete) { out.hopeless = true; return out; }
  for (const m of candidates) {
    const swap = (x: TeamMember) => team.map((y) => (y.key === m.key ? x : y));
    if (!works(swap(maxed(m, can(m))))) continue;
    let single = false, npDone = false;
    for (const u of upgradesOf(m, can(m))) {
      if (u.kind === 'np' && npDone) continue;
      if (works(swap(upgraded(m, u, can(m))!))) {
        // One skill costs a third of three: which one is enough, if any.
        const one = u.kind === 'skills' && m.skillLv.filter((l) => l < 10).length > 1 ? ([1, 2, 3] as const).find((skill) => { const x = upgraded(m, { kind: 'skills', skill }, true); return x && works(swap(x)); }) : undefined;
        out.hints.push({ key: m.key, ...u, ...(one && { skill: one }) });
        single = true;
        if (u.kind === 'np') npDone = true;
      }
    }
    if (!single && !out.member) out.member = m.key;
  }
  // Every member's own best fell short (within the time), but the whole team's best works.
  out.several = best && !out.hints.length && !out.member && left() > 0 && !opts.cancel?.cancelled;
  return out;
}
