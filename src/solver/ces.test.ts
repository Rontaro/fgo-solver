import { describe, expect, it } from 'vitest';
import type { CompactCE } from '../data/types';
import type { Enemy, Quest, TeamMember } from '../engine/state';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { canHelp, findCePairs, findCes, findUsual, type CeHint, type CePool } from './ces';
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
    expect(r.map((h) => [h.key, h.ceNo, h.from])).toEqual([['r1', 1, 'own'], ['r1', 3, 'any'], ['r1', 2, 'any'], ['s0', 3, 'any'], ['s0', 2, 'any']]);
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

  it('what the team lacks decides, not the name: a CE of no list is found, the usual ones that do not work are not', () => {
    // 30% from the append: 70% needed. Kaleidoscope gives 80%, "CE 7" exactly 70%, "CE 8" 60%.
    const a = { ...member(bare, 'r1'), svt: { ...bare, append2: [3000] }, append2Lv: 1 };
    const pool = { own: [], any: [], rest: [fill(ce(8, 6000), true), fill(ce(7, 7000), true)] };
    expect(run([a], pool).map((h) => h.ceNo)).toEqual([7]);
    // and one the user has comes before Kaleidoscope
    expect(run([a], { own: [fill(ce(7, 7000)), fill(ce(8, 6000))], any: [fill(kaleidoscope, true)] }).map((h) => [h.ceNo, h.from]))
      .toEqual([[7, 'own'], [kaleidoscope.collectionNo, 'any']]);
    // nothing to charge with: no CE, Kaleidoscope included
    expect(run([member(bare, 'r1')], { own: [], any: [fill(ce(8, 6000), true)], rest: [fill(ce(9, 9000), true)] })).toEqual([]);
  });

  it('short of damage: damage CEs first, a charge CE does not help', () => {
    const tried: number[] = [], up = ce(5, 0);
    up.effects = up.effectsMlb = [{ kind: 'npDmgUp', target: 'self', lv: [{ value: 800, turns: 0, count: 0 }] }] as CompactCE['effects'];
    const solveFn = fake((t) => { const no = t[0]!.ce?.collectionNo; if (no) tried.push(no); return no === 5; }, false);
    const best = { wave: 3, missingDamagePct: 0.2 } as Parameters<typeof findCes>[3];
    const r = findCes([member(altria, 'r1')], new Set(['r1']), { own: [], any: [fill(kaleidoscope, true), fill(up, true)] }, best,
      mcCombat, 10, quest, constants, { maxMs: 10_000, solveFn });
    expect(r.map((h) => h.ceNo)).toEqual([5]);
    expect(tried.indexOf(5)).toBeLessThan(tried.lastIndexOf(kaleidoscope.collectionNo));
  });

  it('NP charge every turn counts (Prisma Cosmos): enough for a wave 3 shooter', () => {
    const cosmos = ce(40, 0);
    cosmos.effects = cosmos.effectsMlb = [{ kind: 'regainNp', target: 'self', lv: [{ value: 5000, turns: -1, count: -1 }] }] as CompactCE['effects'];
    expect(canHelp(cosmos)).toBe(true);
    const r = run([member(altria, 'r1')], { own: [], any: [], rest: [fill(cosmos, true)] }, { solveFn: fake((t) => t[0]!.ce?.collectionNo === 40) });
    expect(r.map((h) => h.ceNo)).toEqual([40]);
  });

  it('a weaker CE is not tried again after a certain failure, a stronger or different one is', () => {
    const tried: number[] = [];
    const solveFn = fake((t) => { const x = t[0]!.ce!; if (x.effects.length === 1) tried.push(x.collectionNo); return x.effects.length > 1; });
    const dmg = ce(4, 0);
    dmg.effects = dmg.effectsMlb = [{ kind: 'npDmgUp', target: 'self', lv: [{ value: 100, turns: 0, count: 0 }] }] as CompactCE['effects'];
    run([member(altria, 'r1')], { own: [fill(ce(1, 5000)), fill(ce(2, 4000)), fill(ce(3, 3000)), fill(dmg)], any: [fill(ce(6, 6000), true)] }, { solveFn });
    expect(tried).toEqual([1, 4, 6]);
  });

  it('a CE reserved to other servants, or already worn, is not proposed', () => {
    const bond = ce(1, 5000), worn = ce(2, 5000);
    bond.effects = bond.effectsMlb = bond.effects.map((e) => ({ ...e, holderTraits: [987654] }));
    const a = { ...member(altria, 'r1'), ce: worn };
    expect(run([a], { own: [], any: [fill({ ...worn, effectsMlb: ce(2, 9000).effects }, true)], rest: [fill(bond, true)] }, { solveFn: fake(() => true) })).toEqual([]);
  });

  it('one certain failure with every effect at once ends the search of that member', () => {
    let n = 0;
    run([member(altria, 'r1')], { own: [], any: [fill(ce(1, 1000)), fill(ce(2, 2000))] }, { solveFn: fake(() => { n++; return false; }) });
    expect(n).toBe(1);
  });
});

describe('CE pairs', () => {
  const two = [member(bare, 'r1'), member(altria, 'r2')];
  const nos = (t: readonly TeamMember[]) => t.map((m) => (m.ce && m.ce.effects.length === 1 ? m.ce.collectionNo : 0));
  const pairs = (team: TeamMember[], own: string[], pool: CePool, solveFn: typeof Solve, extra: object = {}) =>
    findCePairs(team, new Set(own), pool, mcCombat, 10, quest, constants, { maxMs: 10_000, solveFn, ...extra });

  it('two CEs on two servants, each with its own source', () => {
    const pool = { own: [fill(ce(1, 5000))], any: [fill(ce(2, 6000), true)] };
    const solveFn = fake((t) => { const [a, b] = nos(t); return t.some((m) => m.ce && m.ce.effects.length > 1) || (a === 2 && b === 1); });
    const r = pairs(two, ['r1', 'r2'], pool, solveFn);
    expect(r).toHaveLength(1);
    expect([r[0]!, r[0]!.and!].map((h) => [h.key, h.ceNo, h.from]).sort()).toEqual([['r1', 2, 'any'], ['r2', 1, 'own']]);
  });
  it('one copy cannot be worn twice, two copies can', () => {
    const only = fake(() => true), x = ce(1, 5000);
    expect(pairs(two, ['r1', 'r2'], { own: [fill(x)], any: [] }, only)).toEqual([]);
    expect(pairs(two, ['r1', 'r2'], { own: [fill(x), fill(x)], any: [] }, only)).toHaveLength(1);
  });
  it('nothing when every effect together is certainly not enough, and at most three pairs', () => {
    let n = 0;
    const no = ((t: readonly TeamMember[]) => { n++; return fake(() => false)(t, mcCombat, 10, quest, constants, { maxMs: 1 }); }) as typeof Solve;
    const many = { own: [], any: Array.from({ length: 10 }, (_, i) => fill(ce(i + 1, 1000 * (i + 1)), true)) };
    expect(pairs(two, [], many, no)).toEqual([]);
    expect(n).toBe(1);
    expect(pairs(two, [], many, fake(() => true)).length).toBe(3);
  });
  it('a cancelled search stops', () => {
    expect(pairs(two, [], { own: [], any: [fill(ce(1, 5000), true), fill(ce(2, 6000), true)] }, fake(() => true), { cancel: { cancelled: true } })).toEqual([]);
  });
});

describe('the setups everybody farms with', () => {
  const np = (o: object) => ({ ...altria, np: { ...altria.np!, aoe: true, extra: [], ...o } }) as typeof altria;
  const death = { extra: [{ kind: 'selfDeath', target: 'self', lv: [{ value: 1, turns: -1, count: -1 }] }] };
  const team = [member(castoria, 's0'), member(np(death), 'r2'), member(np({}), 'r1'), member(np({}), 'r3')];
  const grail = ce(48, 0), scope = ce(34, 8000);
  const wears = (t: readonly TeamMember[]) => t.map((m) => (m.ce ? `${m.key}:${m.ce.collectionNo}${m.ceMlb ? 'm' : ''}` : '')).filter(Boolean).join(' ');
  const go = (own: CePool['own'], ok: (w: string) => boolean, exhausted = true) => {
    const tried: string[] = [];
    const r = findUsual(team, new Set(['r1', 'r2', 'r3']), { own, any: [fill(scope, true), fill(grail, true)] }, mcCombat, 10, quest, constants,
      { maxMs: 10_000, solveFn: fake((t) => { tried.push(wears(t)); return ok(wears(t)); }, exhausted) });
    return { r, tried };
  };
  it('one CE on the attacker first, then with a Kaleidoscope on the one who leaves the field', () => {
    const { r, tried } = go([], (w) => w.includes('48') && w.includes('r2:34'));
    expect(tried.slice(0, 3)).toEqual(['r1:34m', 'r1:48m', 'r2:34m r1:48m']);
    expect(r[0]).toMatchObject({ key: 'r1', ceNo: 48, from: 'any', and: { key: 'r2', ceNo: 34, mlb: false } });
  });
  it("the user's own copies first, and an MLB one when they are not enough", () => {
    expect(go([fill(scope)], (w) => w === 'r1:34').r).toEqual([{ key: 'r1', ceNo: 34, lv: 20, mlb: false, from: 'own' }]);
    expect(go([fill(scope)], (w) => w === 'r1:34m').r).toEqual([{ key: 'r1', ceNo: 34, lv: 100, mlb: true, from: 'any' }]);
  });
  it('a setup the quick look did not settle gets a deeper one; a failed one does not', () => {
    const slow = go([], () => false, false).tried, sure = go([], () => false).tried;
    expect(slow.length).toBe(sure.length * 2);
    expect(slow[sure.length]).toBe('r2:34m r1:48m');
  });
  it('nothing on an attacker who already has a CE', () => {
    const t = team.map((m) => (m.key === 'r1' ? { ...m, ce: grail } : m.key === 'r3' ? { ...m, svt: castoria } : m));
    expect(findUsual(t, new Set(['r1']), { own: [], any: [fill(scope, true)] }, mcCombat, 10, quest, constants, { maxMs: 1000, solveFn: fake(() => true) })).toEqual([]);
  });
});
