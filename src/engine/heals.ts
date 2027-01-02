import { HEALED, HEALED_NOW, HEAL_GAIN, type Healing } from '../data/heals';
import type { CompactMC, CompactServant, Effect } from '../data/types';
import type { TeamMember } from './state';

const gains = (e: Effect) => e.kind === 'mark' && !!e.buffTraits?.some((t) => t === HEALED || t === HEALED_NOW);
/** An NP charge that comes from a heal: a Mystic Code that is stronger does not make it bigger. */
export const fromHeal = (e: Effect): boolean => e.kind === 'gainNp' && (e.holderTraits?.[0] === HEALED || e.holderTraits?.[0] === HEALED_NOW);
const charge = (levels: number) => ({ target, times }: Healing): Effect[] =>
  [HEALED, HEALED_NOW].map((t) => ({ kind: 'gainNp', target, lv: Array.from({ length: levels }, () => ({ value: HEAL_GAIN * times, turns: -1, count: -1 })), holderTraits: [t] }));

const cached = <K extends object>(f: (k: K) => K) => { const m = new WeakMap<K, K>(); return (k: K): K => { let v = m.get(k); if (!v) { m.set(k, v = f(k)); m.set(v, v); } return v; }; };
const withSkills = <T extends CompactMC | CompactServant>(x: T): T['skills'] =>
  (x.skills.some((k) => k.heals) ? x.skills.map(({ heals, ...k }) => (heals ? { ...k, effects: [...k.effects, ...heals.flatMap(charge(k.cooldown.length))] } : k)) : x.skills);
const mcOf = cached((mc: CompactMC): CompactMC => ({ ...mc, skills: withSkills(mc) }));
const svtOf = cached((svt: CompactServant): CompactServant => {
  const np = svt.np;
  return { ...svt, skills: withSkills(svt), ...(np?.heals && { np: { ...np, heals: undefined, extra: [...np.extra, ...np.heals.flatMap(charge(5))] } }) };
});

/** The party and the Mystic Code with their heals as NP charge for who gains it when healed (data/heals.ts); the same objects without one. */
export function withHeals(team: readonly TeamMember[], mc: CompactMC): { team: readonly TeamMember[]; mc: CompactMC } {
  if (!team.some((m) => m.svt.passives.some(gains))) return { team, mc };
  return { team: team.map((m) => { const svt = svtOf(m.svt); return svt === m.svt ? m : { ...m, svt }; }), mc: mcOf(mc) };
}
