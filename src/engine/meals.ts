import { BIG_EATER, GIANT, MEALS_FULL, MORE_ROOM } from '../data/meals';
import type { CompactServant, Effect } from '../data/types';
import type { Unit } from './state';

/** Has a skill that serves dishes (Beni-Enma S1, data/meals.ts). */
export const cooks = (svt: Pick<CompactServant, 'skills'>): boolean => svt.skills.some((k) => k.effects.some((e) => e.dish));
/** What it can eat. */
const room = (u: Unit): number => MEALS_FULL * (u.svt.traits.includes(GIANT) ? 2 : 1) + (u.buffs.some((b) => b.kind === 'mark' && b.buffTraits?.includes(BIG_EATER)) ? MORE_ROOM : 0);
/** How full it is, permille. */
export const fullness = (u: Unit): number => Math.floor(1000 * (u.fed ?? 0) / room(u));
export const feed = (u: Unit, by: number): Unit => (u.fed === undefined ? u : { ...u, fed: Math.max(0, Math.min(room(u), u.fed + by)) });
/** Which dish it is the turn of (1 = the first); 0 for any other skill. */
export const dishNow = (u: Unit, k: { effects: readonly Effect[] }): number => { const of = Math.max(0, ...k.effects.map((e) => e.dish ?? 0)); return of && ((u.served ?? 0) % of) + 1; };
