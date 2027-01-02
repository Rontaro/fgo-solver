/*
 * Buffs that count only while their holder has little HP (Atlas buff script
 * HP_LOWER: Aesc S2, ATK up again at 99%, 75%, 50% and 25% HP or less). The
 * enemies' attacks are not known, so only what our own skills and NPs take is
 * counted: each unit carries the largest share of its HP it can have left
 * (Unit.hpLeft), and any heal gives it back whole. Followed only when somebody
 * in the party gives such a buff (BattleState.lowHp).
 */
import type { CompactMC, CompactServant, Effect, HpChange } from '../data/types';
import { asksLowHp, hasLowHp } from '../data/low-hp';
import type { TeamMember, Unit } from './state';

/** More HP than it ever gets from Command Cards, CEs, class score: a loss weighs less the more there is. */
const MOST_EXTRA = 10000;
/** A servant's HP at a level: it grows along the same curve as its ATK (every servant of the JP data: 2 HP off at most). */
export function hpAt(svt: CompactServant, lv: number): number {
  const top = svt.hpMax ?? 10_000, low = svt.hpBase ?? Math.floor(top / 7), a0 = svt.atkGrowth[0] ?? 0, a1 = svt.atkMax ?? svt.atkGrowth.at(-1) ?? 0;
  return Math.floor(low + (top - low) * (a1 > a0 ? ((svt.atkGrowth[lv - 1] ?? a1) - a0) / (a1 - a0) : 1));
}

/** Followed for this party: somebody gives a buff for low HP, something of ours takes HP, and nobody heals by itself from the start. */
export const tracksHp = (team: readonly TeamMember[], mc: CompactMC): boolean => team.some((m) => hasLowHp(m.svt) || asksLowHp(m.ceMlb ? m.ce?.effectsMlb : m.ce?.effects))
  && (mc.skills.some(takesHp) || team.some((m) => m.ce?.bleeds) || team.some((m) => m.svt.skills.some((k) => takesHp(k) || k.effects.some(kills)) || [m.svt.np, m.svt.supportNp].some((np) => np?.extra.some(kills)) || [m.svt.np, m.svt.supportNp].some((np) => np && takesHp(np))))
  && !team.some((m) => m.svt.mends || m.ce?.mends);
/** A death a guts may follow. */
const kills = (e: Effect) => e.kind === 'selfDeath' || e.kind === 'allyDeath';
/** It brings HP down. */
export const takesHp = (x: { readonly hp?: readonly HpChange[] }): boolean => !!x.hp?.some((c) => c.does === 'hurt' || c.does === 'guts' || c.does === 'bleed');
/** It may spoil a buff for low HP. */
export const givesHp = (x: { readonly hp?: readonly HpChange[] }): boolean => !!x.hp?.some((c) => c.does === 'heal' || c.does === 'mend' || c.does === 'more');

const hurt = (u: Unit, by: number): Unit => {
  return { ...u, hpLeft: Math.max(0, (u.hpLeft ?? 1000) - Math.floor(1000 * by / (hpAt(u.svt, u.lv) + MOST_EXTRA))) };
};
const whole = (u: Unit): Unit => { const { hpLeft: _, ...rest } = u; return rest; };

/** What a skill or NP does to the HP of the front line, in place. lv: index of the level. */
export function changeHp(front: (Unit | null)[], list: readonly HpChange[] | undefined, lv: number, caster: string | null, target?: string): void {
  for (const c of list ?? []) front.forEach((u, i) => {
    if (!u || !(c.target === 'ptAll' || (c.target === 'self' ? u.key === caster : c.target === 'ptOther' ? u.key !== caster : c.target === 'ptOne' && u.key === target))) return;
    const v = c.lv[lv] ?? c.lv[0]!;
    if (c.does === 'heal') front[i] = whole(u);
    else if (c.does === 'hurt') front[i] = hurt(u, v);
    // What it lacks stays the same, out of more.
    else if (c.does === 'more') { if (u.hpLeft !== undefined) { const hp = hpAt(u.svt, u.lv); front[i] = { ...u, hpLeft: Math.ceil(1000 - (1000 - u.hpLeft) * hp / (hp + v)) }; } }
    // For the rest of the battle: how long it lasts makes little difference here.
    else if (c.does === 'mend') front[i] = { ...whole(u), mends: true };
    else if (c.does === 'bleed') front[i] = { ...u, bleeds: [...(u.bleeds ?? []), { hp: v, wait: c.wait! }] };
    else front[i] = { ...u, hpTo: { hp: v, wait: c.wait ?? 1 } };
  });
}

/** Back with this much HP (a guts). */
export const backWith = (u: Unit, hp: number): Unit => ({ ...u, hpLeft: Math.min(1000, Math.ceil(1000 * hp / hpAt(u.svt, u.lv))) });

/** The end of its turn: what heals it, then the guts it comes back with (Cú Chulainn (Caster) S3). */
export function tickHp(u: Unit): Unit {
  let out = u.mends ? (u.hpLeft !== undefined ? whole(u) : u) : u.bleeds ? hurt(u, u.bleeds.reduce((a, b) => a + b.hp, 0)) : u;
  if (out.bleeds?.some((b) => b.wait > 0)) {
    const { bleeds, ...rest } = out, on = bleeds!.filter((b) => b.wait !== 1).map((b) => (b.wait > 0 ? { ...b, wait: b.wait - 1 } : b));
    out = on.length ? { ...rest, bleeds: on } : rest;
  }
  if (out.hpTo) {
    const { hpTo, ...rest } = out;
    out = hpTo.wait > 1 ? { ...rest, hpTo: { ...hpTo, wait: hpTo.wait - 1 } } : backWith(rest, hpTo.hp);
  }
  return out;
}
