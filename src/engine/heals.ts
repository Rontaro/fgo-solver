import { HEALED, HEALED_NOW, HEAL_GAIN, MORE_HP, type Healing } from '../data/heals';
import type { CompactMC, CompactServant, Effect, Guard } from '../data/types';
import type { TeamMember } from './state';

const gains = (e: Effect) => e.kind === 'mark' && !!e.buffTraits?.some((t) => t === HEALED || t === HEALED_NOW);
/** An NP charge that comes from a heal: a Mystic Code that is stronger does not make it bigger. */
export const fromHeal = (e: Effect): boolean => e.kind === 'gainNp' && (e.holderTraits?.[0] === HEALED || e.holderTraits?.[0] === HEALED_NOW);
const charge = (levels: number) => ({ target, times }: Healing): Effect[] =>
  [HEALED, HEALED_NOW].map((t) => ({ kind: 'gainNp', target, lv: Array.from({ length: levels }, () => ({ value: HEAL_GAIN * times, turns: -1, count: -1 })), holderTraits: [t] }));

/** Each maximum HP up (Guard) as a buff the one who counts them finds (Habetrot S3). */
const growth = (levels: number) => ({ kind, target, values, turns, count }: Guard): Effect[] =>
  (kind === 'maxHp' ? [{ kind: 'traitBuff', target, lv: Array.from({ length: levels }, (_, i) => ({ value: values[Math.min(i, values.length - 1)]! > 0 ? 1 : 0, turns, count })), buffTraits: [MORE_HP] }] : []);

const cached = <K extends object>(f: (k: K) => K) => { const m = new WeakMap<K, K>(); return (k: K): K => { let v = m.get(k); if (!v) { m.set(k, v = f(k)); m.set(v, v); } return v; }; };
/** A Mystic Code and a servant with something of what their skills and NP do as effects, once: a kit that already has them (known by `is`) stays. */
function kitsWith(is: (e: Effect) => boolean, make: (x: { heals?: Healing[]; guard?: Guard[] }, levels: number) => Effect[]) {
  const of = (x: { heals?: Healing[]; guard?: Guard[] }, had: readonly Effect[], levels: number) => (had.some(is) ? [] : make(x, levels));
  const skills = <T extends CompactMC | CompactServant>(x: T): T['skills'] => x.skills.map((k) => { const more = of(k, k.effects, k.cooldown.length); return more.length ? { ...k, effects: [...k.effects, ...more] } : k; });
  return {
    mc: cached((mc: CompactMC): CompactMC => ({ ...mc, skills: skills(mc) })),
    svt: cached((svt: CompactServant): CompactServant => { const np = svt.np, more = np ? of(np, np.extra, 5) : []; return { ...svt, skills: skills(svt), ...(more.length && { np: { ...np!, extra: [...np!.extra, ...more] } }) }; }),
  };
}
const healing = kitsWith(fromHeal, (x, n) => (x.heals ?? []).flatMap(charge(n)));
const growing = kitsWith((e) => e.kind === 'traitBuff' && !!e.buffTraits?.includes(MORE_HP), (x, n) => (x.guard ?? []).flatMap(growth(n)));

/** It has a buff for each maximum HP up on it. */
export const countsHp = (svt: CompactServant): boolean => svt.skills.some((k) => k.effects.some((e) => e.scale?.own?.includes(MORE_HP)));
/**
 * The party and the Mystic Code with what only some parties ask for: their heals as NP charge for who gains it when healed
 * (data/heals.ts), their maximum HP up for who counts them; the same objects without one.
 */
export function withHeals(team: readonly TeamMember[], mc: CompactMC): { team: readonly TeamMember[]; mc: CompactMC } {
  const kits = [...(team.some((m) => m.svt.passives.some(gains)) ? [healing] : []), ...(team.some((m) => countsHp(m.svt)) ? [growing] : [])];
  for (const k of kits) { team = team.map((m) => { const svt = k.svt(m.svt); return svt === m.svt ? m : { ...m, svt }; }); mc = k.mc(mc); }
  return { team, mc };
}
