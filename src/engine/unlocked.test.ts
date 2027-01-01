import { describe, expect, it } from 'vitest';
import type { CompactMC, CompactServant, Effect, Skill } from '../data/types';
import { toFgaCommand } from '../fga/command';
import { solve } from '../solver/solve';
import { describeTurns } from '../solverui/members';
import { deathChances, fireNp } from './np';
import { lookFor } from './looks';
import { endTurn, initBattle, nextWave, useSkill, type Enemy, type Quest, type TeamMember } from './state';
import { altria, constants, kaleidoscope, mcCombat, member } from './test-helpers';

/* Rules of single servants' kits, each on a servant that has only that. */

const lv = (value: number, turns = 3, count = -1) => Array(10).fill({ value, turns, count });
const fx = (kind: Effect['kind'], target: Effect['target'], value: number, over: Partial<Effect> = {}): Effect => ({ kind, target, lv: lv(value), ...over });
const skill = (num: 1 | 2 | 3, effects: Effect[], over: Partial<Skill> = {}): Skill => ({ num, cooldown: Array(10).fill(5), effects, ...over });
const kit = (over: Partial<CompactServant>): CompactServant => ({ ...altria, passives: [], skills: [], ...over });
const np = (extra: Effect[], over: object = {}) => ({ ...altria.np!, extra, ...over });
const foe = (hp = 1e9, over: Partial<Enemy> = {}): Enemy => ({ hp, className: 'lancer', attribute: 'earth', traits: [], tdRate: 1000, ...over });
const q = (...waves: Enemy[][]): Quest => ({ waves });
const full = { ce: kaleidoscope, ceLv: 100, ceMlb: true };
const at = (team: TeamMember[], quest = q([foe()]), mc: CompactMC = mcCombat) => initBattle(team, mc, 10, quest, constants);
const dealt = (s: ReturnType<typeof at>, key = 'u') => { const r = fireNp(s, key).state; return s.enemies.reduce((a, e, i) => a + e.hp - r.enemies[i]!.hp, 0); };
const mate = kit({});

describe('rules of single kits', () => {
  it('NP damage resistance down adds to NP strength', () => {
    const a = kit({ skills: [skill(1, [fx('npResDown', 'enemyAll', 300)])] }), b = kit({ skills: [skill(1, [fx('npDmgUp', 'self', 300)])] });
    const plain = dealt(at([member(a, 'u', full)]));
    const [x, y] = [a, b].map((svt) => dealt(useSkill(at([member(svt, 'u', full)]), 'u', 1)));
    expect(x).toBeGreaterThan(plain);
    expect(x).toBe(y);
  });

  it('only the first other ally', () => {
    const s = useSkill(at([member(kit({ skills: [skill(1, [fx('gainNp', 'ptOther', 3000, { first: true })])] }), 'u'), member(mate, 'a'), member(mate, 'b')]), 'u', 1);
    expect(s.front.map((u) => u!.gauge)).toEqual([0, 3000, 0]);
  });

  it('an NP that sends its caster to the back line', () => {
    const gone = kit({ np: np([fx('retreat', 'self', 1)]) });
    const s = fireNp(at([member(gone, 'u', full), member(mate, 'a'), member(mate, 'b'), member(mate, 'c')], q([foe()], [foe()])), 'u').state;
    expect(s.front.some((u) => u?.key === 'u')).toBe(false);
    expect(s.back.map((u) => u.key)).toEqual(['c', 'u']);
    // Alone, there is nobody to leave it to.
    expect(fireNp(at([member(gone, 'u', full)]), 'u').state.front[0]?.key).toBe('u');
  });

  it('an NP that takes another ally to fire (Chen Gong)', () => {
    const svt = kit({ npNeedsAlly: [9999] }), no = kit({ traits: [...altria.traits, 9999] });
    expect(() => fireNp(at([member(svt, 'u', full)]), 'u')).toThrow('needs another ally');
    expect(() => fireNp(at([member(svt, 'u', full), member(no, 'a')]), 'u')).toThrow('needs another ally');
    expect(dealt(at([member(svt, 'u', full), member(mate, 'a')]))).toBeGreaterThan(0);
    expect(solve([member(svt, 'u', full)], mcCombat, 10, q([foe(1000)]), constants, { maxMs: 5000 }).solutions).toEqual([]);
    expect(solve([member(svt, 'u', full), member(mate, 'a')], mcCombat, 10, q([foe(1000)]), constants, { maxMs: 5000 }).solutions.length).toBeGreaterThan(0);
  });

  it('supereffective only against enemies with every trait (XX Alter)', () => {
    const svt = kit({ np: np([], { seTraits: [1, 2], seMult: altria.np!.mult.map((r) => r.map(() => 1500)), seAll: true }) });
    const hit = (traits: number[]) => dealt(at([member(svt, 'u', full)], q([foe(1e9, { traits })])));
    expect(hit([1])).toBe(hit([]));
    expect(hit([1, 2])).toBeGreaterThan(hit([1]));
  });

  it('takes the class of its target (Kazuradrop)', () => {
    const svt = kit({ className: 'moonCancer', skills: [skill(1, [fx('ownClass', 'self', 1)])] });
    const s = at([member(svt, 'u', full)], q([foe(1e9, { className: 'archer' })], [foe(1e9, { className: 'saber' })]));
    const t = useSkill(s, 'u', 1);
    expect(t.front[0]!.buffs.find((b) => b.kind === 'ownClass')?.className).toBe('archer');
    // An archer's damage: what an archer with the same kit does.
    expect(dealt(t)).toBe(dealt(at([member({ ...svt, className: 'archer' }, 'u', full)], q([foe(1e9, { className: 'archer' })]))));
    // Kept on the next wave, three turns in all.
    const n = nextWave(endTurn(fireNp({ ...s, ...t, enemies: t.enemies.map((e) => ({ ...e, hp: 1 })) }, 'u').state), q([foe(1e9, { className: 'archer' })], [foe(1e9, { className: 'saber' })]), constants);
    expect(n.front[0]!.buffs.some((b) => b.className === 'archer')).toBe(true);
    // Enemies of two classes and none chosen: it is not known.
    expect(() => useSkill(at([member(svt, 'u', full)], q([foe(1e9), foe(1e9, { className: 'saber' })])), 'u', 1)).toThrow('class depends');
  });

  it('NP strength per Mystic Code skill ready, which then wait (Kingprotea Alter)', () => {
    const svt = kit({ np: np([fx('npDmgUp', 'self', 200, { perMc: 3, pre: true }), fx('mcDelay', 'self', 2, { pre: true })]) });
    const s = at([member(svt, 'u', full)]), one = { ...s, mcCd: [0, 3, 3] };
    expect(dealt(s)).toBeGreaterThan(dealt(one));
    expect(dealt(one)).toBeGreaterThan(dealt({ ...s, mcCd: [3, 3, 3] }));
    expect(fireNp(one, 'u').state.mcCd).toEqual([2, 3, 3]);
  });

  it('a turn-end loss of NP charge never goes below zero (Touko)', () => {
    const svt = kit({ passives: [fx('regainNp', 'self', -2000, { lv: lv(-2000, -1) })] });
    const quest = q([foe()], [foe()]);
    const over = (s: ReturnType<typeof at>) => endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) });
    expect(over(at([member(svt, 'u')], quest)).front[0]!.gauge).toBe(0);
    expect(over(at([member(svt, 'u', full)], quest)).front[0]!.gauge).toBe(8000);
  });

  it('a skill that asks for NP charge (Parvati, Brave)', () => {
    const svt = kit({ skills: [skill(1, [fx('gainNp', 'self', 3000)]), skill(2, [fx('lossNp', 'self', 3000), fx('atkUp', 'ptAll', 500)], { needs: { gauge: 3000 } })] });
    const s = at([member(svt, 'u')]);
    expect(() => useSkill(s, 'u', 2)).toThrow('gauge too low');
    expect(useSkill(useSkill(s, 'u', 1), 'u', 2).front[0]!.gauge).toBe(0);
    // The solver finds the order: her charge, the skill, then another fires.
    const top = dealt(useSkill(useSkill(at([member(svt, 'u'), member({ ...altria, skills: [] }, 'a', full)]), 'u', 1), 'u', 2), 'a');
    const r = solve([member(svt, 'u'), member({ ...altria, skills: [] }, 'a', full)], { ...mcCombat, skills: [] }, 10, q([foe(top)]), constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns[0]!.map((x) => `${x.unit}${x.num ?? 'NP'}`)).toEqual(['u1', 'u2', 'aNP']);
  });

  it('a skill that asks for stars and spends them (Semiramis)', () => {
    const svt = kit({ skills: [skill(1, [fx('atkUp', 'self', 500)], { needs: { stars: 10, spend: 10 } })] }), giver = kit({ skills: [skill(1, [fx('gainStar', 'self', 15)])] });
    const s = at([member(svt, 'u', full), member(giver, 'g')]);
    expect(() => useSkill(s, 'u', 1)).toThrow('not enough stars');
    const t = useSkill(useSkill(s, 'g', 1), 'u', 1);
    expect(t.stars).toBe(5);
    const r = solve([member(svt, 'u', full), member(giver, 'g')], { ...mcCombat, skills: [] }, 10, q([foe(dealt(t))]), constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns[0]!.map((x) => `${x.unit}${x.num ?? 'NP'}`)).toEqual(['g1', 'u1', 'uNP']);
  });

  it('a skill on cooldown from the start (Aesc)', () => {
    const s = at([member(kit({ skills: [skill(3, [fx('gainNp', 'ptAll', 5000)], { firstCd: Array(10).fill(5) })] }), 'u')]);
    expect(s.front[0]!.cd).toEqual([0, 0, 5]);
    expect(() => useSkill(s, 'u', 3)).toThrow('cooldown');
  });

  it('a skill with two outcomes, by who it is used on (Hassan-i Sabbah)', () => {
    const svt = kit({ skills: [skill(2, [fx('gainNp', 'ptOne', 3000, { branch: 'other' }), fx('atkUp', 'self', 300, { branch: 'self' })])] });
    const s = at([member(svt, 'u'), member(mate, 'a')]);
    const on = useSkill(s, 'u', 2, 'a'), own = useSkill(s, 'u', 2, 'u');
    expect([on.front[1]!.gauge, on.front[0]!.buffs.length]).toEqual([3000, 0]);
    expect([own.front[0]!.gauge, own.front[0]!.buffs.map((b) => b.kind)]).toEqual([0, ['atkUp']]);
  });

  it('an effect after an NP counts in the damage bound of the next waves', () => {
    const svt = kit({ skills: [skill(1, [fx('afterNp', 'self', 1, { then: [fx('atkUp', 'self', 1000)] })]), skill(2, [fx('gainNp', 'self', 10000)], { cooldown: Array(10).fill(1) })] });
    const quest = (a: number, b: number) => q([foe(a)], [foe(b)]);
    let s = useSkill(at([member(svt, 'u', full)], quest(1, 1e9)), 'u', 1);
    s = nextWave(endTurn(fireNp(s, 'u').state), quest(1, 1e9), constants);
    const most = dealt(useSkill(s, 'u', 2));
    const mc = { ...mcCombat, skills: [] }, run = (hp: number) => solve([member(svt, 'u', full)], mc, 10, quest(1, hp), constants, { maxMs: 5000 }).solutions.length;
    expect([run(most) > 0, run(most + 1)]).toEqual([true, 0]);
  });

  it('a debuff on one enemy among several is aimed, by the engine and by the solver (Carmilla S2)', () => {
    const svt = kit({ skills: [skill(1, [fx('defDown', 'enemy', 500)])] }), quest = q([foe(1e9), foe(2e9), foe(1e9)]);
    const s = at([member(svt, 'u', full)], quest), hit = (x: typeof s) => { const r = fireNp(x, 'u').state; return x.enemies.map((e, i) => e.hp - r.enemies[i]!.hp); };
    const base = hit(s), aimed = hit(useSkill(s, 'u', 1, undefined, undefined, undefined, 1));
    expect(hit(useSkill(s, 'u', 1))).toEqual(base); // not aimed: not guessed
    expect([aimed[0], aimed[2]]).toEqual([base[0], base[2]]);
    expect(aimed[1]).toBeGreaterThan(base[1]!);
    expect(() => useSkill(s, 'u', 1, undefined, undefined, undefined, 5)).toThrow('not alive');
    const r = solve([member(svt, 'u', full)], { ...mcCombat, skills: [] }, 10, q([foe(base[0]), foe(aimed[1]), foe(base[2])]), constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns).toEqual([[{ kind: 'skill', unit: 'u', num: 1, aim: 1 }, { kind: 'np', unit: 'u' }]]);
    // What the player follows, and the FGA command, tap the enemy first.
    expect(describeTurns(r.solutions[0]!.turns, ['u'], [], mcCombat)[0]!.map((x) => x.kind)).toEqual(['target', 'skill', 'np']);
    expect(toFgaCommand(r.solutions[0]!, [member(svt, 'u', full)])).toBe('t2a4');
  });

  it('a passive for a field counts there only (Phantasmoon), and wakes when somebody brings it', () => {
    const svt = kit({ passives: [fx('atkUp', 'self', 200, { lv: lv(200, -1), whenField: [2884] })] }), on = (fieldTraits: number[]) => ({ ...q([foe()]), fieldTraits });
    const bare = dealt(at([member(svt, 'u', full)], on([]))), dark = dealt(at([member(svt, 'u', full)], on([2884])));
    expect(dark).toBeGreaterThan(bare);
    const louhi = kit({ skills: [skill(1, [fx('addField', 'self', 1, { addTraits: [2884] })])] });
    expect(dealt(useSkill(at([member(svt, 'u', full), member(louhi, 'l')], on([])), 'l', 1))).toBe(dark);
  });

  it('a passive for a class counts once she has it (Kazuradrop)', () => {
    const own = [skill(1, [fx('ownClass', 'self', 1)])], up = fx('powerUp', 'self', 750, { lv: lv(750, -1), asClass: 'lancer', opTraits: [7] });
    const on = (passives: Effect[], change: boolean) => { const s = at([member(kit({ skills: own, passives }), 'u', full)], q([foe(1e9, { traits: [7] })])); return dealt(change ? useSkill(s, 'u', 1) : s); };
    expect(on([up], false)).toBe(on([], false));
    expect(on([up], true)).toBeGreaterThan(on([], true));
  });

  it('a DEF down beside a sleep does not land on who cannot be put to sleep (Abigail (Summer) S1)', () => {
    const svt = kit({ skills: [skill(1, [fx('defDown', 'enemy', 500, { beside: [3010, 3066] })])] }), on = (over: Partial<Enemy>) => dealt(useSkill(at([member(svt, 'u', full)], q([foe(1e9, over)])), 'u', 1));
    expect(on({})).toBeGreaterThan(on({ immune: [3010] }));
  });

  it('a skill that needs stars, then one that needs the trait it gives (Moriarty)', () => {
    const svt = kit({ skills: [skill(1, [fx('gainStar', 'self', 20)]), skill(2, [fx('mark', 'ptOther', 1, { buffTraits: [304] })], { needs: { stars: 10 } }), skill(3, [fx('atkUp', 'ptOther', 500, { holderTraits: [304] })])] });
    const team = [member(svt, 'm'), member(mate, 'u', full)], mc = { ...mcCombat, skills: [] };
    const most = dealt([1, 2, 3].reduce((s, n) => useSkill(s, 'm', n as 1 | 2 | 3), at(team)));
    expect(solve(team, mc, 10, q([foe(most)]), constants, { maxMs: 5000 }).solutions[0]?.actions).toBe(3);
  });

  it('instant death: the chance, the enemy it asks for, and who is a boss', () => {
    const deaths = (d: object) => ({ ...altria.np!, deaths: [d] }) as never, rate = (n: number) => ({ rate: Array(5).fill(n) });
    expect(deathChances(deaths(rate(1000)), 0, 1, { death: 500, traits: [] }, 0)).toEqual([500]);
    expect(deathChances(deaths(rate(1000)), 0, 1, { death: 500, traits: [] }, 400)).toEqual([700]);
    expect(deathChances(deaths({ ...rate(1000), traits: [9] }), 0, 1, { death: 500, traits: [] }, 0)).toEqual([]);
    expect(deathChances(deaths(rate(1000)), 0, 1, { traits: [] }, 0)).toEqual([]);
    const svt = kit({ np: np([], { deaths: [rate(1000)] }) });
    expect(fireNp(at([member(svt, 'u', full)], q([foe(1e9, { death: 1000 })])), 'u').killedAll).toBe(true);
    expect(fireNp(at([member(svt, 'u', full)], q([foe(1e9, { death: 900 })])), 'u').killedAll).toBe(false);
  });

  it('debuff success rate up makes one land on an enemy with a small resistance', () => {
    const on = (up: number) => { const svt = kit({ skills: [skill(1, [fx('defDown', 'enemyAll', 500)])], passives: up ? [fx('debuffUp', 'self', up, { lv: lv(up, -1) })] : [] });
      return dealt(useSkill(at([member(svt, 'u', full)], q([foe(1e9, { noDebuff: true, resist: 200 })])), 'u', 1)); };
    expect(on(200)).toBeGreaterThan(on(0));
    expect(on(100)).toBe(on(0));
  });
});

describe('the art a servant is shown in', () => {
  const looks = [{ ids: [0], traits: [9001] }, { ids: [1, 2], traits: [9002] }, { ids: [11], costume: true as const, traits: [9003] }];
  const giver = (trait: number) => member(kit({ skills: [skill(1, [fx('atkUp', 'ptAll', 200, { holderTraits: [trait] })])] }), 'g');
  const u = (over: object = {}) => member(kit({ looks }), 'u', { ...full, ...over });
  it('is the one the party gets the most from, never a costume, and not a friend\'s', () => {
    const look = (m: TeamMember, trait: number) => lookFor(m, [m, giver(trait)], mcCombat);
    expect(look(u(), 9002)).toEqual({ look: looks[1], gains: true });
    expect(look(u(), 9001)).toEqual({ look: looks[0], gains: true });
    expect(look(u(), 9003)).toBeNull();
    expect(look(u({ look: 11 }), 9003)).toEqual({ look: looks[2], gains: true });
    expect(look(u({ support: true }), 9002)).toBeNull();
  });
  it('counts in the battle', () => {
    const hit = (trait: number) => dealt(useSkill(at([u(), giver(trait)]), 'g', 1));
    expect(hit(9002)).toBeGreaterThan(hit(999));
  });
});
