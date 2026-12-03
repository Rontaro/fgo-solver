// Star-cost skill options (Skill.starOption) and the star counter
// (BattleState.stars). Kukulcan (NA 2501100): S1 / S3 may expend 10 C. Stars
// for ATK +30% / NP damage +30% on herself; her passive gives 10 stars at each
// turn end and her NP 30 stars. NA quest 93031314 phase 3, "Abandoned Water
// City" (Calakmul): with two Koyanskaya of Light and Oberon, the 3T needs the
// stars (checked by hand: without the options the best line falls ~15% short
// on the wave 3 boss).
import { describe, it, expect } from 'vitest';
import kukuRaw from '../../test/fixtures/kukulcan.json';
import koyRaw from '../../test/fixtures/koyanskaya-light.json';
import obRaw from '../../test/fixtures/oberon.json';
import cradleRaw from '../../test/fixtures/cradle-song.json';
import questRaw from '../../test/fixtures/quest-calakmul.json';
import skill966533 from '../../test/fixtures/skill-966533.json';
import skill966456 from '../../test/fixtures/skill-966456.json';
import skill966458 from '../../test/fixtures/skill-966458.json';
import { compactServant, compactCE } from '../data/compact';
import type { CompactServant } from '../data/types';
import { questFromAtlas, type RawQuest } from './quest';
import { initBattle, useSkill, endTurn, nextWave, type BattleState } from './state';
import { fireNp } from './np';
import { constants, member, mcCombat } from './test-helpers';
import { solve, replay } from '../solver/solve';

const triggers = new Map<number, any>([skill966533, skill966456, skill966458].map((k: any) => [k.id, k]));
const kuku = compactServant(kukuRaw as any, triggers);
const koy = compactServant(koyRaw as any, triggers);
const ob = compactServant(obRaw as any, triggers);
const cradle = compactCE(cradleRaw as any);
const quest = questFromAtlas(questRaw as unknown as RawQuest);
const lv10 = (e: { lv: { value: number }[] }) => e.lv[9].value;
/** Kukulcan without her star options (the model before they were read). */
const noOptions: CompactServant = { ...kuku, skills: kuku.skills.map(({ starOption: _o, ...k }) => k) };
const team = (k = kuku) => [
  member(k, 'kuku', { ce: cradle, ceLv: 1, ceMlb: true }),
  member(koy, 'koy2', { fou: 1000 }), member(koy, 'koy3', { fou: 1000 }), member(ob, 'ob', { fou: 1000 }),
];

describe('star-cost skill options (Kukulcan)', () => {
  it('compacts the options, her star regeneration and her NP stars', () => {
    expect(kuku.unsupported).toEqual([]);
    const [s1, s2, s3] = kuku.skills;
    expect(s1.starOption!.cost).toBe(10);
    expect(s1.starOption!.effects.map((e) => [e.kind, e.target, lv10(e)])).toEqual([['atkUp', 'self', 300]]);
    // S2's option is evade + sure hit only: nothing modelled, but the choice is kept.
    expect(s2.starOption).toEqual({ cost: 10, effects: [] });
    expect(s3.starOption!.effects.map((e) => [e.kind, e.target, lv10(e)])).toEqual([['npDmgUp', 'self', 300]]);
    // The base effects do not include the option's.
    expect(s1.effects.map((e) => e.kind)).toEqual(['atkUp']);
    expect(kuku.passives.filter((e) => e.kind === 'regainStar').map((e) => e.lv[0].value)).toEqual([10]);
    expect(kuku.np!.extra.filter((e) => e.kind === 'gainStar').map((e) => e.lv[0].value)).toEqual([30]);
  });

  it('stars: none on turn 1, the NP and the passive fill the next hand, an option spends them', () => {
    let s: BattleState = initBattle(team(), mcCombat, 10, quest, constants);
    expect(s.stars).toBe(0);
    expect(() => useSkill(s, 'kuku', 1, undefined, true)).toThrow(/not enough stars/);
    s = useSkill(s, 'kuku', 2, 'kuku');
    s = fireNp(s, 'kuku').state;
    expect([s.stars, s.starsNext]).toEqual([0, 30]);
    s = nextWave(endTurn(s), quest, constants);
    expect([s.stars, s.starsNext]).toEqual([40, 0]); // NP 30 + passive 10
    const atk = (x: BattleState) => x.front[0]!.buffs.filter((b) => b.kind === 'atkUp').map((b) => b.value);
    const plain = useSkill(s, 'kuku', 1);
    const opt = useSkill(s, 'kuku', 1, undefined, true);
    expect(plain.stars).toBe(40);
    expect(opt.stars).toBe(30);
    expect(atk(opt).length).toBe(atk(plain).length + 1);
    expect(atk(opt)).toContain(300);
    // Oberon's S2 gives 20 stars to the hand at once.
    const swapped: BattleState = { ...s, front: [s.front[0], s.front[1], s.back[0]], back: [s.front[2]!] };
    expect(useSkill(swapped, 'ob', 2, 'kuku').stars).toBe(60);
  });

  it('solver: no 3T without the options, a 3T with them that spends stars from turn 2 on', () => {
    expect(solve(team(noOptions), mcCombat, 10, quest, constants, { maxMs: 60_000 }).solutions).toEqual([]);
    const r = solve(team(), mcCombat, 10, quest, constants, { maxMs: 60_000, maxSolutions: 1 });
    expect(r.solutions).toHaveLength(1);
    const sol = r.solutions[0];
    expect(replay(team(), mcCombat, 10, quest, constants, sol)).toHaveLength(3);
    expect(sol.turns[0].some((x) => x.opt)).toBe(false);
    expect(sol.turns.flat().some((x) => x.opt)).toBe(true);
  }, 150_000);
});
