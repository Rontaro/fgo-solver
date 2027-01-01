/* The cheapest way to farm several materials at once: which nodes, how many runs, and what a run is worth today. */
import { opensOn, priceOf, type Cut, type Node } from '../events/where';

/** AP that come back in a day, one every five minutes. */
export const AP_A_DAY = 288;
const YEAR = 365 * 86400, FEW = 30, EPS = 1e-9;

/**
 * Fewest AP to get at least `want` of everything: runs x >= 0 with sum(gives * x) >= want, sum(cost * x) least.
 * Solved from its dual (the worth of each item in AP: as high as it can be with no node worth more than it costs), which
 * starts from a valid point as costs are positive. Every item must be given by some node.
 */
export function cheapest(cost: readonly number[], gives: readonly (readonly number[])[], want: readonly number[]): { runs: number[]; worth: number[] } {
  const m = cost.length, n = want.length;
  const T = cost.map((c, j) => [...gives[j]!, c]);
  const goal = [...want.map((w) => -w), 0];
  // labels: 0..n-1 the items, n.. the nodes
  const row = cost.map((_, j) => n + j), col = want.map((_, i) => i);
  for (let step = 0; step < 50 * (m + n); step++) {
    let c = -1;
    const careful = step > 5 * (m + n);   // the first one in order: slower, but it cannot go round in circles
    for (let i = 0; i < n; i++) if (goal[i]! < -EPS && (c < 0 || (careful ? col[i]! < col[c]! : goal[i]! < goal[c]!))) c = i;
    if (c < 0) break;
    let r = -1, best = Infinity;
    for (let j = 0; j < m; j++) {
      const a = T[j]![c]!;
      if (a <= EPS) continue;
      const q = T[j]![n]! / a;
      if (q < best - EPS || (q < best + EPS && row[j]! < row[r]!)) { best = q; r = j; }
    }
    if (r < 0) throw new Error('an item that no node gives');
    const R = T[r]!, p = R[c]!;
    for (const L of [...T, goal]) {
      if (L === R) continue;
      const f = L[c]! / p;
      if (f) for (let i = 0; i <= n; i++) if (i !== c) L[i]! -= f * R[i]!;
      L[c] = -f;
    }
    for (let i = 0; i <= n; i++) R[i] = i === c ? 1 / p : R[i]! / p;
    [row[r], col[c]] = [col[c]!, row[r]!];
  }
  const runs = cost.map(() => 0), worth = want.map(() => 0);
  col.forEach((l, i) => { if (l >= n) runs[l - n] = Math.max(0, goal[i]!); });
  row.forEach((l, j) => { if (l < n) worth[l] = Math.max(0, T[j]![n]!); });
  return { runs, worth };
}

/** What a run gives of each wanted item. Few drops seen can be luck: they count for as little as they can be worth (see `bestNodes`). */
function givesOf(node: Node, wanted: ReadonlyMap<number, number>): Map<number, number> {
  const out = new Map<number, number>(), seen = new Map<number, number>();
  if (node.once) return out;
  for (const d of node.list) {
    if (d.svt || !wanted.has(d.id)) continue;
    out.set(d.id, (out.get(d.id) ?? 0) + d.num * d.times);
    seen.set(d.id, (seen.get(d.id) ?? 0) + node.runs * d.times);
  }
  for (const [id, n] of out) { const s = seen.get(id)!; if (s < FEW) out.set(id, n / (1 + 2 / Math.sqrt(Math.max(s, 1)))); }
  return out;
}

export interface Trip { node: Node; runs: number; ap: number; /** expected from all the runs, of what is wanted */ gets: [id: number, n: number][] }
export interface Today { node: Node; ap: number; end?: number; /** AP of the plan that one AP spent here saves: 1 = as good as the plan */ value: number; gets: [id: number, n: number][] }
export interface FarmPlan { trips: Trip[]; ap: number; /** wanted, but no node gives them */ nowhere: number[]; today: Today[] }

/**
 * `always`: the nodes that stay open. `events`: those of the events on now, which count for today only, as do AP cuts that end
 * and nodes that take Storm Pods (there are only a few a day).
 */
export function farmPlan(wanted: ReadonlyMap<number, number>, always: readonly Node[], events: readonly Node[], cuts: readonly Cut[], now: number, day: number): FarmPlan {
  const pool = always.filter((n) => !n.also && n.ap > 0).map((node) => {
    const p = priceOf(node, cuts, now);
    return { node, ap: p.end !== undefined && p.end < now + YEAR ? node.ap : p.ap, gives: givesOf(node, wanted) };
  }).filter((x) => x.gives.size && x.ap > 0);
  const known = new Set(pool.flatMap((x) => [...x.gives.keys()]));
  const ids = [...wanted].filter(([id, n]) => n > 0 && known.has(id)).map(([id]) => id);
  const { runs, worth } = cheapest(pool.map((x) => x.ap), pool.map((x) => ids.map((id) => x.gives.get(id) ?? 0)), ids.map((id) => wanted.get(id)!));
  const trips = pool.flatMap((x, i): Trip[] => {
    const r = Math.ceil(runs[i]! - 1e-6);
    return r > 0 ? [{ node: x.node, runs: r, ap: r * x.ap, gets: [...x.gives].map(([id, n]): [number, number] => [id, n * r]) }] : [];
  }).sort((a, b) => b.ap - a.ap);
  const value = new Map(ids.map((id, i) => [id, worth[i]!]));
  const today = [...events, ...always].filter((n) => n.ap > 0 && opensOn(n.days, day)).flatMap((node): Today[] => {
    const { ap, end } = priceOf(node, cuts, now), gives = givesOf(node, wanted);
    const v = ap > 0 ? [...gives].reduce((a, [id, n]) => a + n * (value.get(id) ?? 0), 0) / ap : 0;
    return v > 0 ? [{ node, ap, end, value: v, gets: [...gives] }] : [];
  }).sort((a, b) => b.value - a.value);
  return { trips, ap: trips.reduce((a, x) => a + x.ap, 0), nowhere: [...wanted].filter(([id, n]) => n > 0 && !known.has(id)).map(([id]) => id), today };
}
