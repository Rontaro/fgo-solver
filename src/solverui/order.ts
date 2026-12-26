import { compareSolutions, type Solution } from '../solver/solve';
import type { FriendNeed } from './friendNeed';

interface Found { solution: Solution; team?: readonly string[]; /** The friend's CE it hangs on (friendNeed.ts). */ need?: FriendNeed | null }

const particular = (f: Found) => Number(Array.isArray(f.need));
/** Certain lines first, then by how often they work; then the ones that do with any friend; then fewest actions. */
export const compareFound = (a: Found, b: Found) => (b.solution.chance ?? 1) - (a.solution.chance ?? 1) || particular(a) - particular(b) || compareSolutions(a.solution, b.solution);

/** The best line of every team first, then their second ones, and so on: fifty lines of one team hide the others. */
export function spreadTeams<T extends Found>(found: readonly T[]): T[] {
  const seen = new Map<string, number>();
  return [...found].sort(compareFound).map((f) => {
    const k = f.team?.join('|') ?? '', n = f.team ? seen.get(k) ?? 0 : 0;
    seen.set(k, n + 1);
    return { f, n };
  }).sort((a, b) => a.n - b.n).map((x) => x.f);
}
