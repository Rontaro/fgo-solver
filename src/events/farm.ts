/** How many runs of which nodes give everything wanted from an event's shop for the least AP, all currencies together. */
import type { Drops } from './drops';

/** `need` of a currency still to farm, with `bonus` more per drop from the CEs worn. */
export interface Need { id: number; need: number; bonus: number }
export interface FarmPlan {
  /** Most runs first. */
  runs: { node: number; times: number; ap: number }[];
  ap: number;
  /** Currencies that no node gives. */
  missing: number[];
}

const EPS = 1e-9;
const gives = (d: Drops, n: Need) => d.list.reduce((a, x) => (x.id === n.id && !x.svt ? a + (x.num + n.bonus) * x.times : a), 0);

/**
 * Smallest cost·x with rows·x >= need and x >= 0 (every number positive or 0): the simplex method on the dual, which starts
 * from a valid point. The answer is in the slack columns of the last objective row.
 */
function cheapest(cost: number[], rows: number[][], need: number[]): number[] {
  const n = cost.length, m = rows.length, width = m + n + 1;
  const table = cost.map((c, j) => [...rows.map((r) => r[j]!), ...cost.map((_, k) => (k === j ? 1 : 0)), c]);
  const goal = [...need.map((x) => -x), ...cost.map(() => 0), 0];
  const basis = cost.map((_, j) => m + j);
  // Bland's rule (always the first column and row that qualify) cannot go round in circles
  for (;;) {
    const col = goal.findIndex((x, k) => k < width - 1 && x < -EPS);
    if (col < 0) break;
    let row = -1;
    table.forEach((t, i) => {
      if (t[col]! <= EPS) return;
      const d = row < 0 ? -1 : t[width - 1]! / t[col]! - table[row]![width - 1]! / table[row]![col]!;
      if (row < 0 || d < -EPS || (Math.abs(d) <= EPS && basis[i]! < basis[row]!)) row = i;
    });
    if (row < 0) break;
    const pivot = table[row]!, p = pivot[col]!;
    for (let k = 0; k < width; k++) pivot[k]! /= p;
    for (const t of [...table, goal]) {
      const f = t[col]!;
      if (t !== pivot && f) for (let k = 0; k < width; k++) t[k]! -= f * pivot[k]!;
    }
    basis[row] = col;
  }
  return goal.slice(m, m + n);
}

/** Nodes that cost something else than AP are left out: they do not compare. So are those one can clear only once. */
export function farmPlan(needs: readonly Need[], nodes: ReadonlyMap<number, Drops>): FarmPlan {
  const all = [...nodes].filter(([, d]) => d.ap > 0 && !d.once), open = needs.filter((n) => n.need > 0);
  const missing = open.filter((n) => !all.some(([, d]) => gives(d, n) > 0)).map((n) => n.id);
  const want = open.filter((n) => !missing.includes(n.id));
  if (!want.length) return { runs: [], ap: 0, missing };
  const rows = want.map((n) => all.map(([, d]) => gives(d, n))), cost = all.map(([, d]) => d.ap);
  const times = cheapest(cost, rows, want.map((n) => n.need)).map((x) => Math.ceil(x - 1e-6));
  // Whole runs only: rounding up can leave some to spare, the dearest ones go first
  const enough = () => rows.every((r, i) => r.reduce((a, g, j) => a + g * times[j]!, 0) >= want[i]!.need - 1e-6);
  for (const j of cost.map((_, k) => k).sort((a, b) => cost[b]! - cost[a]!)) {
    while (times[j]! > 0) { times[j]!--; if (!enough()) { times[j]!++; break; } }
  }
  const runs = all.flatMap(([node, d], j) => (times[j]! > 0 ? [{ node, times: times[j]!, ap: times[j]! * d.ap }] : [])).sort((a, b) => b.times - a.times);
  return { runs, ap: runs.reduce((a, r) => a + r.ap, 0), missing };
}

/** "90++" is harder than "90+", which is harder than "90". */
export const hardness = (lv = ''): number => (parseInt(lv, 10) || 0) + (lv.match(/\+/g)?.length ?? 0) * 0.1;
