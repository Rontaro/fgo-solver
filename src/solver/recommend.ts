import type { CompactMC, Constants } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { aids, given, helps, hits, kinds, strike, wavesOf, type Strike } from './suggest';

/*
 * Who to pick for a slot on a node: the attackers that hit these enemies hardest, and the supports that give most to the
 * attacker already in the team (or to the best ones for the node). Measured with the engine, on every wave alone.
 */

export interface Advice {
  /** Collection numbers, best first. */
  attackers: number[]; supports: number[];
  /** Class advantage of everyone with a damaging NP on these enemies, weighted by their HP (1 = neutral). */
  classRel: Map<number, number>;
}

/** From here up the class is effective, and below the other it is resisted. */
export const EFFECTIVE = 1.4, RESISTED = 0.8;
const ATTACKERS = 14, SUPPORTS = 14;
/** Supports measured (the ones that give most on paper), and attackers they are measured on when the team has none. */
const MEASURED = 45, SAMPLE = 3;
/** 100% of NP charge next to damage by times e: as in the suggested teams. */
const CHARGE = 1.5;
/** A single-target NP is no use on the other waves: how much that costs, and when an area NP is in the team already. */
const ONE_TARGET = 2, ONE_TARGET_SECOND = 0.4;

const no = (m: TeamMember) => m.svt.collectionNo;
const damages = (m: TeamMember) => !m.svt.unsupported.length && !!m.svt.np && !m.svt.np.noDamage && !m.svt.np.unsupported?.length;

export function classAdvantage(className: string, quest: Quest, constants: Constants): number {
  const enemies = quest.waves.flat(), hp = enemies.reduce((a, e) => a + e.hp, 0);
  return hp ? enemies.reduce((a, e) => a + e.hp * (e.rel?.[className] ?? constants.classRel[className]?.[e.className] ?? 1000), 0) / hp / 1000 : 1;
}

export function recommend({ pool, team, mc, mcLv, quest, constants }: {
  /** Who can go in the slot, and who is in the others. */
  pool: readonly TeamMember[]; team: readonly TeamMember[];
  mc: CompactMC; mcLv: number; quest: Quest; constants: Constants;
}): Advice {
  const mine = team.filter((m) => hits(m) && !helps(m));
  const waves = wavesOf(quest), alone = waves.filter((w) => w.waves[0]!.length === 1);
  const run = (m: TeamMember, helpers: readonly TeamMember[], on = waves) => strike(m, helpers, on, mc, mcLv, constants);
  const rel = new Map<string, number>(), relOf = (c: string) => { let v = rel.get(c); if (v === undefined) rel.set(c, v = classAdvantage(c, quest, constants)); return v; };
  const ranked = pool.filter(damages).flatMap((m) => {
    const area = hits(m), on = area ? waves : alone;
    if (!on.length) return [];
    const s = run(m, [], on);
    return s ? [{ m, s, v: s.margins.reduce((a, x) => a + Math.log(Math.max(1e-3, x)), 0) / on.length + s.charge - (area ? 0 : (mine.length ? ONE_TARGET_SECOND : ONE_TARGET) * (1 - alone.length / waves.length)) }] : [];
  }).sort((a, b) => b.v - a.v);

  const sample = (mine.length ? mine.slice(0, 1) : ranked.map((x) => x.m).filter(hits).slice(0, SAMPLE)).flatMap((m) => { const s = run(m, []); return s ? [{ m, s }] : []; });
  const own = (m: TeamMember) => m.svt.skills.reduce((a, k) => a + Math.max(0, ...k.effects.map((e) => (e.kind === 'gainNp' && !e.deferred && e.target !== 'ptOther' ? e.lv[(m.skillLv[k.num - 1] ?? 1) - 1]?.value ?? 0 : 0))), 0) / 10_000;
  /** What a support adds: damage on every wave, charge, and the attacker's own charge once more for a cooldown cut. */
  const adds = (m: TeamMember, before: Strike, x: TeamMember) => {
    const after = run(m, [x]);
    if (!after) return 0;
    const damage = after.margins.reduce((a, v, i) => a + Math.log(Math.max(1e-3, v) / Math.max(1e-3, before.margins[i]!)), 0) / waves.length;
    return damage + CHARGE * (after.charge - before.charge + Math.min(1, kinds(x, 'shortenSkill').length) * own(m) / 2);
  };
  const supports = pool.filter(aids).map((m) => ({ m, g: given(m) })).sort((a, b) => b.g - a.g).slice(0, MEASURED)
    .map(({ m }) => ({ m, v: sample.reduce((a, x) => a + (no(x.m) === no(m) ? 0 : adds(x.m, x.s, m)), 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, SUPPORTS).map((x) => no(x.m));
  return {
    attackers: ranked.slice(0, ATTACKERS).map((x) => no(x.m)), supports,
    classRel: new Map(pool.filter(damages).map((m) => [no(m), relOf(m.svt.className)])),
  };
}
