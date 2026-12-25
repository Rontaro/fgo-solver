import { describe, expect, it } from 'vitest';
import type { CompactCE } from '../data/types';
import type { Enemy, Quest, TeamMember } from '../engine/state';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { findCes, type CeHint, type CePool } from './ces';
import type { solve as Solve, SolveResult } from './solve';

const foe = (hp: number): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 } as Enemy);
const quest: Quest = { waves: [[foe(1)]] };
const ce = (no: number, np: number): CompactCE => {
  const effects = [{ kind: 'gainNp', target: 'self', lv: [{ value: np }] }] as CompactCE['effects'];
  return { ...kaleidoscope, id: no, collectionNo: no, name: `CE ${no}`, effects, effectsMlb: effects };
};
const fill = (c: CompactCE, mlb = false) => ({ ce: c, lv: mlb ? 100 : 20, mlb });
const run = (team: TeamMember[], pool: CePool, extra: object = {}) =>
  findCes(team, new Set(['r1']), pool, null, mcCombat, 10, quest, constants, { maxMs: 10_000, ...extra });
const fake = (ok: (t: readonly TeamMember[]) => boolean, exhausted = true) =>
  ((t: readonly TeamMember[]) => ({ exhausted, solutions: ok(t) ? [{}] : [] }) as unknown as SolveResult) as typeof Solve;

/** No skills, so the CE alone has to charge the NP. */
const bare = { ...altria, skills: altria.skills.map((k) => ({ ...k, effects: [] })), passives: [] } as typeof altria;

describe('CE hints', () => {
  it('real solve: 20% short of the NP, Kaleidoscope works only at MLB', () => {
    const a = member(bare, 'r1');
    const seen: CeHint[] = [];
    const r = run([a], { own: [fill(kaleidoscope)], any: [fill(kaleidoscope, true)] }, { onHint: (h: CeHint) => seen.push(h) });
    expect(r).toEqual([{ key: 'r1', ceNo: kaleidoscope.collectionNo, lv: 100, mlb: true, from: 'any' }]);
    expect(seen).toEqual(r);
    // with a 20% append the plain copy is enough, and it is the user's own
    const b = { ...a, svt: { ...bare, append2: [2000] }, append2Lv: 1 };
    expect(run([b], { own: [fill(kaleidoscope)], any: [fill(kaleidoscope, true)] })).toEqual([
      { key: 'r1', ceNo: kaleidoscope.collectionNo, lv: 20, mlb: false, from: 'own' }]);
  });

  it('own copies only go to own servants, and the same CE is not suggested twice', () => {
    const pool = { own: [fill(ce(1, 5000))], any: [fill(ce(2, 6000), true), fill(ce(3, 7000), true)] };
    const r = run([member(altria, 'r1'), member(altria, 's0')], pool, { solveFn: fake(() => true) });
    expect(r.map((h) => [h.key, h.ceNo, h.from])).toEqual([['r1', 1, 'own'], ['r1', 2, 'any'], ['r1', 3, 'any'], ['s0', 2, 'any'], ['s0', 3, 'any']]);
    // a plain copy is enough for all of them
    expect(r.every((h) => !h.mlb)).toBe(true);
  });

  it('skips the CE already worn, CEs of other events and a self-only CE on a holder without a damaging NP', () => {
    const worn = ce(1, 5000), event = ce(2, 6000);
    event.effects = event.effectsMlb = event.effects.map((e) => ({ ...e, eventId: 9 }));
    const pool = { own: [], any: [fill(worn), fill(event)] };
    const a = { ...member(altria, 'r1'), ce: worn };
    expect(run([a], pool, { solveFn: fake(() => true) })).toEqual([]);
    expect(run([a], pool, { solveFn: fake(() => true), eventId: 9 }).map((h) => h.ceNo)).toEqual([2]);
    expect(castoria.np).toBeNull();
    expect(run([member(castoria, 's0')], { own: [], any: [fill(ce(3, 9000))] }, { solveFn: fake(() => true) })).toEqual([]);
  });

  it('one certain failure with every effect at once ends the search of that member', () => {
    let n = 0;
    run([member(altria, 'r1')], { own: [], any: [fill(ce(1, 1000)), fill(ce(2, 2000))] }, { solveFn: fake(() => { n++; return false; }) });
    expect(n).toBe(1);
  });
});
