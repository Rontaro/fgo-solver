/** The weekly master missions, and the cheapest nodes that complete them all together. */
import { farmPlan, type FarmPlan } from './farm';
import { opensOn, priceOf, weekday, type Cut, type Node } from './where';

/** What a mission counts: quests cleared, or the enemies with a trait (`any` / `all` of them) or of a class. */
export type Goal =
  | { on: 'quest' }
  | { on: 'any' | 'all'; ids: number[] }
  /** servants: only them; others: only who is not one. */
  | { on: 'class'; ids: number[]; who?: 'servants' | 'others' };
/** goal: absent when no node can be told for it (something else than quests and enemies). */
export interface Mission { id: number; text: string; need: number; goal?: Goal; /** the one for completing the others */ all?: true }

interface RawDetail { missionCondType: number; targetIds: number[]; addTargetIds?: number[]; targetQuestIndividualities?: unknown[] }
export interface RawMission {
  id: number; detail: string;
  conds?: { missionProgressType: string; condType: string; targetNum: number; details?: RawDetail[] }[];
}

/** Atlas missionCondType (Chaldea's EventMissionCondDetailType names them). */
function goalOf(d: RawDetail): Goal | undefined {
  if (d.targetQuestIndividualities?.length) return undefined;
  const ids = d.targetIds;
  switch (d.missionCondType) {
    // any quest: target 0
    case 10: case 24: case 31: return ids.length === 1 && ids[0] === 0 ? { on: 'quest' } : undefined;
    case 2: return { on: 'any', ids };
    case 13: return { on: 'all', ids };
    case 14: return { on: 'class', ids };
    case 15: return { on: 'class', ids, who: 'servants' };
    case 16: return { on: 'class', ids, who: 'others' };
    default: return undefined;
  }
}

export function readMission(m: RawMission, clean: (s: string) => string): Mission {
  const conds = (m.conds ?? []).filter((c) => c.missionProgressType === 'clear'), c = conds[0], text = clean(m.detail);
  if (conds.length === 1 && c!.condType === 'eventMissionClear') return { id: m.id, text, need: c!.targetNum, all: true };
  const goal = conds.length === 1 && c!.condType === 'missionConditionDetail' && c!.details?.length === 1 ? goalOf(c!.details[0]!) : undefined;
  return { id: m.id, text, need: c?.targetNum ?? 0, ...(goal && { goal }) };
}

/** An enemy of a node: its class id and traits. */
export interface Foe { cls: number; traits: ReadonlySet<number> }
/** public/data/<region>/foes.json: the kinds of enemy ([class id, ...traits]), and the enemies of each node by kind. */
export interface RawFoes { kinds: number[][]; nodes: Record<string, number[]> }
export type Foes = ReadonlyMap<number, readonly Foe[]>;
export function readFoes(raw: RawFoes): Foes {
  const kinds = raw.kinds.map(([cls, ...traits]): Foe => ({ cls: cls!, traits: new Set(traits) }));
  return new Map(Object.entries(raw.nodes).map(([id, l]) => [Number(id), l.map((k) => kinds[k]!)]));
}

const SERVANT = 1000;
const counts = (g: Goal, f: Foe): boolean => {
  if (g.on === 'quest') return false;
  if (g.on === 'class') return g.ids.includes(f.cls) && (!g.who || f.traits.has(SERVANT) === (g.who === 'servants'));
  const has = (t: number) => f.traits.has(t);
  return g.on === 'any' ? g.ids.some(has) : g.ids.every(has);
};
/** How much of a goal one run of a node gives. */
export const givesOf = (g: Goal, foes: readonly Foe[]): number => (g.on === 'quest' ? 1 : foes.filter((f) => counts(g, f)).length);

export interface MissionRun { node: Node; times: number; /** AP of one run now */ ap: number; end?: number; /** by mission id, in one run */ gives: Map<number, number> }
export interface MissionPlan { runs: MissionRun[]; ap: number; /** missions nobody in the nodes helps with */ missing: number[] }

/**
 * The runs that complete every mission for the least AP, one enemy counting for all the missions it fits.
 * Nodes that take something else than AP, or that stay closed until the missions end, are left out.
 */
export function planMissions(missions: readonly Mission[], foes: Foes, nodes: readonly Node[], cuts: readonly Cut[], region: 'NA' | 'JP', now: number, end: number): MissionPlan {
  const todo = missions.filter((m) => m.goal && m.need > 0), days = new Set<number>();
  for (let at = now; at < end && days.size < 7; at += 3600) days.add(weekday(region, at));
  const open = nodes.filter((n) => foes.has(n.id) && !n.also && !n.once && n.ap > 0 && [...days].some((d) => opensOn(n.days, d)));
  const price = new Map(open.map((n) => [n.id, priceOf(n, cuts, now)])), gives = new Map(open.map((n) => [n.id, new Map(todo.flatMap((m) => { const g = givesOf(m.goal!, foes.get(n.id)!); return g ? [[m.id, g] as const] : []; }))]));
  const plan: FarmPlan = farmPlan(todo.map((m) => ({ id: m.id, need: m.need, bonus: 0 })), new Map(open.map((n) =>
    [n.id, { ...n, ap: price.get(n.id)!.ap, list: [...gives.get(n.id)!].map(([id, num]) => ({ id, num, times: 1, svt: false })) }])));
  const byId = new Map(open.map((n) => [n.id, n]));
  return { ap: plan.ap, missing: plan.missing, runs: plan.runs.map((r) => ({ node: byId.get(r.node)!, times: r.times, ...price.get(r.node)!, gives: gives.get(r.node)! })) };
}
