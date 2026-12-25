import type { Card } from '../data/types';
import { cardDamage } from './damage';
import { affKey, debuffSum, mods, triangleOf, type BattleState, type Unit } from './state';

/*
 * Face cards, for the 4-turn search only (solver/hold.ts): how likely the cards
 * of one turn are to finish what is left of a wave.
 *
 * Every hand of 5 out of the front line's cards is equally likely; for each one
 * the best three cards are played. Left out, all on the safe side: crits, extra
 * attacks, chains, the NP the cards charge, damage rolls above the lowest.
 */

const HAND = 5;
interface Kind { u: Unit; card: Card; n: number }

/** Share of hands (0..1) whose best cards kill every enemy left. used: NPs already fired this turn, each takes a card's place. */
export function cardOdds(s: BattleState, used = 0): number {
  const plays = 3 - used, foes = [...s.field.filter((ei) => ei >= 0), ...s.reserve].filter((ei) => s.enemies[ei]!.hp > 0);
  if (!foes.length) return 1;
  if (plays < foes.length || foes.some((ei) => s.enemies[ei]!.invincible)) return 0;
  const kinds: Kind[] = [];
  for (const u of s.front) {
    if (!u?.svt.cards || u.buffs.some((b) => b.kind === 'stun')) continue;
    for (const card of u.svt.cards) {
      const k = kinds.find((x) => x.u === u && x.card === card);
      if (k) k.n++; else kinds.push({ u, card, n: 1 });
    }
  }
  const total = kinds.reduce((a, k) => a + k.n, 0);
  if (total < HAND) return 0;
  /** dmg[kind][foe][place][buster first] */
  const dmg = kinds.map(({ u, card }) => foes.map((ei) => {
    const t = s.enemies[ei]!, a = s.aff[affKey(u)]?.[ei];
    if (!a) return null;
    const m = mods(u, t, card);
    const at = {
      atk: u.atk, card, cardMod: m.cardMod + debuffSum(t, 'cardResDown', card), classAtk: a.classAtk, triangle: triangleOf(u, t, a.triangle), attribute: a.attribute,
      atkMod: m.atkMod, defMod: (t.defUp ?? 0) - debuffSum(t, 'defDown', card), powerMod: m.powerMod, dmgPlus: m.dmgPlus - (t.dmgCut ?? 0),
    };
    return [0, 1, 2].map((place) => [cardDamage(at, place, false), cardDamage(at, place, true)]);
  }));
  const hp = foes.map((ei) => s.enemies[ei]!.hp);
  /** The cards still in hand can kill everybody: each card on any enemy (the player picks the target before the cards; it moves on when one dies). */
  const wins = (hand: number[], place: number, hps: number[], first: boolean, on: number): boolean => {
    if (hps.every((x) => x <= 0)) return true;
    if (place >= 3) return false;
    // the target stays until it dies, then the first one standing
    const foe = hps[on]! > 0 ? on : hps.findIndex((x) => x > 0);
    for (let k = 0; k < kinds.length; k++) {
      if (!hand[k]) continue;
      const bf = place === 0 ? kinds[k]!.card === 'buster' : first, d = dmg[k]![foe];
      if (!d) continue;
      hand[k]!--;
      const ok = wins(hand, place + 1, hps.map((x, i) => (i === foe ? x - d[place]![bf ? 1 : 0]! : x)), bf, foe);
      hand[k]!++;
      if (ok) return true;
    }
    return false;
  };
  const choose = (n: number, k: number) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
  let good = 0, all = 0;
  const deal = (k: number, left: number, ways: number, hand: number[]) => {
    if (left === 0) {
      all += ways;
      const h = [...hand, ...Array<number>(kinds.length - hand.length).fill(0)];
      if (foes.some((_, on) => wins(h, used, hp, false, on))) good += ways;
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
