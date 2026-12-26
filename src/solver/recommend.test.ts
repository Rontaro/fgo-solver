import { describe, it, expect } from 'vitest';
import type { CompactServant, Effect } from '../data/types';
import type { Quest } from '../engine/state';
import { altria, castoria, siegfried, mcCombat, constants, member } from '../engine/test-helpers';
import { classAdvantage, recommend } from './recommend';

const enemy = (hp: number, className: string) => ({ hp, className, attribute: 'earth', traits: [], tdRate: 1000 });
const node = (cls: string, counts = [3, 1, 3]): Quest => ({ waves: counts.map((n) => Array.from({ length: n }, () => enemy(60_000, cls))) });
const effect = (kind: Effect['kind'], value: number): Effect => ({ kind, target: 'ptOne', lv: Array.from({ length: 10 }, () => ({ value, turns: 3, count: -1 })) });
const as = (no: number, over: Partial<CompactServant>, base: CompactServant = siegfried) => member({ ...base, id: no, collectionNo: no, unsupported: [], ...over } as CompactServant, `r${no}`);
const helper = (no: number, effects: Effect[]) => as(no, { passives: [], np: null, skills: effects.map((e, i) => ({ num: i + 1, cooldown: Array(10).fill(7), effects: [e] })) as CompactServant['skills'] }, castoria);

const saber = as(1, {}), lancer = as(2, { className: 'lancer' }), archer = as(3, { className: 'archer' });
const single = as(4, { np: { ...altria.np!, aoe: false } });
const weak = helper(5, [effect('atkUp', 100)]), strong = helper(6, [effect('atkUp', 500), effect('gainNp', 5000)]);
const ask = (quest: Quest, team = [] as (typeof saber)[]) => recommend({ pool: [weak, archer, lancer, single, saber, strong], team, mc: mcCombat, mcLv: 10, quest, constants });

describe('recommend', () => {
  it('puts the attackers with the class advantage on the node first', () => {
    expect(ask(node('lancer')).attackers[0]).toBe(1);
    expect(ask(node('archer')).attackers[0]).toBe(2);
    expect(ask(node('saber')).attackers[0]).toBe(3);
  });
  it('tells the class advantage of each attacker, not of who has no damaging NP', () => {
    const { classRel } = ask(node('lancer'));
    expect([classRel.get(1), classRel.get(3), classRel.has(6)]).toEqual([2, 0.5, false]);
    expect(classAdvantage('saber', { waves: [[enemy(100, 'lancer')], [enemy(300, 'archer')]] }, constants)).toBeCloseTo((2 + 3 * 0.5) / 4);
  });
  it('puts the support that gives most first, for the attacker of the team too', () => {
    expect(ask(node('lancer')).supports).toEqual([6, 5]);
    expect(ask(node('lancer'), [saber]).supports).toEqual([6, 5]);
  });
  it('proposes a single-target NP only where a wave has one enemy', () => {
    expect(ask(node('lancer', [3, 2, 3])).attackers).not.toContain(4);
    expect(ask(node('lancer', [1, 1, 1])).attackers).toContain(4);
  });
  it('has something to say about an empty roster', () => {
    expect(recommend({ pool: [], team: [], mc: mcCombat, mcLv: 10, quest: node('saber'), constants })).toEqual({ attackers: [], supports: [], classRel: new Map() });
  });
});
