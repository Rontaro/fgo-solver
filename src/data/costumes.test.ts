/*
 * Mash's three kits. Numbers from Atlas Academy JP: servant 800100 (skillSvts / npSvts with equipWithTargetCostume 12-20, the
 * ATK of the Paladin 1,674-10,835 as a 5-star with growth curve 5, as Artoria's), NPs 800107 (shield: ATK +30% for 3 turns,
 * S2 cut by 5, her NP turned into a Buster for 3 turns) and 800108 (400-600% by overcharge at NP1, x2 on the threats to
 * humanity, 1172), skill 2477450 (S2 with the sword: NP damage +100%, 4% of gauge a star, up to 50, all spent).
 */
import { describe, expect, it } from 'vitest';
import mashRaw from '../../test/fixtures/jp-mash.json';
import swordS2 from '../../test/fixtures/skill-2477450.json';
import altriaRaw from '../../test/fixtures/jp-altria.json';
import { fireNp } from '../engine/np';
import { endTurn, initBattle, nextWave, useSkill, type Quest } from '../engine/state';
import { altria, constants, mcCombat } from '../engine/test-helpers';
import { solve } from '../solver/solve';
import { lookName } from '../solverui/TeamBuilder';
import { ownedToMember } from '../solverui/members';
import { compactServant } from './compact';
import { costumed, inCostume, rankedIds, undressed } from './costumes';
import { inForm } from './forms';
import type { Effect } from './types';

const triggers = new Map([[2477450, swordS2 as any]]);
const mash = compactServant(mashRaw, triggers, undefined, new Map([[100100, altriaRaw as any]]));
const own = { collectionNo: 1, lv: 90, npLv: 1, skillLv: [10, 10, 10] as [number, number, number], append2Lv: 0, fou: 0 };
const wearing = (look?: number) => ownedToMember(own, mash, 'mash', undefined, undefined, look);
const gives = (es: readonly Effect[]) => es.filter((e) => e.kind === 'gainNp' || e.kind === 'atkUp' || e.kind === 'cardUp').map((e) => [e.kind, e.target, e.lv.at(-1)!.value]);
const foe = (hp: number) => ({ hp, className: 'berserker', attribute: 'human', traits: [] as number[], tdRate: 1000 });
const waves = (...hp: number[]): Quest => ({ waves: hp.map((h) => [foe(h)]) });

describe('Mash: a kit for each costume', () => {
  it('her ascensions have the shield, the Ortinax and the Paladin their own skills and NP', () => {
    expect([mash.np, mash.npId, mash.skills.map((k) => gives(k.effects))]).toEqual([null, 800104, [[], [['gainNp', 'ptOne', 2000]], []]]);
    const ortinax = inCostume(mash, 800150), paladin = inCostume(mash, 800190);
    expect([ortinax.npId, ortinax.skills.map((k) => gives(k.effects))]).toEqual([800106, [[['cardUp', 'self', 1000]], [['gainNp', 'self', 2000]], []]]);
    expect(paladin.skills.map((k) => gives(k.effects))).toEqual([[['gainNp', 'ptAll', 2000], ['atkUp', 'self', 300]], [['gainNp', 'ptOne', 3000]], []]);
    expect([mash.atkGrowth[69], paladin.atkGrowth[0], paladin.atkGrowth[89], paladin.npId]).toEqual([7815, 1674, 10835, 800107]);
    expect(inCostume(mash, undefined)).toBe(mash);
    expect(inCostume(mash, 800130)).toBe(mash); // swimsuit: looks only
    expect(rankedIds(mashRaw)).toEqual([2477450]);
    const t = { lookArt: String, lookCostume: (n: number) => `Costume ${n}` };
    expect(mash.looks!.filter((l) => l.kit).map((l) => lookName(l, mash.looks!, t).replace(/Costume \d+ /, ''))).toEqual(['(Ortinax)', '(Ortinax)', '(Ortinax)', '(Paladin)', '(Paladin)', '(Paladin)']);
  });
  it('the last ascensions are the kit without a choice, the first ones a look of their own (Elisabeth #457, NPs 306204 and 306201)', () => {
    const at = (id: number, priority: number, ...limits: number[]) => ({ ...(altriaRaw as any).noblePhantasms[0], id, priority, npSvts: [{ svtId: 306200, priority, releaseConditions: limits.map((condNum) => ({ condType: 'equipWithTargetCostume', condTargetId: 306200, condNum })) }] });
    const ids = (raw: any) => raw.noblePhantasms.map((n: any) => n.id), eli = { ...(altriaRaw as any), id: 306200, noblePhantasms: [at(306201, 103), at(306204, 104, 3)] };
    expect([ids(undressed(eli)), costumed(eli).map((x) => [x.look, ids(x.raw)])]).toEqual([[306201, 306204], [[{ ids: [0, 1, 2] }, [306201]]]]);
    const svt = compactServant(eli);
    expect([svt.npId, inCostume(svt, 0).npId, inCostume(svt, 3).npId]).toEqual([306204, 306201, 306204]);
  });
  it('everybody else is as before', () => {
    expect(undressed(altriaRaw)).toBe(altriaRaw);
    expect(costumed(altriaRaw)).toEqual([]);
  });
  it('Paladin: the shield first, then the sword for 3 turns, and back', () => {
    const q = waves(1e9, 1e9, 1e9, 1e9);
    let s = initBattle([{ ...wearing(800190), ce: null }], mcCombat, 10, q, constants);
    const won = () => { s = nextWave(endTurn({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) }), q, constants); };
    const full = () => { s = { ...s, front: s.front.map((u) => u && { ...u, gauge: 10000 }) }; };
    const me = () => s.front[0]!;
    full();
    s = useSkill(s, 'mash', 2, 'mash');
    expect(me().cd[1]).toBe(8);
    s = fireNp(s, 'mash').state;
    // Cut by 5; ATK +30% for the party.
    expect([me().svt.form, me().svt.np!.card, me().cd[1], s.enemies[0]!.hp]).toEqual(['high', 'buster', 3, 1e9]);
    for (const turn of [1, 2]) {
      won();
      expect([turn, me().svt.form]).toEqual([turn, 'high']);
    }
    // The ranked S2, 30 stars on hand: NP damage +100% and 30 x 4% of gauge, all of them spent.
    s = useSkill({ ...s, stars: 30, front: s.front.map((u) => u && { ...u, gauge: 0, cd: [0, 0, 0] as const }) }, 'mash', 2);
    expect([me().gauge, s.stars]).toEqual([10000, 0]); // 120%: NP1 holds 100%
    expect(useSkill({ ...s, stars: 10, front: s.front.map((u) => u && { ...u, gauge: 0, cd: [0, 0, 0] as const }) }, 'mash', 2).front[0]!.gauge).toBe(4000);
    // 10,835 x 0.23 x 400% x 1.5 (Buster) x 1.2 (its own card up) x 1.3 (ATK, the shield's) x 2 (NP damage) x 0.9 (lowest roll) x 1.1 (earth on human).
    s = fireNp(s, 'mash').state;
    expect((1e9 - s.enemies[0]!.hp) / (10835 * 0.23 * 4 * 1.5 * 1.2 * 2)).toBeCloseTo(1.3 * 0.9 * 1.1, 3);
    won();
    expect(me().svt.form).toBe('low');
  });
  it('the solver fires the shield and then the sword', () => {
    const all = (value: number, target: Effect['target']): Effect => ({ kind: 'gainNp', target, lv: Array(10).fill({ value, turns: -1, count: -1 }) }), start = all(10000, 'self');
    const p = wearing(800190), me = { ...p, svt: { ...p.svt, passives: [start], skills: [] } }, ally = { ...ownedToMember({ ...own, collectionNo: 2 }, altria, 'a'), svt: { ...altria, passives: [start], skills: [{ num: 1 as const, cooldown: Array(10).fill(9), effects: [all(10000, 'ptOther')] }] } };
    for (const prune of [true, false]) {
      const r = solve([me, ally], { ...mcCombat, skills: [] }, 10, waves(20_000, 40_000), constants, { maxMs: 8000, maxSolutions: 1, prune });
      expect(r.solutions[0]?.turns.map((t) => t.filter((x) => x.kind === 'np').map((x) => x.unit)), `${prune}`).toEqual([['mash', 'a'], ['mash']]);
    }
    expect(inForm(me.svt, 'high').np!.seTraits).toEqual([1172]);
  });
});
