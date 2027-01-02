/**
 * The ascension or costume a servant is shown in gives it traits (Atlas ascensionAdd.individuality): Aesc is Good in her
 * first art and Balanced in the second, Paul Bunyan's costume has the trait Koyanskaya of Dark's S2 asks for. The user's own
 * servants can be shown in any art they have reached, so the one the party gets the most from is taken (and named beside
 * the line); costumes are only counted when chosen, and a friend's look is not ours to choose.
 */
import type { CompactMC, CompactServant, Effect, Look } from '../data/types';
import type { TeamMember } from './state';

/** What an effect is worth to someone with the traits it asks for: about the percent it gives. */
const worth = (e: Effect): number => {
  const v = Math.max(0, ...e.lv.map((x) => x.value));
  return e.kind === 'gainNp' || e.kind === 'regainNp' ? v / 100 : e.kind === 'shortenSkill' || e.kind === 'ocUp' ? 30 * v : e.kind === 'regainStar' || e.kind === 'mark' ? 1 : v / 10;
};
interface Ask { traits: readonly number[]; to: Effect['target']; others: boolean; worth: number }
const asksOf = (es: readonly Effect[]): Ask[] => es.flatMap((e) => [
  ...(e.holderTraits ? [{ traits: e.holderTraits, to: e.target, others: false, worth: worth(e) }] : []),
  // Asked of somebody on the field: it is given to whoever the effect is for.
  ...(e.allies ? [{ traits: e.allies.traits, to: 'ptAll' as const, others: !!e.allies.others, worth: (e.allies.none ? -1 : 1) * worth(e) }] : []),
]);
const cached = <K extends object, V>(f: (k: K) => V) => { const m = new WeakMap<K, V>(); return (k: K): V => { let v = m.get(k); if (v === undefined) m.set(k, v = f(k)); return v; }; };
const asks = cached((s: CompactServant): Ask[] => asksOf([...s.passives, ...s.skills.flatMap((k) => [...k.effects, ...(k.starOption?.effects ?? [])]), ...(s.np?.extra ?? []), ...(s.supportNp?.extra ?? [])]));
const ceAsks = cached((ce: NonNullable<TeamMember['ce']>): Ask[] => asksOf(ce.effectsMlb));
const mcAsks = cached((mc: CompactMC): Ask[] => asksOf(mc.skills.flatMap((k) => k.effects)));

const shown = new WeakMap<CompactServant, Map<Look, CompactServant>>();
/** The servant in this look (the same object each time). */
function inLook(svt: CompactServant, look: Look): CompactServant {
  let m = shown.get(svt);
  if (!m) shown.set(svt, m = new Map());
  let v = m.get(look);
  if (!v) m.set(look, v = { ...svt, traits: [...new Set([...svt.traits, ...look.traits])], looks: undefined });
  return v;
}

/** The look a member is counted in, and whether the party gets something from it; null = only the traits it always has. */
export function lookFor(m: TeamMember, team: readonly TeamMember[], mc: CompactMC): { look: Look; gains: boolean } | null {
  const looks = m.svt.looks;
  if (!looks?.length) return null;
  const all: { a: Ask; self: boolean }[] = [...team.flatMap((g) => [...asks(g.svt), ...(g.ce ? ceAsks(g.ce) : [])].map((a) => ({ a, self: g === m }))), ...mcAsks(mc).map((a) => ({ a, self: false }))];
  const score = (extra: readonly number[]) => all.reduce((n, { a, self }) => n + ((a.to === 'self' ? self : a.to === 'ptOther' || a.others ? !self : true)
    && a.traits.some((t) => extra.includes(t)) && !a.traits.some((t) => m.svt.traits.includes(t)) ? a.worth : 0), 0);
  const chosen = m.look === undefined ? undefined : looks.find((l) => l.ids.includes(m.look!));
  if (chosen) return { look: chosen, gains: score(chosen.traits) > 0 };
  if (m.support) return null;
  const blocked = team.flatMap((g) => g.svt.castBlockTraits ?? []);
  let best: Look | null = null, top = 0;
  for (const l of looks) {
    // One that changes the kit is a choice of its own.
    if (l.costume || l.kit || l.traits.some((t) => blocked.includes(t))) continue;
    const n = score(l.traits);
    // The last art, as most play, when several are as good.
    if (n > top || (best && n === top)) { best = l; top = n; }
  }
  return best && { look: best, gains: true };
}

/** The servant of each member in its look (lookFor). */
export const dressed = (team: readonly TeamMember[], mc: CompactMC): CompactServant[] =>
  team.map((m) => { const l = lookFor(m, team, mc); return l ? inLook(m.svt, l.look) : m.svt; });
