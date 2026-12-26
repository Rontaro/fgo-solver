import type { CompactMC, Constants } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import type { CeFillChoice } from '../solver/autocomplete';
import { oddsOf } from '../solver/likely';
import { simulate, type Solution } from '../solver/solve';

/** Every CE does (true), or the ones the line was seen to work with. */
export type FriendNeed = true | CeFillChoice[];

/** The same turns with the friend wearing nothing, then each of the CEs friends usually have: does the 3T hang on the CE? */
export function friendNeed(team: readonly TeamMember[], friend: string, usual: readonly CeFillChoice[],
  { mc, mcLv, quest, constants }: { mc: CompactMC; mcLv: number; quest: Quest; constants: Constants }, solution: Solution): FriendNeed | null {
  const me = team.find((m) => m.key === friend);
  if (!me?.ce) return null;
  const chance = solution.chance ?? 1;
  const works = (over: Pick<TeamMember, 'ce' | 'ceLv' | 'ceMlb'>) => {
    const t = team.map((m) => (m.key === friend ? { ...m, ...over } : m));
    // As often as with the CE it was found with (a line that is not certain is weighed again).
    return chance >= 1 ? simulate(t, mc, mcLv, quest, constants, solution.turns).ok : oddsOf(t, mc, mcLv, quest, constants, solution.turns).chance >= chance - 0.005;
  };
  if (works({ ce: null, ceLv: 1, ceMlb: false })) return true;
  const own: CeFillChoice = { ce: me.ce, lv: me.ceLv, mlb: me.ceMlb };
  // A copy that is not MLB is easier to find: level 20 is what it has at least when somebody uses it.
  const plain: CeFillChoice[] = own.mlb ? [{ ce: own.ce, lv: Math.min(20, own.ce.atkGrowth.length), mlb: false }] : [];
  const others = usual.filter((c) => c.ce.id !== own.ce.id);
  return [...plain, own, ...others].filter((c) => c === own || works({ ce: c.ce, ceLv: Math.min(c.lv, c.ce.atkGrowth.length), ceMlb: c.mlb }))
    // Not MLB does: the MLB one goes without saying.
    .filter((c, _, all) => !(c === own && plain.length && all.includes(plain[0]!)));
}
