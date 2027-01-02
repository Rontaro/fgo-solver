import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { endTurn, initBattle, nextWave, useMc, useSkill as castSkill, type Quest } from '../engine/state';
import { altria, constants, mcCombat, member } from '../engine/test-helpers';
import { fireNp } from '../engine/np';
import { toFgaCommand } from '../fga/command';
import { statusMost } from '../solver/bound';
import { simulate, solve } from '../solver/solve';
import { compactServant } from './compact';
import type { CompactServant } from './types';

const foe = { hp: 1000, className: 'assassin', attribute: 'human', traits: [] as number[], tdRate: 900 };
const waves = (...hp: number[]): Quest => ({ waves: hp.map((h) => [{ ...foe, hp: h }]) });
const f = (funcType: string, funcTargetType: string, svals: object, over: object = {}) =>
  ({ funcType, funcTargetType, funcTargetTeam: 'playerAndEnemy', functvals: [], buffs: [], svals: Array(10).fill({ Rate: 1000, ...svals }), ...over });
const buff = (type: string) => ({ type, ckSelfIndv: [], ckOpIndv: [], script: {}, vals: [] });
const change = (Turn: number) => [
  f('addStateShort', 'commandTypeSelfTreasureDevice', { Turn, Count: -1 }, { funcTargetTeam: 'player', buffs: [buff('tdTypeChange')] }),
  f('addStateShort', 'commandTypeSelfTreasureDevice', { Turn, Count: -1, ActSet: 1, ActSetWeight: 30 }, { funcTargetTeam: 'enemy', buffs: [buff('tdTypeChangeArts')] }),
];
const IDS = [901, 997, 998];
const td = (id: number, card: string, mult: number, over: object = {}) => ({
  id, num: 1, card, priority: id === 901 ? 101 : 0, npDistribution: [100], npGain: { np: Array(5).fill(50) }, script: { tdTypeChangeIDs: IDS },
  functions: [{ ...f('damageNp', 'enemyAll', {}), ...Object.fromEntries(['svals', 'svals2', 'svals3', 'svals4', 'svals5'].map((k) => [k, Array(5).fill({ Rate: 1000, Value: mult })])) }], ...over,
});
const raw = (Turn = 3, over: object = {}, tds = [td(901, '1', 3000), td(997, '2', 2000), td(998, '3', 6000)]) => compactServant({
  ...(castoriaRaw as any), id: 9921, collectionNo: 9921, classPassive: [], appendPassive: [], noblePhantasms: tds,
  skills: [{ id: 2, num: 2, priority: 1, coolDown: Array(10).fill(8), functions: [f('addStateShort', 'self', { Turn: 3, Count: -1, Value: 200 }, { buffs: [buff('upNpdamage')] }), ...change(Turn)], script: {}, ...over }],
}) as CompactServant;
const m = (s: CompactServant, key = 'me') => member(s, key, { append2Lv: 0 });
const start = (s: CompactServant, q = waves(1000, 1000, 1000)) => initBattle([m(s)], mcCombat, 10, q, constants);
const full = { ...altria, passives: [] } as CompactServant;

describe('the NP type a skill picks', () => {
  it('reads the types in the order of the game', () => {
    const s = raw();
    expect(s.skills[0]).toMatchObject({ npPick: 3, effects: [{ kind: 'npDmgUp' }, { kind: 'npType' }] });
    expect(s.skills[0]!.unsupported).toBeUndefined();
    expect(s.npTypes!.map((x) => [x.pick, x.slot, x.np?.card])).toEqual([['quick', 0, 'quick'], ['arts', 1, undefined], ['buster', 2, 'buster']]);
    expect(s.np!.card).toBe('arts');
  });
  it('lasts its turns, then the NP is the one it starts with', () => {
    let s = castSkill(start(raw(2)), 'me', 2, undefined, false, 'quick');
    expect(s.front[0]!.svt.np!.card).toBe('quick');
    s = endTurn({ ...s, enemies: [] });
    expect(s.front[0]!.svt.np!.card).toBe('quick');
    s = endTurn(s);
    expect(s.front[0]!.svt.np!.card).toBe('arts');
    expect(s.front[0]!.npPick).toBeUndefined();
    expect(castSkill(start(raw()), 'me', 2, undefined, false, 'arts').front[0]!.svt.np!.card).toBe('arts');
    expect(() => castSkill(start(raw()), 'me', 2, undefined, false, 'extra')).toThrow();
  });
  it('a type that deals no damage is left out, and its place kept (BB Dubai)', () => {
    const info = { selectTreasureDeviceInfo: [{ treasureDevices: [{ id: 901, message: 'Attack Type' }, { id: 997, message: 'Defense Type' }] }] };
    const s = raw(3, { script: info }, [td(901, '1', 3000), td(997, '1', 0, { functions: [] })]);
    expect(s.skills[0]).toMatchObject({ npPick: 2, effects: [{ kind: 'npDmgUp' }] });
    expect(s.npTypes).toEqual([{ pick: 'Attack Type', slot: 0 }]);
  });
  it('two options of the same card: the NP on all enemies or on one (UDK-Barghest S3)', () => {
    const script = { SelectAddInfo: Array(10).fill({ btn: [{ name: 'no', conds: [{ cond: 'NONE' }] }, { name: 'yes', conds: [{ cond: 'NONE' }] }] }) }, ids = { tdTypeChangeIDs: [998, 901] };
    const one = td(998, '1', 6000, { script: ids });
    one.functions[0]!.funcTargetType = 'enemy';
    const s = raw(3, { script, functions: [f('addStateShort', 'self', { Turn: 3, Count: -1, Value: 300 }, { buffs: [buff('upNpdamage')] }),
      f('addStateShort', 'self', { Turn: 3, Count: -1, ShowState: 2, ActSelectIndex: 1 }, { buffs: [buff('tdTypeChangeArts')] })] }, [td(901, '1', 3000, { script: ids }), one]);
    expect(s.skills[0]).toMatchObject({ npPick: 2, effects: [{ kind: 'npDmgUp' }, { kind: 'npType' }] });
    expect(s.skills[0]!.unsupported).toBeUndefined();
    expect(s.npTypes!.map((x) => [x.pick, x.np?.aoe])).toEqual([['all', undefined], ['one', false]]);
    const u = castSkill(start(s), 'me', 2, undefined, false, 'one').front[0]!;
    expect([u.svt.np!.aoe, u.npPick]).toEqual([false, { pick: 'one', turns: 3 }]);
    const cmd = (pick: string) => toFgaCommand({ turns: [[{ kind: 'skill', unit: 'me', num: 2, pick }]], margins: [], actions: 1, usesSwap: false }, [{ key: 'me', svt: s }]);
    expect([cmd('all'), cmd('one')]).toEqual(['b[Ch2A]', 'b[Ch2B]']);
  });
  it('the solver finds the type that clears', () => {
    // The servant alone, full gauge: only the quick NP is strong enough.
    const svt = { ...raw(), append2: Array(10).fill(10000) } as CompactServant, team = [{ ...m(svt), append2Lv: 10 }];
    const reach = (pick?: string) => {
      let lo = 0, hi = 4e6;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        const ok = simulate(team, mcCombat, 10, waves(mid), constants, [[{ kind: 'skill', unit: 'me', num: 2, ...(pick && { pick }) }, { kind: 'np', unit: 'me' }]]).ok;
        if (ok) lo = mid; else hi = mid;
      }
      return lo;
    };
    const best = Math.max(reach('quick'), reach('buster'));
    expect(best).toBeGreaterThan(reach('arts'));
    const q = waves(best), r = solve(team, mcCombat, 10, q, constants, { maxMs: 5000 });
    expect(r.solutions[0]!.turns[0]!.find((x) => x.kind === 'skill')!.pick).toBe(reach('quick') === best ? 'quick' : 'buster');
    expect(solve(team, mcCombat, 10, waves(best * 1.35), constants, { maxMs: 5000 }).solutions).toEqual([]);
    expect(toFgaCommand(r.solutions[0]!, team)).toMatch(/^b\[Ch3[AC]\]4$/);
  });
  it('without a use for the choice the step says the type it has', () => {
    const r = solve([m(raw()), m(full, 'a')], mcCombat, 10, waves(1), constants, { maxMs: 5000 });
    for (const x of r.solutions.flatMap((s) => s.turns.flat())) if (x.unit === 'me' && x.kind === 'skill') expect(x.pick).toBeDefined();
  });
});

it('an NP damage down for the allies is a cost, not a skill lost (Meltryllis S3)', () => {
  const s = compactServant({ ...(castoriaRaw as any), id: 9922, collectionNo: 9922, classPassive: [], appendPassive: [],
    skills: [{ id: 3, num: 3, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [
      f('addStateShort', 'self', { Turn: 2, Count: -1, Value: 300 }, { buffs: [buff('upNpdamage')] }), f('addStateShort', 'ptOther', { Turn: 1, Count: -1, Value: 500 }, { buffs: [buff('downNpdamage')], script: { funcIndividuality: [{ id: 3114 }] } })] }] }) as CompactServant;
  expect(s.skills[0]!.unsupported).toBeUndefined();
  const b = castSkill(initBattle([m(s), m(full, 'a')], mcCombat, 10, waves(1), constants), 'me', 3);
  expect(b.front.map((u) => u?.buffs.map((x) => [x.kind, x.value, x.turns]))).toEqual([[['npDmgUp', 300, 2]], [['npDmgUp', -500, 1]]].concat(b.front.length > 2 ? [undefined as never] : []));
});

it('a debuff whose Rate beats the resistance lands for sure (Yamato Takeru NP, 500%)', () => {
  const down = (Rate: number) => f('addStateShort', 'enemyAll', { Rate, Turn: 3, Count: -1, Value: 300 }, { buffs: [buff('downDefence')] });
  const s = compactServant({ ...(castoriaRaw as any), id: 9923, collectionNo: 9923, classPassive: [], appendPassive: [],
    skills: [5000, 1500, 1000].map((Rate, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [down(Rate)] })) }) as CompactServant;
  expect(s.skills.map((k) => k.effects[0]!.rate)).toEqual([5000, 1500, undefined]);
  const debuffsAfter = (num: 1 | 2 | 3, over: object) => castSkill(initBattle([m(s)], mcCombat, 10, { waves: [[{ ...foe, ...over }]] }, constants), 'me', num).enemies[0]!.debuffs?.length ?? 0;
  const guard = (resist?: number) => ({ noDebuff: true as const, ...(resist && { resist }) });
  expect([debuffsAfter(3, {}), debuffsAfter(3, guard(200)), debuffsAfter(2, guard(200)), debuffsAfter(2, guard(600)), debuffsAfter(1, guard(600)), debuffsAfter(1, guard())]).toEqual([1, 0, 1, 0, 1, 0]);
  // Weighing the odds: the sure one takes no try, the others do.
  expect([debuffsAfter(1, { resist: 200, tries: 0, fails: 1 }), debuffsAfter(3, { resist: 200, tries: 0, fails: 1 }), debuffsAfter(3, { resist: 200, tries: 0, fails: 0 })]).toEqual([1, 0, 1]);
});

it('NPs that hit harder against a status: each poison counts (Locusta), a charm once (Kama)', () => {
  const poison = (id: number, target = 'enemyAll') => f('addState', target, { Turn: 5, Value: 100 }, { buffs: [{ ...buff('reduceHp'), vals: [{ id }] }] });
  const kit = (id: number, dmg: object) => compactServant({ ...(castoriaRaw as any), id, collectionNo: id, classPassive: [], appendPassive: [],
    skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [poison(3011)] }, { id: 2, num: 2, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [poison(3012)] }],
    noblePhantasms: [{ id: 1, num: 1, priority: 101, card: '1', functions: [poison(3011, 'enemy'), dmg], npDistribution: [100], npGain: { np: [50, 50, 50, 50, 50] }, individuality: [], script: {} }] }) as CompactServant;
  const np = (type: string, vals: object) => { const x = f(type, 'enemy', vals); return { ...x, svals: Array(5).fill(x.svals[0]), svals2: Array(5).fill(x.svals[0]), svals3: Array(5).fill(x.svals[0]), svals4: Array(5).fill(x.svals[0]), svals5: Array(5).fill(x.svals[0]) }; };
  const locusta = kit(9924, np('damageNpIndividualSum', { Value: 1000, Value2: 1000, Target: 1, Correction: 150, TargetList: [3011], ParamAddMaxCount: 10, IncludeIgnoreIndividuality: 1 }));
  const kama = kit(9925, np('damageNpStateIndividualFix', { Value: 1000, Target: 3012, Correction: 1500 }));
  const hit = (s: CompactServant, skills: (1 | 2)[]) => {
    let b = initBattle([m(s)], mcCombat, 10, { waves: [[{ ...foe, hp: 1e9 }]] }, constants);
    b = { ...b, front: b.front.map((u) => u && { ...u, gauge: 10000 }) };
    for (const n of skills) b = castSkill(b, 'me', n);
    return 1e9 - fireNp(b, 'me').state.enemies[0]!.hp;
  };
  const base = hit(kama, []);
  const times = (d: number) => Math.round(d / base * 100) / 100;
  expect([hit(locusta, []), hit(locusta, [2]), hit(locusta, [1]), hit(kama, [1]), hit(kama, [2])].map(times)).toEqual([1.15, 1.15, 1.3, 1, 1.5]);
  // The bound never counts fewer: two casts of the skill and the NP's own.
  expect(statusMost([locusta], mcCombat, [3011])).toBe(3);
});

it('a state given to the allies and asked for by another skill (Elisa S1, then S2 charges who has it)', () => {
  const sk = (num: number, functions: object[]) => ({ id: num, num, priority: 1, coolDown: Array(10).fill(8), script: {}, functions });
  const s = compactServant({ ...(castoriaRaw as any), id: 9926, collectionNo: 9926, classPassive: [], appendPassive: [], skills: [
    sk(1, [f('addState', 'ptOther', { Turn: 3, Count: -1, Value: 2840 }, { buffs: [buff('addIndividuality')] })]),
    sk(2, [f('gainNp', 'ptAll', { Value: 2000 }, { functvals: [{ id: 2840 }] })]),
  ] }) as CompactServant;
  const gauges = (order: (1 | 2)[]) => {
    let b = initBattle([m(s), m(full, 'a')], mcCombat, 10, waves(1000), constants);
    for (const n of order) b = castSkill(b, 'me', n);
    return b.front.map((u) => u?.gauge);
  };
  expect([gauges([1, 2]).slice(0, 2), gauges([2, 1]).slice(0, 2)]).toEqual([[0, 2000], [0, 0]]);
});

it('traits Atlas lists apart count, when they are always there (Koyanskaya of Dark has her own S2 trait)', () => {
  const add = (id: number, over: object) => ({ idx: id, trait: [{ id }], limitCount: -1, condType: 'none', condId: 0, condNum: 0, eventId: 0, startedAt: 0, endedAt: 9e9, ...over });
  const s = compactServant({ ...(castoriaRaw as any), traitAdd: [add(2821, {}), add(91, { eventId: 5 }), add(92, { limitCount: 3 }), add(93, { endedAt: 1 }), add(94, { condType: 'questClear' })] }) as CompactServant;
  expect(s.traits.filter((t) => [2821, 91, 92, 93, 94].includes(t))).toEqual([2821]);
});

it("after an NP that leaves the enemies invincible (Oberon's) only who ignores invincible hurts them", () => {
  const sk = [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [f('addStateShort', 'self', { Turn: 3, Count: -1 }, { buffs: [{ ...buff('pierceInvincible'), vals: [{ id: 3059 }] }] })] }];
  const s = compactServant({ ...(castoriaRaw as any), id: 9927, collectionNo: 9927, classPassive: [], appendPassive: [], skills: sk, noblePhantasms: [td(901, '1', 3000)] }) as CompactServant;
  const b0 = initBattle([m(s)], mcCombat, 10, { waves: [[{ ...foe, hp: 1e9 }]] }, constants);
  const b = { ...b0, front: b0.front.map((u) => u && { ...u, gauge: 10000 }), enemies: b0.enemies.map((e) => ({ ...e, invincible: true as const })) };
  expect(fireNp(b, 'me').state.enemies[0]!.hp).toBe(1e9);
  expect(fireNp(castSkill(b, 'me', 1), 'me').state.enemies[0]!.hp).toBeLessThan(1e9);
});

it('a free choice (Hakuno S3): every option is there, one is played, the solver picks the one that helps', () => {
  const up = (id: number, i: number) => f('addStateShort', 'self', { Turn: 3, Count: -1, Value: 300, ActSelectIndex: i }, { buffs: [{ ...buff('upDamage'), ckOpIndv: [{ id }] }] });
  const script = { SelectAddInfo: Array(10).fill({ btn: ['a', 'b', 'c'].map((name) => ({ name, conds: [{ cond: 'NONE' }] })) }) };
  const sk = [{ id: 1, num: 3, priority: 1, coolDown: Array(10).fill(8), script, functions: [up(200, 0), up(201, 1), up(202, 2), f('gainNp', 'self', { Value: 10000 })] }];
  const s = compactServant({ ...(castoriaRaw as any), id: 9928, collectionNo: 9928, classPassive: [], appendPassive: [], skills: sk, noblePhantasms: [td(901, '1', 3000)] }) as CompactServant;
  expect(s.skills[0]!.options!.map((o) => o.pick)).toEqual(['skyUp', 'earthUp', 'humanUp']);
  const quest = (hp: number) => ({ waves: [[{ ...foe, hp, traits: [201] }]] });
  const b = initBattle([m(s)], mcCombat, 10, quest(1e9), constants);
  const dmg = (pick: string) => { const x = castSkill(b, 'me', 3, undefined, false, pick); return 1e9 - fireNp({ ...x, front: x.front.map((u) => u && { ...u, gauge: 10000 }) }, 'me').state.enemies[0]!.hp; };
  expect(dmg('earthUp') / dmg('skyUp')).toBeCloseTo(1.3, 2);
  const steps = solve([member(s, 'me')], mcCombat, 10, quest(dmg('earthUp')), constants, { maxMs: 5000 }).solutions[0]?.turns[0];
  expect(steps?.find((x) => x.kind === 'skill')?.pick).toBe('earthUp');
});

it('a buff at 60% is sure after "buff success rate up" +40% (Ozymandias S3, then S2), at the levels where the sum is 100%', () => {
  const grant = f('addStateShort', 'ptAll', { Turn: 1, Count: -1 }, { buffs: [{ ...buff('upGrantstate'), ckSelfIndv: [{ id: 3004 }] }], svals: Array.from({ length: 10 }, (_, i) => ({ Rate: 1000, Turn: 1, Count: -1, Value: i === 9 ? 400 : 200 + 20 * i })) });
  const sk = (num: number, functions: object[]) => ({ id: num, num, priority: 1, coolDown: Array(10).fill(8), script: {}, functions });
  const s = compactServant({ ...(castoriaRaw as any), id: 9929, collectionNo: 9929, classPassive: [], appendPassive: [], skills: [sk(2, [f('addStateShort', 'self', { Rate: 600, Turn: 3, Count: -1, Value: 400 }, { buffs: [buff('upAtk')] })]), sk(3, [grant])] }) as CompactServant;
  const atk = (order: (2 | 3)[], lv = 10) => {
    let b = initBattle([member(s, 'me', { append2Lv: 0, skillLv: [lv, lv, lv] })], mcCombat, 10, waves(1000), constants);
    for (const n of order) b = castSkill(b, 'me', n);
    return b.front[0]!.buffs.filter((x) => x.kind === 'atkUp').map((x) => x.value);
  };
  expect([atk([3, 2]), atk([2, 3]), atk([3, 2], 9)]).toEqual([[400], [], []]);
});

describe('a field trait an ally brings (Tenochtitlan S1: water, then Nemo S1)', () => {
  const sk = (num: number, functions: object[]) => ({ id: num, num, priority: 1, coolDown: Array(10).fill(8), script: {}, functions });
  const kit = (id: number, skills: object[]) => compactServant({ ...(castoriaRaw as any), id, collectionNo: id, classPassive: [], appendPassive: [], skills, noblePhantasms: [td(901, '1', 3000)] }) as CompactServant;
  const water = kit(9930, [sk(1, [f('addState', 'self', { Turn: 3, Count: -1, Value: 2039, Rate: 5000 }, { buffs: [buff('fieldIndividuality')] })])]);
  const nemo = kit(9931, [sk(1, [f('addStateShort', 'self', { Turn: 3, Count: -1, Value: 500 }, { buffs: [buff('upNpdamage')], funcquestTvals: [{ id: 2039 }] }), f('gainNp', 'self', { Value: 10000 })])]);
  const team = [m(nemo), m(water, 'w'), m(water, 'x'), m(full, 'b')];
  const start = initBattle(team, mcCombat, 10, waves(1000, 1000, 1000), constants);
  const ups = (b: typeof start) => b.front[0]!.buffs.filter((x) => x.kind === 'npDmgUp').length;
  it('counts after it, while who brought it is on the field and for its turns', () => {
    const on = castSkill(start, 'w', 1);
    expect([ups(castSkill(start, 'me', 1)), ups(castSkill(on, 'me', 1))]).toEqual([0, 1]);
    expect(on.cond.fieldTraits).toContain(2039);
    const out = useMc(on, 2, mcCombat, 10, undefined, [1, 0]);
    expect(out.cond.fieldTraits).not.toContain(2039);
    const q4 = waves(1000, 1000, 1000, 1000), on4 = castSkill(initBattle(team, mcCombat, 10, q4, constants), 'w', 1);
    const later = (n: number) => { let x = on4; for (let i = 0; i < n; i++) x = nextWave(endTurn({ ...x, enemies: x.enemies.map((e) => ({ ...e, hp: 0 })) }), q4, constants); return x.cond.fieldTraits.includes(2039); };
    expect([later(2), later(3)]).toEqual([true, false]);
  });
  it('the solver uses it first', () => {
    const b = castSkill(castSkill(start, 'w', 1), 'me', 1), hp = 1e9, big = { ...b, enemies: b.enemies.map((e) => ({ ...e, hp })) };
    const most = hp - fireNp(big, 'me').state.enemies[0]!.hp;
    const r = solve([m(nemo), m(water, 'w')], mcCombat, 10, waves(Math.floor(most * 0.95)), constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns[0]!.map((x) => x.unit)).toEqual(expect.arrayContaining(['w', 'me']));
  });
});

describe('a second damage part that grows with overcharge (Arash, Chen Gong)', () => {
  const kit = (rate: number) => {
    const n: any = td(902, '1', 3000), first = n.functions.find((x: any) => x.funcType === 'damageNp');
    const part = (v: number) => first.svals.map((x: any) => ({ ...x, Rate: rate, Value: v }));
    n.functions = [...n.functions, { ...first, svals: part(0), svals2: part(2000), svals3: part(4000), svals4: part(6000), svals5: part(8000) }];
    return compactServant({ ...(castoriaRaw as any), id: 9940, collectionNo: 9940, classPassive: [], appendPassive: [], skills: [], noblePhantasms: [n] }) as CompactServant;
  };
  it('joins the multiplier when it is sure, and only then', () => {
    const base = kit(0).np!.mult.map((r) => r[0]!), more = kit(1000).np!.mult.map((r) => r[0]!);
    expect(more.map((x, i) => x - base[i]!)).toEqual([0, 2000, 4000, 6000, 8000]);
  });
});

it('a charm that newer data also tags on the function still lands (Kama S2 on JP)', () => {
  const charm = f('addState', 'enemyAll', { Turn: 1, Count: -1, Rate: 1000 }, { script: { funcIndividuality: [{ id: 3012 }] }, buffs: [{ ...buff('donotAct'), vals: [{ id: 3012 }] }] });
  const kama = compactServant({ ...(castoriaRaw as any), id: 9950, collectionNo: 9950, classPassive: [], appendPassive: [], skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [charm] }], noblePhantasms: [td(903, '1', 3000)] }) as CompactServant;
  expect(kama.skills[0]!.effects.map((e) => [e.kind, e.buffTraits])).toEqual([['enemyStatus', [3012]]]);
});

describe('a debuff put again at the start of the next turns (Kazuradrop S1)', () => {
  const res = f('addStateShort', 'enemyAll', { Turn: 1, Count: -1, Value: 500 }, { buffs: [{ ...buff('downDefencecommandall'), ckOpIndv: [{ id: 4001 }] }] });
  const lookup = { get: (id: number) => (id === 77 ? { id: 77, functions: [res] } : undefined) };
  const s1 = { id: 1, num: 1, priority: 1, coolDown: Array(10).fill(8), script: {}, functions: [f('addState', 'self', { Turn: -1, Count: 2, Value: 77, Value2: 10 }, { buffs: [buff('selfturnstartFunction')] })] };
  const kazu = compactServant({ ...(castoriaRaw as any), id: 9960, collectionNo: 9960, classPassive: [], appendPassive: [], skills: [s1], noblePhantasms: [td(904, '1', 3000)] }, lookup as any) as CompactServant;
  const team = [m(kazu), m(full, 'b'), m(full, 'c')], q = waves(1000, 1000, 1000, 1000);
  it('is on the new enemies for two turns, only while its holder is there', () => {
    let x = castSkill(initBattle(team, mcCombat, 10, q, constants), 'me', 1);
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) { x = nextWave(endTurn({ ...x, enemies: x.enemies.map((e) => ({ ...e, hp: 0 })) }), q, constants); seen.push(x.enemies[0]!.debuffs?.length ?? 0); }
    expect(seen).toEqual([1, 1, 0]);
    expect('opening' in x).toBe(false);
  });
});

describe('conditions on the card and on lists of traits', () => {
  const lookup = { get: (id: number) => (id === 88 ? { id: 88, functions: [f('gainNp', 'self', { Value: 1000 })] } : undefined) };
  const kit = (id: number, functions: object[], extra: object = {}) => compactServant({ ...(castoriaRaw as any), id, collectionNo: id, classPassive: [], appendPassive: [], skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(8), script: {}, functions }], noblePhantasms: [td(905, '1', 3000)], ...extra }, lookup as any) as CompactServant;
  const after = (card: number) => f('addStateShort', 'self', { Turn: 3, Count: 3, Value: 88, Value2: 1 }, { buffs: [{ ...buff('attackAfterFunction'), ckSelfIndv: [{ id: card }] }] });
  it('Altria Alter S1: charge after an NP of that card only', () => {
    const gauge = (card: number) => {
      const b = castSkill(initBattle([m(kit(9970, [f('gainNp', 'self', { Value: 10000 }), after(card)])), m(full, 'b'), m(full, 'c')], mcCombat, 10, waves(1000), constants), 'me', 1);
      return fireNp(b, 'me').state.front[0]!.gauge;
    };
    expect(gauge(4001) - gauge(4002)).toBe(1000);
  });
  it('Gilgamesh S1: "a servant and Sky" is Sky for us', () => {
    const e = kit(9971, [f('addStateShort', 'ptAll', { Turn: 3, Count: -1, Value: 200 }, { buffs: [buff('upNpdamage')], overWriteTvalsList: [[{ id: 1000 }, { id: 200 }]], script: { overwriteTvals: [[{ id: 1000 }, { id: 200 }]] } })]).skills[0]!.effects;
    expect(e.map((x) => [x.kind, x.target, x.holderTraits])).toEqual([['npDmgUp', 'ptAll', [200]]]);
  });
});

/* Aozaki Touko S1 2746650 (Atlas JP): her script sends an ally whose NP attacks to 2746675 (ATK +20%), one whose NP does not to 2746700 (overcharge +2, once); both +50% NP. */
describe('an NP of the type of an ally\'s (Aozaki Touko S1)', () => {
  const type = f('addStateShort', 'self', { Turn: 3, Count: -1 }, { funcId: 1, buffs: [buff('tdTypeChange')] }), np = f('gainNp', 'self', { Value: 5000 }, { funcId: 2 });
  const branch = (id: number, more: object) => [id, { id, functions: [type, more, np] }] as [number, any];
  const kits = new Map([branch(75, f('addStateShort', 'self', { Turn: 3, Count: -1, Value: 200 }, { funcId: 3, buffs: [buff('upAtk')] })), branch(70, f('addStateShort', 'self', { Turn: 3, Count: 1, Value: 2 }, { funcId: 4, buffs: [buff('upChagetd')] }))]);
  const info = [{ condType: 'condType3', condValue: [1], skillId: 75 }, { condType: 'condType3', condValue: [0], skillId: 70 }, { condType: 'none', skillId: 72 }];
  const touko = compactServant({
    ...(castoriaRaw as any), id: 9922, collectionNo: 9922, classPassive: [], appendPassive: [], noblePhantasms: [td(901, '1', 3000), td(997, '2', 3000), td(998, '3', 3000)],
    skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(6), functions: [np], script: { condBranchSkillInfo: info } }],
  }, kits) as CompactServant;
  const buster = full, support = { ...full, np: { ...full.np!, card: 'quick', noDamage: true } } as CompactServant;
  const team = () => [m(touko), m(buster, 'b'), m(support, 's')];
  const look = (target?: string) => { const u = castSkill(initBattle(team(), mcCombat, 10, waves(1000), constants), 'me', 1, target).front[0]!; return [u.svt.np!.card, u.gauge, u.buffs.map((b) => `${b.kind} ${b.value}`)]; };
  it('reads both branches, with what they share once', () => {
    expect(touko.skills[0]).toMatchObject({ copies: true, effects: [{ kind: 'atkUp', copied: 'attack' }, { kind: 'ocUp', copied: 'support' }, { kind: 'gainNp' }, { kind: 'npType' }] });
    expect(touko.skills[0]!.effects).toHaveLength(4);
    expect(touko.skills[0]!.npPick).toBeUndefined();
  });
  it('takes the card, and the bonus for that kind of NP', () => {
    expect(look('b')).toEqual(['buster', 5000, ['atkUp 200']]);
    expect(look('s')).toEqual(['quick', 5000, ['ocUp 2']]);
    expect(look('me')).toEqual(['arts', 5000, []]);
  });
  it('the solver chooses whose: the weak card does not kill', () => {
    const dmg = (target: string) => { const s = castSkill(initBattle(team(), mcCombat, 10, waves(1e9), constants), 'me', 1, target); return 1e9 - fireNp({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10_000 }) }, 'me').state.enemies[0]!.hp; };
    const d = { b: dmg('b'), s: dmg('s'), me: dmg('me') };
    expect(d.b).toBeGreaterThan(Math.max(d.s, d.me));
    const half = { ...touko, skills: [touko.skills[0]!, { ...touko.skills[0]!, num: 2, copies: undefined, effects: [touko.skills[0]!.effects[2]!] }] } as CompactServant;
    const weak = { ...buster, np: { ...buster.np!, mult: buster.np!.mult.map((r) => r.map(() => 1)) }, skills: [] } as CompactServant;
    const r = solve([m(half), m(weak, 'b'), m({ ...support, skills: [] }, 's')], { ...mcCombat, skills: [] }, 10, waves(Math.floor((d.b + Math.max(d.s, d.me)) / 2)), constants, { maxMs: 5000 });
    expect(r.solutions[0]?.turns[0]!.find((x) => x.kind === 'skill' && x.num === 1)).toMatchObject({ target: 'b' });
  });
});
