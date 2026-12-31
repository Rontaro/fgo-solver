/**
 * What to upgrade for a set of nodes. For one node: the user's likeliest wave clearers, each with the usual support for
 * its card (a friend's) and the user's own best helpers. If none has a 3T, even with another of the user's CEs, then
 * the single upgrades and the new CEs that give one. The page tries every answer on the other nodes too (checkInvests)
 * and sorts them by nodes opened. Short searches: an upgrade not listed may still work.
 */
import { GRAND_ATK } from '../data/boards';
import type { Card, CompactMC, Constants } from '../data/types';
import { affinity, type Quest, type TeamMember } from '../engine/state';
import { candidates, type CeFillChoice } from './autocomplete';
import { findCePairs, findCes, ownCesFor, type CeHint, type CePool } from './ces';
import { further, solve, type Partial } from './solve';
import { findUpgrades, maxed, upgraded, type UpgradeKind } from './upgrades';

export interface InvestNode {
  mc: CompactMC; mcLv: number; quest: Quest; constants: Constants; eventId: number;
  /** The user's servants, keys r<collectionNo>. */
  roster: TeamMember[];
  /** The friend support for each NP card, and the helpers to prefer among the user's own (collectionNo, best first). */
  friends: Partial3<TeamMember>; helpers: Partial3<number[]>;
  pool: CePool;
}
type Partial3<T> = { [K in Card]?: T };

export type Invest =
  | { kind: UpgradeKind | 'all'; no: number; npLv?: number; skill?: 1 | 2 | 3 }
  | { kind: 'newCe'; ceNo: number; lv: number; mlb: boolean };
export interface InvestResult {
  /** A team that already does it (its members wear the CEs it needs). */
  ready: TeamMember[] | null;
  /** Single upgrades that give a 3T; no: the servant that gets it. */
  options: { invest: Invest; no: number }[];
  /** What was tried, closest first. */
  tried: TeamMember[][];
}

const DPS_NOW = 5, DPS_LATER = 3, NEAR = 3, PER_TEAM_MS = 1500;
const CARD_POWER: Record<Card, number> = { arts: 1, buster: 1.5, quick: 0.8 };

export const investKey = (i: Invest) => (i.kind === 'newCe' ? `ce:${i.ceNo}:${i.mlb ? 1 : 0}` : `${i.no}:${i.kind}:${i.npLv ?? ''}${i.skill ? `s${i.skill}` : ''}`);

/** A rough first guess, only to choose who gets a real solve: NP damage on the weakest matchup of the waves, and own battery. */
function power(m: TeamMember, { quest, constants }: Pick<InvestNode, 'quest' | 'constants'>): { damage: number; battery: number } {
  const np = m.svt.np!, atk = (m.svt.atkGrowth[m.lv - 1] ?? 0) + m.fou + (m.grand ? GRAND_ATK : 0);
  let rel = Infinity;
  for (const wave of quest.waves) {
    let sum = 0;
    for (const e of wave) {
      try { const a = affinity(constants, m.svt, e); sum += a.triangle * a.attribute * a.classAtk; } catch { /* a class we have no table for */ }
    }
    rel = Math.min(rel, sum / Math.max(1, wave.length));
  }
  let battery = (m.svt.append2[m.append2Lv - 1] ?? 0);
  for (const s of m.svt.skills) {
    for (const e of s.effects) if (e.kind === 'gainNp' && e.target !== 'ptOther') battery += e.lv[Math.min(m.skillLv[s.num - 1] ?? 1, e.lv.length) - 1]?.value ?? 0;
  }
  return { damage: atk * (np.mult[0]?.[m.npLv - 1] ?? 0) * CARD_POWER[np.card] * rel, battery };
}

/** The user's wave clearers to try: the best as they are, and the best once upgraded. */
export function clearers(node: Pick<InvestNode, 'roster' | 'quest' | 'constants'>): TeamMember[] {
  const all = node.roster.filter((m) => m.svt.np?.aoe && !m.svt.np.noDamage && !m.svt.np.unsupported?.length && !m.svt.unsupported.length);
  const order = (view: (m: TeamMember) => TeamMember) => {
    const ps = all.map((m) => ({ m, ...power(view(m), node) })), top = Math.max(1, ...ps.map((p) => p.damage));
    return ps.map((p) => ({ m: p.m, v: p.damage / top + 0.6 * Math.min(1, p.battery / 8000) })).sort((a, b) => b.v - a.v).map((x) => x.m);
  };
  const now = order((m) => m).slice(0, DPS_NOW);
  return [...now, ...order((m) => maxed(m, true)).filter((m) => !now.includes(m)).slice(0, DPS_LATER)];
}

/** The clearer, the friend, and the user's two best helpers (one in the back line, for the order change). */
export function teamFor(dps: TeamMember, node: Pick<InvestNode, 'roster' | 'friends' | 'helpers'>): TeamMember[] {
  const card = dps.svt.np!.card, friend = node.friends[card], locked = friend ? [dps, friend] : [dps];
  const others = node.roster.filter((m) => m !== dps && !m.svt.unsupported.length);
  const usual = (node.helpers[card] ?? []).flatMap((no) => others.filter((m) => m.svt.collectionNo === no));
  const rest = candidates(others, locked, 6).map((c) => c.m);
  return [...locked, ...new Set([...usual, ...rest])].slice(0, 4);
}

const wearing = (team: readonly TeamMember[], pool: CePool, h: CeHint): TeamMember[] => {
  const on = [h, ...(h.and ? [h.and] : [])];
  return team.map((m) => {
    const x = on.find((y) => y.key === m.key), c = x && [...pool.own, ...pool.any, ...(pool.rest ?? [])].find((y) => y.ce.collectionNo === x.ceNo);
    return x && c ? { ...m, ce: c.ce, ceLv: x.lv, ceMlb: x.mlb } : m;
  });
};

export interface InvestOptions { maxMs: number; cancel?: { cancelled: boolean }; solveFn?: typeof solve }

export function investNode(node: InvestNode, opts: InvestOptions): InvestResult {
  const { mc, mcLv, quest, constants, pool, eventId } = node, run = opts.solveFn ?? solve, t0 = performance.now();
  const left = () => opts.maxMs - (performance.now() - t0), over = () => left() <= 0 || !!opts.cancel?.cancelled;
  const near: { team: TeamMember[]; best: Partial | null; dps: string }[] = [];
  const isOwn = (m: TeamMember) => node.roster.some((r) => r.key === m.key);
  const done = (ready: TeamMember[] | null, options: InvestResult['options'] = [], extra: TeamMember[][] = []): InvestResult =>
    ({ ready, options, tried: [...extra, ...near.map((n) => n.team)] });

  for (const dps of clearers(node)) {
    if (over()) break;
    const team = teamFor(dps, node);
    const r = run(team, mc, mcLv, quest, constants, { maxMs: Math.min(PER_TEAM_MS, left()), maxSolutions: 1, cancel: opts.cancel });
    if (r.solutions.length) return done(team);
    const i = near.findIndex((n) => r.best && further(r.best, n.best));
    near.splice(i < 0 ? near.length : i, 0, { team, best: r.best, dps: dps.key });
  }
  const top = near.slice(0, NEAR), keys = (t: TeamMember[]) => new Set(t.filter(isOwn).map((m) => m.key));
  // Stops at the first CE the user has, or that a friend can bring: nothing to upgrade then.
  const withCes = (n: (typeof near)[number], p: CePool, ms: number, find: typeof findCes | 'pairs') => {
    let ready: CeHint | null = null;
    const stop = { get cancelled() { return !!ready || !!opts.cancel?.cancelled; } }, own = keys(n.team), news: CeHint[] = [];
    const o = { maxMs: ms, eventId, cancel: stop, solveFn: opts.solveFn, onHint: (h: CeHint) => {
      const free = (x: CeHint) => x.from === 'own' || !own.has(x.key);
      if (free(h) && (!h.and || free(h.and))) ready ??= h; else if (!h.and) news.push(h);
    } };
    if (find === 'pairs') findCePairs(n.team, own, p, mc, mcLv, quest, constants, o);
    else find(n.team, own, p, n.best, mc, mcLv, quest, constants, o);
    return { ready: ready && wearing(n.team, p, ready), news };
  };
  const mine: CePool = { own: pool.own, any: [] };
  for (const n of top) { if (over()) break; const { ready } = withCes(n, mine, left() / 8, findCes); if (ready) return done(ready); }
  if (top[0] && !over()) { const { ready } = withCes(top[0], mine, left() / 8, 'pairs'); if (ready) return done(ready); }

  const found = new Map<string, InvestResult['options'][number]>();
  const add = (invest: Invest, no: number) => { const k = investKey(invest); if (!found.has(k)) found.set(k, { invest, no }); };
  for (const [i, n] of top.entries()) {
    if (over()) break;
    const { ready, news } = withCes(n, { own: [], any: pool.any }, left() / (2 * (top.length - i) + 1), findCes);
    if (ready) return done(ready);
    for (const h of news) add({ kind: 'newCe', ceNo: h.ceNo, lv: h.lv, mlb: h.mlb }, n.team.find((m) => m.key === h.key)!.svt.collectionNo);
  }
  // Upgrades count with the CEs the user has on, not on bare servants.
  const variants = top.flatMap((n) => [...ownCesFor(n.team, n.dps, mine, n.best, eventId, 1), n.team]);
  for (const [i, team] of variants.entries()) {
    if (over()) break;
    const r = findUpgrades(team, keys(team), mc, mcLv, quest, constants,
      { maxMs: left() / (variants.length - i), perTryMs: PER_TEAM_MS, cancel: opts.cancel, solveFn: opts.solveFn });
    const no = (key: string) => team.find((m) => m.key === key)!;
    for (const h of r.hints) {
      const m = no(h.key);
      if (h.kind !== 'ce') { if (isOwn(m)) add({ kind: h.kind, no: m.svt.collectionNo, ...(h.npLv && { npLv: h.npLv }), ...(h.skill && { skill: h.skill }) }, m.svt.collectionNo); }
      else if (m.ce && isOwn(m)) add({ kind: 'newCe', ceNo: m.ce.collectionNo, lv: m.ce.atkGrowth.length, mlb: true }, m.svt.collectionNo);
    }
    if (r.member && !r.hints.length && isOwn(no(r.member))) add({ kind: 'all', no: no(r.member).svt.collectionNo }, no(r.member).svt.collectionNo);
  }
  return done(null, [...found.values()], variants.filter((v) => !near.some((n) => n.team === v)));
}

/** The team with the upgrade, one for each member that can take it. */
export function withInvest(team: readonly TeamMember[], i: Invest, pool: CePool, own: (m: TeamMember) => boolean): { team: TeamMember[]; no: number }[] {
  return team.flatMap((m) => {
    if (!own(m)) return [];
    let x: TeamMember | null = null;
    if (i.kind === 'newCe') {
      const c: CeFillChoice | undefined = [...pool.own, ...pool.any].find((y) => y.ce.collectionNo === i.ceNo);
      // the wave clearer: a helper rarely needs it
      if (c && m.svt.np) x = { ...m, ce: c.ce, ceLv: i.lv, ceMlb: i.mlb };
    } else if (m.svt.collectionNo === i.no) x = i.kind === 'all' ? maxed(m, true) : upgraded(m, { kind: i.kind, npLv: i.npLv, skill: i.skill }, true);
    return x ? [{ team: team.map((y) => (y === m ? x! : y)), no: m.svt.collectionNo }] : [];
  });
}

/** For each upgrade found on other nodes: the servant it gives a 3T with here, or null. */
export function checkInvests(node: InvestNode, tried: readonly TeamMember[][], invests: readonly Invest[], opts: InvestOptions): (number | null)[] {
  const run = opts.solveFn ?? solve, t0 = performance.now(), left = () => opts.maxMs - (performance.now() - t0);
  const own = (m: TeamMember) => node.roster.some((r) => r.key === m.key);
  return invests.map((i, n) => {
    const until = performance.now() + left() / (invests.length - n);
    for (const t of tried.flatMap((x) => withInvest(x, i, node.pool, own))) {
      const ms = Math.min(PER_TEAM_MS, until - performance.now());
      if (ms <= 0 || opts.cancel?.cancelled) break;
      if (run(t.team, node.mc, node.mcLv, node.quest, node.constants, { maxMs: ms, maxSolutions: 1, cancel: opts.cancel }).solutions.length) return t.no;
    }
    return null;
  });
}

const EFFORT: Record<Invest['kind'], number> = { skills: 1, append2: 2, ce: 2, newCe: 3, fou: 4, lv: 5, np: 6, all: 9 };
export interface Ranked { invest: Invest; nodes: { node: number; no: number }[] }
/** One entry per upgrade, most nodes first, then the easier to get. */
export function rankInvests(found: readonly { node: number; invest: Invest; no: number }[]): Ranked[] {
  const by = new Map<string, Ranked>();
  for (const { node, invest, no } of found) {
    const k = investKey(invest), r = by.get(k) ?? { invest, nodes: [] };
    if (!r.nodes.some((x) => x.node === node)) r.nodes.push({ node, no });
    by.set(k, r);
  }
  const cost = (i: Invest) => EFFORT[i.kind] + (i.kind === 'newCe' && i.mlb ? 3 : 0) + (i.kind === 'np' ? (i.npLv ?? 0) / 10 : 0);
  return [...by.values()].sort((a, b) => b.nodes.length - a.nodes.length || cost(a.invest) - cost(b.invest));
}
