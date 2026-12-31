/*
 * Which squares of a class board to take, and in what order, to spend the least for what they give.
 * A board is two trees (from its two starting squares), so each square has one path. The order is the exact one of
 * Horn's algorithm: groups of squares by how much they give for their cost, each with the squares needed to reach it.
 * After every group nothing else of the same cost gives more.
 */
import { SCORE_KINDS, type ClassScore, type Square } from '../data/boards';

export const QP = 1, SAND = 50, TORCHES = [51, 52, 53];
/** What to save: the sand, that all the boards share, or the QP. */
export type Saving = 'sand' | 'qp';
export interface PlanStep { ids: number[]; gives: Partial<ClassScore>; /** Weighted gain and its cost. */ worth: number; cost: number; items: Map<number, number> }

const costOf = (s: Square, by: Saving) => s.items.find(([id]) => id === (by === 'sand' ? SAND : QP))?.[1] ?? 0;
const byId = (squares: readonly Square[]) => new Map(squares.map((s) => [s.id, s]));

/** All that is spent on some squares, locks included. */
export function costs(squares: readonly Square[], ids: ReadonlySet<number>): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of squares) if (ids.has(s.id)) for (const [id, n] of [...s.items, ...s.lock ?? []]) out.set(id, (out.get(id) ?? 0) + n);
  return out;
}

/** These squares and the ones that lead to them. */
export function withPath(squares: readonly Square[], ids: Iterable<number>): Set<number> {
  const all = byId(squares), out = new Set<number>();
  for (const id of ids) for (let s = all.get(id); s && !out.has(s.id); s = s.prev === undefined ? undefined : all.get(s.prev)) out.add(s.id);
  return out;
}

/** Without a square and the ones after it. */
export function without(squares: readonly Square[], taken: ReadonlySet<number>, id: number): Set<number> {
  return new Set([...taken].filter((x) => !withPath(squares, [x]).has(id)));
}

/** The groups of squares still to take, best first; `weight`: how much a permille of each kind is worth. What gives nothing useful is left out. */
export function planBoard(squares: readonly Square[], taken: ReadonlySet<number>, weight: ClassScore, by: Saving): PlanStep[] {
  interface Block { ids: number[]; prev?: number; worth: number; cost: number }
  const all = byId(squares), of = new Map<number, Block>(), blocks = new Set<Block>();
  const useful = (s: Square) => SCORE_KINDS.find((k) => k === s.kind);
  for (const s of squares) {
    if (taken.has(s.id)) continue;
    const k = useful(s), b = { ids: [s.id], prev: s.prev, worth: k ? weight[k] * (s.value ?? 0) : 0, cost: costOf(s, by) };
    of.set(s.id, b);
    blocks.add(b);
  }
  const ratio = (b: Block) => (b.worth <= 0 ? 0 : b.cost <= 0 ? Infinity : b.worth / b.cost);
  const steps: PlanStep[] = [];
  while (blocks.size) {
    const best = [...blocks].reduce((a, b) => (ratio(b) > ratio(a) ? b : a));
    if (ratio(best) === 0) break;
    blocks.delete(best);
    const before = best.prev === undefined ? undefined : of.get(best.prev);
    if (before) {
      // Worth more than what leads to it: the two are taken together.
      before.ids.push(...best.ids);
      before.worth += best.worth;
      before.cost += best.cost;
      for (const id of best.ids) of.set(id, before);
      continue;
    }
    const gives: Partial<ClassScore> = {};
    for (const id of best.ids) { of.delete(id); const s = all.get(id)!, k = useful(s); if (k) gives[k] = (gives[k] ?? 0) + (s.value ?? 0); }
    steps.push({ ids: best.ids, gives, worth: best.worth, cost: best.cost, items: costs(squares, new Set(best.ids)) });
  }
  return steps;
}
