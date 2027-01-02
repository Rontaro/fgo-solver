import type { Card } from '../data/types';
import { cardDamage, extraDamage } from './damage';
import { affKey, debuffSum, mods, triangleOf, type BattleState, type Unit } from './state';

/*
 * Face cards, for the 4-turn search only (solver/hold.ts): how likely the cards
 * of one turn are to finish what is left of a wave.
 *
 * Every hand of 5 out of the front line's cards is equally likely; for each one
 * the best three cards are played, in the best order. Counted: chains (first
 * Buster, Mighty, Buster and Brave with its Extra attack) and critical hits,
 * each with its chance from the stars on hand. Left out, all on the safe side:
 * the stars our hits drop, the NP the cards charge, damage rolls above the
 * lowest, First Quick and the Extra attack on a second enemy.
 */

const HAND = 5;
/** Each star is 10% of critical chance, and a card holds ten at most. */
const STARS_PER_CARD = 10;
interface Kind { u: Unit; card: Card; n: number }

/** An NP fired this turn: it takes a card's place, and counts for the chains. */
export interface Fired { key: string; card: Card }
/** A critical damage up of one unit (permille); cards: only on these. */
export interface CritBuff { key: string; value: number; cards?: readonly Card[] }
/** What the turn's skills change for the cards. out: units whose cards are not dealt (Skill.noCards). */
export interface CardTurn { fired?: readonly Fired[]; out?: ReadonlySet<string>; crits?: readonly CritBuff[] }

/** The cards that can be dealt, by servant and colour. */
function deckOf(s: BattleState, turn: CardTurn): Kind[] {
  const kinds: Kind[] = [];
  for (const u of s.front) {
    if (!u?.svt.cards || turn.out?.has(u.key) || u.buffs.some((b) => b.kind === 'stun')) continue;
    for (const card of u.svt.cards) {
      const k = kinds.find((x) => x.u === u && x.card === card);
      if (k) k.n++; else kinds.push({ u, card, n: 1 });
    }
  }
  return kinds;
}

const critUp = (u: Unit, card: Card, turn: CardTurn) =>
  (turn.crits ?? []).reduce((a, c) => a + (c.key === u.key && (!c.cards || c.cards.includes(card)) ? c.value : 0), 0);

/** The attack of a unit's card on an enemy; extra: of its Extra attack (only buffs for every card). Null when it cannot hit it. */
export function attackOn(s: BattleState, u: Unit, card: Card, ei: number, extra = false) {
  const t = s.enemies[ei]!, a = s.aff[affKey(u)]?.[ei];
  if (!a) return null;
  const m = mods(extra ? { ...u, buffs: u.buffs.filter((b) => !b.cards) } : u, t, card);
  return {
    atk: u.atk, card, cardMod: m.cardMod + debuffSum(t, 'cardResDown', card), classAtk: a.classAtk, triangle: triangleOf(u, t, a.triangle), attribute: a.attribute,
    atkMod: m.atkMod, defMod: (t.defUp ?? 0) - debuffSum(t, 'defDown', card), powerMod: m.powerMod, dmgPlus: m.dmgPlus - (t.dmgCut ?? 0),
  };
}

/** Critical chance (0..1) of a card of each kind in this hand: the stars go by star weight, what a full card cannot hold goes to the others. */
export function critChances(stars: number, hand: readonly number[], weights: readonly number[]): number[] {
  const got = hand.map(() => 0);
  let left = stars, open = hand.flatMap((n, k) => (n > 0 ? [k] : []));
  while (left > 1e-9 && open.length) {
    const total = open.reduce((a, k) => a + hand[k]! * weights[k]!, 0), share = left;
    for (const k of open) {
      const add = Math.min(STARS_PER_CARD - got[k]!, share * weights[k]! / total);
      got[k]! += add; left -= add * hand[k]!;
    }
    const still = open.filter((k) => got[k]! < STARS_PER_CARD - 1e-9);
    if (still.length === open.length) break;
    open = still;
  }
  return got.map((x) => x / STARS_PER_CARD);
}

/** Roughly what a card of this turn does on average to the enemies left: compares skills before the cards (solver/hold.ts). */
export function cardPower(s: BattleState, turn: CardTurn = {}): number {
  const foes = s.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : [])), kinds = deckOf(s, turn), n = kinds.reduce((a, k) => a + k.n, 0);
  if (!foes.length || !n) return 0;
  const chance = critChances(s.stars * n / HAND, kinds.map((k) => k.n), kinds.map((k) => k.u.svt.starWeight ?? 100));
  const total = kinds.reduce((a, { u, card, n: of }, k) => a + of * foes.reduce((b, ei) => {
    const at = attackOn(s, u, card, ei);
    return at ? b + cardDamage(at, 1, false) * (1 - chance[k]!) + cardDamage(at, 1, false, critUp(u, card, turn)) * chance[k]! : b;
  }, 0), 0);
  return total / n / foes.length;
}

/** Chance (0..1), over hands and critical hits, that the best cards kill every enemy left. */
export function cardOdds(s: BattleState, turn: CardTurn = {}): number {
  const fired = turn.fired ?? [], used = fired.length;
  const plays = 3 - used, foes = [...s.field.filter((ei) => ei >= 0), ...s.reserve].filter((ei) => s.enemies[ei]!.hp > 0);
  if (!foes.length) return 1;
  if (plays < foes.length || foes.some((ei) => s.enemies[ei]!.invincible)) return 0;
  const kinds = deckOf(s, turn), total = kinds.reduce((a, k) => a + k.n, 0);
  if (total < HAND) return 0;
  const weights = kinds.map((k) => k.u.svt.starWeight ?? 100), F = foes.length;
  /** dmg[kind][foe][place][first Buster + 2 x Buster chain + 4 x critical] */
  const dmg = kinds.map(({ u, card }) => {
    const up = critUp(u, card, turn);
    return foes.map((ei) => {
      const at = attackOn(s, u, card, ei);
      return at && [0, 1, 2].map((place) => Array.from({ length: 8 }, (_, x) => cardDamage(at, place, !!(x & 1), x & 4 ? up : undefined, !!(x & 2))));
    });
  });
  /** extra[kind][foe][first Buster + 2 x one colour] */
  const extra = kinds.map(({ u, card }) => foes.map((ei) => {
    const at = attackOn(s, u, card, ei, true);
    return at && Array.from({ length: 4 }, (_, x) => extraDamage(at, !!(x & 1), !!(x & 2)));
  }));
  const hp = foes.map((ei) => s.enemies[ei]!.hp);

  // Every way to play the cards left, as kinds in order.
  const orders: number[][] = [];
  const line = (order: number[]) => {
    if (order.length === plays) { orders.push(order); return; }
    for (let k = 0; k < kinds.length; k++) if (order.filter((x) => x === k).length < kinds[k]!.n) line([...order, k]);
  };
  line([]);
  /** The order on one first target. wins(crits): bit i = the i-th card is a critical hit. */
  interface Line { order: number[]; need: number[]; wins: boolean[] }
  const lines: Line[] = [];
  const shown = (order: readonly number[], first: number, crits: number): boolean => {
    const colours = [...fired.map((f) => f.card), ...order.map((k) => kinds[k]!.card)], who = [...fired.map((f) => f.key), ...order.map((k) => kinds[k]!.u.key)];
    const same = colours.every((c) => c === colours[0]), mighty = new Set(colours).size === 3;
    const bf = colours[0] === 'buster' || mighty, chain = same && colours[0] === 'buster', left = hp.slice();
    let on = first;
    for (let i = 0; i < order.length; i++) {
      // the target stays until it dies, then the first one standing
      if (left[on]! <= 0) on = left.findIndex((x) => x > 0);
      left[on]! -= dmg[order[i]!]![on]?.[used + i]![(bf ? 1 : 0) + (chain ? 2 : 0) + (crits & (1 << i) ? 4 : 0)] ?? 0;
      if (left.every((x) => x <= 0)) return true;
    }
    if (who.every((k) => k === who[0])) left[on]! -= extra[order.at(-1)!]![on]?.[(bf ? 1 : 0) + (same ? 2 : 0)] ?? 0;
    return left.every((x) => x <= 0);
  };
  const masks = s.stars > 0 ? 1 << plays : 1;
  for (const order of orders) for (let first = 0; first < F; first++) {
    const wins = Array.from({ length: masks }, (_, m) => shown(order, first, m));
    if (!wins.some(Boolean)) continue;
    const need = kinds.map((_, k) => order.filter((x) => x === k).length);
    lines.push({ order, need, wins });
  }
  if (!lines.length) return 0;
  /** The best line of a hand: the order is chosen before the critical hits are known. */
  const best = (hand: readonly number[]): number => {
    const p = critChances(s.stars, hand, weights);
    let top = 0;
    for (const l of lines) {
      if (l.need.some((n, k) => n > hand[k]!)) continue;
      let odds = 0;
      l.wins.forEach((ok, m) => { if (ok) odds += masks === 1 ? 1 : l.order.reduce((a, k, i) => a * (m & (1 << i) ? p[k]! : 1 - p[k]!), 1); });
      if (odds > top) top = odds;
      if (top >= 1 - 1e-9) return 1;
    }
    return top;
  };
  const choose = (n: number, k: number) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
  let good = 0, all = 0;
  const deal = (k: number, left: number, ways: number, hand: number[]) => {
    if (left === 0) {
      all += ways;
      good += ways * best([...hand, ...Array<number>(kinds.length - hand.length).fill(0)]);
      return;
    }
    if (k === kinds.length) return;
    for (let n = 0; n <= Math.min(kinds[k]!.n, left); n++) deal(k + 1, left - n, ways * choose(kinds[k]!.n, n), [...hand, n]);
  };
  deal(0, HAND, 1, []);
  return good / all;
}

/** Our side after a turn of face cards: buffs with a number of uses lose up to three. */
export function afterCards(s: BattleState): BattleState {
  const spent = (u: Unit | null) => {
    if (!u?.buffs.some((b) => b.count > 0)) return u;
    const near = (b: Unit['buffs'][number]) => !b.cards || !u.svt.cards || b.cards.some((c) => u.svt.cards!.includes(c));
    return { ...u, buffs: u.buffs.flatMap((b) => (b.count > 0 && ['atkUp', 'cardUp', 'powerUp', 'dmgPlus', 'npGainUp'].includes(b.kind) && near(b) ? (b.count > 3 ? [{ ...b, count: b.count - 3 }] : []) : [b])) };
  };
  return { ...s, front: s.front.map(spent) };
}
