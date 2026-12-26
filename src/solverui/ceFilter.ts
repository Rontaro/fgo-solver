// Pure logic of the CE picker's effect search: effect groups, filters,
// values and sorting (CePicker shows them).
import type { Card, CompactCE, Effect, EffectKind } from '../data/types';

/** Effect groups offered as filter chips, in display order. */
export const CE_GROUPS = ['np', 'atk', 'card', 'npDmg', 'npGain', 'power', 'stars', 'oc', 'flat', 'classRel'] as const;
export type CeGroup = typeof CE_GROUPS[number];

const GROUP_KINDS: Record<CeGroup, readonly EffectKind[]> = {
  np: ['gainNp'], atk: ['atkUp'], card: ['cardUp'], npDmg: ['npDmgUp'], npGain: ['npGainUp'],
  power: ['powerUp'], stars: ['regainStar', 'gainStar'], oc: ['ocUp'], flat: ['dmgPlus'], classRel: ['classRel'],
};

/** Unit of a group's values as shown: percent, or a plain number (stars, OC stages, flat damage). */
export const groupUnit = (g: CeGroup): '%' | '' => (g === 'stars' || g === 'oc' || g === 'flat' || g === 'classRel' ? '' : '%');

/** An effect's value in display units: gainNp is in 0.01%, the other percent buffs in permille. */
export function displayValue(e: Effect): number {
  const v = e.lv[0]?.value ?? 0;
  if (e.kind === 'gainNp') return v / 100;
  return groupUnit(groupOf(e) ?? 'flat') === '%' ? v / 10 : v;
}

export const groupOf = (e: Effect): CeGroup | null => CE_GROUPS.find((g) => GROUP_KINDS[g].includes(e.kind)) ?? null;

/** Who gets the effect: the CE's holder or (part of) the party. */
export type CeTarget = 'any' | 'self' | 'party';
const isParty = (e: Effect) => e.target === 'ptAll' || e.target === 'ptOther' || e.target === 'ptOne';

/** Limited to some quests (event / field traits), some enemies (traits) or some holders (traits). */
export const isConditional = (e: Effect): boolean =>
  !!(e.eventId || e.fieldTraits?.length || e.opTraits?.length || e.holderTraits?.length);

export interface CeFilter {
  /** Every chosen group must be on the CE (AND), in the order they were chosen. */
  groups: CeGroup[];
  /** Card filter of the 'card' group (none = any card). */
  cards: Card[];
  target: CeTarget;
  /** Only effects with no quest / enemy / holder condition. */
  always: boolean;
  /** Minimum value of the first chosen group, display units (0 = none). */
  min: number;
  /** Only CEs with an event drop / point bonus. */
  bonus: boolean;
  /** Only CEs in the roster. */
  owned: boolean;
  sort: 'new' | 'value';
}

export const emptyCeFilter = (): CeFilter =>
  ({ groups: [], cards: [], target: 'any', always: false, min: 0, bonus: false, owned: false, sort: 'new' });

/** True when the filter narrows nothing (the picker then shows its usual rows). */
export const isFilterEmpty = (f: CeFilter): boolean =>
  !f.groups.length && !f.bonus && !f.owned && !f.always && f.target === 'any';

/** The CE's effects at this MLB state. */
export const ceEffects = (ce: Pick<CompactCE, 'effects' | 'effectsMlb'>, mlb: boolean): Effect[] => (mlb ? ce.effectsMlb : ce.effects);

/** The effects of `g` that pass the filter's target, condition and card choices. */
function matching(effects: readonly Effect[], g: CeGroup, f: CeFilter): Effect[] {
  return effects.filter((e) => groupOf(e) === g
    && (f.target === 'any' || (f.target === 'self' ? e.target === 'self' : isParty(e)))
    && (!f.always || !isConditional(e))
    && (g !== 'card' || !f.cards.length || f.cards.some((c) => e.cards?.includes(c))));
}

/** Total value of group `g` on the CE (display units), counting only effects the filter accepts. */
export function groupValue(ce: Pick<CompactCE, 'effects' | 'effectsMlb'>, mlb: boolean, g: CeGroup, f: CeFilter = emptyCeFilter()): number {
  return matching(ceEffects(ce, mlb), g, f).reduce((a, e) => a + displayValue(e), 0);
}

/**
 * The CEs passing the filter. Order: by the first chosen group's value
 * (sort 'value', ties newest first) or newest first.
 */
export function applyCeFilter<T extends CompactCE>(ces: readonly T[], f: CeFilter, mlb: boolean, ownedNos: ReadonlySet<number> = new Set()): T[] {
  const anyEffect = f.target !== 'any' || f.always;
  const out = ces.filter((c) => {
    if (f.owned && !ownedNos.has(c.collectionNo)) return false;
    if (f.bonus && !(mlb ? c.bonusMlb : c.bonus)?.length) return false;
    const effs = ceEffects(c, mlb);
    if (anyEffect && !f.groups.length && !CE_GROUPS.some((g) => matching(effs, g, f).length)) return false;
    return f.groups.every((g, i) => {
      const m = matching(effs, g, f);
      if (!m.length) return false;
      return i > 0 || !f.min || m.reduce((a, e) => a + displayValue(e), 0) >= f.min;
    });
  });
  const first = f.groups[0];
  return out.sort((a, b) => (f.sort === 'value' && first
    ? groupValue(b, mlb, first, f) - groupValue(a, mlb, first, f) : 0) || b.collectionNo - a.collectionNo);
}

/** Short text of a value: "+50%", "3". */
export const fmtValue = (g: CeGroup, v: number): string =>
  groupUnit(g) === '%' ? `${g === 'np' ? '' : '+'}${Math.round(v * 10) / 10}%` : String(Math.round(v * 10) / 10);

/** The effects the solver models, at this MLB state, in words. */
export function describeCe(c: Pick<CompactCE, 'effects' | 'effectsMlb'>, mlb: boolean,
  t: { ceCards: Record<Card, string>; ceGroups: Record<CeGroup, string>; ceTargets: Record<CeTarget, string>; ceCond: string; ceNoEffects: string }): string {
  const parts = ceEffects(c, mlb).flatMap((e) => {
    const g = groupOf(e);
    if (!g) return [];
    const cards = e.cards?.length ? ` ${e.cards.map((x) => t.ceCards[x]).join('/')}` : '';
    const v = g === 'classRel' ? '' : ` ${fmtValue(g, displayValue(e))}`;
    return [`${t.ceGroups[g]}${cards}${v}${e.target === 'self' ? '' : ` (${t.ceTargets.party})`}${isConditional(e) ? ` [${t.ceCond}]` : ''}`];
  });
  return parts.length ? parts.join(' · ') : t.ceNoEffects;
}
