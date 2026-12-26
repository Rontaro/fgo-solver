import { describe, expect, it } from 'vitest';
import { affinity } from './state';
import { questFromAtlas, UnsupportedQuestError, type RawFunc, type RawQuest } from './quest';
import type { CompactServant, Constants } from '../data/types';

const raid = (className: string, functions: RawFunc[]): RawQuest => ({
  flags: ['raid'], stages: [{ wave: 1, enemies: [{ deck: 'enemy', deckId: 1, name: 'Boss', hp: 300_000, svt: { className, attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 }, classPassive: { addPassive: [{ name: 'p', functions }] } }] }],
});
const self = (type: string, extra: object = {}, Value?: number): RawFunc => ({ funcType: 'addState', funcTargetType: 'self', buffs: [{ type, ...extra }], svals: [{ Value }] });
const rel = (type: string) => self('overwriteClassRelation', { script: { relationId: { atkSide: {}, defSide: { pretender: { avenger: { damageRate: 2000, type } } } } } });

describe('raid bosses', () => {
  it('King Santa Neco-Arc takes double from Pretenders, the others as usual', () => {
    const boss = questFromAtlas(raid('avenger', [rel('overwriteForce')])).waves[0]![0]!;
    const c = { classAtk: { pretender: 1000, ruler: 1100 }, classRel: { pretender: { avenger: 1000 }, ruler: { avenger: 500 } }, attrRel: { earth: { earth: 1000 } } } as Constants;
    const by = (className: string) => affinity(c, { className, attribute: 'earth' } as CompactServant, boss).triangle;
    expect([by('pretender'), by('ruler')]).toEqual([2000, 500]);
  });
  it('a class relation that is not a plain overwrite stays unsupported', () => {
    expect(() => questFromAtlas(raid('avenger', [rel('overwriteMoreThanTarget')]))).toThrow(UnsupportedQuestError);
    expect(() => questFromAtlas(raid('avenger', [self('overwriteClassRelation')]))).toThrow(UnsupportedQuestError);
  });
  it('Neko 108 heals when hit: more HP to take off; an unknown trigger stays unsupported', () => {
    const q = questFromAtlas(raid('alterEgo', [self('damageFunction', {}, 94138940), self('entryFunction', {}, 94138999)]));
    expect(q.waves[0]![0]!.hp).toBe(300_000 + 3 * 2024);
    expect(() => questFromAtlas(raid('alterEgo', [self('damageFunction', {}, 1)]))).toThrow(UnsupportedQuestError);
  });
});
