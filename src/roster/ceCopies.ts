import type { CompactCE, QuestWar } from '../data/types';
import { ceDropBonus, tiedTo } from '../solverui/eventCes';
import type { OwnedCE } from './types';

/** How many copies of a CE the user has, MLB and not. */
export const copiesOf = (owned: readonly OwnedCE[], no: number) => {
  const mine = owned.filter((o) => o.collectionNo === no), mlb = mine.filter((o) => o.mlb).length;
  return { mlb, plain: mine.length - mlb };
};

/** The list with n copies of the CE, MLB (at its top level) or not (level 20). Copies already there keep their level; the lowest go first. */
export function setCopies(owned: readonly OwnedCE[], ce: Pick<CompactCE, 'collectionNo' | 'atkGrowth'>, mlb: boolean, n: number): OwnedCE[] {
  const same = (o: OwnedCE) => o.collectionNo === ce.collectionNo && o.mlb === mlb;
  const mine = owned.filter(same).sort((a, b) => b.lv - a.lv).slice(0, Math.max(0, n));
  const lv = mlb ? ce.atkGrowth.length : Math.min(20, ce.atkGrowth.length);
  while (mine.length < n) mine.push({ collectionNo: ce.collectionNo, lv, mlb });
  return [...owned.filter((o) => !same(o)), ...mine];
}

/** The list with the level of one copy changed (i counts the user's copies of that CE). */
export function setCopyLevel(owned: readonly OwnedCE[], no: number, i: number, lv: number): OwnedCE[] {
  let n = -1;
  return owned.map((o) => (o.collectionNo === no && ++n === i ? { ...o, lv } : o));
}

const DAY = 86_400;
/** The events open now that end within three months (the others are permanent), with the CEs that have a bonus or an effect there, newest first. */
export function eventCesNow(ces: readonly CompactCE[], wars: readonly QuestWar[], now: number): { eventId: number; name: string; traits: readonly number[]; ces: CompactCE[] }[] {
  return wars.flatMap((w) => {
    if (!w.eventId || !w.quests.some((q) => q.openedAt <= now && now < q.closedAt && q.closedAt < now + 90 * DAY)) return [];
    const works = (c: CompactCE) => [...c.effects, ...c.effectsMlb].some((e) => tiedTo(e, w.eventId, w.traits ?? []));
    const drops = (c: CompactCE) => [...(c.bonus ?? []), ...(c.bonusMlb ?? [])].some((e) => e.eventId === w.eventId);
    // the ones that make us stronger there first
    const list = ces.filter((c) => works(c) || drops(c)).sort((a, b) => Number(works(b)) - Number(works(a)) || b.collectionNo - a.collectionNo);
    return list.length ? [{ eventId: w.eventId, name: w.warName, traits: w.traits ?? [], ces: list }] : [];
  });
}

/** What an MLB copy does in the event: the damage it adds (percent) and the extra items per drop. */
export function eventGain(ce: CompactCE, e: { eventId: number; traits: readonly number[] }): { power: number; drops: number } {
  const power = ce.effectsMlb.reduce((a, x) => a + ((x.kind === 'powerUp' || x.kind === 'atkUp') && tiedTo(x, e.eventId, e.traits) ? (x.lv[0]?.value ?? 0) / 10 : 0), 0);
  return { power, drops: ceDropBonus(ce, true, e.eventId) };
}
