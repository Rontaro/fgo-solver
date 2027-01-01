import { describe, expect, it } from 'vitest';
import ivanRaw from '../../test/fixtures/quest-ivan.json';
import koyRaw from '../../test/fixtures/koyanskaya-light.json';
import kamaRaw from '../../test/fixtures/kama.json';
import { compactServant } from '../data/compact';
import type { Guard } from '../data/types';
import { questFromAtlas, type RawEnemy, type RawQuest } from '../engine/quest';
import { storyFromAtlas } from '../engine/story';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { simulate } from './solve';
import { playStory, solveStory } from './story';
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
