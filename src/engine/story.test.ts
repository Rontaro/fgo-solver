import { describe, expect, it } from 'vitest';
import ivanRaw from '../../test/fixtures/quest-ivan.json';
import altriaRaw from '../../test/fixtures/altria.json';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import { guardsOf } from '../data/guard';
import { questFromAtlas, type RawEnemy, type RawQuest } from './quest';
import { barsIn, hpAt, memberHp, storyFromAtlas } from './story';
import { altria, castoria, member, prisonRuinsRaw } from './test-helpers';

const ivan = ivanRaw as unknown as RawQuest;

describe('a quest as a long battle', () => {
  it('Ivan the Terrible (Lostbelt 1): three bars, in the order of enemyScript.shift', () => {
    const q = storyFromAtlas(ivan), [foe] = q.waves[0]!.foes;
    expect(barsIn(ivan)).toBe(3);
    expect(foe!.bars.map((b) => [b.enemy.hp, b.atk])).toEqual([[245005, 11000], [309229, 12000], [356803, 12500]]);
    expect(foe!.bars[0]).toMatchObject({ crit: 150, charge: 5, acts: 3, np: { aoe: true, mult: 5000 } });
    // his third skill, Emergency Prerogative A (464550, invincible), is there on every bar
    expect(foe!.bars.map((b) => b.why?.what)).toEqual(['invincible', 'invincible', 'invincible']);
    expect(q.waves[0]!.field).toEqual([-1, 0, -1]);
  });
  it('the same quest is still refused as a 3T', () => expect(() => questFromAtlas(ivan)).toThrow(/shift deck/));
  it('a bar whose enemy is not in the data is left out; no enemies at all is an error', () => {
    const st = ivan.stages[0]!;
    expect(storyFromAtlas({ ...ivan, stages: [{ ...st, enemies: st.enemies.slice(0, 2) }] }).waves[0]!.foes[0]!.bars).toHaveLength(2);
    expect(() => storyFromAtlas({ ...ivan, stages: [{ ...st, enemies: [] }] })).toThrow(/no enemy data/);
  });
  it('an ordinary node has one bar for each enemy, and says what is left out', () => {
    const q = storyFromAtlas(prisonRuinsRaw);
    expect(q.waves.map((w) => w.foes.length)).toEqual(prisonRuinsRaw.stages.map((s) => s.enemies.length));
    expect(q.waves.flatMap((w) => w.foes.flatMap((f) => f.bars.length)).every((n) => n === 1)).toBe(true);
    const call = { ...ivan, stages: [{ ...ivan.stages[0]!, turn: 10, enemies: [...ivan.stages[0]!.enemies, { ...ivan.stages[0]!.enemies[0]!, deck: 'call' } as RawEnemy] }] };
    expect(storyFromAtlas(call).notes).toEqual([{ what: 'call' }, { what: 'turns', n: 10 }]);
  });
  it('the waves as Atlas gives them win over the ones cut for a 3T', () => {
    expect(storyFromAtlas({ ...ivan, whole: ivan.stages, stages: [] }).waves).toHaveLength(1);
  });
  it('the skills an AI casts count among what the enemy may do', () => {
    const st = ivan.stages[0]!, up = { functions: [{ funcType: 'addState', funcTargetType: 'self', buffs: [{ type: 'upDefence' }], svals: [{ Value: 300 }] }] };
    const q = storyFromAtlas({ ...ivan, stages: [{ ...st, enemies: st.enemies.map((e, i) => (i === 1 ? { ...e, aiSkills: [up] } : e)) }] });
    expect(q.waves[0]!.foes[0]!.bars.map((b) => b.after.defUp)).toEqual([0, 300, 0]);
  });
});

describe('what keeps the party alive', () => {
  it('HP by level, from the ATK curve, as Atlas has it', () => {
    const real = (altriaRaw as unknown as { hpGrowth: number[] }).hpGrowth, svt = compactServant(altriaRaw);
    for (const lv of [1, 50, 80, 90, 100]) expect(Math.abs(hpAt(svt, lv) - real[lv - 1]!)).toBeLessThan(real[lv - 1]! * 0.005);
    expect(memberHp(member(altria, 'A', { hp: 5000 }))).toBe(5000);
  });
  it('Castoria: invincible on one (skill 3), and on everybody once (NP)', () => {
    expect(castoria.skills[2]!.guard).toEqual([{ kind: 'invincible', target: 'ptOne', values: [1], turns: 1, count: -1 }]);
    expect(castoria.supportNp!.guard).toEqual([{ kind: 'invincible', target: 'ptAll', values: [1], turns: 3, count: 1 }]);
    expect(compactServant(castoriaRaw).skills[0]!.guard).toBeUndefined();
  });
  it('chances, conditions and effects for the enemy side are left out', () => {
    const f = (over: object) => ({ funcType: 'addState', funcTargetType: 'self', buffs: [{ type: 'guts' }], svals: [{ Rate: 1000, Turn: 3, Count: 1, Value: 1000 }], ...over });
    expect(guardsOf([f({})])).toEqual([{ kind: 'guts', target: 'self', values: [1000], turns: 3, count: 1 }]);
    expect(guardsOf([f({ svals: [{ Rate: 500, Turn: 3, Count: 1, Value: 1000 }] }), f({ funcTargetTeam: 'enemy' }), f({ functvals: [{ id: 1 }] }), f({ buffs: [{ type: 'guts', ckSelfIndv: [{ id: 1 }] }] })])).toEqual([]);
  });
});
