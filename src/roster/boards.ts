/*
 * The user's class score and Grand servants: joining them to the roster, choosing the Grand ones, and what to do first.
 * The advice is read from the numbers (how hard each NP hits), no simulation, like skillPriority.ts.
 */
import { GRAND_ATK, NO_SCORE, SCORE_KINDS, type ClassBoard, type ClassScores, type GrandGroup, type ClassScore } from '../data/boards';
import type { CompactServant, Constants } from '../data/types';
import { need, type MatsData } from '../events/mats';
import { grailsBetween } from './chaldea';
import { npPower } from './skillPriority';
import type { OwnedServant } from './types';

type Servants = ReadonlyMap<number, CompactServant>;

/** The servants with their class score, and Grand only where the region has them for that class. */
export function withBoards(owned: readonly OwnedServant[], scores: ClassScores | undefined, servants: Servants, constants: Pick<Constants, 'boards' | 'grand'>): OwnedServant[] {
  return owned.map(({ grand, ...o }) => {
    const cls = servants.get(o.collectionNo)?.className;
    const board = cls && constants.boards?.find((b) => b.classes.includes(cls)), score = board && scores?.[board.id];
    return {
      ...o, ...(score && SCORE_KINDS.some((k) => score[k] > 0) && { score }),
      ...(grand && cls && canBeGrand(cls, constants) && { grand }),
    };
  });
}
export const canBeGrand = (className: string, c: Pick<Constants, 'grand'>): boolean => !!c.grand?.some((g) => g.classes.includes(className));

/** `key` grandPlan: the same for the ones to prepare. The roster with this servant Grand or not. When its class has no place left, the first one there leaves. */
export function setGrand(owned: readonly OwnedServant[], no: number, on: boolean, group: GrandGroup | undefined, servants: Servants, key: 'grand' | 'grandPlan' = 'grand'): OwnedServant[] {
  const others = owned.filter((o) => o[key] && o.collectionNo !== no && group?.classes.includes(servants.get(o.collectionNo)?.className ?? ''));
  const out = new Set(on && group ? others.slice(0, Math.max(0, others.length - group.slots + 1)).map((o) => o.collectionNo) : []);
  return owned.map((o) => {
    const grand = o.collectionNo === no ? on : !!o[key] && !out.has(o.collectionNo);
    const { [key]: _, ...rest } = o;
    return (grand ? { ...rest, [key]: true } : rest) as OwnedServant;
  });
}

const attackers = (owned: readonly OwnedServant[], servants: Servants, classes: readonly string[]) => owned.flatMap((o) => {
  const svt = servants.get(o.collectionNo);
  return svt && !svt.unsupported.length && classes.includes(svt.className) && npPower(svt, o) > 0 ? [{ o, svt }] : [];
});

export interface GrandPick {
  svt: CompactServant; owned: OwnedServant;
  /** NP damage it gains from the ATK alone, in percent (no CE counted). */
  gain: number;
  /** What is missing to make it Grand. */
  needLv: boolean; needSkills: number;
}

/** Who to make Grand in a group, best first: the ones whose NP hits hardest once they are (at the level it asks for). */
export function grandPicks(owned: readonly OwnedServant[], servants: Servants, group: GrandGroup): GrandPick[] {
  return attackers(owned, servants, group.classes).map(({ o, svt }) => {
    const then = { ...o, lv: Math.max(o.lv, group.lv) }, plain = npPower(svt, then), full = npPower(svt, then, GRAND_ATK);
    return { pick: { svt, owned: o, gain: (full / plain - 1) * 100, needLv: o.lv < group.lv, needSkills: o.skillLv.filter((l) => l < group.skillLv).length }, full };
  }).sort((a, b) => b.full - a.full || a.pick.svt.collectionNo - b.pick.svt.collectionNo).map((x) => x.pick);
}

/** What a servant still needs to become Grand; materials: all of them, whatever is in the bag. */
export interface GrandNeed { svt: CompactServant; owned: OwnedServant; lv: boolean; grails: number; skills: boolean; mats: Map<number, number> | null }
export function grandNeed(o: OwnedServant, svt: CompactServant, group: GrandGroup, mats: MatsData | null): GrandNeed {
  const m = mats?.servants[o.collectionNo];
  return {
    svt, owned: o, lv: o.lv < group.lv, grails: grailsBetween(svt.rarity, o.lv, group.lv), skills: o.skillLv.some((l) => l < group.skillLv),
    mats: m ? need(m, svt.rarity, o, group.skillLv) : null,
  };
}
export const isReady = (n: GrandNeed): boolean => !n.lv && !n.skills;

/** Buffs a servant has in a usual 3T, on top of which the score adds: damage grows by score / (1 + these). */
const USUAL = { card: 1, np: 0.5 };
/** Servants that decide a board: the best ones, not how many there are. */
const BEST = 3;

export interface BoardWorth { board: ClassBoard; /** What a permille of each kind is worth to them. */ weight: ClassScore; /** The best attackers of its classes. */ who: CompactServant[] }

/** What each board is worth to the strongest NPs of the roster, on one scale for all the boards. */
export function boardWorth(owned: readonly OwnedServant[], servants: Servants, constants: Pick<Constants, 'boards' | 'classAtk'>): BoardWorth[] {
  const boards = (constants.boards ?? []).map((board) => ({ board, best: attackers(owned, servants, board.classes)
    .map(({ o, svt }) => ({ svt, power: npPower(svt, o) * (constants.classAtk[svt.className] ?? 1000) })).sort((a, b) => b.power - a.power).slice(0, BEST) }));
  const top = Math.max(1, ...boards.flatMap((b) => b.best.map((x) => x.power)));
  return boards.map(({ board, best }) => {
    const weight = { ...NO_SCORE };
    for (const x of best) { weight[x.svt.np!.card] += x.power / top / (1 + USUAL.card); weight.np += x.power / top / (1 + USUAL.np); }
    return { board, weight, who: best.map((x) => x.svt) };
  });
}

/** The same scale for a goal chosen by hand: some cards, and the NP damage that helps them all. */
export const goalWeight = (cards: readonly ('buster' | 'arts' | 'quick')[]): ClassScore =>
  ({ ...NO_SCORE, ...Object.fromEntries(cards.map((c) => [c, 1 / (1 + USUAL.card)])), np: cards.length / (1 + USUAL.np) });
