/* The user's goals: what each servant still takes to get there, and who can be raised with what is in the bag. */
import { add, MAX_LV, missing, type Amount, type MatsData } from '../events/mats';
import { grailsBetween } from '../roster/chaldea';
import type { Goal, OwnedServant } from '../roster/types';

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
    };
  });
  return { steps, total, lacks: missing(total, have) };
}

/** A goal moved by one place. */
export function moved(goals: readonly Goal[], no: number, by: 1 | -1): Goal[] {
  const list = [...goals], i = list.findIndex((g) => g.collectionNo === no), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  [list[i], list[j]] = [list[j]!, list[i]!];
  return list;
}
