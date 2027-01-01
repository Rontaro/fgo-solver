import type { Card } from '../data/types';

const CARD_VALUE: Record<Card, number> = { arts: 1.0, buster: 1.5, quick: 0.8 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Everything is computed at the minimum damage roll to stay on the safe side. */
export const RANDOM_MIN = 0.9;

/** All modifiers are permille integers as in Atlas Academy (200 = 20%). */
export interface DamageInput {
  atk: number;
  mult: number;       // NP damage multiplier, permille (6000 = 600%)
  card: Card;
  cardMod: number;    // card up - enemy card resist down
  classAtk: number;   // class attack modifier (archer 950, berserker 1100, ...)
  triangle: number;   // class affinity (2000 = advantage)
  attribute: number;  // attribute affinity (1100 = advantage)
  atkMod: number;     // attack up
  defMod: number;     // enemy defense (negative = defense down)
  npDmgMod: number;   // NP damage up
  powerMod: number;   // special attack / power mod
  seMult: number;     // supereffective NP multiplier (1000 = none)
  dmgPlus?: number;   // flat additive damage (addDamage) minus the enemy's damage cut
}

/** Position bonus of the 2nd and 3rd card, and the +50% a buster in 1st place gives the turn (Atlas NiceCard: adjustAtk 1000/1200/1400, addAtk 500). */
const PLACE = [1, 1.2, 1.4], FIRST_BUSTER = 0.5;

/** What a Buster chain adds to each of its face cards (share of ATK), and the Extra attack of a Brave chain: after three cards of one colour, or not. */
const BUSTER_CHAIN = 0.2, EXTRA_SAME = 3.5, EXTRA = 2;
type CardInput = Omit<DamageInput, 'mult' | 'npDmgMod' | 'seMult'>;

/** A face card in place 0..2. npDmgMod, mult and seMult do not count. crit: critical damage up in permille, when it is a critical hit. */
export function cardDamage(i: CardInput, place: number, busterFirst: boolean, crit?: number, busterChain = false): number {
  const k = (v: number) => v / 1000;
  const v = i.atk * 0.23 * (CARD_VALUE[i.card] * PLACE[place]! * (1 + clamp(k(i.cardMod), -1, 4)) + (busterFirst ? FIRST_BUSTER : 0))
    * k(i.classAtk) * k(i.triangle) * k(i.attribute) * RANDOM_MIN * (crit === undefined ? 1 : 2)
    * Math.max(0, 1 + clamp(k(i.atkMod), -1, 4) - clamp(k(i.defMod), -1, 1)) * Math.max(0.001, 1 + clamp(k(i.powerMod), -1, 10) + clamp(k(crit ?? 0), -1, 5));
  return Math.max(0, Math.floor(v) + (i.dmgPlus ?? 0) + (busterChain && i.card === 'buster' ? Math.floor(i.atk * BUSTER_CHAIN) : 0));
}

/** The Extra attack after three cards of one servant: never a critical, no card up (i.card and i.cardMod do not count). */
export function extraDamage(i: CardInput, busterFirst: boolean, sameColour: boolean): number {
  const k = (v: number) => v / 1000;
  const v = i.atk * 0.23 * (1 + (busterFirst ? FIRST_BUSTER : 0)) * (sameColour ? EXTRA_SAME : EXTRA)
    * k(i.classAtk) * k(i.triangle) * k(i.attribute) * RANDOM_MIN
    * Math.max(0, 1 + clamp(k(i.atkMod), -1, 4) - clamp(k(i.defMod), -1, 1)) * Math.max(0.001, 1 + clamp(k(i.powerMod), -1, 10));
  return Math.max(0, Math.floor(v) + (i.dmgPlus ?? 0));
}

export function npDamage(i: DamageInput): number {
  const k = (v: number) => v / 1000;
  const v = i.atk * k(i.mult) * CARD_VALUE[i.card] * (1 + clamp(k(i.cardMod), -1, 4))
    * k(i.classAtk) * k(i.triangle) * k(i.attribute) * RANDOM_MIN * 0.23
    * Math.max(0, 1 + clamp(k(i.atkMod), -1, 4) - clamp(k(i.defMod), -1, 1))
    * Math.max(0.001, 1 + clamp(k(i.powerMod), -1, 10) + clamp(k(i.npDmgMod), -1, 5))
    * k(i.seMult);
  return Math.max(0, Math.floor(v) + (i.dmgPlus ?? 0));
}
