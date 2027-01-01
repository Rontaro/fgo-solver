/* The user's goals: what each servant still takes to get there, and who can be raised with what is in the bag. */
import { add, MAX_LV, missing, type Amount, type MatsData } from '../events/mats';
import { grailsBetween } from '../roster/chaldea';
import type { Invest } from '../solver/invest';
import type { Goal, OwnedServant, RosterDoc, Snapshot } from '../roster/types';

export const APPENDS = ['append2Lv', 'append3Lv', 'append5Lv'] as const;
/** Servant coins to open an append skill. */
export const APPEND_COINS = 120;

type Levels = Goal;
const NEW: Omit<Levels, 'collectionNo'> = { lv: 1, skillLv: [1, 1, 1], append2Lv: 0, append3Lv: 0, append5Lv: 0 };
/** Where a servant is now: one that is not owned starts from the bottom. */
export const levelsOf = (no: number, owned: readonly OwnedServant[]): Levels => {
  const o = owned.find((x) => x.collectionNo === no);
  return o ? { collectionNo: no, lv: o.lv, skillLv: o.skillLv, append2Lv: o.append2Lv, append3Lv: o.append3Lv ?? 0, append5Lv: o.append5Lv ?? 0 } : { ...NEW, collectionNo: no };
};

/** A first proposal: the last ascension and skills at 9, or at 10 when they are all there already. */
export function newGoal(now: Levels, rarity: number): Goal {
  const to = now.skillLv.every((l) => l >= 9) ? 10 : 9;
  return { ...now, lv: Math.max(now.lv, MAX_LV[rarity] ?? 90), skillLv: now.skillLv.map((l) => Math.max(l, to)) as Goal['skillLv'] };
}

const steps = (stages: Amount[][], from: number, to: number) => stages.slice(Math.max(1, from) - 1, Math.max(1, to) - 1);

/** The materials between two states. The roster has no ascension: at the very level where one is due, it still counts. */
export function goalNeed(m: MatsData['servants'][string], rarity: number, now: Levels, goal: Goal): Map<number, number> {
  const to = new Map<number, number>();
  m.a.forEach((l, i) => { const cap = (MAX_LV[rarity] ?? 90) - 40 + 10 * i; if (now.lv <= cap && goal.lv > cap) add(to, l); });
  now.skillLv.forEach((lv, i) => steps(m.s, lv, goal.skillLv[i]!).forEach((l) => add(to, l)));
  for (const k of APPENDS) steps(m.p ?? [], now[k], goal[k]).forEach((l) => add(to, l));
  return to;
}

/** Everything is in the bag, coins included when they are known. */
export const isReady = (s: Step): boolean => !s.done && s.need !== null && !s.lacks.size && (s.hasCoins ?? s.coins) >= s.coins;

export const isDone = (now: Levels, goal: Goal): boolean =>
  now.lv >= goal.lv && goal.skillLv.every((l, i) => now.skillLv[i]! >= l) && APPENDS.every((k) => now[k] >= goal[k]);

export interface Step {
  goal: Goal; now: Levels; owned: boolean; done: boolean;
  /** All it takes; null = the data do not have this servant. */
  need: Map<number, number> | null;
  /** What is missing once the goals before it have taken theirs. */
  lacks: Map<number, number>;
  grails: number;
  /** Coins for the append skills still closed. */
  coins: number;
  /** Those in the bag; undefined = not known. */
  hasCoins: number | undefined;
}
export interface Plan { steps: Step[]; /** For all the goals together. */ total: Map<number, number>; lacks: Map<number, number> }

/** The goals in order: what is in the bag goes to the first ones. */
export function planGoals(goals: readonly Goal[], owned: readonly OwnedServant[], mats: MatsData, rarityOf: (no: number) => number | undefined, have: Record<number, number> = {}): Plan {
  const left: Record<number, number> = { ...have }, total = new Map<number, number>();
  const steps = goals.map((goal): Step => {
    const no = goal.collectionNo, now = levelsOf(no, owned), m = mats.servants[no], rarity = rarityOf(no);
    const need = m && rarity !== undefined ? goalNeed(m, rarity, now, goal) : null, lacks = missing(need ?? new Map(), left);
    for (const [id, n] of need ?? []) left[id] = Math.max(0, (left[id] ?? 0) - n);
    add(total, [...(need ?? [])]);
    return {
      goal, now, need, lacks, owned: owned.some((o) => o.collectionNo === no), done: isDone(now, goal),
      grails: rarity === undefined ? 0 : grailsBetween(rarity, now.lv, goal.lv),
      coins: APPEND_COINS * APPENDS.filter((k) => goal[k] > 0 && !now[k]).length,
      hasCoins: owned.find((o) => o.collectionNo === no)?.coins,
    };
  });
  return { steps, total, lacks: missing(total, have) };
}

/** The roster with a goal more, at the end; one that is there already only goes up. */
export function withGoal(doc: RosterDoc, goal: Goal): RosterDoc {
  const goals = doc.goals ?? [], old = goals.find((g) => g.collectionNo === goal.collectionNo);
  if (!old) return { ...doc, goals: [...goals, goal] };
  const up: Goal = { ...old, lv: Math.max(old.lv, goal.lv), skillLv: old.skillLv.map((l, i) => Math.max(l, goal.skillLv[i]!)) as Goal['skillLv'] };
  for (const k of APPENDS) up[k] = Math.max(old[k], goal[k]);
  return { ...doc, goals: goals.map((g) => (g === old ? up : g)) };
}

/** An upgrade found by the solver as a goal; null for those that take no materials (a CE, an NP level, Fou). `top`: the level it was tried at. */
export function goalOf(i: Invest, now: Goal, top: number): Goal | null {
  if (i.kind === 'skills') return { ...now, skillLv: now.skillLv.map((l, k) => (!i.skill || k === i.skill - 1 ? 10 : l)) as Goal['skillLv'] };
  if (i.kind === 'lv') return { ...now, lv: top };
  if (i.kind === 'append2') return { ...now, append2Lv: 10 };
  return i.kind === 'all' ? { ...now, lv: top, skillLv: [10, 10, 10], append2Lv: 10 } : null;
}

const fromSnapshot = (no: number, l: readonly number[] | undefined): Levels => (l
  ? { collectionNo: no, lv: l[0] ?? 1, skillLv: [l[2] ?? 1, l[3] ?? 1, l[4] ?? 1], append2Lv: l[5] ?? 0, append3Lv: l[6] ?? 0, append5Lv: l[7] ?? 0 } : { ...NEW, collectionNo: no });
export interface Progress {
  from: string; to: string; arrived: number[]; raised: { no: number; from: number[]; to: number[] }[];
  /** what there is more or less of in the bag */
  items: [id: number, n: number][]; /** goals of today reached in this time */ reached: number[];
}
/** What changed between each reading and the next, the latest first; nothing for those where nothing did. */
export function progress(history: readonly Snapshot[], goals: readonly Goal[] = []): Progress[] {
  return history.slice(1).map((b, i): Progress => {
    const a = history[i]!, nos = Object.keys(b.servants).map(Number);
    return {
      from: a.at, to: b.at, arrived: nos.filter((no) => !a.servants[no]),
      raised: nos.flatMap((no) => { const x = a.servants[no], y = b.servants[no]!; return x && y.some((v, k) => v > (x[k] ?? 0)) ? [{ no, from: x, to: y }] : []; }),
      items: [...new Set([...Object.keys(a.items), ...Object.keys(b.items)].map(Number))].map((id): [number, number] => [id, (b.items[id] ?? 0) - (a.items[id] ?? 0)]).filter(([, n]) => n).sort((x, y) => y[1] - x[1]),
      reached: goals.filter((g) => !isDone(fromSnapshot(g.collectionNo, a.servants[g.collectionNo]), g) && isDone(fromSnapshot(g.collectionNo, b.servants[g.collectionNo]), g)).map((g) => g.collectionNo),
    };
  }).filter((p) => p.arrived.length || p.raised.length || p.items.length).reverse();
}

/** A goal moved by one place. */
export function moved(goals: readonly Goal[], no: number, by: 1 | -1): Goal[] {
  const list = [...goals], i = list.findIndex((g) => g.collectionNo === no), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  [list[i], list[j]] = [list[j]!, list[i]!];
  return list;
}
