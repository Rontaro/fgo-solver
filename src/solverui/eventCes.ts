import type { CompactCE, Effect } from '../data/types';
import { fieldTraitsOf, type RawQuest } from '../engine/quest';
import type { OwnedCE } from '../roster/types';
import type { CeFill, CeFillChoice } from '../solver/autocomplete';
import { canHelp, type CePool } from '../solver/ces';
import { commonCes } from './picker';

/** An effect conditioned on this quest (its event, or a field trait it has). */
export const tiedTo = (e: Effect, eventId: number, fieldTraits: readonly number[]) =>
  (!!e.eventId && e.eventId === eventId) || (!!e.fieldTraits && e.fieldTraits.some((t) => fieldTraits.includes(t)));

/**
 * The CEs with an effect that only works in this quest (event bonus CEs,
 * e.g. Pioneering Oni in the Ghost Room nodes), simulable ones only, newest
 * first. eventId: the quest war's event (0 = none).
 */
export function eventCesFor(ces: readonly CompactCE[], raw: RawQuest, eventId: number): CompactCE[] {
  const ft = fieldTraitsOf(raw);
  if (!eventId && !ft.length) return [];
  return ces
    .filter((c) => !c.unsupported.length && [...c.effects, ...c.effectsMlb].some((e) => tiedTo(e, eventId, ft)))
    .sort((a, b) => b.collectionNo - a.collectionNo);
}

/** The CEs who plays the event has at hand: the ones of eventCesFor first, then the ones that give more of its items or points (many of them charge the NP too). */
export function eventPicksFor(ces: readonly CompactCE[], raw: RawQuest, eventId: number): CompactCE[] {
  const tied = eventCesFor(ces, raw, eventId);
  if (!eventId) return tied;
  const more = ces.filter((c) => !c.unsupported.length && !tied.includes(c) && [...(c.bonus ?? []), ...(c.bonusMlb ?? [])].some((b) => b.eventId === eventId));
  return [...tied, ...more.sort((a, b) => Number(canHelp(b)) - Number(canHelp(a)) || b.collectionNo - a.collectionNo)];
}

/** A CE's drop bonus for an event (extra items per drop, all items summed), MLB or not. */
export function ceDropBonus(ce: CompactCE, mlb: boolean, eventId: number): number {
  return ((mlb ? ce.bonusMlb : ce.bonus) ?? []).reduce((a, b) => a + (b.eventId === eventId && b.kind === 'drop' ? b.value : 0), 0);
}

/** Numbers of the CEs that raise an event's drops, best first (newest on a tie): the bot puts them in the free places. */
export function dropCes(ces: readonly CompactCE[], eventId: number): number[] {
  if (!eventId) return [];
  return ces
    .map((c) => ({ no: c.collectionNo, bonus: ceDropBonus(c, true, eventId) }))
    .filter((c) => c.bonus > 0)
    .sort((a, b) => b.bonus - a.bonus || b.no - a.no)
    .map((c) => c.no);
}

/**
 * Event CEs for the auto-picked members (autocomplete ceFill): the user's
 * owned copies of the node's event CEs, best drop bonus first, minus the
 * copies the team's own slots already wear (usedByRoster: their CE numbers);
 * the support gets the best one MLB. eventCes: eventCesFor, newest first
 * (the tie order).
 */
export function eventCeFill(eventCes: readonly CompactCE[], owned: readonly OwnedCE[], usedByRoster: readonly number[], eventId: number): CeFill {
  const order = (c: CompactCE) => eventCes.indexOf(c);
  const roster = freeCopies(eventCes, owned, usedByRoster).sort((a, b) => ceDropBonus(b.ce, b.mlb, eventId) - ceDropBonus(a.ce, a.mlb, eventId) || order(a.ce) - order(b.ce));
  const best = [...eventCes].sort((a, b) => ceDropBonus(b, true, eventId) - ceDropBonus(a, true, eventId) || order(a) - order(b))[0];
  return { roster, support: best ? { ce: best, lv: best.atkGrowth.length, mlb: true } : null };
}

/** What friends usually put on, MLB: Kaleidoscope, or The Black Grail on an attacker. */
const FRIEND_CES = [34, 48];
/** A friend always wears something: the event CE of the fill, or the first usual one; an attacker may wear the others instead. */
export function withFriendCes(fill: CeFill, ces: readonly CompactCE[]): CeFill {
  const usual = FRIEND_CES.flatMap((no): CeFillChoice[] => { const ce = ces.find((c) => c.collectionNo === no && !c.unsupported.length); return ce ? [{ ce, lv: ce.atkGrowth.length, mlb: true }] : []; });
  return { ...fill, support: fill.support ?? usual[0] ?? null, friend: fill.support ? usual : usual.slice(1) };
}

/** For long battles, where the friend's CE depends on what the friend does there: every usual one to choose from. */
export const friendChoice = (fill: CeFill): CeFill => ({ ...fill, support: null, friend: [...(fill.support ? [fill.support] : []), ...(fill.friend ?? [])] });

/** The user's copies of these CEs, minus the ones the team's own slots already wear (usedByRoster: their CE numbers). */
function freeCopies(ces: readonly CompactCE[], owned: readonly OwnedCE[], usedByRoster: readonly number[]): CeFillChoice[] {
  const used = [...usedByRoster];
  const by = new Map(ces.map((c) => [c.collectionNo, c]));
  return owned.flatMap((o) => {
    const ce = by.get(o.collectionNo);
    if (!ce) return [];
    const u = used.indexOf(o.collectionNo);
    if (u >= 0) { used.splice(u, 1); return []; }
    return [{ ce, lv: o.lv, mlb: o.mlb }];
  });
}

/** The user's free copies the automatic teams may wear: the ones that give damage or charge, the best of each once or more. */
export function usualCes(ces: readonly CompactCE[], owned: readonly OwnedCE[], usedByRoster: readonly number[]): CeFillChoice[] {
  return freeCopies(ces.filter(canHelp), owned, usedByRoster);
}

/** The CEs to try on a team without a 3T: the user's free copies, then the ones easy to have, then every other of the game (MLB). */
export function cePoolFor(ces: readonly CompactCE[], eventCes: readonly CompactCE[], owned: readonly OwnedCE[], usedByRoster: readonly number[]): CePool {
  const best = (ce: CompactCE): CeFillChoice => ({ ce, mlb: true, lv: ce.atkGrowth.length });
  const have = new Set(owned.map((o) => o.collectionNo));
  const easy = new Set([...ces.filter((c) => have.has(c.collectionNo)), ...commonCes(ces), ...eventCes.filter(canHelp)]);
  return {
    own: freeCopies(ces, owned, usedByRoster),
    any: [...easy].map(best),
    // newest first: the likelier ones to be on a friend's support
    rest: ces.filter((c) => !easy.has(c) && canHelp(c))
      .sort((a, b) => b.collectionNo - a.collectionNo).map(best),
  };
}
