// Golden test against Chaldea's Laplace: NA quest 94136714 phase 1, "[Ghost Room]
// The Dangerous Invention" (war 9175, event 80494, field trait 94000160).
// Ishtar (Archer, NP1, ATK 15252) with Pioneering Oni (MLB), two Koyanskaya of
// Light (ATK 12616), Oberon in the back (ATK 12810), Chaldea Combat Uniform.
// Laplace (default damage roll 0.9 = RANDOM_MIN) shows:
//   T1: Ishtar S1 S2 S3, Koyan(2) S3 -> Ishtar, Koyan(3) S3 -> Ishtar, NP: 332,788 x 2
//   T2: Koyan(2) S1, Ishtar S3, Koyan(3) S1, Ishtar S1, NP: 526,783 x 2 and 579,439
//   T3: Ishtar S2 S3, Koyan(2) S2, Koyan(3) S2, order change Koyan(3) <-> Oberon,
//       Oberon S1 S2 S3 (-> Ishtar), MC S1, NP: 1,010,385 (enemy: 1,005,200 HP)
// It exercises Ishtar's S3 "Mana Burst Set" (a delayFunction: ATK +50% on the
// next turn, Effect.deferred), Koyanskaya's cooldown cuts and Oberon's S3 buff
// effectiveness up (buffRate: NP damage up x2). Turns 1-2 match to the point
// (the 1-point gap on the zombie is Laplace's 32-bit float rounding).
//
// Turn 3: our engine gives 981,523, i.e. exactly 15% of "power" short (1 +
// power + NP damage = 5.10 vs 5.25). The CE derived from the numbers: Laplace's
// Ishtar ATK 15252 = 12252 + Oni at max level (2000) + 1000 fou, and the
// missing 15% is Koyanskaya of Light's bond CE ("Koyanskaya's Ambition -East
// Coast Edition-": party Special Attack +15% vs [Human] and vs [Human
// Attribute] while she is on the field). Only the wave 3 boss has [Human
// Attribute] (202), which is why turns 1-2 match. The aura is a ptFull buff
// with sval OnField (Effect.onField): it counts while the Koyanskaya holding
// the CE (koy2, who stays on the field) is on the front line.
import { describe, it, expect } from 'vitest';
import ishRaw from '../../test/fixtures/ishtar.json';
import obRaw from '../../test/fixtures/oberon.json';
import koyRaw from '../../test/fixtures/koyanskaya-light.json';
import oniRaw from '../../test/fixtures/pioneering-oni.json';
import bondRaw from '../../test/fixtures/koyanskaya-bond.json';
import skill966533 from '../../test/fixtures/skill-966533.json';
import skill960408 from '../../test/fixtures/skill-960408.json';
import skill966456 from '../../test/fixtures/skill-966456.json';
import skill966458 from '../../test/fixtures/skill-966458.json';
import questRaw from '../../test/fixtures/quest-ghost-invention.json';
import { compactServant, compactCE } from '../data/compact';
import type { CompactCE } from '../data/types';
import { questFromAtlas, type RawQuest } from './quest';
import { initBattle, useSkill, useMc, endTurn, nextWave, type BattleState, type Quest } from './state';
import { fireNp } from './np';
import { constants, member, mcCombat } from './test-helpers';
import { RANDOM_MIN } from './damage';
import { solve, replay, findClosest, shortfall } from '../solver/solve';

const triggers = new Map<number, any>([skill966533, skill960408, skill966456, skill966458].map((k: any) => [k.id, k]));
const ishtar = compactServant(ishRaw as any, triggers);
const oberon = compactServant(obRaw as any, triggers);
const koyanskaya = compactServant(koyRaw as any, triggers);
const oni = compactCE(oniRaw as any);
const bond = compactCE(bondRaw as any);
const quest: Quest = questFromAtlas({ ...(questRaw as unknown as RawQuest), eventId: 80494 });

// Lv90 ATK: Ishtar 12252, Koyanskaya 11616, Oberon 11810. withBond: koy2
// holds her bond CE (its +100 ATK does not matter, she never fires her NP).
const team = (withBond = false, ce: CompactCE = oni) => [
  member(ishtar, 'ish', { fou: 15252 - 12252 - ce.atkGrowth[0], ce, ceLv: 1, ceMlb: true }),
  member(koyanskaya, 'koy2', { fou: 1000, ...(withBond && { ce: bond, ceLv: 1 }) }),
  member(koyanskaya, 'koy3', { fou: 1000 }),
  member(oberon, 'ob', { fou: 1000 }),
];

/** Laplace's line; returns the damage of Ishtar's NP on each enemy, per turn. */
function laplaceLine(withBond = false): number[][] {
  let s: BattleState = initBattle(team(withBond), mcCombat, 10, quest, constants);
  expect(s.front[0]!.atk).toBe(15252);
  const out: number[][] = [];
  const np = () => {
    const r = fireNp(s, 'ish');
    out.push(s.enemies.map((e, i) => e.hp - r.state.enemies[i].hp));
    s = r.state;
  };
  s = useSkill(s, 'ish', 1); s = useSkill(s, 'ish', 2); s = useSkill(s, 'ish', 3);
  s = useSkill(s, 'koy2', 3, 'ish'); s = useSkill(s, 'koy3', 3, 'ish');
  np();
  s = nextWave(endTurn(s), quest, constants);
  s = useSkill(s, 'koy2', 1, 'ish'); s = useSkill(s, 'ish', 3); s = useSkill(s, 'koy3', 1, 'ish'); s = useSkill(s, 'ish', 1);
  np();
  s = nextWave(endTurn(s), quest, constants);
  s = useSkill(s, 'ish', 2); s = useSkill(s, 'ish', 3);
  s = useSkill(s, 'koy2', 2, 'ish'); s = useSkill(s, 'koy3', 2, 'ish');
  s = useMc(s, 2, mcCombat, 10, undefined, [2, 0]);
  s = useSkill(s, 'ob', 1); s = useSkill(s, 'ob', 2, 'ish'); s = useSkill(s, 'ob', 3, 'ish');
  s = useMc(s, 0, mcCombat, 10);
  np();
  return out;
}
const near = (got: number, want: number) => expect(Math.abs(got / want - 1)).toBeLessThan(0.02);

describe('Ghost Room "The Dangerous Invention" golden test (Laplace)', () => {
  it('the parts this line needs are usable', () => {
    expect(ishtar.unsupported).toEqual([]);
    expect(oberon.unsupported).toEqual([]);
    // Ishtar S3: the delayed ATK up (30%..50%, next turn).
    expect(ishtar.skills[2].effects).toEqual([expect.objectContaining({ kind: 'atkUp', target: 'self', deferred: { at: 'delay', turns: 1 } })]);
    // Oberon S3: the target sleeps for good at the end of the turn.
    expect(oberon.skills[2].effects).toContainEqual(expect.objectContaining({ kind: 'stun', target: 'ptOne', noSwap: true, deferred: { at: 'turnEnd', turns: 1 } }));
  });
  it("Oberon's NP makes the survivors invincible: a later NP this turn does 0 to them", () => {
    expect(oberon.np!.extra).toContainEqual(expect.objectContaining({ kind: 'enemyInvincible', target: 'enemyAll' }));
    let s: BattleState = initBattle([team()[3], ...team().slice(0, 3)], mcCombat, 10, quest, constants);
    s = { ...s, front: s.front.map((u) => u && { ...u, gauge: 10000 }) };
    s = fireNp(s, 'ob').state;
    const alive = s.enemies.map((e, i) => [e, i] as const).filter(([e]) => e.hp > 0);
    expect(alive.length).toBeGreaterThan(0);
    for (const [e] of alive) expect(e.invincible).toBe(true);
    const r = fireNp(s, 'ish');
    for (const [e, i] of alive) expect(r.state.enemies[i].hp).toBe(e.hp);
  });
  it('turns 1-2 match Laplace (±2%), at the same 0.9 roll', () => {
    expect(RANDOM_MIN).toBe(0.9);
    const [t1, t2] = laplaceLine();
    t1.forEach((d) => near(d, 332788));
    near(t2[0], 526783); near(t2[1], 579439); near(t2[2], 526783);
  });
  it('the bond CE is a party aura tied to the field', () => {
    expect(bond.unsupported).toEqual([]);
    expect(bond.effects).toEqual([
      expect.objectContaining({ kind: 'powerUp', target: 'ptAll', full: true, onField: true, opTraits: [1001] }),
      expect.objectContaining({ kind: 'powerUp', target: 'ptAll', full: true, onField: true, opTraits: [202] }),
    ]);
  });
  it('turn 3 matches Laplace (±2%) with Koyanskaya\'s bond CE; without it, 15% of power short', () => {
    const withBond = laplaceLine(true);
    near(withBond[1][0], 526783); // the zombies have neither trait: turns 1-2 unchanged
    const t3 = withBond[2];
    near(t3[0], 1010385);
    const bare = laplaceLine()[2][0];
    expect(bare / 1010385).toBeCloseTo(5.10 / 5.25, 3);
    expect(bare).toBeLessThan(1005200);
  });
  it('without the Mana Burst Set (delayed ATK up), turn 2 falls 18% short of Laplace', () => {
    const noS3 = { ...ishtar, skills: ishtar.skills.map((k) => (k.num === 3 ? { ...k, effects: [] } : k)) };
    let s = initBattle([member(noS3, 'ish', { fou: 15252 - 12252 - 500, ce: oni, ceLv: 1, ceMlb: true }), ...team().slice(1)], mcCombat, 10, quest, constants);
    s = useSkill(s, 'ish', 1); s = useSkill(s, 'ish', 2); s = useSkill(s, 'ish', 3);
    s = useSkill(s, 'koy2', 3, 'ish'); s = useSkill(s, 'koy3', 3, 'ish');
    s = nextWave(endTurn(fireNp(s, 'ish').state), quest, constants);
    s = useSkill(s, 'koy2', 1, 'ish'); s = useSkill(s, 'koy3', 1, 'ish'); s = useSkill(s, 'ish', 1);
    const r = fireNp(s, 'ish');
    expect((s.enemies[0].hp - r.state.enemies[0].hp) / 526783).toBeLessThan(0.85);
  });
  it('the aura sleeps while its holder is in the back, and wakes up on the order change', () => {
    const t = team();
    t[2] = member(koyanskaya, 'koy3', { fou: 1000, ce: bond, ceLv: 1 });
    let s = initBattle(t, mcCombat, 10, quest, constants);
    const unit = (k: string) => [...s.front, ...s.back].find((u) => u?.key === k)!;
    expect(unit('ish').buffs.filter((b) => b.src === 'koy3')).toHaveLength(2);
    expect(unit('ob').buffs.filter((b) => b.src === 'koy3')).toHaveLength(2); // ptFull: back line too
    s = useMc(s, 2, mcCombat, 10, undefined, [2, 0]); // koy3 <-> Oberon
    const koy3 = (k: string) => unit(k).buffs.some((b) => b.src === 'koy3');
    expect(koy3('ish')).toBe(false);
    expect(unit('ish').dormant).toHaveLength(2);
    expect(koy3('ob')).toBe(false);
  });
  it('buffs of one group do not stack (Atlas buffGroup): S3 twice in a turn, two Oberon S3 on one ally', () => {
    let s = initBattle(team(), mcCombat, 10, quest, constants);
    for (const x of [['ish', 3], ['koy2', 1], ['koy3', 1], ['ish', 3]] as const) s = useSkill(s, x[0], x[1], 'ish');
    expect(s.front[0]!.pending).toHaveLength(1);
    // On the next turn it has run its course: it can be given again.
    const next = endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) });
    expect(next.front[0]!.pending).toHaveLength(0);
    expect(useSkill({ ...next, front: next.front.map((u) => u && { ...u, cd: [0, 0, 0] as const }) }, 'ish', 3).front[0]!.pending).toHaveLength(1);
    let o = initBattle([team()[0], member(oberon, 'o1'), member(oberon, 'o2')], mcCombat, 10, quest, constants);
    o = useSkill(useSkill(o, 'o1', 3, 'ish'), 'o2', 3, 'ish');
    expect(o.front[0]!.buffs.filter((b) => b.kind === 'buffRate')).toHaveLength(1);
  });
  it('solver: without the bond CE no 3T, but the closest line is reported (a few % short on the boss)', () => {
    const r = solve(team(), mcCombat, 10, quest, constants, { maxMs: 30_000 });
    expect(r.solutions).toHaveLength(0);
    const c = findClosest(team(), mcCombat, 10, quest, constants, { maxMs: 120_000, maxLines: 5 });
    expect(c).not.toBeNull();
    expect(c!.turns).toHaveLength(3);
    // Real shortfall of that line on the real quest: the boss keeps a few % of its HP.
    expect(shortfall(team(), mcCombat, 10, quest, constants, c!.turns)).toBe(c!.missingPct);
    expect(c!.missingPct).toBeGreaterThan(0);
    // 981,523 of 1,005,200: the same 15% of power the bond CE adds (see the header).
    expect(c!.missingPct).toBeCloseTo(0.0236, 3);
  }, 200_000);
  it('solver: finds a 3T with the bond CE (Oberon from the back, S3 on the last turn)', () => {
    const r = solve(team(true), mcCombat, 10, quest, constants, { maxMs: 240_000, maxSolutions: 1 });
    expect(r.solutions.length).toBe(1);
    const sol = r.solutions[0];
    expect(replay(team(true), mcCombat, 10, quest, constants, sol)).toHaveLength(3);
    expect(sol.usesSwap).toBe(true);
    // Oberon's S2 / S3 (end-of-turn drain and sleep) only on the last turn.
    for (const t of sol.turns.slice(0, 2)) expect(t.some((x) => x.unit === 'ob')).toBe(false);
  }, 300_000);
});
