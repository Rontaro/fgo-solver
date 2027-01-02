/**
 * The face cards of a recorded turn, played one by one on our engine: same cards, order, targets and critical hits. The
 * solver only ever works with averages of them (engine/cards.ts, solver/story-turn.ts); this checks the formulas below
 * those averages against Chaldea's Laplace.
 */
import { attackOn } from '../engine/cards';
import { cardDamage, extraDamage } from '../engine/damage';
import { npGainPerHit, hitsOnEnemy, splitHits } from '../engine/npgain';
import { charge, mods, refillField, type BattleState, type Unit } from '../engine/state';
import type { Card } from '../data/types';
import type { Crits } from '../solver/hold';

export interface Chain { /** the bonus of the first card */ buster: boolean; arts: boolean; /** three cards of one colour */ same: Card | null; /** who attacks once more */ extra: string | null; who: string[] }

export function chainOf(cards: readonly { key: string; card?: Card; np: boolean }[], mighty: boolean): Chain {
  const full = cards.length === 3, all = mighty && full && new Set(cards.map((c) => c.card)).size === 3;
  return {
    buster: all || cards[0]?.card === 'buster', arts: all || cards[0]?.card === 'arts', same: full && cards.every((c) => c.card === cards[0]!.card) ? cards[0]!.card ?? null : null,
    extra: full && cards.every((c) => c.key === cards[0]!.key) ? cards[0]!.key : null, who: [...new Set(cards.map((c) => c.key))],
  };
}
/** An Arts chain charges 20% to who plays in it. */
export const startChain = (s: BattleState, c: Chain): BattleState => (c.same !== 'arts' ? s : { ...s, front: s.front.map((u) => (u && c.who.includes(u.key) ? { ...u, gauge: charge(u.npLv, u.gauge, 2000) } : u)) });

const HIT_ID: Record<Card, string> = { arts: '1', buster: '2', quick: '3' }, AT = [1, 1.5, 2];
const COUNTED = new Set(['atkUp', 'cardUp', 'powerUp', 'dmgPlus', 'npGainUp']);
/** One card (place 3: the Extra attack). */
export function playCard(s: BattleState, key: string, place: number, chain: Chain, o: { crit: boolean; crits: Crits; /** 0-based, of the battle */ turn: number; hits?: Record<string, number[]>; card?: Card }): BattleState {
  const u = s.front.find((x): x is Unit => x?.key === key)!, extra = place === 3, card = o.card ?? 'buster';
  const field = s.field.filter((ei) => ei >= 0 && s.enemies[ei]!.hp > 0), ei = s.target !== undefined && field.includes(s.target) ? s.target : field[0];
  if (ei === undefined) return s;
  const at = attackOn(s, u, card, ei, extra);
  if (!at) throw new Error(`no affinity for ${key}`);
  const t = s.enemies[ei]!, up = o.crits.reduce((n, c) => n + (c.key === key && c.until >= o.turn && (!c.cards || c.cards.includes(card)) ? c.value : 0), 0);
  const total = t.invincible ? 0 : extra ? extraDamage(at, chain.buster, !!chain.same) : cardDamage(at, place, chain.buster, o.crit ? up : undefined, chain.same === 'buster');
  const hits = hitsOnEnemy(t.hp, splitHits(total, o.hits?.[extra ? '4' : HIT_ID[card]] ?? [100])), np = u.svt.np ?? u.svt.supportNp, m = mods(u, t, card), rate = np?.npRate[u.npLv - 1] ?? 0;
  let gain = 0;
  for (const h of hits.hits) {
    const base = extra || chain.arts
      ? Math.floor(rate * ((extra ? 1 : (card === 'arts' ? 3 : card === 'quick' ? 1 : 0) * AT[place]! * (1 + Math.max(-1, at.cardMod / 1000))) + (chain.arts ? 1 : 0)) * t.tdRate / 1000 * (1 + m.npGainMod / 1000) * (o.crit ? 2 : 1))
      : Math.floor(npGainPerHit({ npRate: rate, card, cardMod: at.cardMod, tdRate: t.tdRate, npGainMod: m.npGainMod, overkill: false }) * AT[place]! * (o.crit ? 2 : 1));
    gain += h.overkill ? Math.floor(base * 1.5) : base;
  }
  const used = (b: Unit['buffs'][number]) => b.count > 0 && COUNTED.has(b.kind) && (!b.cards || (!extra && b.cards.includes(card)));
  const next = { ...u, gauge: np ? charge(u.npLv, u.gauge, gain) : u.gauge, buffs: u.buffs.flatMap((b) => (used(b) ? (b.count > 1 ? [{ ...b, count: b.count - 1 }] : []) : [b])) };
  return refillField({ ...s, front: s.front.map((x) => (x === u ? next : x)), enemies: s.enemies.map((e, i) => (i === ei ? { ...e, hp: hits.hpLeft } : e)) });
}
