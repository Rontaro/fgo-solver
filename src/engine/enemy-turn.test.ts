import { describe, expect, it } from 'vitest';
import { waveHolds } from './enemy-turn';
import { questFromAtlas, UnsupportedQuestError, type RawFunc, type RawQuest } from './quest';
import { prisonRuinsRaw } from './test-helpers';

const fn = (funcType: string, funcTargetType: string, Value: number, buff?: string): RawFunc =>
  ({ funcType, funcTargetType, funcTargetTeam: 'enemy', buffs: buff ? [{ type: buff }] : [], svals: [{ Value }] }) as unknown as RawFunc;
const quest = (first: RawFunc[], np: RawFunc[] = [], second: RawFunc[] = []): RawQuest => {
  const e = (deckId: number, fs: RawFunc[], nps: RawFunc[]) => ({
    deck: 'enemy', deckId, name: `E${deckId}`, hp: 1000, svt: { className: 'saber', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 },
    skills: { skill1: { functions: fs } }, noblePhantasm: { noblePhantasm: { functions: nps } },
  });
  return { stages: [{ wave: 1, enemies: [e(1, first, np), e(2, second, [])] }] } as unknown as RawQuest;
};

describe('waveHolds', () => {
  it('adds up the worst the enemies can do for themselves', () => {
    const [h] = waveHolds(quest([fn('addStateShort', 'ptAll', 200, 'upDefence'), fn('gainHp', 'self', 500)], [], [fn('addState', 'self', 300, 'subSelfdamage')]));
    expect(h!.why).toBeUndefined();
    expect(h!.after).toEqual([{ defUp: 200, dmgCut: 0, heal: 500, healPer: 0 }, { defUp: 200, dmgCut: 300, heal: 0, healPer: 0 }]);
  });
  it('refuses a wave whose enemies can evade, block or come back', () => {
    expect(waveHolds(quest([fn('addState', 'self', 0, 'avoidance')]))[0]!.why).toEqual({ name: 'E1', what: 'evade' });
    expect(waveHolds(quest([], [fn('addState', 'self', 0, 'invincible')]))[0]!.why).toEqual({ name: 'E1', what: 'invincible' });
    expect(waveHolds(quest([], [], [fn('addState', 'ptAll', 1000, 'guts')]))[0]!.why).toEqual({ name: 'E2', what: 'revive' });
    // anything it does not know is refused too
    expect(waveHolds(quest([fn('addState', 'self', 1, 'someNewBuff')]))[0]!.why?.what).toBe('other');
    expect(waveHolds(quest([fn('someNewFunction', 'self', 1)]))[0]!.why?.what).toBe('other');
  });
  it('refuses a wave with reinforcements behind it, not the last of them', () => {
    const q = quest([]), st = q.stages[0]!, r = { ...q, stages: [{ ...st, enemies: [1, 2, 3, 4].map((deckId) => ({ ...st.enemies[0]!, deckId })) }] };
    expect(waveHolds(r).map((h) => h.why)).toEqual([{ name: 'E1', what: 'reinforced' }, undefined]);
  });
  it('names what they may do to us', () => {
    const [h] = waveHolds(quest([fn('subState', 'enemyAll', 0), fn('addState', 'enemy', 0, 'donotNoble')], [fn('instantDeath', 'enemy', 0), fn('damageNp', 'enemyAll', 1000)]));
    expect(h!.why).toBeUndefined();
    expect(h!.risks.sort()).toEqual(['death', 'strip', 'stun']);
  });
});

it('a quest without its enemies is not a quest without a 3T', () => {
  const raw = { ...prisonRuinsRaw, stages: prisonRuinsRaw.stages.map((s) => ({ ...s, enemies: [] })) };
  expect(() => questFromAtlas(raw)).toThrow(UnsupportedQuestError);
});
