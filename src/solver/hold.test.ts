import { describe, expect, it } from 'vitest';
import type { WaveHold } from '../engine/enemy-turn';
import type { Enemy, Quest } from '../engine/state';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { toFgaCommand } from '../fga/command';
import { simulateHold, solveHold } from './hold';
import { simulate, solve } from './solve';

const foe = (hp: number, over: Partial<Enemy> = {}): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000, ...over });
const calm = (q: Quest, over: Partial<WaveHold['after'][number]> = {}): WaveHold[] =>
  q.waves.map((w) => ({ after: w.map(() => ({ defUp: 0, dmgCut: 0, heal: 0, healPer: 0, ...over })), risks: [] }));
const ks = { ce: kaleidoscope, ceLv: 100, ceMlb: true };
const team = [member(altria, 'A', { npLv: 5, ...ks }), member(castoria, 'B'), member(castoria, 'C')];
const opts = { maxMs: 8000 };

/** What one NP leaves of a big enemy: the base of the cases below. */
const oneNp = () => {
  const hp = 10_000_000, q: Quest = { waves: [[foe(hp)]] };
  const r = simulateHold(team, mcCombat, 10, q, constants, [[{ kind: 'np', unit: 'A' }], []], 0, calm(q));
  expect(r.ok).toBe(false);
  let lo = 0, hi = hp; // the most HP a plain NP kills
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (simulate(team, mcCombat, 10, { waves: [[foe(m)]] }, constants, [[{ kind: 'np', unit: 'A' }]]).ok) lo = m; else hi = m; }
  return lo;
};

describe('simulateHold', () => {
  const np = oneNp(), q: Quest = { waves: [[foe(np + 5000)]] }, line = [[{ kind: 'np' as const, unit: 'A' }], []];
  it('carries the HP left to the second turn, where the cards finish it', () => {
    const r = simulateHold(team, mcCombat, 10, q, constants, line, 0, calm(q));
    expect(r).toMatchObject({ ok: true, hold: { wave: 0, left: [5000] } });
    if (r.ok) { expect(r.hold.odds).toBeGreaterThan(0.5); expect(r.hold.share).toBeCloseTo(5000 / (np + 5000)); }
  });
  it('assumes the enemies heal, up to their maximum', () => {
    const r = simulateHold(team, mcCombat, 10, q, constants, line, 0, calm(q, { heal: 1000 }));
    expect(r).toMatchObject({ ok: true, hold: { left: [6000] } });
    expect(simulateHold(team, mcCombat, 10, q, constants, line, 0, calm(q, { healPer: 1000 })).ok).toBe(false);
  });
  it('refuses a wave that cannot be held, one already cleared and a wrong number of turns', () => {
    expect(simulateHold(team, mcCombat, 10, q, constants, line, 0, calm(q).map((h) => ({ ...h, why: { name: 'x', what: 'evade' } })))).toEqual({ ok: false, reason: 'x: evade' });
    const small: Quest = { waves: [[foe(1000)]] };
    expect(simulateHold(team, mcCombat, 10, small, constants, line, 0, calm(small))).toMatchObject({ ok: false, reason: 'wave 1 already cleared' });
    expect(simulateHold(team, mcCombat, 10, q, constants, [line[0]!], 0, calm(q)).ok).toBe(false);
  });
});

describe('solveHold', () => {
  it('finds a line when no 3T exists, and every line replays', () => {
    const best = solve(team, mcCombat, 10, { waves: [[foe(1)]] }, constants, opts);
    expect(best.solutions.length).toBeGreaterThan(0);
    // more than the NP with every buff does, by what cards can do
    let lo = 1, hi = 5_000_000;
    while (hi - lo > 500) { const m = (lo + hi) >> 1; if (solve(team, mcCombat, 10, { waves: [[foe(m)]] }, constants, { ...opts, maxSolutions: 1 }).solutions.length) lo = m; else hi = m; }
    const q: Quest = { waves: [[foe(hi + 8000)]] }, holds = calm(q);
    expect(solve(team, mcCombat, 10, q, constants, opts).solutions).toEqual([]);
    const r = solveHold(team, mcCombat, 10, q, constants, holds, opts);
    expect(r.solutions.length).toBeGreaterThan(0);
    for (const s of r.solutions) {
      expect(s.turns).toHaveLength(2);
      expect(s.hold.odds).toBeGreaterThanOrEqual(0.5);
      expect(simulateHold(team, mcCombat, 10, q, constants, s.turns, s.hold.wave, holds)).toMatchObject({ ok: true, hold: s.hold });
    }
    expect(r.solutions.map((s) => Math.round(s.hold.odds * 20))).toEqual(r.solutions.map((s) => Math.round(s.hold.odds * 20)).sort((a, b) => b - a));
  }, 30_000);
  it('counts a debuff that almost always lands when nothing is certain, and says how often it does', () => {
    const lv = Array.from({ length: 10 }, () => ({ value: 500, turns: 3, count: -1 }));
    const breaker = { ...altria, skills: [{ num: 1, cooldown: Array(10).fill(7), effects: [{ kind: 'defDown', target: 'enemyAll', lv }] }] } as unknown as typeof altria;
    const t2 = [member(breaker, 'A', { npLv: 5, ...ks }), member(castoria, 'B'), member(castoria, 'C')];
    let lo = 1, hi = 5_000_000;
    while (hi - lo > 500) { const m = (lo + hi) >> 1; if (solve(t2, mcCombat, 10, { waves: [[foe(m)]] }, constants, { ...opts, maxSolutions: 1 }).solutions.length) lo = m; else hi = m; }
    const q: Quest = { waves: [[foe(hi + 8000, { noDebuff: true, resist: 150 })]] }, never: Quest = { waves: [[foe(hi + 8000, { noDebuff: true })]] };
    expect(solveHold(t2, mcCombat, 10, never, constants, calm(never), opts).solutions).toEqual([]);
    const r = solveHold(t2, mcCombat, 10, q, constants, calm(q), opts);
    expect(r.solutions.length).toBeGreaterThan(0);
    for (const s of r.solutions) expect([s.chance, s.luck]).toEqual([0.85, 'debuff']);
  }, 40_000);
  it('says which waves cannot be left alive and tries nothing there', () => {
    const q: Quest = { waves: [[foe(1000)]] }, why = { name: 'Boss', what: 'revive' as const };
    expect(solveHold(team, mcCombat, 10, q, constants, calm(q).map((h) => ({ ...h, why })), opts)).toMatchObject({ solutions: [], exhausted: true, blocked: [{ wave: 0, why }] });
  });
  it('the rest of a wave in the middle leaves the later waves as they are', () => {
    // wave 1 is held, wave 2 still falls to an NP
    const np = oneNp(), q: Quest = { waves: [[foe(np + 3000)], [foe(100)]] };
    const r = solveHold(team, mcCombat, 10, q, constants, calm(q), opts);
    for (const s of r.solutions) expect(s.turns).toHaveLength(3);
    expect(r.solutions.length).toBeGreaterThan(0);
  }, 30_000);
});

it('FGA: the two turns of a held wave are split by a comma, waves by ,#,', () => {
  const np = { kind: 'np' as const, unit: 'A' }, s = { turns: [[np], [], [np], [np]], margins: [], actions: 0, usesSwap: false };
  expect(toFgaCommand({ ...s, hold: { wave: 0 } }, team)).toBe('4,0,#,4,#,4');
  expect(toFgaCommand({ ...s, turns: [[np], [np], [np]] }, team)).toBe('4,#,4,#,4');
});
