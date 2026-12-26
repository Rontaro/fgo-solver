import { compareSolutions, type Solution } from '../solver/solve';

interface Found { solution: Solution; team?: readonly string[] }

/** Certain lines first, then by how often they work; then fewest actions. */
export const compareFound = (a: Found, b: Found) => (b.solution.chance ?? 1) - (a.solution.chance ?? 1) || compareSolutions(a.solution, b.solution);

/** The best line of every team first, then their second ones, and so on: fifty lines of one team hide the others. */
export function spreadTeams<T extends Found>(found: readonly T[]): T[] {
  const seen = new Map<string, number>();
  return [...found].sort(compareFound).map((f) => {
    const k = f.team?.join('|') ?? '', n = f.team ? seen.get(k) ?? 0 : 0;
    seen.set(k, n + 1);
    return { f, n };
  }).sort((a, b) => a.n - b.n).map((x) => x.f);
}
