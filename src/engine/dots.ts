/*
 * Damage over time on the enemies (curse, burn, poison: Atlas buff reduceHp).
 * It is taken at the end of their turn, which is still the same turn of the
 * battle: what the NPs leave standing with no more HP than that falls before
 * the next one, and the wave is cleared on time. Teams of Chaldea's Laplace
 * clear with it (Ashiya Douman's curses, Draco's burn), each at the amounts
 * here. Only when nobody is left in the reserve: who comes in after them
 * would have a turn more.
 */
import type { BattleState, Enemy } from './state';

/** One state: HP per turn of a kind (its status trait), or, with `up`, how much more that kind takes (permille). */
export interface Dot { readonly trait: number; readonly value: number; readonly up?: true; /** as in EnemyDebuff */ readonly turns?: number }

/** HP these take at the end of the turn. */
export function dotOf(dots: readonly Dot[] | undefined): number {
  let sum = 0;
  for (const d of dots ?? []) if (!d.up) sum += Math.floor(d.value * (1000 + dots!.reduce((a, x) => a + (x.up && x.trait === d.trait ? x.value : 0), 0)) / 1000);
  return sum;
}

/** After an NP: the enemies with what the end of the turn takes off them, when that clears the wave; the same list otherwise. */
export function afterDots(s: Pick<BattleState, 'reserve' | 'noDots'>, enemies: readonly Enemy[]): readonly Enemy[] {
  if (s.noDots || s.reserve.length || !enemies.some((e) => e.hp > 0) || !enemies.every((e) => e.hp <= 0 || (e.dots && e.hp <= dotOf(e.dots)))) return enemies;
  return enemies.map((e) => (e.hp > 0 ? { ...e, hp: e.hp - dotOf(e.dots), byDots: true as const } : e));
}
