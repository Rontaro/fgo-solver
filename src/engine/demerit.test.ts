// Demerits on our side: NP / skill seals, stun (cooldowns stop), ATK down.
import { describe, it, expect } from 'vitest';
import kamaRaw from '../../test/fixtures/jp-kama-avenger.json';
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant, Effect } from '../data/types';
import { altria, constants, member, mcCombat, prisonRuins } from './test-helpers';
import { endTurn, initBattle, useSkill, type BattleState } from './state';
import { fireNp } from './np';

const lv = (value: number, turns: number) => Array.from({ length: 10 }, () => ({ value, turns, count: -1 }));
const withS1 = (...effects: Effect[]): CompactServant =>
  ({ ...altria, skills: [{ num: 1, cooldown: Array(10).fill(3), effects }, ...altria.skills.filter((k) => k.num !== 1)] });
const start = (svt: CompactServant): BattleState => {
  const s = initBattle([member(svt, 'a', { npLv: 5 })], mcCombat, 10, prisonRuins, constants);
  return { ...s, front: s.front.map((u) => (u ? { ...u, gauge: 10000 } : u)) };
};
const unit = (s: BattleState) => s.front[0]!;

/*
 * Atlas Academy JP. Amor (Caren) 901100, passive 845650: ATK +20% while she has a debuff (upAtk, INDIVIDUALITIE 3005). An
 * Avenger's class passive (Kama 169450) lowers the debuff resistance of ptOtherFull: the others, the back line too.
 * 28 teams of Chaldea's Laplace we replay clear only with it, most with Angra Mainyu on the bench (14049, 15793).
 */
describe('a debuff that an Avenger gives from the bench', () => {
  const up = { funcType: 'addStateShort', funcTargetType: 'self', funcTargetTeam: 'player', functvals: [], funcquestTvals: [], traitVals: [], script: {},
    buffs: [{ type: 'upAtk', buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: [], tvals: [], script: { INDIVIDUALITIE: { id: 3005, name: 'buffNegativeEffect' } } }], svals: Array(10).fill({ Rate: 1000, Turn: -1, Count: -1, Value: 200 }) };
  const caren = { ...(compactServant({ ...(castoriaRaw as any), id: 9931, collectionNo: 9931, appendPassive: [], classPassive: [{ id: 845650, name: 'p', functions: [up] }], skills: [], noblePhantasms: [] } as any) as CompactServant), np: altria.np, traits: altria.traits };
  const kama = compactServant(kamaRaw as any) as CompactServant;
  const first = (...rest: CompactServant[]) => initBattle([member(caren, 'a', { npLv: 5, append2Lv: 0, fou: 0 }), ...rest.map((x, i) => member(x, `m${i}`, { append2Lv: 0 }))], mcCombat, 10, prisonRuins, constants);
  const dmg = (s: BattleState) => { const at = { ...s, front: s.front.map((u) => (u ? { ...u, gauge: 10000 } : u)) }; return s.enemies[0]!.hp - fireNp(at, 'a').state.enemies[0]!.hp; };
  it('reaches her, and turns on the ATK she has for it', () => {
    const big = (s: BattleState): BattleState => ({ ...s, enemies: s.enemies.map((e) => ({ ...e, hp: 1e9 })) });
    const none = dmg(big(first(altria, altria, altria))), bench = dmg(big(first(altria, altria, kama))), field = dmg(big(first(kama, altria, altria)));
    expect(bench).toBe(field);
    expect(bench / none).toBeCloseTo(1.2, 4);
  });
});

describe('demerits', () => {
  it('an NP seal blocks the NP for its turns', () => {
    const s = useSkill(start(withS1({ kind: 'sealNp', target: 'self', lv: lv(1, 1) })), 'a', 1);
    expect(() => fireNp(s, 'a')).toThrow(/seal/);
  });
  it('a stun blocks skills and the NP, and the cooldowns stop while it lasts', () => {
    let s = useSkill(start(withS1({ kind: 'stun', target: 'self', lv: lv(1, 2) })), 'a', 1);
    expect(() => useSkill(s, 'a', 3)).toThrow(/seal \/ stun/);
    expect(() => fireNp(s, 'a')).toThrow(/seal \/ stun/);
    const cd0 = unit(s).cd[0];
    // endTurn needs a dead wave: kill the enemies by hand.
    const dead = (x: BattleState): BattleState => ({ ...x, enemies: x.enemies.map((e) => ({ ...e, hp: 0 })) });
    s = endTurn(dead(s));
    expect(unit(s).cd[0]).toBe(cd0); // stunned during that turn: no tick
    s = endTurn(dead(s));
    expect(unit(s).cd[0]).toBe(cd0); // the 2-turn stun was still on at the start of that turn end
    s = endTurn(dead(s));
    expect(unit(s).cd[0]).toBe(cd0 - 1);
  });
  it('a self ATK down lowers the NP damage', () => {
    const base = start(altria);
    const down = useSkill(start(withS1({ kind: 'atkUp', target: 'self', lv: lv(-200, 3) })), 'a', 1);
    const dmg = (s: BattleState) => s.enemies[0].hp - fireNp(s, 'a').state.enemies[0].hp;
    expect(dmg(down)).toBeLessThan(dmg(base));
  });
  it('a self HP loss is counted against the HP: a move the servant would die of is refused', () => {
    const svt: CompactServant = {
      ...altria, hp: Array(120).fill(1500),
      np: { ...altria.np!, extra: [...altria.np!.extra, { kind: 'lossHp', target: 'self', lv: lv(1000, -1) }] },
    };
    let s = start(svt);
    expect(unit(s).hp).toBe(1500);
    s = fireNp(s, 'a').state;
    expect(unit(s).hp).toBe(500);
    const fresh = start(svt); // the same wave again, at full HP
    s = { ...s, enemies: fresh.enemies, field: fresh.field, reserve: fresh.reserve, npsFired: 0, front: s.front.map((u) => (u ? { ...u, gauge: 10000 } : u)) };
    expect(() => fireNp(s, 'a')).toThrow(/would die/);
  });
  it('clearBuffs removes the positive buffs from skills, not the passive ones nor the demerits', () => {
    const svt = withS1({ kind: 'atkUp', target: 'self', lv: lv(300, 3) }, { kind: 'atkUp', target: 'self', lv: lv(-100, 3) });
    let s = useSkill(start(svt), 'a', 1);
    const passives = unit(s).buffs.filter((b) => b.passive).length;
    expect(unit(s).buffs.some((b) => b.value === 300)).toBe(true);
    const clear = { ...svt, skills: svt.skills.map((k) => (k.num === 2 ? { ...k, effects: [{ kind: 'clearBuffs' as const, target: 'self' as const, lv: lv(1, -1) }], unsupported: undefined } : k)) };
    s = { ...s, front: s.front.map((u) => (u ? { ...u, svt: clear } : u)) };
    s = useSkill(s, 'a', 2);
    expect(unit(s).buffs.some((b) => b.value === 300)).toBe(false);
    expect(unit(s).buffs.some((b) => b.value === -100)).toBe(true);
    expect(unit(s).buffs.filter((b) => b.passive).length).toBe(passives);
  });
});
