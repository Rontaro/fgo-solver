import { scoreKey } from '../data/boards';
import type { Effect, CompactCE, CompactMC, Constants, EffectKind } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import type { Loadout, Suggestion } from './suggest';
import { further, Keep, solve as realSolve, type FirePlan, type Partial, type Solution, type SolveResult } from './solve';

/*
 * Team autocomplete: fill the free slots from the roster and the support slots
 * from the support pool, then run the solver on each combination, best-scored
 * combination first.
 *
 * Candidates: no unsupported effects, not one of the locked members, at least
 * one helpful skill effect (see helpfulValues). A member is identified by
 * svt.collectionNo + key, so one member is never used twice.
 *
 * Score: total battery (gainNp, 0.01% units) plus buff values (permille), both
 * at the member's skill levels, counting only the effects that can help the
 * team. A damaging-NP holder gets DPS_BONUS when no locked member has one.
 *
 * Combinations: every subset of the top maxCandidates of each pool (at most
 * C(12, 5) x 12 = 9504 combinations), sorted by total score with a stable
 * tie order (lexicographic candidate rank). Enumerated eagerly: the bound
 * keeps it small. Within a combination, the picks go to the free slots in
 * descending score order, and the slots keep their order (front = the first 3
 * filled slots): placements are not permuted. With fewer candidates than free
 * slots, the surplus slots stay empty.
 *
 * Time: each solve gets min(maxPerTeam, remaining total). solve is
 * synchronous; autocomplete yields (deps.yieldNow) between combinations, which
 * is when a cancel posted to a worker can land. Within one solve, the flag is
 * only seen if it was set before the solve started (or from onSolution), so
 * maxPerTeam is the bound there.
 *
 * Event CEs (req.ceFill, event nodes): an auto-picked member without a CE is
 * equipped before its solve. Supports get ceFill.support (any friend can bring
 * it); roster picks take ceFill.roster in order, each owned copy once per team.
 * Suggested teams (req.suggested, suggest.ts) wear the user's own CEs of ceFill.usual instead, one copy each (@k<index>).
 * An equipped member's key gets a suffix (@s, or @<roster index>) so a key
 * still names one exact member: equippedMember rebuilds it from the base key.
 */

/** Which share of the teams to try, when several workers split them (solver/pool.ts): every n-th, from i. */
export interface Part { i: number; n: number }

/** A CE to equip on auto-picked members (event nodes). */
export interface CeFillChoice { ce: CompactCE; lv: number; mlb: boolean }
export interface CeFill { roster: readonly CeFillChoice[]; support: CeFillChoice | null;
  /** The user's other free copies, for the suggested teams. */
  usual?: readonly CeFillChoice[];
  /** What a friend's attacker may wear instead of `support` (@f<index>), for the suggested teams. */
  friend?: readonly CeFillChoice[] }

export const withCe = (m: TeamMember, c: CeFillChoice, tag: string): TeamMember =>
  ({ ...m, ce: c.ce, ceLv: Math.min(c.lv, c.ce.atkGrowth.length), ceMlb: c.mlb, key: `${m.key}@${tag}` });

/**
 * The member a key names when autocomplete equipped it (key "<base>@s" or
 * "<base>@<i>"), from its base member and the same ceFill; null when the key
 * has no suffix or the suffix does not resolve.
 */
export function equippedMember(key: string, base: (k: string) => TeamMember | undefined, fill: CeFill): TeamMember | null {
  const at = key.lastIndexOf('@');
  if (at < 0) return null;
  const m = base(key.slice(0, at));
  const tag = key.slice(at + 1);
  const c = tag === 's' ? fill.support : /^\d+$/.test(tag) ? fill.roster[Number(tag)] : /^k\d+$/.test(tag) ? fill.usual?.[Number(tag.slice(1))] : /^f\d+$/.test(tag) ? fill.friend?.[Number(tag.slice(1))] : undefined;
  return m && c ? withCe(m, c, tag) : null;
}

/** pool: the user's own short list for this slot, each tried in turn (in list order). */
export type Slot = { locked: TeamMember } | { free: true } | { support: true } | { pool: readonly TeamMember[] };

/** Every way to pick one member per pool slot (no member twice), in list order. */
function poolPicks(pools: readonly (readonly TeamMember[])[]): TeamMember[][] {
  let out: TeamMember[][] = [[]];
  for (const pool of pools) {
    out = out.flatMap((pick) => pool.filter((m) => !pick.some((x) => sameMember(x, m))).map((m) => [...pick, m]));
  }
  return out;
}

export interface AutocompleteOptions {
  maxMs: number;
  maxPerTeam: number;
  onSolution?: (s: Solution, team: readonly TeamMember[]) => void;
  cancel?: { cancelled: boolean };
}

export interface AutocompleteRequest {
  slots: readonly Slot[];
  roster: readonly TeamMember[];
  supportPool: readonly TeamMember[];
  /** Keys of the locked and listed members that are supports: a team has one support at most. */
  supportKeys?: readonly string[];
  mc: CompactMC; mcLv: number; quest: Quest; constants: Constants;
  opts: AutocompleteOptions;
  maxCandidates?: number;
  /** Event CEs for the auto-picked members (absent: they stay without a CE). */
  ceFill?: CeFill;
  /**
   * Complete (exhausted) solves of earlier runs on the same quest and MC, by
   * teamKey: a team found here is not solved again. New complete solves are
   * added to it.
   */
  cache?: Map<string, readonly Solution[]>;
  /** Teams to try before the combinations (suggest.ts), the likeliest first. */
  suggested?: readonly Suggestion[];
  /** Only this share of the teams. */
  part?: Part;
}

/** A team's identity for SolveCache: every member's key and stats, in slot order. */
export const teamKey = (team: readonly TeamMember[]) => team.map((m) =>
  [m.key, m.svt.id, m.lv, m.npLv, m.skillLv.join('/'), m.append2Lv, m.append3Lv ?? 0, m.append5Lv ?? 0, m.grand ? 1 : 0, m.bond5 ? 1 : 0, scoreKey(m.score), m.fou, m.ce?.id ?? '-', m.ceLv, m.ceMlb ? 1 : 0].join(':')).join('|');

export interface AutocompleteResult {
  results: { team: TeamMember[]; solutions: Solution[] }[];
  triedTeams: number;
  /** Every combination was tried and every solve exhausted its search. */
  exhausted: boolean;
}

export interface AutocompleteDeps {
  solve?: typeof realSolve;
  now?: () => number;
  yieldNow?: () => Promise<void>;
}

export const DPS_BONUS = 10_000;
const BUFFS: readonly EffectKind[] = ['atkUp', 'cardUp', 'npDmgUp', 'powerUp'];

const isDps = (m: TeamMember) => m.svt.np !== null;
const attacks = (m: TeamMember) => !!m.svt.forms || (m.svt.np !== null && !m.svt.np.noDamage);
const sameMember = (a: TeamMember, b: TeamMember) => a.key === b.key && a.svt.collectionNo === b.svt.collectionNo;

/** Debuffs that help whoever fires an NP; one on a single enemy counts for half. */
const DEBUFFS: readonly EffectKind[] = ['defDown', 'cardResDown'];
const onEnemies = (e: Effect) => (!DEBUFFS.includes(e.kind) ? 0 : e.target === 'enemyAll' ? 1 : e.target === 'enemy' ? 0.5 : 0);

/** Values of the helpful skill effects at the member's skill levels: [battery, buffs]. */
function helpfulValues(m: TeamMember): [number, number] {
  let battery = 0, buffs = 0;
  for (const sk of m.svt.skills) {
    const lv = m.skillLv[sk.num - 1] ?? 1;
    for (const e of sk.effects) {
      const debuff = onEnemies(e) * Math.max(0, e.lv[Math.min(lv, e.lv.length) - 1]?.value ?? 0);
      if (debuff) { buffs += debuff; continue; }
      const party = e.target === 'ptOne' || e.target === 'ptAll' || e.target === 'ptOther';
      if (!party && !(e.target === 'self' && isDps(m))) continue;
      const v = e.lv[Math.min(lv, e.lv.length) - 1]?.value ?? 0;
      if (v <= 0) continue;
      if (e.kind === 'gainNp') battery += v;
      else if (BUFFS.includes(e.kind)) buffs += v;
    }
  }
  return [battery, buffs];
}

/** Candidate score, or null when the member has no helpful effect. */
export function candidateScore(m: TeamMember, lockedHasDps: boolean): number | null {
  const [battery, buffs] = helpfulValues(m);
  const helpful = battery > 0 || buffs > 0;
  // Only its NP helps (Caligula's DEF down): after everyone who does something from the first turn.
  if (!helpful) return !isDps(m) && m.svt.supportNp?.extra.some((e) => onEnemies(e) || ((e.target === 'ptOne' || e.target === 'ptAll' || e.target === 'ptOther') && (e.kind === 'gainNp' || BUFFS.includes(e.kind)))) ? 1 : null;
  return battery + buffs + (!lockedHasDps && isDps(m) ? DPS_BONUS : 0);
}

/** Suggested teams: a quick look at each, then deeper ones at those it did not settle (each goes on from where it stopped, see Keep), every team once before any of its other CE setups. Time per team, the share of the whole time gone when the round ends, and whether the team keeps to its plan (who fires on which waves): most teams are played as they were thought of, and the lines to try are far fewer. */
const ROUNDS = [[300, 0.1, true], [700, 0.25, true], [4000, 0.8, true], [7000, 0.95, false]] as const;
/** Lines wanted from one suggested team: more teams are worth more than more lines. */
const PER_SUGGESTED = 5;

/** States remembered by each worker when several run at once: they share the memory of the page. */
const PART_MEMO = 1_000_000;
/** States kept, all the unfinished teams together, to go on from where each stopped: beyond, a team starts again. */
const KEEP_MAX = 400_000;

interface Cand { m: TeamMember; score: number }

export function candidates(pool: readonly TeamMember[], locked: readonly TeamMember[], max: number): Cand[] {
  const lockedHasDps = locked.some(isDps);
  const out: Cand[] = [];
  pool.forEach((m) => {
    if (m.svt.unsupported.length) return;
    if (locked.some((l) => sameMember(l, m))) return;
    if (out.some((c) => sameMember(c.m, m))) return;
    const score = candidateScore(m, lockedHasDps);
    if (score !== null) out.push({ m, score });
  });
  // Array.prototype.sort is stable: equal scores keep pool order.
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

/** Index subsets of size k of 0..n-1, lexicographic. */
function subsets(n: number, k: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (start: number) => {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i = start; i <= n - (k - cur.length); i++) { cur.push(i); rec(i + 1); cur.pop(); }
  };
  rec(0);
  return out;
}

interface Combo { free: Cand[]; support: Cand[]; score: number; rank: number[] }

/** All combinations, best total score first; ties by candidate rank (roster, then support). */
export function combinations(free: Cand[], nFree: number, support: Cand[], nSupport: number): Combo[] {
  const fs = subsets(free.length, Math.min(nFree, free.length));
  const ss = subsets(support.length, Math.min(nSupport, support.length));
  const out: Combo[] = [];
  for (const f of fs) for (const s of ss) {
    const fc = f.map((i) => free[i]), sc = s.map((i) => support[i]);
    const all = [...fc, ...sc];
    // A support can be the same servant as a roster pick, but not the same member or key.
    if (new Set(all.map((c) => c.m.key)).size !== all.length) continue;
    out.push({ free: fc, support: sc, score: all.reduce((a, c) => a + c.score, 0), rank: [...f, ...s] });
  }
  return out.sort((a, b) => b.score - a.score || cmpRank(a.rank, b.rank));
}
const cmpRank = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

export async function autocomplete(req: AutocompleteRequest, deps: AutocompleteDeps = {}): Promise<AutocompleteResult> {
  const solve = deps.solve ?? realSolve;
  const now = deps.now ?? (() => performance.now());
  const yieldNow = deps.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0)));
  const { slots, opts } = req;
  const max = req.maxCandidates ?? 12;
  const t0 = now();

  const locked = slots.flatMap((s) => ('locked' in s ? [s.locked] : []));
  const nFree = slots.filter((s) => 'free' in s).length;
  const nSupport = slots.filter((s) => 'support' in s).length;
  const pools = slots.flatMap((s) => ('pool' in s ? [s.pool] : []));
  const isSupport = new Set(req.supportKeys ?? []);
  const picks = poolPicks(pools).filter((pick) => nSupport + [...locked, ...pick].filter((m) => isSupport.has(m.key)).length <= 1);
  // Free / support picks never repeat a member of a pool slot's list (candidates exclude it).
  const listed = pools.flat();
  const base = combinations(candidates(req.roster, [...locked, ...listed], max), nFree, candidates(req.supportPool, [...locked, ...listed], max), nSupport);
  const combos = picks.filter((pick) => !pick.some((m) => locked.some((l) => sameMember(l, m))))
    .flatMap((pick) => base.map((c) => ({ ...c, pool: pick })));

  const results: AutocompleteResult['results'] = [];
  let allExhausted = true;
  // A cache hit takes no time: yield only after a real solve (a timer per hit would cost more than the hit saves).
  let solved = false;
  const left = () => opts.maxMs - (now() - t0), stop = () => !!opts.cancel?.cancelled || left() <= 0;
  const friends = new Set(req.supportPool.map((m) => m.key));
  /** The same party: the front line in any order, then the back line. */
  const partyKey = (team: readonly TeamMember[]) => { const k = teamKey(team).split('|'); return [...k.slice(0, 3).sort(), ...k.slice(3)].join('|'); };
  /** The teams tried so far, by partyKey, and whether nothing is left to look for in them. */
  const seen = new Map<string, { at: number; closed: boolean }>();
  /** How far the best line of a team without a clear got, by partyKey. */
  const close = new Map<string, Partial>();

  /** The unfinished searches of the suggested teams, by partyKey. */
  const keeps = new Map<string, Keep>();
  let kept = 0;

  const equip = (picked: readonly (TeamMember | null | undefined)[], loadout: Loadout = []): TeamMember[] => {
    let nextCe = 0;
    return slots.flatMap((s, i) => {
      const m = picked[i];
      if (!m) return [];
      const c = loadout.find((x) => x.key === m.key), choice = c && (c.friend ? req.ceFill?.friend : req.ceFill?.usual)?.[c.ce];
      if (choice) return [withCe(m, choice, `${c.friend ? 'f' : 'k'}${c.ce}`)];
      if ('locked' in s || 'pool' in s) return [m];
      if (req.ceFill && !m.ce && friends.has(m.key) && req.ceFill.support) return [withCe(m, req.ceFill.support, 's')];
      // The event CEs only when the user's others are not on: they would take the same copies.
      if (req.ceFill && !m.ce && !friends.has(m.key) && !loadout.length && nextCe < req.ceFill.roster.length) return [withCe(m, req.ceFill.roster[nextCe]!, String(nextCe++))];
      return [m];
    });
  };
  const solvedBy = (team: readonly TeamMember[]) => { const x = seen.get(partyKey(team)); return !!x && results[x.at]!.solutions.length > 0; };
  /** Plans with every line tried. */
  const hopeless = new Set<string>(), planKey = (party: string, fire: FirePlan) => party + JSON.stringify(fire);
  const attempt = (team: TeamMember[], maxMs: number, maxSolutions?: number, again?: boolean, fire?: FirePlan): void => {
    const key = teamKey(team), party = partyKey(team), before = seen.get(party);
    if (before?.closed) return;
    const put = (solutions: Solution[], closed: boolean) => {
      if (before) results[before.at] = { team, solutions }; else results.push({ team, solutions });
      seen.set(party, { at: before?.at ?? results.length - 1, closed });
    };
    const hit = req.cache?.get(key);
    if (hit) {
      for (const s of hit) opts.onSolution?.(s, team);
      put([...hit], true);
      return;
    }
    solved = true;
    const keep = again === undefined ? undefined : keeps.get(party) ?? new Keep(), had = keep?.size ?? 0;
    const r: SolveResult = solve(team, req.mc, req.mcLv, req.quest, req.constants, {
      maxMs: Math.min(maxMs, left()), cancel: opts.cancel, ...(maxSolutions && { maxSolutions }), ...(again && { noSure: true }), ...(fire && { fire }), ...(keep && { keep }), ...(req.part && { memoCap: PART_MEMO }),
      onSolution: opts.onSolution && ((s) => opts.onSolution!(s, team)),
    });
    if (r.best) close.set(party, r.best);
    if (keep) {
      kept += keep.size - had;
      // Settled, or no room: the teams before this one are likelier.
      if (r.solutions.length || (r.exhausted && !fire) || kept > KEEP_MAX) { kept -= keep.size; keeps.delete(party); } else keeps.set(party, keep);
    }
    // Every line of a plan says nothing about the others.
    if (fire && r.exhausted) { hopeless.add(planKey(party, fire)); if (!r.solutions.length) { put(before ? results[before.at]!.solutions : [], false); return; } }
    if (r.exhausted && !fire) req.cache?.set(key, r.solutions);
    else if (r.solutions.length || !maxSolutions) allExhausted = false;
    put(r.solutions, (r.exhausted && !fire) || r.solutions.length > 0);
  };

  // 1. The suggested teams. A team stays whole in its part, with all its CE setups.
  const part = req.part ?? { i: 0, n: 1 }, ids = new Map<string, number>();
  const queue = (req.suggested ?? []).map((x) => ({ ...x, team: equip(x.team, x.loadout), id: x.team.map((m) => m?.key ?? '').join('|') }))
    // The plan speaks of the members with their CE.
    .map((x) => ({ ...x, fire: x.fire && Object.fromEntries(x.team.flatMap((m) => { const f = x.fire![m.key.split('@')[0]!]; return f ? [[m.key, f]] : []; })) }))
    .filter((x) => { if (!ids.has(x.id)) ids.set(x.id, ids.size); return ids.get(x.id)! % part.n === part.i; });
  /** Same members, and a CE setup that already works is part of this one: nothing new to learn. */
  const works = (x: (typeof queue)[number]) => queue.some((y) => y !== x && y.id === x.id && y.loadout.length < x.loadout.length
    && y.loadout.every((l) => x.loadout.some((k) => k.key === l.key && k.ce === l.ce && !k.friend === !l.friend)) && solvedBy(y.team));
  // After the quick look, in turn: the likeliest on paper and the ones that got closest (a stable sort).
  const reached = (x: (typeof queue)[number]) => close.get(partyKey(x.team)) ?? null;
  const byCloseness = () => [...queue].sort((a, b) => { const p = reached(a), q = reached(b); return p && (!q || further(p, q)) ? -1 : q && further(q, p) ? 1 : 0; });
  for (const [perTeam, share, planned] of ROUNDS) {
    const quick = perTeam === ROUNDS[0][0], near = quick ? [] : byCloseness();
    const order = [...new Set(queue.flatMap((y, k) => (quick ? [y] : [y, near[k]!])))], first = new Set(new Map([...order].reverse().map((x) => [x.id, x])).values());
    for (const x of quick ? order : [...order.filter((y) => first.has(y)), ...order.filter((y) => !first.has(y))]) {
      if (solved) { await yieldNow(); solved = false; }
      if (stop() || now() - t0 > opts.maxMs * share) break;
      if (works(x)) continue;
      // The plan, and when it cannot work the same attackers whenever they like: a plan that fails is over in no time.
      const party = partyKey(x.team), end = now() + perTeam, loose = x.fire && Object.fromEntries(Object.keys(x.fire).map((k) => [k, req.quest.waves.map((_, i) => i)]));
      for (const plan of planned && x.fire ? [x.fire, loose!] : [undefined]) {
        // A plan that leaves nothing out is the whole search.
        const fire = plan && x.team.every((m) => !attacks(m) || plan[m.key]?.length === req.quest.waves.length) ? undefined : plan;
        if (fire && hopeless.has(planKey(party, fire))) continue;
        if (stop() || end - now() < 100 || solvedBy(x.team)) break;
        attempt(x.team, end - now(), PER_SUGGESTED, !quick, fire);
      }
    }
  }

  // 2. Every combination.
  for (const [at, combo] of combos.entries()) {
    if (at % part.n !== part.i) continue;
    if (solved) { await yieldNow(); solved = false; }
    if (stop()) { allExhausted = false; break; }
    // Picks are already in descending score order (candidate lists are sorted, subsets lexicographic).
    const freePicks = [...combo.free], supportPicks = [...combo.support], listPicks = [...combo.pool];
    attempt(equip(slots.map((s) => ('locked' in s ? s.locked : 'pool' in s ? listPicks.shift()
      : ('free' in s ? freePicks.shift() : supportPicks.shift())?.m))), opts.maxPerTeam);
  }
  return { results, triedTeams: results.length, exhausted: allExhausted && [...seen.values()].every((x) => x.closed) };
}
