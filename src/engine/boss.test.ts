import { describe, expect, it } from 'vitest';
import { bossTurns, mostTurns } from './boss';
import { questFromAtlas, type RawQuest, type RawSkill } from './quest';

const raid = (hp: number, skill1: RawSkill = { functions: [] }): RawQuest => ({
  stages: [{ wave: 1, enemies: [{ deck: 'enemy', deckId: 1, name: 'Boss', hp, svt: { className: 'avenger', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 }, skills: { skill1 } }] }],
});
const self = (type: string, Value: number): RawSkill => ({ functions: [{ funcType: 'addState', funcTargetType: 'self', buffs: [{ type }], svals: [{ Value }] }] });
const hps = (q: RawQuest) => questFromAtlas(q).waves.map((w) => w[0]!.hp);

describe('a raid boss over several turns', () => {
  it('as many turns as its HP ask, whose parts make the whole; the user may choose others', () => {
    expect([300_000, 500_000, 1_500_000].map((hp) => bossTurns(raid(hp)).stages.length)).toEqual([1, 2, 3]);
    const q = bossTurns(raid(1_500_000));
    expect(hps(q).reduce((a, b) => a + b)).toBeGreaterThanOrEqual(1_500_000);
    expect(hps(q).reduce((a, b) => a + b)).toBeLessThan(1_500_010);
    expect(q.stages.map((s) => s.round)).toEqual([undefined, true, true]);
    expect(hps(bossTurns(q, 1))).toEqual([1_500_000]);
    expect(bossTurns(bossTurns(q, 2), 3)).toEqual(q);
  });
  it('overkill counts on all the HP it has left', () => {
    expect(questFromAtlas(bossTurns(raid(1_000_000), 3)).waves.map((w) => w[0]!.full)).toEqual([1_000_000, 700_000, 370_000]);
  });
  it('what it may heal or add to its defence comes before the next turns', () => {
    const heal: RawSkill = { functions: [{ funcType: 'gainHp', funcTargetType: 'self', svals: [{ Value: 10_000 }] }] };
    expect(hps(bossTurns(raid(1_000_000, heal), 2))).toEqual([450_000, 560_000]);
    expect(questFromAtlas(bossTurns(raid(1_000_000, self('upDefence', 200)), 3)).waves.map((w) => w[0]!.defUp ?? 0)).toEqual([0, 200, 400]);
  });
  it('one that may evade between turns, or a quest with more waves, stays as it is', () => {
    expect(mostTurns(raid(1_500_000, self('avoidance', 1)))).toBe(1);
    expect(bossTurns(raid(1_500_000, self('avoidance', 1))).stages.length).toBe(1);
    const two = { stages: [raid(500_000).stages[0]!, { ...raid(500_000).stages[0]!, wave: 2 }] };
    expect(bossTurns(two)).toBe(two);
  });
});
