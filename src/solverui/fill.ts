import { FARM_KINDS } from '../app/settings';
import type { CompactCE, CompactServant, Farm, FarmKind } from '../data/types';
import type { TeamMember } from '../engine/state';
import type { OwnedCE, OwnedServant } from '../roster/types';
import type { Solution } from '../solver/solve';
import { ownedToMember, supportMember, type CeChoice } from './members';
import { isUsable } from './picker';
import { stillWorks, type Fight } from './spare';

/** The party cost taken when the user has not said theirs: Master level 150. */
export const USUAL_COST = 113;

/** What the user has to fill the free places with. */
export interface Bag { servants: ReadonlyMap<number, CompactServant>; owned: readonly OwnedServant[]; ces: ReadonlyMap<number, CompactCE>; ownedCes: readonly OwnedCE[] }
/** The party with the free places taken (same places, new keys there) and a CE for who had none. */
export interface Filled { team: string[]; members: Map<string, TeamMember>; /** Members put in or given a CE, and the ones put in. */ changed: string[]; seated: string[]; cost: number;
  /** The turns no longer work with what the user picked. */ broken?: true }
/** What the user picked for a place: who sits there, and the CE (null = none). */
export interface Pin { no?: number; ce?: CeChoice | null }

export const farmIn = (ce: CompactCE, mlb: boolean, eventId: number): Farm[] => ((mlb ? ce.farmMlb : ce.farm) ?? []).filter((f) => !f.eventId || f.eventId === eventId);

/** Points are little next to a share of what a node gives, bond aside (50 points are about 5% of a 90+ node). */
const worth = (f: Farm) => (!f.flat || f.kind === 'fp' ? f.value : f.kind === 'bond' ? f.value * 0.9 : f.value / 1e5);

/** What a CE gives, one number per thing in order of preference: the event's items, then bond, QP... or what the user wants first. */
function gains(ce: CompactCE, mlb: boolean, eventId: number, first: FarmKind | null, party: readonly TeamMember[]): number[] {
  const farm = farmIn(ce, mlb, eventId);
  const of = (k: FarmKind) => farm.reduce((n, f) => {
    if (f.kind !== k) return n;
    // Bond for some traits only: as many of the party as have one.
    const part = f.traits && party.length ? party.filter((m) => m.svt.traits.some((t) => f.traits!.includes(t))).length / party.length : f.traits ? 0 : 1;
    return n + worth(f) * part;
  }, 0);
  const event = eventId ? ((mlb ? ce.bonusMlb : ce.bonus) ?? []).reduce((n, b) => (b.eventId === eventId ? n + b.value * (b.kind === 'drop' ? 1 : 1e-4) : n), 0) : 0;
  const rest = FARM_KINDS.filter((k) => k !== first).map(of);
  return first ? [of(first), event, ...rest] : [event, ...rest];
}

/** Best first: by the first thing one gives more of. */
const compare = (a: readonly number[], b: readonly number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i]! - a[i]!; return 0; };

/** The user's CEs that bring something home on this node, best first, each once. */
export function homeCes(ces: readonly CompactCE[], owned: readonly OwnedCE[], eventId: number, first: FarmKind | null): CompactCE[] {
  return ces.flatMap((ce) => {
    const mine = owned.filter((o) => o.collectionNo === ce.collectionNo);
    if (!mine.length) return [];
    const g = gains(ce, mine.some((o) => o.mlb), eventId, first, []);
    return g.some((x) => x > 0) ? [{ ce, g }] : [];
  }).sort((a, b) => compare(a.g, b.g)).map((x) => x.ce);
}

/**
 * Fills the places nobody needs with the user's own servants, and gives every
 * own member without a CE one that brings something home (event items, bond,
 * QP...), within the party cost. CEs first, then the best servants the cost
 * left pays for. What the user picked (pins, by the key of the member whose
 * place it is) stays, whatever it costs. The turns are replayed with the
 * result: null when there is nothing to put in, or no room.
 */
export function fillPlaces(team: readonly TeamMember[], spare: readonly string[], isFriend: (key: string) => boolean, bag: Bag,
  { maxCost, eventId, first }: { maxCost: number; eventId: number; first: FarmKind | null }, fight: Fight, solution: Solution, pins: ReadonlyMap<string, Pin> = new Map()): Filled | null {
  const costOf = (x: { cost?: number } | null | undefined) => x?.cost;
  const kept = team.filter((m) => !spare.includes(m.key) && !isFriend(m.key));
  let left = maxCost;
  for (const m of kept) {
    const s = costOf(m.svt), c = m.ce ? costOf(m.ce) : 0;
    if (s === undefined || c === undefined) return null;
    left -= s + c;
  }
  const chosen = spare.flatMap((k) => { const no = pins.get(k)?.no, svt = no === undefined ? undefined : bag.servants.get(no); return svt ? [{ k, svt }] : []; });
  for (const c of chosen) left -= c.svt.cost ?? 0;
  for (const p of pins.values()) left -= p.ce?.ce?.cost ?? 0;
  // Who can sit there: not already in the party (the friend aside), and nothing about them we cannot replay.
  const taken = new Set([...kept.map((m) => m.svt.collectionNo), ...chosen.map((c) => c.svt.collectionNo)]);
  const bench = bag.owned.flatMap((o) => { const svt = bag.servants.get(o.collectionNo); return svt && svt.cost !== undefined && isUsable(svt) && !taken.has(o.collectionNo) ? [{ o, svt, cost: svt.cost }] : []; });
  const eventOf = (s: CompactServant) => (eventId ? (s.eventBonus ?? []).reduce((n, b) => n + (b.eventId === eventId ? b.value : 0), 0) : 0);
  const cheap = [...bench].sort((a, b) => a.cost - b.cost);
  const open = spare.filter((k) => !chosen.some((c) => c.k === k));
  const places = Math.min(open.length, bench.length);
  /** The least n servants cost. */
  const least = (n: number, not: ReadonlySet<number> = new Set()) => cheap.filter((x) => !not.has(x.o.collectionNo)).slice(0, n).reduce((a, x) => a + x.cost, 0);
  let seats = places;
  while (seats > 0 && least(seats) > left) seats--;

  // The user's copies the party does not wear yet.
  const free = [...bag.ownedCes];
  for (const w of [...kept.map((m) => ({ ce: m.ce, mlb: m.ceMlb })), ...[...pins.values()].flatMap((p) => (p.ce ? [p.ce] : []))]) if (w.ce) {
    const own = (mlb: boolean | null) => free.findIndex((o) => o.collectionNo === w.ce!.collectionNo && (mlb === null || o.mlb === mlb));
    const i = own(w.mlb) >= 0 ? own(w.mlb) : own(null);
    if (i >= 0) free.splice(i, 1);
  }
  const good = free.flatMap((o) => {
    const ce = bag.ces.get(o.collectionNo);
    if (!ce || ce.cost === undefined) return [];
    const g = gains(ce, o.mlb, eventId, first, kept);
    return g.some((x) => x > 0) ? [{ o, ce, cost: ce.cost, g }] : [];
  }).sort((a, b) => compare(a.g, b.g) || a.cost - b.cost || b.o.lv - a.o.lv);

  const build = (bare: readonly TeamMember[]): Filled | null => {
    let room = left - least(seats);
    const worn: typeof good = [], pinned = (k: string) => pins.get(k)?.ce !== undefined;
    // An open place that will stay empty wears nothing.
    const wearers = [...open.slice(0, seats), ...chosen.map((c) => c.k), ...bare.map((m) => m.key)].filter((k) => !pinned(k)).length;
    for (const c of good) {
      if (worn.length >= wearers) break;
      if (c.cost <= room) { worn.push(c); room -= c.cost; }
    }
    // What is left makes the servants better: the event's first, then the rarest and strongest.
    room += least(seats);
    const best = [...bench].sort((a, b) => eventOf(b.svt) - eventOf(a.svt) || b.svt.rarity - a.svt.rarity || b.o.lv - a.o.lv || b.o.npLv - a.o.npLv || b.o.collectionNo - a.o.collectionNo);
    const seated: typeof bench = [], used = new Set<number>();
    for (let n = 0; n < seats; n++) {
      const x = best.find((y) => !used.has(y.o.collectionNo) && y.cost + least(seats - n - 1, new Set([...used, y.o.collectionNo])) <= room);
      if (!x) break;
      seated.push(x); used.add(x.o.collectionNo); room -= x.cost;
    }
    const members = new Map<string, TeamMember>(), changed: string[] = [], sat: string[] = [];
    const wear = (k: string): CeChoice => {
      const p = pins.get(k)?.ce;
      if (p !== undefined) return p ?? { ce: null, lv: 1, mlb: false };
      const c = worn.shift();
      return c ? { ce: c.ce, lv: c.o.lv, mlb: c.o.mlb } : { ce: null, lv: 1, mlb: false };
    };
    const out = team.map((m): TeamMember | null => {
      if (spare.includes(m.key)) {
        const mine = chosen.find((c) => c.k === m.key), x = mine ? undefined : seated.shift();
        if (!mine && !x) return null;
        const svt = mine?.svt ?? x!.svt, o = x?.o ?? bag.owned.find((v) => v.collectionNo === svt.collectionNo);
        const y = o ? ownedToMember(o, svt, `r${svt.collectionNo}`, wear(m.key)) : supportMember(svt, `g${svt.collectionNo}`, wear(m.key));
        members.set(y.key, y); changed.push(y.key); sat.push(y.key);
        return y;
      }
      if (!bare.includes(m) || (!worn.length && !pinned(m.key))) return m;
      const c = wear(m.key), y = { ...m, ce: c.ce, ceLv: c.ce ? Math.min(c.lv, c.ce.atkGrowth.length) : 1, ceMlb: c.mlb };
      members.set(m.key, y); changed.push(m.key);
      return y;
    });
    if (!changed.length) return null;
    // A place still free stays the member it was, only to keep the places.
    const full = out.map((m, i) => m ?? team[i]!);
    let ok = false;
    try { ok = stillWorks(full, fight, solution); } catch { /* somebody the engine cannot play */ }
    if (!ok && !pins.size) return null;
    return { team: full.map((m) => m.key), members, changed, seated: sat, cost: maxCost - room, ...(!ok && { broken: true as const }) };
  };
  const bare = kept.filter((m) => !m.ce);
  const all = build(bare);
  if (!bare.length || (all && !all.broken)) return all;
  // A CE more can move the numbers: only on the free places, and where the user put one.
  return build(bare.filter((m) => pins.get(m.key)?.ce)) ?? all;
}
