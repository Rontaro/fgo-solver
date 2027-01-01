import { describe, expect, it } from 'vitest';
import ivanRaw from '../../test/fixtures/quest-ivan.json';
import type { Guard } from '../data/types';
import type { RawQuest } from '../engine/quest';
import { storyFromAtlas } from '../engine/story';
import { altria, castoria, constants, mcCombat, member } from '../engine/test-helpers';
import { startStory } from './story';
import { npThreat, plainHit } from './story-threat';

// Ivan, first bar: ATK 11000, NP every 5 turns, on everybody, 5000 permille (Atlas NA quest 3000124/2)
const ivan = storyFromAtlas(ivanRaw as unknown as RawQuest), bar = ivan.waves[0]!.foes[0]!.bars[0]!;
const bare = { ...altria, skills: [] }, other = { ...castoria, skills: [], supportNp: undefined, np: null };
const guard = (target: Guard['target']): Guard[] => [{ kind: 'invincible', target, values: [1], turns: 1, count: -1 }];
const withSkill = (target: Guard['target']) => ({ ...bare, skills: [{ num: 1 as const, cooldown: Array(10).fill(8), effects: [], guard: guard(target) }] });
function threat(svt: typeof altria, charge: number, cd = 0, on = bar) {
  const st = startStory(ivan, [member(svt, 'A'), member(other, 'B')], mcCombat, 10, constants);
  const s = { ...st.s, front: st.s.front.map((u) => (u?.key === 'A' ? { ...u, cd: [cd, 0, 0] as [number, number, number] } : u)) };
  return npThreat([{ bar: on, charge, acted: 1, atkMod: 0 }], s, st.bodies, constants);
}

describe('the enemy NP about to come', () => {
  it('ATK x 0.23 x class x attribute x NP: what it takes off each servant, 1 at most', () => {
    const st = startStory(ivan, [member(bare, 'A')], mcCombat, 10, constants), u = st.s.front[0]!;
    const k = (constants.classAtk['rider']! / 1000) * (constants.classRel['rider']![altria.className]! / 1000) * (constants.attrRel[bar.enemy.attribute]![altria.attribute]! / 1000);
    expect(plainHit(bar, u, constants, 0)).toBeCloseTo(11000 * 0.23 * k, 3);
    expect(threat(bare, 5)).toBeGreaterThan(Math.min(1, 11000 * 0.23 * k * 5 / st.bodies['A']!.hp) - 1e-9);
  });
  it('counts on the last two turns only, half as much on the first of them', () => {
    expect(threat(bare, 3)).toBe(0);
    expect(threat(bare, 4)).toBeCloseTo(threat(bare, 5) / 2, 9);
  });
  it('an invincible that will be ready in time covers who it can reach', () => {
    const all = threat(bare, 5);
    expect(threat(withSkill('ptAll'), 5)).toBe(0);
    expect(threat(withSkill('self'), 5)).toBeLessThan(all);
    expect(threat(withSkill('ptOne'), 5)).toBeLessThan(all);
    // still recharging when the NP comes: no use
    expect(threat(withSkill('ptAll'), 5, 1)).toBe(0);
    expect(threat(withSkill('ptAll'), 5, 2)).toBe(all);
  });
  it('a skill of its own that brings the NP nearer counts: Ivan has one (462550)', () => {
    expect(bar.haste).toEqual([{ by: 1, every: 5 }]);
    // ready again at its next turn: 4 of 5, and the NP comes now
    expect(threat(bare, 4, 0, { ...bar, haste: [{ by: 1, every: 1 }] })).toBe(threat(bare, 5));
  });
});
