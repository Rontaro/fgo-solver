import { describe, it, expect } from 'vitest';
import type { Enemy, Quest, TeamMember } from '../engine/state';
import { altria, constants, mcCombat, member } from '../engine/test-helpers';
import { initBattle } from '../engine/state';
import { fireNp } from '../engine/np';
import { findUpgrades, upgraded } from './upgrades';
import type { solve as Solve, SolveResult } from './solve';

const foe = (hp: number): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 } as Enemy);
const q1: Quest = { waves: [[foe(1)]] };

/** A fake solve: a 3T when ok(team). */
const fake = (ok: (t: readonly TeamMember[]) => boolean, exhausted = true): typeof Solve =>
  ((t: readonly TeamMember[]) => ({ exhausted, solutions: ok(t) ? [{ turns: [], margins: [], actions: 0, usesSwap: false }] : [] }) as unknown as SolveResult) as typeof Solve;

describe('upgrade hints', () => {
  const a = { ...member(altria, 'r1'), npLv: 1, skillLv: [6, 6, 6] as [number, number, number], fou: 1000 };
  const b = { ...member(altria, 's0'), npLv: 1 };

  it('upgraded: no-op upgrades return null', () => {
    expect(upgraded({ ...a, skillLv: [10, 10, 10] }, { kind: 'skills' }, true)).toBeNull();
    expect(upgraded(a, { kind: 'skills' }, false)).toBeNull(); // a support's stats are not ours
    expect(upgraded(a, { kind: 'np', npLv: 3 }, true)!.npLv).toBe(3);
    expect(upgraded({ ...a, ce: null }, { kind: 'ce' }, true)).toBeNull();
  });

  it('reports the lowest NP level and the single upgrades that work', () => {
    const r = findUpgrades([a, b], new Set(['r1']), mcCombat, 10, q1, constants,
      { maxMs: 10_000, solveFn: fake((t) => t[0].npLv >= 3 || t[0].skillLv[0] === 10) });
    // One skill is enough: said, instead of all three.
    expect(r.hints).toEqual([{ key: 'r1', kind: 'skills', skill: expect.any(Number) }, { key: 'r1', kind: 'np', npLv: 3 }]);
    expect(r).toMatchObject({ member: null, several: false, hopeless: false });
  });

  it('a support only gets CE hints', () => {
    const ce = { id: 1, collectionNo: 1, name: 'x', face: '', atkGrowth: [0, 0], effects: [], effectsMlb: [], unsupported: [] };
    const sup = { ...b, ce, ceLv: 1, ceMlb: false };
    const r = findUpgrades([a, sup], new Set(['r1']), mcCombat, 10, q1, constants,
      { maxMs: 10_000, solveFn: fake((t) => t[1].ceMlb || t[1].npLv > 1) });
    expect(r.hints).toEqual([{ key: 's0', kind: 'ce' }]);
  });

  it('member, several and hopeless', () => {
    const both = (t: readonly TeamMember[]) => t[0].npLv === 5 && t[0].skillLv[0] === 10;
    expect(findUpgrades([a], new Set(['r1']), mcCombat, 10, q1, constants, { maxMs: 10_000, solveFn: fake(both) }))
      .toMatchObject({ hints: [], member: 'r1' });
    const two = { ...a, key: 'r2' };
    const r = findUpgrades([a, two], new Set(['r1', 'r2']), mcCombat, 10, q1, constants,
      { maxMs: 10_000, solveFn: fake((t) => t[0].npLv === 5 && t[1].npLv === 5) });
    expect(r).toMatchObject({ hints: [], member: null, several: true });
    expect(findUpgrades([a], new Set(['r1']), mcCombat, 10, q1, constants, { maxMs: 10_000, solveFn: fake(() => false) }))
      .toMatchObject({ hints: [], hopeless: true });
    // A search cut by the time limit proves nothing.
    expect(findUpgrades([a], new Set(['r1']), mcCombat, 10, q1, constants, { maxMs: 10_000, solveFn: fake(() => false, false) }))
      .toMatchObject({ hints: [], member: null, hopeless: false, several: false });
  });

  it('real solve: finds the NP level that clears', () => {
    // No skill effects: only the NP level changes the damage.
    const charged = { ...altria, append2: [10000], skills: altria.skills.map((k) => ({ ...k, effects: [] })) };
    const base: TeamMember = { ...member(charged, 'r1'), npLv: 1, append2Lv: 1, skillLv: [10, 10, 10], lv: altria.atkGrowth.length, fou: 2000 };
    const dmg = (np: number) => {
      let s = initBattle([{ ...base, npLv: np }], mcCombat, 10, { waves: [[foe(1e8)]] }, constants);
      s = { ...s, front: [{ ...s.front[0]!, gauge: 10000 }] };
      return 1e8 - fireNp(s, 'r1').state.enemies[0].hp;
    };
    const hp = Math.floor((dmg(1) + dmg(2)) / 2);
    const r = findUpgrades([base], new Set(['r1']), mcCombat, 10, { waves: [[foe(hp)]] }, constants, { maxMs: 20_000 });
    expect(r.hints).toEqual([{ key: 'r1', kind: 'np', npLv: 2 }]);
  });
});
