/*
 * Servants whose skill picks the type of their NP (Atlas tdTypeChange: Space
 * Ishtar S2, Emiya S3; BB Dubai S3, of which only the attack type is
 * modelled). CompactServant.np is the type they start with, npTypes the ones
 * the skill offers. While a pick lasts the unit holds a view of its servant
 * with that NP, so whatever reads svt.np sees the right one.
 */
import type { CompactServant, NoblePhantasm } from './types';

const views = new WeakMap<CompactServant, Map<string, CompactServant>>();

/** The servant with the NP of that type; null (or a type it has not) = the one it starts with. */
export function withNp(svt: CompactServant, pick: string | null): CompactServant {
  const base = svt.npBase ?? svt;
  // No NP at all (left out on purpose by a search): nothing to pick.
  const np = base.np && pick !== null ? base.npTypes?.find((x) => x.pick === pick)?.np : undefined;
  if (!np) return base;
  let m = views.get(base);
  if (!m) views.set(base, m = new Map());
  let v = m.get(pick!);
  if (!v) {
    const on = base.npTypes!.find((x) => x.pick === pick)!.state, off = base.npTypes!.find((x) => !x.np)?.state;
    m.set(pick!, v = { ...base, np, npBase: base, ...(on !== undefined && { traits: [...base.traits.filter((t) => t !== off), on] }) });
  }
  return v;
}

/** The types a skill of this servant can pick, when there is a choice that changes something. */
export const typesOf = (svt: CompactServant) => {
  const base = svt.npBase ?? svt;
  return base.np && (base.npTypes?.length ?? 0) > 1 ? base.npTypes! : [];
};

/** Every damage NP the servant may fire in its current form. */
export function npsOf(svt: CompactServant): readonly NoblePhantasm[] {
  if (!svt.np) return [];
  const ts = typesOf(svt);
  return ts.length ? ts.map((x) => x.np ?? (svt.npBase ?? svt).np!) : [svt.np];
}
