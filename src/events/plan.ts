import { quartzAt, type Savings } from './quartz';

/** A rate-up to save for: `end` its last day (s), `want` the quartz to spend on it at most. */
export interface Goal { key: string; end: number; want: number }

/**
 * Quartz for each goal, given in order of priority. A goal gets what is saved by its last day, less what the goals before
 * it in the order need: also the later ones, since quartz spent now is missing then.
 */
export function plan(goals: Goal[], s: Savings, now: number): number[] {
  const given: { end: number; quartz: number }[] = [];
  return goals.map((g) => {
    // what is left at each date from this goal's on, once the grants up to there are spent
    const left = [g.end, ...given.map((x) => x.end).filter((end) => end > g.end)]
      .map((end) => quartzAt(s, end - now) - given.filter((x) => x.end <= end).reduce((sum, x) => sum + x.quartz, 0));
    const quartz = Math.max(0, Math.min(g.want, ...left));
    given.push({ end: g.end, quartz });
    return quartz;
  });
}

/** The saved order first, then the new goals by date. */
export function inOrder<T extends { key: string; end: number }>(goals: T[], order: string[]): T[] {
  const at = (g: T) => { const i = order.indexOf(g.key); return i < 0 ? Infinity : i; };
  return [...goals].sort((a, b) => (at(a) === at(b) ? a.end - b.end : at(a) - at(b)));
}
