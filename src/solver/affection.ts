/**
 * The command cards and the gauge of Space Ereshkigal (CompactServant.points): each of her cards played fills it, and
 * so does a Brave Chain, when the cards are confirmed (before the NPs of the turn). Which cards come is luck, but the 15
 * of the front line are dealt once each before the deck starts again, so over three turns most of hers do come.
 */
import { skillEffects, type TeamMember } from '../engine/state';
import type { CompactMC } from '../data/types';
import { inForm } from '../data/forms';
import type { Step } from './solve';

const HAND = 5, PICKS = 3;
const choose = (n: number, k: number): number => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return k < 0 || k > n ? 0 : Math.round(r); };

/** The member whose gauge the cards fill (never a friend's support, which has none). */
export const gaugeOf = (team: readonly TeamMember[]): TeamMember | undefined => team.find((m) => m.svt.points?.card && m.svt.np?.phase && !m.support);

/** What the cards may give by wave, as the search sees it: about what comes 60% of the time or more with one NP a turn. Every line is then weighed (cardDeals). */
const HOPED: readonly (readonly [cards: number, braves: number])[] = [[1, 0], [3, 1], [4, 2]];
export function hopedPoints(team: readonly TeamMember[], waves: number): number[] | undefined {
  const p = gaugeOf(team)?.svt.points;
  if (!p || !steady(team)) return undefined;
  let had = 0;
  return Array.from({ length: waves }, (_, w) => {
    const [c, b] = HOPED[w] ?? HOPED.at(-1)!, all = c * p.card + b * p.brave, now = all - had;
    had = all;
    return now;
  });
}
/** Who is on the field changes only by an order change, and nobody's cards are kept out of the hand: else the cards are not counted. */
const steady = (team: readonly TeamMember[]): boolean => !team.some((m) => (m.svt.forms ? [m.svt, inForm(m.svt, 'low'), inForm(m.svt, 'high')] : [m.svt]).some((v) => v.skills.some((k) => k.noCards)
  || [...v.skills.flatMap(skillEffects), ...(v.np?.extra ?? []), ...(v.supportNp?.extra ?? [])].some((e) => e.kind === 'selfDeath' || e.kind === 'retreat' || e.kind === 'allyDeath')));

export interface Deal { /** Points the cards give on each wave. */ points: number[]; /** How often (0-1). */ odds: number }
/** Every way the cards can come over the turns of a line, hers played whenever they are there, by the points they give. */
export function cardDeals(team: readonly TeamMember[], mc: CompactMC, turns: readonly (readonly Step[])[]): Deal[] {
  const owner = gaugeOf(team), none = [{ points: turns.map(() => 0), odds: 1 }];
  if (!owner || !steady(team)) return none;
  const p = owner.svt.points!, front = team.slice(0, 3).map((m) => m.key), back = team.slice(3).map((m) => m.key);
  const plan = turns.map((steps) => {
    let fresh = false;
    for (const s of steps) if (s.swap && mc.skills[s.num! - 1]) {
      const [f, b] = s.swap, out = front[f]!;
      front[f] = back[b]!; back[b] = out; fresh = true;
    }
    const nps = steps.filter((s) => s.kind === 'np');
    return { fresh, on: front.includes(owner.key), cards: front.length * HAND, picks: PICKS - nps.length, hers: nps.every((s) => s.unit === owner.key) };
  });
  const out = new Map<string, Deal>();
  const walk = (t: number, deck: number, mine: number, points: number[], odds: number) => {
    if (t === plan.length) {
      const k = points.join(), had = out.get(k);
      if (had) had.odds += odds; else out.set(k, { points, odds });
      return;
    }
    const now = plan[t]!;
    // the deck starts again when it runs out, and with an order change
    if (now.fresh || deck < HAND) { deck = now.cards; mine = now.on ? HAND : 0; }
    for (let n = Math.max(0, HAND - (deck - mine)); n <= Math.min(HAND, mine); n++) {
      const got = Math.min(n, Math.max(0, now.picks));
      walk(t + 1, deck - HAND, mine - n, [...points, got * p.card + (now.hers && got === now.picks ? p.brave : 0)], odds * choose(mine, n) * choose(deck - mine, HAND - n) / choose(deck, HAND));
    }
  };
  walk(0, 0, 0, [], 1);
  return [...out.values()];
}
