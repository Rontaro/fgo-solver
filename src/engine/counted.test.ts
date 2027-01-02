/*
 * Effects that count something: buffs of their holder, statuses of the enemy,
 * who is on the field, critical stars. Values: Atlas Academy JP (nice_servant,
 * skill level 10), the effects as the in-game texts tell them.
 */
import { describe, expect, it } from 'vitest';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import { withNp } from '../data/np-types';
import type { CompactServant } from '../data/types';
import { solve } from '../solver/solve';
import { fireNp } from './np';
import { endTurn, initBattle, mods, nextWave, useSkill, type BattleState, type Quest } from './state';
import { altria, constants, mcCombat, member } from './test-helpers';

const t = (...ids: number[]) => ids.map((id) => ({ id, name: '' }));
const fn = (funcType: string, funcTargetType: string, sval: object, more: object = {}) => ({ funcType, funcTargetType, funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], script: {}, ...more, svals: Array(10).fill({ Rate: 1000, ...sval }) });
const buff = (type: string, target: string, sval: object, b: object = {}, more: object = {}) => fn('addStateShort', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {}, ...b }], ...more });
const npOf = (raw: any[], more: object = {}) => { const functions = raw.map((f) => ({ ...f, svals2: f.svals, svals3: f.svals, svals4: f.svals, svals5: f.svals })); return { id: 1, name: '', card: '2', priority: 1, strengthStatus: 1, npDistribution: [100], npGain: { np: Array(5).fill(50) }, functions, script: {}, ...more }; };
const damage = (target: string) => fn('damageNp', target, { Value: 5000 });
/** A servant with these skills and NPs made of raw functions; triggers: the skills they set off. */
const made = (skills: object[][], nps: object[] = [], triggers: Record<number, object[]> = {}, more: object = {}) => compactServant({
  ...(castoriaRaw as any), id: 9920, collectionNo: 9920, appendPassive: [], classPassive: [], noblePhantasms: nps,
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(7), functions, script: {} })), ...more,
} as any, new Map(Object.entries(triggers).map(([id, fs]) => [+id, { id: +id, functions: fs }]))) as CompactServant;
const foe = (traits: number[] = [], hp = 1e9) => ({ hp, className: 'assassin', attribute: 'human', traits, tdRate: 1000 });
const quest = (...waves: ReturnType<typeof foe>[][]): Quest => ({ waves });
const ally = { ...altria, passives: [], skills: [] } as CompactServant;
const at = (svt: CompactServant, q: Quest, others: CompactServant[] = [ally, ally]) => initBattle([member(svt, 'u', { append2Lv: 0 }), ...others.map((o, i) => member(o, `a${i}`, { append2Lv: 0 }))], mcCombat, 10, q, constants);
const over = (s: BattleState) => endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) });
const full = (s: BattleState): BattleState => ({ ...s, front: s.front.map((u) => u && { ...u, gauge: 10000 }) });
const npMod = (s: BattleState, target = 0) => mods(s.front[0]!, s.enemies[target]!, 'buster');

describe('Kingprotea', () => {
  const grows = buff('selfturnendFunction', 'self', { Turn: 10, Value: 964555, Value2: 10 }, { buffGroup: 2922, vals: t(3004, 2387) });
  const growth = { 964555: [fn('addState', 'self', { Value: 4000, SameBuffLimitTargetIndividuality: 2386, SameBuffLimitNum: 10 }, { buffs: [{ type: 'addMaxhp', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3004, 2387, 2386, 3043), script: {} }] })] };
  const svt = made([
    [grows],
    [fn('gainNpBuffIndividualSum', 'self', { Value: 2000 }, { traitVals: t(2386) }), fn('subState', 'self', { Rate: 5000 }, { traitVals: t(2386, 2387, 2664) })],
    [buff('upNpdamage', 'self', { Value: 0, ParamAddSelfIndividuality: [2386], ParamAddValue: 100 }, { vals: t(3004, 3030), script: { INDIVIDUALITIE: { id: 2386, name: '' } } })],
  ], [npOf([buff('upCommandall', 'self', { Turn: 1, Value: 200 }, { ckSelfIndv: t(4002) }, { functvals: t(2386) }), damage('enemyAll')])], growth);
  const q = quest([foe()], [foe()], [foe()], [foe()]);
  const later = (s: BattleState, n: number) => { for (let i = 0; i < n; i++) s = nextWave(over(s), q, constants); return s; };
  it('S1 then S3: 10% NP damage for each turn end she has grown, which goes on', () => {
    const s = useSkill(useSkill(at(svt, q), 'u', 1), 'u', 3);
    expect([0, 1, 2].map((n) => npMod(later(s, n)).npDmgMod)).toEqual([0, 100, 200]);
  });
  it('S2: 20% NP for each, and she stops growing', () => {
    const s = useSkill(later(useSkill(at(svt, q), 'u', 1), 2), 'u', 2);
    expect(s.front[0]!.gauge).toBe(4000);
    expect(npMod(useSkill(later(s, 1), 'u', 3)).npDmgMod).toBe(0);
  });
  it('her NP: 20% more Buster when she has grown', () => {
    const s = useSkill(at(svt, q), 'u', 1), dealt = (x: BattleState) => 1e9 - fireNp(full(x), 'u').state.enemies[0]!.hp;
    expect(dealt(later(s, 1)) / dealt(later(at(svt, q), 1))).toBeCloseTo(1.2, 2);
  });
  it('the solver uses it, bounds or not', () => {
    const charged = { ...svt, passives: [{ kind: 'gainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }, { kind: 'regainNp', target: 'self', lv: [{ value: 10000, turns: -1, count: -1 }] }] } as CompactServant;
    const two = (hp: number) => quest([foe([], 100)], [foe([], hp)]), mc = { ...mcCombat, skills: [] };
    let s = useSkill(initBattle([member(charged, 'u', { append2Lv: 0 })], mc, 10, two(1e9), constants), 'u', 1);
    s = useSkill(nextWave(endTurn(fireNp(s, 'u').state), two(1e9), constants), 'u', 3);
    const hp = 1e9 - fireNp(s, 'u').state.enemies[0]!.hp;
    for (const prune of [true, false]) {
      expect(solve([member(charged, 'u', { append2Lv: 0 })], mc, 10, two(hp), constants, { maxMs: 5000, prune }).solutions.length, `${prune}`).toBeGreaterThan(0);
      expect(solve([member(charged, 'u', { append2Lv: 0 })], mc, 10, two(Math.ceil(hp * 1.02)), constants, { maxMs: 5000, prune }).solutions).toEqual([]);
    }
  });
  it('(MoonCancer) NP: 20% NP damage more beside another giant', () => {
    const giant = { ...ally, traits: [...ally.traits, 2076] } as CompactServant;
    const nps = [npOf([fn('addState', 'ptOther', { Turn: 1, Value: 0 }, { functvals: t(2076), buffs: [{ type: 'addIndividuality', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], script: {} }] }),
      buff('upNpdamage', 'self', { Turn: 1, Value: 200, TriggeredFuncPosition: 1 }), damage('enemyAll')])];
    const dealt = (o: CompactServant, own: number[] = []) => 1e9 - fireNp(full(at({ ...made([], nps), traits: own }, q, [o])), 'u').state.enemies[0]!.hp;
    expect(dealt(giant) / dealt(ally)).toBeCloseTo(1.2, 2);
    expect(dealt(ally, [2076])).toBe(dealt(ally));
  });
});

describe('for each of something', () => {
  const poison = { buffs: [{ type: 'reduceHp', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3005, 3011), script: {} }] };
  it('Biscione (Caster) S3: 10% damage for each poison on the enemy, at most 10; hers lands before the damage', () => {
    const svt = made([[buff('upDamageIndividualityActiveonly', 'self', { Value: 0, ParamAddMaxValue: 1000, ParamAddMaxCount: 10, ParamAddOpIndividuality: [3011], ParamAddValue: 100, IncludeIgnoreIndividuality: 1 }, { ckOpIndv: t(3011) }),
      buff('attackBeforeFunction', 'self', { Value: 970934, Value2: 1 })]], [npOf([damage('enemyAll')])], { 970934: [fn('addState', 'enemy', { Turn: 5, Value: 500 }, poison)] });
    const s = useSkill(at(svt, quest([foe(), foe()])), 'u', 1);
    const poisoned = (n: number): BattleState => ({ ...s, enemies: s.enemies.map((e, i) => (i ? e : { ...e, status: Array(n).fill([3005, 3011]).flat() })) });
    expect([0, 1, 3, 12].map((n) => npMod(poisoned(n)).powerMod)).toEqual([0, 100, 300, 1000]);
    // The NP poisons both first: 4 on one, 1 on the other.
    const after = fireNp(full(poisoned(3)), 'u').state, lost = after.enemies.map((e) => 1e9 - e.hp);
    expect(after.enemies.map((e) => e.status!.filter((x) => x === 3011).length)).toEqual([4, 1]);
    expect(lost[0]! / lost[1]!).toBeCloseTo(1.4 / 1.1, 3);
  });
  it('Sen-no-Rikyu S3: DEF down before the damage of a Quick attack', () => {
    const svt = (card: string) => made([[buff('attackBeforeFunction', 'self', { Value: 968815, Value2: 1 }, { ckSelfIndv: t(4003) })]], [npOf([damage('enemy')], { card })], { 968815: [buff('downDefence', 'enemy', { Value: 100 })] });
    const dealt = (card: string, used: boolean) => { const s = at(svt(card), quest([foe()])); return 1e9 - fireNp(full(used ? useSkill(s, 'u', 1) : s), 'u').state.enemies[0]!.hp; };
    expect(dealt('3', true) / dealt('3', false)).toBeCloseTo(1.1, 3);
    expect(dealt('2', true)).toBe(dealt('2', false));
  });
  const perField = (more: object) => buff('upNpdamage', 'self', { Turn: 1, Value: 0, ParamAddValue: 100, ParamAddOpCheckDead: 1, ...more });
  it('Habetrot (Pretender) NP: 10% for each enemy; John NP: for each king, allies and himself included', () => {
    const habetrot = made([], [npOf([perField({ ParamAddIndividualityTargetType: 6, ParamAddOpIndividualityAndCheck: [[5000]] }), damage('enemy')])]);
    const dealt = (svt: CompactServant, foes: ReturnType<typeof foe>[]) => 1e9 - fireNp(full(at(svt, quest(foes))), 'u').state.enemies[0]!.hp;
    expect(dealt(habetrot, [foe([5000]), foe([5000]), foe([5000])]) / dealt(habetrot, [foe([5000])])).toBeCloseTo(1.3 / 1.1, 3);
    const john = { ...made([], [npOf([perField({ ParamAddIndividualityTargetType: 32, ParamAddSelfIndividualityAndCheck: [[2113]], ParamAddOpIndividualityAndCheck: [[2113]] }), damage('enemy')])]), traits: [2113] };
    // Altria is a king: two of them, himself, and the enemy.
    const kings = ally.traits.includes(2113) ? 3 : 1;
    expect(dealt(john, [foe([2113])]) / dealt(john, [foe()])).toBeCloseTo((1 + (kings + 1) / 10) / (1 + kings / 10), 3);
  });
  it('Calamity Jane S3: 20% NP with 50 stars on hand, none with 49, and they stay', () => {
    const svt = made([[fn('gainNp', 'ptOne', { Value: 2000, StarHigher: 50 })]]), s = at(svt, quest([foe()]));
    const used = (stars: number) => useSkill({ ...s, stars }, 'u', 1, 'a0');
    expect([used(49).front[1]!.gauge, used(50).front[1]!.gauge, used(50).stars]).toEqual([0, 2000, 50]);
  });
  it('the solver gives her the stars first', () => {
    const jane = made([[fn('gainNp', 'ptOne', { Value: 10000, StarHigher: 50 })], [fn('gainStar', 'self', { Value: 50 })]]), mc = { ...mcCombat, skills: [] };
    for (const prune of [true, false]) expect(solve([member(jane, 'u', { append2Lv: 0 }), member(ally, 'a', { append2Lv: 0 })], mc, 10, quest([foe([], 100)]), constants, { maxMs: 5000, prune }).solutions[0]?.turns[0]!.map((x) => `${x.unit}${x.num ?? 'NP'}`)).toEqual(['u2', 'u1', 'aNP']);
  });
});

describe('overcharge at the turn ends', () => {
  const inner = (target: string) => ({ 970862: [buff('upChagetd', target, { Count: 1, Value: 1, ExtendBuffHalfTurnInOpponentTurn: 1 }, { vals: t(3004) })] });
  it('Flora S3: for everybody; Jeanne Alter Santa (Lancer) S3: for one', () => {
    const q = quest([foe()], [foe()]), oc = (s: BattleState) => s.front.map((u) => u!.buffs.filter((b) => b.kind === 'ocUp').length);
    const flora = made([[buff('selfturnendFunction', 'self', { Value: 970862, Value2: 1 })]], [], inner('ptAll')), jeanne = made([[buff('selfturnendFunction', 'ptOne', { Value: 970862, Value2: 1 })]], [], inner('self'));
    expect(oc(nextWave(over(useSkill(at(flora, q), 'u', 1)), q, constants))).toEqual([1, 1, 1]);
    expect(oc(nextWave(over(useSkill(at(jeanne, q), 'u', 1, 'a1')), q, constants))).toEqual([0, 0, 1]);
  });
});

describe('Jade Rabbit', () => {
  const option = (i: number, type: string, state: number) => [buff(type, 'self', { Turn: -1, ActSelectIndex: i }, { vals: t(3004, state) }), fn('gainNp', 'self', { Value: 5000, ActSelectIndex: i })];
  const cond = { Value: 300, FuncCheckTargetIndividualityTargetType: 0 };
  const svt = made([[], [], [buff('upAtk', 'self', cond, {}, { functvals: t(3121) }), buff('upNpdamage', 'self', cond, {}, { functvals: t(3121) }), buff('upAtk', 'self', cond, {}, { functvals: t(3122) })]],
    [npOf([damage('enemy')], { id: 2301101, card: '1', priority: 101, script: { tdTypeChangeIDs: [2301101, 2301198], excludeTdChangeTypes: [1, 3] } }), npOf([damage('enemyAll')], { id: 2301198, card: '1', priority: 0, script: { tdTypeChangeIDs: [2301101, 2301198], excludeTdChangeTypes: [2, 3] } })], {}, {
      skills: [1, 2, 3].map((num) => ({ id: num, num, priority: 1, coolDown: Array(10).fill(7), script: num === 2 ? { SelectAddInfo: Array(10).fill({ title: '', btn: [{ conds: [{ cond: 'NONE' }] }, { conds: [{ cond: 'NONE' }] }] }) } : {},
        functions: num === 2 ? [...option(0, 'tdTypeChangeBuster', 3121), ...option(1, 'tdTypeChangeArts', 3122)]
          : num === 3 ? [buff('upAtk', 'self', cond, {}, { functvals: t(3121) }), buff('upNpdamage', 'self', cond, {}, { functvals: t(3121) }), buff('upAtk', 'self', cond, {}, { functvals: t(3122) })] : [] })),
      classPassive: [{ id: 9, functions: [buff('upCommandall', 'self', { Turn: -1, Value: 60 }, { ckSelfIndv: t(4001), script: { INDIVIDUALITIE: { id: 3121, name: '' } } })] }],
    });
  it('S3 gives what goes with the type of her NP, and a passive waits for one of them', () => {
    expect(svt.npTypes?.map((x) => [x.pick, x.state])).toEqual([['all', 3121], ['one', 3122]]);
    expect([svt.traits.includes(3122), svt.traits.includes(3121)]).toEqual([true, false]);
    expect([withNp(svt, 'all').traits.includes(3122), withNp(svt, 'all').traits.includes(3121)]).toEqual([false, true]);
    const s = at(svt, quest([foe()])), m = (x: BattleState) => { const r = mods(x.front[0]!, x.enemies[0]!, 'arts'); return [r.atkMod, r.npDmgMod, r.cardMod]; };
    expect(m(useSkill(s, 'u', 3))).toEqual([300, 0, 0]);
    expect(m(useSkill(useSkill(s, 'u', 2, undefined, undefined, 'all'), 'u', 3))).toEqual([300, 300, 60]);
  });
});
