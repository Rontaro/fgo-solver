import type { CompactMC, Constants } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { oddsOf } from '../solver/likely';
import { simulate, type Solution, type Step } from '../solver/solve';

/** Somebody who only stands there: no skills, no NP, no passives, no CE, no traits. */
const anybody = (m: TeamMember): TeamMember => ({
  key: m.key, lv: m.lv, npLv: 1, skillLv: [1, 1, 1], append2Lv: 0, fou: 0, ce: null, ceLv: 1, ceMlb: false,
  svt: {
    id: m.svt.id, collectionNo: m.svt.collectionNo, name: m.svt.name, face: m.svt.face, className: m.svt.className, attribute: m.svt.attribute,
    rarity: m.svt.rarity, atkGrowth: m.svt.atkGrowth, traits: [], skills: [], passives: [], append2: [], np: null, unsupported: [],
  },
});

export interface Fight { mc: CompactMC; mcLv: number; quest: Quest; constants: Constants }

/** Whether the turns still work, as often, with this team. */
export const stillWorks = (team: TeamMember[], { mc, mcLv, quest, constants }: Fight, { turns, chance = 1 }: Solution): boolean =>
  (chance >= 1 ? simulate(team, mc, mcLv, quest, constants, turns).ok : oddsOf(team, mc, mcLv, quest, constants, turns).chance >= chance - 0.005);

/**
 * The members a solution does without: the same turns still work, as often,
 * with anybody at all in their place. Two on the back line and one Order
 * Change: one of them never comes in. `keep`: a member never to be given up
 * (the friend, whose place costs nothing).
 */
export function spareMembers(team: readonly TeamMember[], keep: (key: string) => boolean, fight: Fight, solution: Solution): string[] {
  const does = new Set(solution.turns.flat().map((st) => st.unit));
  const idle = team.map((m) => m.key).filter((k) => !keep(k) && !does.has(k));
  const without = (keys: readonly string[]) => stillWorks(team.map((x) => (keys.includes(x.key) ? anybody(x) : x)), fight, solution);
  // Nearly always all of them at once.
  if (!idle.length || without(idle)) return idle;
  let out: string[] = [];
  for (const k of idle) if (without([...out, k])) out = [...out, k];
  return out;
}

/** What the party costs without them and without the friend, whose place is free; null when a cost is not known. */
export function partyCost(team: readonly TeamMember[], free: (key: string) => boolean): number | null {
  let n = 0;
  for (const m of team) {
    if (free(m.key)) continue;
    if (m.svt.cost === undefined || (m.ce && m.ce.cost === undefined)) return null;
    n += m.svt.cost + (m.ce?.cost ?? 0);
  }
  return n;
}

/** The same line whoever fills the places nobody needs: Order Change by who comes in, not by where from. */
export function lineKey(front: readonly string[], back: readonly string[], spare: readonly string[], turns: readonly (readonly Step[])[]): string {
  const who = (k: string | undefined) => (k === undefined || spare.includes(k) ? '*' : k);
  const line = [...front], bench = [...back];
  const steps = turns.map((t) => t.map((st) => {
    if (!st.swap) return st;
    const [f, b] = st.swap, out = line[f]!, inn = bench[b]!;
    line[f] = inn; bench[b] = out;
    return { ...st, swap: [who(out), who(inn)] };
  }));
  return JSON.stringify([front.map(who), back.filter((k) => !spare.includes(k)).sort(), steps]);
}
