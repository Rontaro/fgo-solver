import { describe, expect, it } from 'vitest';
import ivanRaw from '../../test/fixtures/quest-ivan.json';
import koyRaw from '../../test/fixtures/koyanskaya-light.json';
import kamaRaw from '../../test/fixtures/kama.json';
import { compactServant } from '../data/compact';
import type { Card, CompactServant, Guard } from '../data/types';
import { fireNp } from '../engine/np';
import type { BattleState } from '../engine/state';
import { questFromAtlas, type RawEnemy, type RawQuest } from '../engine/quest';
import { storyFromAtlas } from '../engine/story';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { simulate } from './solve';
import { playStory, solveStory, startStory } from './story';
import { advance, move, type State } from './story-state';
import { finish } from './story-turn';
import { handleMessage, type OutMsg } from './worker-handler';

const ks = { ce: kaleidoscope, ceLv: 100, ceMlb: true };
const team = [member(altria, 'A', { npLv: 5, ...ks }), member(castoria, 'B'), member(castoria, 'C')];
const foe = (hp: number, over: object = {}): RawEnemy => ({ deck: 'enemy', deckId: 1, npcId: 1, name: 'Foe', hp, atk: 5000, criticalRate: 0, chargeTurn: 0, svt: { className: 'saber', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 }, ai: { maxActNum: 3 }, ...over });
const raw = (...enemies: RawEnemy[]): RawQuest => ({ stages: [{ wave: 1, enemies }] });
const play = (r: RawQuest, turns: Parameters<typeof playStory>[5], t = team) => playStory(storyFromAtlas(r), t, mcCombat, 10, constants, turns);
const none = { steps: [], big: true }, np = { steps: [{ kind: 'np' as const, unit: 'A' }], big: true };

describe('break bars', () => {
  const two = raw(foe(20_000, { enemyScript: { shift: [2] } }), foe(30_000, { deck: 'shift', npcId: 2, name: 'Second' }));
  it('the damage over a bar is lost, and the next one stands with all its HP', () => {
    const r = play(two, [np, none]);
    expect(r.won).toBe(false);
    expect(r.turns[0]).toMatchObject({ breaks: ['Foe'], left: [{ bar: 1, bars: 2, hp: 0 }] });
    expect(r.turns[1]!.foes).toEqual([{ name: 'Second', bar: 2, bars: 2, hp: 30_000, max: 30_000 }]);
  });
  it('the next bar attacks in the same turn', () => expect(play(two, [np]).turns[0]!.party!.every((p) => p.hp < p.max)).toBe(true));
  it('the battle is won on the last bar only', () => {
    const r = play(two, Array(12).fill(np));
    expect(r.won).toBe(true);
    expect(r.turns.length).toBeGreaterThan(1);
  });
});

describe('the cards after a bar breaks', () => {
  // Chaldea's Laplace (battle.dart, playerAttackTurn): a target stays one until it is really dead, and only the enemy side's turn brings up its next bar
  const weak = foe(1, { enemyScript: { shift: [9] } }), second = foe(50_000, { deck: 'shift', npcId: 9, name: 'Second' }), other = foe(10_000_000, { deckId: 2, npcId: 2, name: 'Other' });
  const small = { steps: [], big: false };
  it('fall on the emptied bar, and hit nobody else', () => {
    const t = play(raw(weak, second, other), [small]).turns[0]!;
    expect(t).toMatchObject({ breaks: ['Foe'], focus: 'Foe', played: 3 });
    expect(t.left.find((f) => f.name === 'Other')!.hp).toBe(10_000_000);
  });
  it('go to the next enemy when that one is really dead', () => {
    const t = play(raw(foe(1), other), [small]).turns[0]!;
    expect(t.left.find((f) => f.name === 'Other')!.hp).toBeLessThan(10_000_000);
  });
});

describe('the face cards', () => {
  // Atlas NiceCard (test/fixtures/card.json): a Buster in first place adds 500 to the damage of every card, an Arts 1000 to their charge.
  // Alone on the field: the five cards of the deck (one Quick, one Arts, three Busters with an Arts NP; or two and two) are the hand, so nothing is left to chance.
  const solo = (card: Card) => ({ ...altria, passives: [], npDef: 0, crit: [], cards: ['quick', 'arts', card === 'arts' ? 'buster' : 'arts', 'buster', 'buster'], np: { ...altria.np!, card, extra: [] } }) as CompactServant;
  const q = storyFromAtlas(raw(foe(100_000_000)));
  const turn = (card: Card, nps: string[]) => {
    const s0 = startStory(q, [member(solo(card), 'A', { append2Lv: 0 })], mcCombat, 10, constants), st = { ...s0, s: { ...s0.s, front: s0.s.front.map((u) => u && { ...u, gauge: 10000 }) } };
    return { u: st.s.front[0]!, ...finish(q, st, st, [], nps, true, mcCombat, 10, constants) };
  };
  const k = (constants.classAtk['saber']! / 1000) * (constants.attrRel[altria.attribute]!['earth']! / 1000) * 0.23 * 0.9;
  it('without an NP: a Buster first, and the Extra attack of a servant who plays all three', () => {
    const t = turn('buster', []), atk = t.u.atk * k;
    // Buster, Buster, Arts, then the Extra attack (x2 after cards of two colours), all with the 50%
    expect(t.turn.cards / atk).toBeCloseTo((1.5 + 0.5) + (1.5 * 1.2 + 0.5) + (1.4 + 0.5) + (1 + 0.5) * 2, 2);
  });
  it('after an NP, the first card is the NP: 50% more after a Buster one only', () => {
    const b = turn('buster', ['A']), a = turn('arts', ['A']), atk = b.u.atk * k;
    // a Buster, an Arts to charge the next NP, and the Extra attack
    expect(b.turn.cards / atk).toBeCloseTo((1.5 * 1.2 + 0.5) + (1.4 + 0.5) + (1 + 0.5) * 2, 2);
    // here the Arts comes first: with the shared charge on top it is worth more
    expect(a.turn.cards / atk).toBeCloseTo(1.2 + 1.5 * 1.4 + 2, 2);
  });
  it('the first Arts card charges the others, Busters too', () => {
    const left = (card: Card) => turn(card, ['A']).st.s.front[0]!.gauge, rate = altria.np!.npRate[0]!, hits = altria.cardHits!;
    // without what the NP itself gives: an Arts card in third place has x6 its rate a hit, in second x4.5; the Buster nothing, unless the first card shares (x1 a hit to all)
    const gain = (x: number, card: Card) => x - fireNp({ ...startStory(q, [member(solo(card), 'A', { append2Lv: 0 })], mcCombat, 10, constants).s, front: [{ ...turn(card, []).u }] } as BattleState, 'A').state.front[0]!.gauge;
    expect(gain(left('buster'), 'buster')).toBe(6 * rate * hits.arts!);
    expect(gain(left('arts'), 'arts')).toBe(4.5 * rate * hits.arts! + rate * (hits.arts! + hits.buster!));
  });
});

describe('stars and critical hits', () => {
  // Atlas: starGen 100 (10% a hit) for Altria; NiceCard adjustCritical: Buster 100, 150, 200, Quick 800, 1300, 1800 (permille), Arts 0; the enemy's serverMod.starRate; a critical hit adds 20%
  const solo = (over: object = {}) => ({ ...altria, passives: [], npDef: 0, crit: [], starGen: 100, cards: ['buster', 'buster', 'buster', 'buster', 'buster'], ...over }) as CompactServant;
  const cards = (svt: CompactServant, stars = 0, mod: object = {}, crits: State['crits'] = []) => {
    const q = storyFromAtlas(raw(foe(100_000_000, mod))), s0 = startStory(q, [member(svt, 'A', { append2Lv: 0 })], mcCombat, 10, constants), st = { ...s0, crits: [...s0.crits, ...crits], s: { ...s0.s, stars } };
    return finish(q, st, st, [], [], true, mcCombat, 10, constants);
  };
  const hits = altria.cardHits!;
  it('the cards drop stars for the next turn', () => {
    expect(cards(solo()).st.s.starsNext).toBe(Math.floor(hits.buster! * (0.2 + 0.25 + 0.3)));
    expect(cards(solo({ cards: Array(5).fill('quick') })).st.s.starsNext).toBe(Math.floor(hits.quick! * (0.9 + 1.4 + 1.9)));
    expect(cards(solo({ cards: Array(5).fill('quick') }), 0, { serverMod: { tdRate: 1000, tdAttackRate: 1000, starRate: -50 } }).st.s.starsNext).toBe(Math.floor(hits.quick! * (0.85 + 1.35 + 1.85)));
  });
  it('ten stars a card are a sure critical: twice the damage, and the critical damage up on top; the Extra attack is never one', () => {
    const base = cards(solo()).turn.cards, full = cards(solo(), 50).turn.cards, up = cards(solo(), 50, {}, [{ key: 'A', value: 500, until: 0 }]).turn.cards, half = cards(solo(), 25).turn.cards;
    // three Busters, the first 50% for all: the cards; the same with x2 and x2.5; the Extra attack does (1 + 0.5) x 2
    const three = (1.5 + 0.5) + (1.5 * 1.2 + 0.5) + (1.5 * 1.4 + 0.5), ex = 3;
    expect(full / base).toBeCloseTo((three * 2 + ex) / (three + ex), 3);
    expect(half / base).toBeCloseTo((three * 1.5 + ex) / (three + ex), 3);
    expect(up / base).toBeCloseTo((three * 2 * 1.5 + ex) / (three + ex), 3);
  });
  // Atlas JP, Ashiya Douman S2 (817550): critical damage +50% for evil allies (304), and +50% for chaotic ones (301).
  it('a critical damage up for allies with a trait reaches only them, one for each trait', () => {
    const up = (trait: number) => ({ funcType: 'addStateShort', funcTargetType: 'ptAll', funcTargetTeam: 'player', functvals: [{ id: trait, name: '' }], funcquestTvals: [], traitVals: [], script: {},
      buffs: [{ type: 'upCriticaldamage', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: {} }], svals: Array(10).fill({ Rate: 1000, Turn: 3, Count: -1, Value: 500 }) });
    const raw0 = { ...(kamaRaw as any), id: 9930, collectionNo: 9930, classPassive: [], appendPassive: [], skills: [{ id: 1, num: 1, priority: 1, coolDown: Array(10).fill(7), functions: [up(304), up(301)], script: {} }] };
    const giver = { ...(compactServant(raw0) as CompactServant), traits: [304, 301] }, as = (...traits: number[]) => ({ ...altria, crit: [], traits }) as CompactServant;
    const q = storyFromAtlas(raw(foe(1_000_000))), s0 = startStory(q, [member(giver, 'A'), member(as(304), 'B'), member(as(300, 303), 'C')], mcCombat, 10, constants);
    const got = move(q, s0, { kind: 'skill', unit: 'A', num: 1 }, mcCombat, 10)!.crits;
    expect(['A', 'B', 'C'].map((k) => got.reduce((n, c) => n + (c.key === k ? c.value : 0), 0))).toEqual([1000, 500, 0]);
  });
  it('a critical damage up lasts its turns', () => {
    const svt = solo({ skills: [{ num: 1, cooldown: Array(10).fill(9), effects: [], crit: [{ target: 'self', lv: [{ value: 500, turns: 2, count: -1 }] }] }] });
    const q = storyFromAtlas(raw(foe(100_000_000))), s0 = startStory(q, [member(svt, 'A')], mcCombat, 10, constants), s1 = move(q, s0, { kind: 'skill', unit: 'A', num: 1 }, mcCombat, 10)!;
    expect(s1.crits).toMatchObject([{ key: 'A', value: 500, until: 1 }]);
    const a = advance(q, finish(q, s1, s1, [], [], true, mcCombat, 10, constants), constants)!;
    expect(a.crits).toHaveLength(1);
    expect(advance(q, finish(q, a, a, [], [], true, mcCombat, 10, constants), constants)!.crits).toHaveLength(0);
  });
});

// Atlas: a debuff of Turn 3 cast on our turn counts on that turn and on the next two; one of Turn 1 on that turn only.
describe('what we put on the enemies', () => {
  const weak = (turns: number) => ({ ...altria, passives: [], npDef: 0, crit: [], cards: ['buster', 'buster', 'buster', 'buster', 'buster'], skills: [{ num: 1, cooldown: Array(10).fill(9), effects: [
    { kind: 'defDown', target: 'enemyAll', lv: Array(10).fill({ value: 200, turns, count: -1 }) },
    { kind: 'enemyStatus', target: 'enemyAll', lv: Array(10).fill({ value: 1, turns, count: -1, dot: 2000 }), buffTraits: [3005, 3026], dot: { trait: 3026 } },
  ] }] }) as CompactServant;
  /** The enemy at the start of each turn of ours, S1 used on the first. */
  const seen = (turns: number, over: object = {}, hp = 100_000_000) => {
    const q = storyFromAtlas(raw(foe(hp, over), foe(50_000_000, { deck: 'shift', npcId: 2, name: 'Second' }))), s0 = startStory(q, [member(weak(turns), 'A')], mcCombat, 10, constants);
    let at: State = move(q, s0, { kind: 'skill', unit: 'A', num: 1 }, mcCombat, 10)!;
    return [0, 1, 2].map(() => { const p = finish(q, at, at, [], [], true, mcCombat, 10, constants), left = p.turn.left[0]!.hp; at = advance(q, p, constants)!; const e = at.s.enemies[0]!; return { debuffs: e.debuffs?.map((d) => d.turns), cards: p.turn.cards, dot: Math.min(left, left - e.hp) }; });
  };
  it('a defence down and a curse last their turns', () => {
    const r = seen(3);
    expect(r.map((x) => x.debuffs)).toEqual([[2], [1], undefined]);
    expect(r.map((x) => x.dot)).toEqual([2000, 2000, 2000]);
    expect(r[1]!.cards).toBe(r[0]!.cards);
    expect(seen(1).map((x) => [x.debuffs, x.dot])).toEqual([[undefined, 2000], [undefined, 0], [undefined, 0]]);
  });
  it('it is gone with the bar, and from who can take states off itself', () => {
    expect(seen(3, { enemyScript: { shift: [2] } }, 1000)[0]!.debuffs).toBeUndefined();
    const wipe = { skills: { skill1: { coolDown: [5], functions: [{ funcType: 'subState', funcTargetType: 'self', funcTargetTeam: 'enemy', svals: [{ Rate: 1000 }], buffs: [] }] } } };
    expect(seen(3, wipe).map((x) => x.debuffs)).toEqual([undefined, undefined, undefined]);
  });
  it('a curse alone finishes nobody', () => {
    const q = storyFromAtlas(raw(foe(1_000_000))), s0 = startStory(q, [member({ ...weak(3), cards: undefined }, 'A')], mcCombat, 10, constants), s1 = move(q, s0, { kind: 'skill', unit: 'A', num: 1 }, mcCombat, 10)!;
    const low = { ...s1, foes: s1.foes.map((f) => ({ ...f, hp: 1500 })), s: { ...s1.s, enemies: s1.s.enemies.map((e) => ({ ...e, hp: 1500 })) } };
    expect(finish(q, low, low, [], [], true, mcCombat, 10, constants).foes[0]!.hp).toBe(1);
  });
});

describe('the NP of who is hit', () => {
  // npGain.defence of Altria: 300 (3%) a hit, by the enemy's serverMod.tdAttackRate; one hit for each attack (the least)
  const gauge = (mod: object) => { const q = storyFromAtlas(raw(foe(100_000_000, mod))), st = startStory(q, [member({ ...altria, passives: [], cards: undefined } as CompactServant, 'A', { append2Lv: 0 })], mcCombat, 10, constants); return finish(q, st, st, [], [], true, mcCombat, 10, constants).st.s.front[0]!.gauge; };
  it('goes up for each attack, by the class of the enemy', () => {
    expect(gauge({})).toBe(3 * 300);
    expect(gauge({ serverMod: { tdRate: 1000, tdAttackRate: 1200, starRate: 0 } })).toBe(3 * 360);
  });
});

const k0 = (constants.classAtk['saber']! / 1000) * (constants.classRel['saber']!['saber']! / 1000) * (constants.attrRel['earth']![altria.attribute]! / 1000);
describe('the enemies\' turn', () => {
  it('attack: ATK x 0.23 x class x attribute x average card, three times, shared by who is on the field', () => {
    const r = play(raw(foe(10_000_000)), [none]).turns[0]!, a = r.party!.find((p) => p.key === 'A')!;
    const c = constants, k = (c.classAtk['saber']! / 1000) * (c.classRel['saber']!['saber']! / 1000) * (c.attrRel['earth']![altria.attribute]! / 1000);
    expect(a.max - a.hp).toBeCloseTo(5000 * 0.23 * k * 1.1, -1);
  });
  it('the NP comes when the charge is full, and the charge starts again', () => {
    const r = play(raw(foe(10_000_000, { atk: 1, chargeTurn: 2, noblePhantasm: { noblePhantasmLv: 1, noblePhantasm: { card: '2', functions: [{ funcType: 'damageNp', funcTargetType: 'enemyAll', svals: [{ Value: 1000 }] }] } } })), Array(7).fill(none));
    expect(r.turns.map((t) => t.nps.length)).toEqual([0, 0, 1, 0, 0, 1, 0]);
  });
  const charging = (over: object) => raw(foe(10_000_000, { atk: 1, chargeTurn: 3, noblePhantasm: { noblePhantasmLv: 1, noblePhantasm: { card: '2', functions: [{ funcType: 'damageNp', funcTargetType: 'enemyAll', svals: [{ Value: 1000 }] }] } }, ...over }));
  const npTurns = (r: ReturnType<typeof play>) => r.turns.flatMap((t, i) => (t.nps.length ? [i + 1] : []));
  // funcType hastenNpturn: the charge goes up by Value, never over the full charge (Ivan's skill 462550: Value 1, cooldown 5 at level 10)
  it('its own skills bring the NP nearer, every time they can be ready', () => {
    const haste = { skills: { skill1: { coolDown: [5], functions: [{ funcType: 'hastenNpturn', funcTargetType: 'self', funcTargetTeam: 'playerAndEnemy', svals: [{ Value: 1 }] }] } } };
    expect(npTurns(play(charging({}), Array(9).fill(none)))).toEqual([4, 8]);
    expect(npTurns(play(charging(haste), Array(9).fill(none)))).toEqual([3, 6]);
  });
  it('we push it back (delayNpturn), unless it is immune to it', () => {
    const delayer = [member({ ...altria, skills: [{ num: 1, cooldown: Array(10).fill(9), effects: [], guard: [{ kind: 'delay', target: 'enemyAll', values: [1], turns: 0, count: -1 }] }] }, 'A'), member(castoria, 'B')];
    const s1 = { steps: [{ kind: 'skill' as const, unit: 'A', num: 1 as const }], big: true }, at = (r: RawQuest) => npTurns(play(r, [none, s1, none, none, none], delayer));
    expect(at(charging({}))).toEqual([5]);
    expect(at(charging({ classPassive: { classPassive: [{ functions: [{ funcType: 'addState', funcTargetType: 'self', funcTargetTeam: 'enemy', svals: [{ Rate: 1000 }], buffs: [{ type: 'preventDelayNpturn' }] }] }] } }))).toEqual([4]);
  });
  // an NP on everybody the first turn: chargeTurn 1 is full after one enemy turn
  const npFoe = (functions: object[], over: object = {}) => raw(foe(100_000_000, { atk: 1000, chargeTurn: 1, noblePhantasm: { noblePhantasmLv: 1, noblePhantasm: { card: '2', functions } }, ...over }));
  const dmg = (funcType = 'damageNp') => ({ funcType, funcTargetType: 'enemyAll', svals: [{ Rate: 1000, Value: 1000 }] });
  const on = (funcType: string, sval: object, over: object = {}) => ({ funcType, funcTargetType: 'enemyAll', svals: [{ Rate: 1000, ...sval }], ...over });
  /** HP lost by A on the NP's turn, with the guard put up just before; and its state at the next turn of ours. */
  const npTurn = (functions: object[], guard: Guard[] = []) => {
    const svt = { ...altria, passives: [], cards: undefined, npDef: 0, skills: [{ num: 1, cooldown: Array(10).fill(9), effects: [], guard }] } as unknown as CompactServant, q = storyFromAtlas(npFoe(functions));
    const s0 = startStory(q, [member(svt, 'A', { append2Lv: 2 })], mcCombat, 10, constants), s1 = advance(q, finish(q, s0, s0, [], [], true, mcCombat, 10, constants), constants)!;
    const s2 = move(q, s1, { kind: 'skill', unit: 'A', num: 1 }, mcCombat, 10)!, p = finish(q, s1, s2, [], [], true, mcCombat, 10, constants);
    expect(p.turn.nps).toHaveLength(1);
    return { lost: s1.bodies['A']!.hp - p.st.bodies['A']!.hp, before: s2.s.front[0]!, next: advance(q, p, constants)!, q };
  };
  const inv: Guard[] = [{ kind: 'invincible', target: 'self', values: [1], turns: 3, count: 1 }], half: Guard[] = [{ kind: 'defUp', target: 'self', values: [500], turns: 3, count: -1 }], dodge: Guard[] = [{ kind: 'evade', target: 'self', values: [1], turns: 3, count: 1 }];
  it('an NP goes through what it pierces', () => {
    const bare = npTurn([dmg()]).lost, self = (type: string) => ({ funcType: 'addStateShort', funcTargetType: 'self', svals: [{ Rate: 1000, Turn: 1 }], buffs: [{ type }] });
    expect(npTurn([dmg()], half).lost).toBeLessThan(bare * 0.6);
    // damageNpPierce: ignores the defence up (half of 1000 ATK x 0.23 x 100% x Buster 1.5), not an invincible
    expect(npTurn([dmg('damageNpPierce')], half).lost - npTurn([dmg()], half).lost).toBeCloseTo(1000 * 0.23 * 1.5 * k0 * 0.5, -1);
    expect(npTurn([dmg('damageNpPierce')], inv).lost).toBe(npTurn([dmg()], inv).lost);
    expect(npTurn([self('pierceInvincible'), dmg()], inv).lost).toBeGreaterThan(npTurn([dmg()], inv).lost);
    expect(npTurn([self('breakAvoidance'), dmg()], dodge).lost).toBeGreaterThan(npTurn([dmg()], dodge).lost);
    expect(npTurn([self('breakAvoidance'), dmg()], inv).lost).toBe(npTurn([dmg()], inv).lost);
  });
  it('a strip before the hit leaves no protection, one after it takes the rest', () => {
    const strip = on('subState', {}, { traitVals: [{ id: 3004 }] });
    expect(npTurn([strip, dmg()], inv).lost).toBe(npTurn([dmg()]).lost);
    expect(npTurn([dmg(), strip], half).next.bodies['A']!.guards).toEqual([]);
    expect(npTurn([dmg()], half).next.bodies['A']!.guards).toHaveLength(1);
    // what may fail is not counted
    expect(npTurn([on('subState', { Rate: 600 }, { traitVals: [{ id: 3004 }] }), dmg()], inv).lost).toBe(npTurn([dmg()], inv).lost);
  });
  it('a drain takes the NP away, a stun our next turn only', () => {
    const plain = npTurn([dmg()]);
    expect(plain.next.s.front[0]!.gauge).toBe(plain.before.gauge);
    expect(npTurn([dmg(), on('lossNp', { Value: 1000 })]).next.s.front[0]!.gauge).toBe(Math.max(0, plain.before.gauge - 1000));
    const st = npTurn([dmg(), on('addState', { Turn: 1 }, { buffs: [{ type: 'donotAct' }] })]);
    expect(st.next.s.front[0]!.buffs.map((b) => b.kind)).toContain('stun');
    expect(advance(st.q, finish(st.q, st.next, st.next, [], [], true, mcCombat, 10, constants), constants)!.s.front[0]!.buffs.map((b) => b.kind)).not.toContain('stun');
  });
  const shielded = (guard: Guard[]) => [member({ ...altria, skills: [{ num: 1, cooldown: Array(10).fill(5), effects: [], guard }] }, 'A'), member(castoria, 'B')];
  const first = (guard: Guard[], r = raw(foe(10_000_000))) => play(r, [{ steps: [{ kind: 'skill', unit: 'A', num: 1 }], big: true }], shielded(guard)).turns[0]!.party![0]!;
  it('invincible, defence, guts and taunt', () => {
    const hit = (x: { hp: number; max: number }) => x.max - x.hp, g = (kind: Guard['kind'], value: number, count = -1): Guard[] => [{ kind, target: 'self', values: [value], turns: 1, count }], bare = hit(first([]));
    expect(hit(first(g('invincible', 1)))).toBe(0);
    expect(hit(first(g('defUp', 500)))).toBeCloseTo(bare / 2, -1);
    expect(hit(first(g('taunt', 1)))).toBeCloseTo(bare * 2, -1);
    expect(first(g('guts', 777), raw(foe(10_000_000, { atk: 900_000 }))).hp).toBe(777);
  });
  it('who falls leaves the field, and the bench takes the place', () => {
    const t4 = [...team, member(altria, 'D')], r = play(raw(foe(10_000_000, { atk: 900_000 })), [none, none], t4);
    expect(r.turns[0]!.deaths).toEqual(['A', 'B', 'C']);
    expect(r.turns[1]!.party!.map((p) => p.key)).toEqual(['D']);
  });
});

describe('solveStory', () => {
  const ivan = storyFromAtlas(ivanRaw as unknown as RawQuest), kama = compactServant(kamaRaw);
  it('finds a win against three bars, and every line replays the same', () => {
    const strong = [member(kama, 'K', { npLv: 5, lv: 100, fou: 1000, ...ks }), member(castoria, 'C1', ks), member(castoria, 'C2', ks), member(compactServant(koyRaw), 'Y'), member(altria, 'A')];
    const r = solveStory(ivan, strong, mcCombat, 10, constants, { maxMs: 6000 });
    expect(r.solutions.length).toBeGreaterThan(0);
    for (const s of r.solutions) {
      const again = playStory(ivan, strong, mcCombat, 10, constants, s.turns);
      expect(again.won).toBe(true);
      expect(again.turns).toEqual(s.turns);
      expect(s.turns.flatMap((t) => t.breaks)).toHaveLength(2);
    }
  }, 60_000);
  it('without a win it says how far the team goes', () => {
    const r = solveStory(ivan, [member(castoria, 'B')], mcCombat, 10, constants, { maxMs: 2000 });
    expect(r.solutions).toEqual([]);
    expect(r.far).toMatchObject({ wiped: true, wave: 0 });
  }, 20_000);
  it('an easy node takes one turn for each wave, as in a 3T, and the NPs do the same damage', () => {
    const r0 = raw(foe(9000)), easy: RawQuest = { stages: [r0.stages[0]!, { wave: 2, enemies: [foe(9000)] }] }, r = solveStory(storyFromAtlas(easy), team, mcCombat, 10, constants, { maxMs: 3000 });
    expect(r.solutions[0]!.turns).toHaveLength(2);
    const one = questFromAtlas(raw(foe(1_000_000))), sim = simulate(team, mcCombat, 10, one, constants, [np.steps]), x = play(raw(foe(1_000_000)), [np]).turns[0]!;
    expect(sim.ok).toBe(false);
    let hp = 0;
    simulate(team, mcCombat, 10, one, constants, [np.steps], (s) => { hp = s.enemies[0]!.hp; });
    expect(x.left[0]!.hp).toBe(hp - x.cards);
  }, 20_000);
  it('the worker tries every team and says which one went furthest', async () => {
    const out: OutMsg[] = [], weak = [member(castoria, 'B')];
    await handleMessage({ type: 'solve', id: 7, payload: { kind: 'story', story: storyFromAtlas(raw(foe(9000))), teams: [weak, team], mc: mcCombat, mcLv: 10, constants, maxMs: 3000 } }, (m) => out.push(m));
    expect(out.some((m) => m.type === 'story' && m.team.join() === 'A,B,C')).toBe(true);
    expect(out.at(-1)).toMatchObject({ type: 'storyDone', id: 7 });
  }, 20_000);
});
