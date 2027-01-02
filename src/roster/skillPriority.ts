import { STATUS_TRAITS } from '../data/status';
import type { CompactServant, Effect, Skill } from '../data/types';
import { skillEffects } from '../engine/state';
import type { OwnedServant } from './types';

/*
 * Which skills to level first, for clearing nodes in 3 turns: what each one gives more at its goal than now, NP charge
 * first (a turn without its NP is no 3T), then damage, on the whole party or on the servant itself. A guide read from
 * the numbers of the skills, no simulation: the Upgrade tab tries the levels on real nodes. Survival, stars and
 * criticals do not count, and what has the same value at every level gives nothing to who levels it.
 */

/** What 1% of each is worth next to 1% of damage. */
const CHARGE = 2, REFUND = 0.4;
/** A buff for one turn helps one wave; one against a trait, the nodes that have it. */
const ONE_TURN = 0.6, SOME_ENEMIES = 0.5;
/** Level 10 costs a Crystallized Lore: worth it for charge, where every point counts; the rest can wait at 9. */
export const LORE_FREE = 9;
const CARD_POWER = { arts: 1, buster: 1.5, quick: 0.8 } as const;

export type Gain = 'charge' | 'damage' | 'refund';
/** One thing a skill gives more of, in percent. */
export interface Why { gain: Gain; party: boolean; from: number; to: number }
export interface SkillStep { num: 1 | 2 | 3; from: number; to: number; /** Worth on the party and on itself. */ party: number; own: number; why: Why[] }

const KINDS: Partial<Record<Effect['kind'], Gain>> = {
  gainNp: 'charge', regainNp: 'charge', atkUp: 'damage', cardUp: 'damage', npDmgUp: 'damage', powerUp: 'damage', defDown: 'damage', npGainUp: 'refund',
};
const attacks = (s: CompactServant) => !!s.np && !s.np.noDamage;

function steps(svt: CompactServant, k: Skill, from: number, to: number): Why[] {
  const out: (Why & { w: number })[] = [];
  // Of a free choice only the first that helps: one is picked, not all.
  const one = k.options?.find((o) => o.effects.some((e) => !e.cards || !svt.np || e.cards.includes(svt.np.card)));
  for (const e of k.options ? [...k.effects, ...(one?.effects ?? [])] : skillEffects(k)) {
    const gain = KINDS[e.kind], own = e.target === 'self', party = e.target === 'ptOne' || e.target === 'ptAll' || e.target === 'ptOther' || e.kind === 'defDown';
    if (!gain || (!own && !party) || (own && !attacks(svt))) continue;
    if (own && e.cards && !e.cards.includes(svt.np!.card)) continue;
    const value = (lv: number) => { const v = e.lv[Math.min(lv, e.lv.length) - 1]; return v && v.rate === undefined ? v.value : 0; };
    // Charge past 100% is only overcharge.
    const at = (lv: number) => (gain === 'charge' ? Math.min(100, value(lv) / 100) : value(lv) / 10);
    if (at(to) > at(from)) out.push({ gain, party, from: at(from), to: at(to), w: weight(e, gain) });
  }
  return out;
}
const weight = (e: Effect, gain: Gain) => (gain === 'charge' ? CHARGE : gain === 'refund' ? REFUND
  : (e.lv[0]?.turns === 1 ? ONE_TURN : 1) * (e.opTraits && !e.opTraits.every((t) => STATUS_TRAITS.has(t)) ? SOME_ENEMIES : 1));
const worth = (l: readonly Why[], party: boolean) => (l as readonly (Why & { w: number })[]).reduce((a, x) => a + (x.party === party ? (x.to - x.from) * x.w : 0), 0);

/** The three skills from the levels they have to their goal, the one that gives most first. */
export function skillOrder(svt: CompactServant, now: readonly number[] = [1, 1, 1]): SkillStep[] {
  const out = svt.skills.map((k): SkillStep => {
    const from = now[k.num - 1] ?? 1, full = steps(svt, k, from, 10), to = full.some((w) => w.gain === 'charge') ? 10 : Math.max(from, LORE_FREE), why = to === 10 ? full : steps(svt, k, from, to);
    return { num: k.num as 1 | 2 | 3, from, to, party: worth(why, true), own: worth(why, false), why: why.map(({ gain, party, from: a, to: b }) => ({ gain, party, from: a, to: b })) };
  });
  return out.sort((a, b) => b.party + b.own - (a.party + a.own) || a.num - b.num);
}

/** How hard its NP hits, to compare the servants of a roster (one on a single enemy is worth less in a 3T); extra: ATK on top. */
export const npPower = (svt: CompactServant, o: Pick<OwnedServant, 'lv' | 'npLv' | 'fou'>, extra = 0): number => (attacks(svt)
  ? ((svt.atkGrowth[Math.min(o.lv, svt.atkGrowth.length) - 1] ?? 0) + o.fou + extra) * (svt.np!.mult[0]?.[o.npLv - 1] ?? 0) * CARD_POWER[svt.np!.card] * (svt.np!.aoe ? 1 : 0.3) : 0);

export interface ServantPlan { svt: CompactServant; steps: SkillStep[]; score: number }

/**
 * The servants of a roster whose skills are worth levelling first: what a skill gives the party counts as much as the
 * servant is good at helping, what it gives itself as much as its NP hits, next to the best of the same roster.
 */
export function rosterPlan(owned: readonly OwnedServant[], servants: ReadonlyMap<number, CompactServant>): ServantPlan[] {
  const all = owned.flatMap((o) => { const svt = servants.get(o.collectionNo); return svt && !svt.unsupported.length ? [{ o, svt }] : []; });
  // At level 10: a good support is one whatever its levels are today.
  const help = (svt: CompactServant) => svt.skills.reduce((a, k) => a + worth(steps(svt, zeroed(k), 1, 11), true), 0);
  const rated = all.map((x) => ({ ...x, help: help(x.svt), hit: npPower(x.svt, x.o) })), helpTop = Math.max(1, ...rated.map((x) => x.help)), hitTop = Math.max(1, ...rated.map((x) => x.hit));
  return rated.flatMap(({ o, svt, help: h, hit: d }): ServantPlan[] => {
    const v = (s: SkillStep) => s.party * (h / helpTop) + s.own * (d / hitTop);
    const list = skillOrder(svt, o.skillLv).filter((s) => v(s) > 0).sort((a, b) => v(b) - v(a));
    return list.length ? [{ svt, steps: list, score: list.reduce((a, s) => a + v(s), 0) }] : [];
  }).sort((a, b) => b.score - a.score || a.svt.collectionNo - b.svt.collectionNo);
}
/** The skill with nothing at level 1 and its level 10 at 11: `steps` then gives the whole of it. */
const zeroed = (k: Skill): Skill => {
  const all = (es: readonly Effect[]) => es.map((e) => ({ ...e, lv: [{ ...e.lv[0]!, value: 0 }, ...e.lv] }));
  return { ...k, effects: all(k.effects), ...(k.starOption && { starOption: { ...k.starOption, effects: all(k.starOption.effects) } }),
    ...(k.options && { options: k.options.map((o) => ({ ...o, effects: all(o.effects) })) }) };
};
