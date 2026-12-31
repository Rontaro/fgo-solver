/*
 * Class Score (the game's class boards) and Grand servants, read from the Atlas exports nice_class_board / nice_grand_graph.
 * Only what counts for an NP is kept: card power up and NP damage up of a board's squares. A finished board gives
 * +20% to each card and +10% NP damage to every servant of its classes, in every quest and in both regions.
 * The boards of the Grand classes (id 10001 and up) are left out: they only work in quests with extraDetail.isUseGrandBoard,
 * the Grand battles and the challenge quests.
 */
import type { Effect } from './types';

export const SCORE_KINDS = ['buster', 'arts', 'quick', 'np'] as const;
export type ScoreKind = (typeof SCORE_KINDS)[number];
/** What a board gives to its classes now, in permille. */
export type ClassScore = Record<ScoreKind, number>;
/** By board id. */
export type ClassScores = Record<number, ClassScore>;

export interface ClassBoard {
  id: number; classes: string[];
  /** Everything unlocked, and the smallest square of each kind (what one can add at a time). */
  max: ClassScore; step: ClassScore;
  /** What each square gives, by square id. */
  squares: Record<number, [ScoreKind, number]>;
}
/** What a square is: one of the kinds that count for an NP, or something else of the board. */
export type SquareKind = ScoreKind | 'crit' | 'star' | 'extra' | 'cs' | 'lock' | 'blank';
/** A square of the map (public/data/<region>/boards.json, read only by the page that draws it); y goes up. */
export interface Square {
  id: number; x: number; y: number;
  /** The square before it: only one, a board is made of trees. */
  prev?: number;
  kind: SquareKind; /** Permille. */ value?: number; /** The card of a critical square. */ card?: 'buster' | 'arts' | 'quick';
  items: [itemId: number, amount: number][]; /** The torches that open it. */ lock?: [itemId: number, amount: number][];
}
export interface BoardMap { id: number; squares: Square[] }
/** Classes that share the same Grand places. */
export interface GrandGroup { classes: string[]; slots: number; /** What a servant needs to become one. */ lv: number; skillLv: number }

/** ATK a Grand servant has more, in every quest (Atlas NiceGrandGraphDetail.adjustAtk). */
export const GRAND_ATK = 1000;
export const NO_SCORE: ClassScore = { buster: 0, arts: 0, quick: 0, np: 0 };

const CARD_TRAIT: Record<number, ScoreKind> = { 4001: 'arts', 4002: 'buster', 4003: 'quick' };

const OTHER_KIND: Record<string, SquareKind> = { upCriticaldamage: 'crit', upCriticalpoint: 'star', upCommandall: 'extra' };

/* Raw Atlas data below: any. */
function squareGives(s: any): [ScoreKind, number] | null {
  const f = s.targetSkill?.functions?.[0], b = f?.buffs?.[0];
  const kind = b?.type === 'upNpdamage' ? 'np' : b?.type === 'upCommandatk' ? CARD_TRAIT[b.ckSelfIndv?.[0]?.id] : undefined;
  // A square is one level of a skill whose levels all add the same.
  return kind ? [kind, f.svals[0].Value * s.upSkillLv] : null;
}

export function readClassBoards(raw: readonly any[]): ClassBoard[] {
  return raw.filter((b) => !b.parentClassBoardBaseId).map((b) => {
    const max = { ...NO_SCORE }, step = { ...NO_SCORE }, squares: ClassBoard['squares'] = {};
    for (const s of b.squares) {
      const got = squareGives(s);
      if (!got) continue;
      const [kind, value] = got;
      squares[s.id] = got;
      max[kind] += value;
      step[kind] = Math.min(step[kind] || value, value);
    }
    return { id: b.id, classes: b.classes.map((c: any) => c.className), max, step, squares };
  });
}

export function readBoardMaps(raw: readonly any[]): BoardMap[] {
  const amounts = (l: any[] | undefined) => (l ?? []).map((i: any): [number, number] => [i.item.id, i.amount]);
  return raw.filter((b) => !b.parentClassBoardBaseId).map((b) => {
    const prev = new Map<number, number>();
    for (const l of b.lines) {
      if (prev.has(l.nextSquareId)) throw new Error(`class board ${b.id}: two ways to square ${l.nextSquareId}`);
      prev.set(l.nextSquareId, l.prevSquareId);
    }
    return {
      id: b.id,
      squares: b.squares.map((s: any): Square => {
        const buff = s.targetSkill?.functions?.[0]?.buffs?.[0], got = squareGives(s), card = CARD_TRAIT[buff?.ckSelfIndv?.[0]?.id];
        const kind: SquareKind = got ? got[0] : s.lock ? 'lock' : s.targetCommandSpell ? 'cs' : OTHER_KIND[buff?.type] ?? 'blank';
        const value = got?.[1] ?? (buff ? s.targetSkill.functions[0].svals[0].Value * s.upSkillLv : 0);
        return {
          id: s.id, x: s.posX, y: s.posY, ...(prev.has(s.id) && { prev: prev.get(s.id)! }), kind, ...(value > 0 && { value }),
          ...(kind === 'crit' && card && card !== 'np' && { card }), items: amounts(s.items), ...(s.lock && { lock: amounts(s.lock.items) }),
        };
      }),
    };
  });
}

export function readGrandGroups(raw: readonly any[]): GrandGroup[] {
  const by = new Map<string, GrandGroup>();
  for (const g of raw) {
    const classes: string[] = g.details.map((d: any) => d.baseClass), key = [...classes].sort().join();
    // The Extra classes have several places, all open to any of them.
    const had = by.get(key);
    if (had) had.slots++;
    else by.set(key, { classes, slots: 1, lv: g.condSvtLv, skillLv: g.condSkillLv });
  }
  return [...by.values()];
}

/** The passive buffs of a class score. NP damage up carries the trait Oberon's S3 doubles (3030, compact.ts RATE_TRAITS). */
export function scoreEffects(s: ClassScore): Effect[] {
  const lv = (value: number) => [{ value, turns: -1, count: -1 }];
  return [
    ...(['buster', 'arts', 'quick'] as const).filter((c) => s[c] > 0).map((c): Effect => ({ kind: 'cardUp', target: 'self', cards: [c], lv: lv(s[c]) })),
    ...(s.np > 0 ? [{ kind: 'npDmgUp', target: 'self', lv: lv(s.np), buffTraits: [3030] } satisfies Effect] : []),
  ];
}

/** Compact and unique, for keys. */
export const scoreKey = (s: ClassScore | undefined): string => (s ? SCORE_KINDS.map((k) => s[k]).join('/') : '');

/** What a set of unlocked squares adds up to. */
export const scoreOfSquares = (b: ClassBoard, ids: Iterable<number>): ClassScore => {
  const out = { ...NO_SCORE };
  for (const id of new Set(ids)) { const got = b.squares[id]; if (got) out[got[0]] += got[1]; }
  return out;
};
