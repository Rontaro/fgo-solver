import type { CompactMC, Constants } from '../data/types';
import type { TeamMember } from '../engine/state';
import type { StoryQuest } from '../engine/story';
import { compareStories, solveStory, type StoryResult, type StorySolution } from './story';

/*
 * A long battle with more than one team: everybody gets a quick look, and who goes furthest gets more of the time, in
 * rounds. Which team is the right one shows early; a long search on each would leave most of them out.
 */

/** Passes of the beam in each round, teams that go on to it, share of the time by its end. */
const ROUNDS: readonly { passes?: readonly [number, number]; keep: number; until: number }[] = [
  { passes: [0, 1], keep: Infinity, until: 0.4 }, { passes: [1, 2], keep: 16, until: 0.5 }, { passes: [2, 4], keep: 8, until: 0.7 }, { passes: [4, 6], keep: 3, until: 0.85 }, { passes: [6, 99], keep: 2, until: 1 },
];

export interface Tried { team: readonly TeamMember[]; r: StoryResult; best?: StorySolution }
/** The better first: a win over none, the shorter one, then who goes furthest. */
export const compareTried = (a: Tried, b: Tried): number => (a.best && b.best ? compareStories(a.best, b.best) : Number(!!b.best) - Number(!!a.best)) || b.r.reach - a.r.reach;

export async function searchStory(q: StoryQuest, teams: readonly (readonly TeamMember[])[], mc: CompactMC, mcLv: number, constants: Constants, opts: {
  maxMs: number; cancel?: { cancelled: boolean }; onSolution?: (s: StorySolution, team: readonly TeamMember[]) => void; onTeam?: (tried: number) => void; yieldNow?: () => Promise<void>;
}): Promise<Tried[]> {
  const t0 = performance.now(), left = (share: number) => opts.maxMs * share - (performance.now() - t0), yieldNow = opts.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0)));
  let list: Tried[] = teams.map((team) => ({ team, r: { solutions: [], reach: -Infinity, risks: [], ms: 0 } })), tried = 0;
  // One team: nothing to choose, every pass in a row.
  const rounds = teams.length === 1 ? [{ keep: 1, until: 1 }] : ROUNDS;
  for (const [n, { passes, keep, until }] of (rounds as typeof ROUNDS).entries()) {
    const on = list.slice(0, keep);
    for (const [i, x] of on.entries()) {
      await yieldNow();
      const ms = left(until) / (on.length - i);
      if (opts.cancel?.cancelled || ms < 20) break;
      const r = solveStory(q, x.team, mc, mcLv, constants, { maxMs: Math.min(left(1), n ? ms : ms * 3), cancel: opts.cancel, ...(passes && { passes }), onSolution: (s) => opts.onSolution?.(s, x.team) });
      const best = [...(x.best ? [x.best] : []), ...r.solutions].sort(compareStories)[0];
      on[i] = { team: x.team, best, r: r.reach > x.r.reach ? r : { ...x.r, risks: r.risks } };
      if (n === 0) tried++;
      opts.onTeam?.(tried);
    }
    list = [...on, ...list.slice(keep)].sort(compareTried);
  }
  return list;
}
