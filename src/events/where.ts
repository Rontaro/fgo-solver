/** Where to farm an item: the nodes that drop it, by the AP one of it costs today, half-AP campaigns included. */
import type { Drops } from './drops';

/** A node that can be farmed. `days`: the weekdays it opens (bit 1 Sunday ... bit 7 Saturday), always when missing. `also`: what it takes besides AP. */
export interface Node extends Drops { id: number; phase: number; days?: number; also?: { name: string; n: number } }
/** public/data/<region>/drops.json, see scripts/build-data.mjs. The first number of `drops` is how many runs were counted. */
export interface RawNode { id: number; phase: number; ap: number; days?: number; also?: { name: string; n: number }; drops: [number, ...[id: number, num: number, times: number, svt?: 1][]] }
export const readNodes = (raw: readonly RawNode[]): Node[] => raw.map(({ drops: [runs, ...list], ...n }) =>
  ({ ...n, runs, list: list.map(([id, num, times, svt]) => ({ id, num, times, svt: svt === 1 })) }));

/** An AP cut: the nodes it is for (phase 0 = all of them) and what is left of the price. */
export interface Cut { end: number; quests: ReadonlyMap<number, number>; times?: number; ap?: number }
interface RawCampaign {
  startedAt: number; endedAt: number; campaigns?: { target: string; calcType: string; value: number }[];
  campaignQuests?: { questId: number; phase: number; isExcepted: boolean }[];
}
/** The cuts of a campaign of Atlas Academy. Those "until first clear" are no use for farming. */
export function readCuts(e: RawCampaign): Cut[] {
  const quests = new Map((e.campaignQuests ?? []).filter((q) => !q.isExcepted).map((q) => [q.questId, q.phase]));
  return (e.campaigns ?? []).filter((c) => c.target === 'questAp' && quests.size).flatMap((c): Cut[] =>
    c.calcType === 'multiplication' ? [{ end: e.endedAt, quests, times: c.value / 1000 }] : c.calcType === 'fixedValue' ? [{ end: e.endedAt, quests, ap: c.value }] : []);
}

/** What a node costs now, and until when if a campaign cuts it (the cheapest one counts). */
export function priceOf(n: Pick<Node, 'id' | 'phase' | 'ap'>, cuts: readonly Cut[], now: number): { ap: number; end?: number } {
  let best: { ap: number; end?: number } = { ap: n.ap };
  for (const c of cuts) {
    const phase = c.quests.get(n.id);
    if (c.end <= now || phase === undefined || (phase !== 0 && phase !== n.phase)) continue;
    const ap = c.ap ?? Math.max(1, Math.floor(n.ap * c.times!));
    if (ap < best.ap || (ap === best.ap && best.end !== undefined && c.end > best.end)) best = { ap, end: c.end };
  }
  return best;
}

export interface Spot { node: Node; /** AP now */ ap: number; end?: number; /** pieces per run */ gives: number; /** AP per piece */ each: number; /** too few drops seen to trust the average */ few: boolean }
const FEW = 30;
/**
 * The nodes that drop `item`, the cheapest per piece first. An average made of few drops can be luck: it goes down by as much
 * as it can be wrong (two standard errors), so that a node ten people played does not come before a sure one.
 */
export function bestNodes(item: number, nodes: readonly Node[], cuts: readonly Cut[], now: number): Spot[] {
  return nodes.flatMap((node): (Spot & { sort: number })[] => {
    const list = node.once ? [] : node.list.filter((d) => d.id === item && !d.svt);
    const gives = list.reduce((a, d) => a + d.num * d.times, 0), seen = node.runs * list.reduce((a, d) => a + d.times, 0);
    if (!gives || !node.ap) return [];
    const { ap, end } = priceOf(node, cuts, now), each = ap / gives;
    const few = seen < FEW;
    return [{ node, ap, end, gives, each, few, sort: few ? each * (1 + 2 / Math.sqrt(Math.max(seen, 1))) : each }];
  }).sort((a, b) => a.sort - b.sort || b.gives - a.gives).map(({ sort: _, ...s }) => s);
}

const HOUR = 3600;
/** The weekday (0 Sunday) on the server: daily quests change at its midnight, which is UTC on NA and Japan's on JP. */
export const weekday = (region: 'NA' | 'JP', now: number) => new Date((now + (region === 'JP' ? 9 * HOUR : 0)) * 1000).getUTCDay();
export const opensOn = (days: number | undefined, day: number) => days === undefined || !!((days >> (day + 1)) & 1);
export const daysOf = (days: number) => [1, 2, 3, 4, 5, 6, 0].filter((d) => opensOn(days, d));
