import { afterEach, describe, expect, it, vi } from 'vitest';
import altriaRaw from '../../test/fixtures/altria.json';
import kscopeRaw from '../../test/fixtures/kaleidoscope.json';
import { altria, constants, mcCombat } from '../engine/test-helpers';
import { memberHp } from '../engine/story';
import { initBattle } from '../engine/state';
import { npcFace, npcMember, npcsOf } from './npc';
import { aiSkillsOf, questMc, withAi } from './storyQuest';
import { questIndex } from './questSearch';

const sk = altriaRaw.skills, td = altriaRaw.noblePhantasms.at(-1);
const lent = (over: object = {}) => ({
  id: 3000, name: 'NONE', lv: 80, atk: 9000, hp: 12_000, traits: altriaRaw.traits, flags: [], svt: { id: 100100, collectionNo: 2, name: 'Altria Pendragon', className: 'saber', attribute: 'earth', rarity: 5, face: 'x.png', traits: [] },
  skills: { skill1: sk[0], skill2: sk[1], skill3: sk[2], skillLv1: 10, skillLv2: 6, skillLv3: 4 }, noblePhantasm: { noblePhantasmLv: 4, noblePhantasm: td }, equips: [{ equip: kscopeRaw, lv: 20, limitCount: 0 }], ...over,
});
afterEach(() => vi.unstubAllGlobals());

describe('the supports a quest lends', () => {
  it('have their own levels, ATK, HP and CE, and the passives and cards of the servant everybody can have', async () => {
    const [n] = await npcsOf({ supportServants: [lent(), lent({ id: 3001, flags: ['hideSupport'] })] }, async () => null);
    const m = npcMember(n!, 's2', [altria]);
    expect(m).toMatchObject({ key: 's2', lv: 80, npLv: 4, skillLv: [10, 6, 4], ceLv: 20, ceMlb: false });
    expect([m.svt.name, m.svt.collectionNo, m.svt.cards?.length, m.svt.passives]).toEqual(['Altria Pendragon', 2, 5, altria.passives]);
    expect(memberHp(m)).toBe(12_000);
    const u = initBattle([m], mcCombat, 10, { waves: [[{ hp: 1, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 }]] }, constants).front[0]!;
    expect(u.atk).toBe(9000 + m.ce!.atkGrowth[19]!);
  });
  it('the nameless CE of story servants (9200010) keeps its effects, and an enemy picture gives way to the servant\'s own', async () => {
    const [n] = await npcsOf({ supportServants: [lent({ equips: [{ equip: { ...kscopeRaw, id: 9200010, name: '', collectionNo: 0 }, lv: 1, limitCount: 0 }], svt: { ...lent().svt, face: 'https://static.atlasacademy.io/NA/Enemys/1017002.png' } })] }, async () => null);
    expect(n!.ce).toMatchObject({ name: 'CE', face: '' });
    expect(n!.ce!.effects.length).toBeGreaterThan(0);
    expect(npcFace(n!, [{ ...altria, face: 'own.png' }])).toBe('own.png');
  });
  it('hidden ones and the ones that cannot be read are left out', async () => {
    expect(await npcsOf({ supportServants: [lent({ flags: ['hideSupport'] }), { id: 1 }] }, async () => null)).toEqual([]);
    expect(await npcsOf({}, async () => null)).toEqual([]);
  });
});

describe('what a story quest needs besides its own data', () => {
  const skill = (id: number) => ({ id, name: `s${id}`, coolDown: [5, 4], functions: [{ funcType: 'gainNp', funcTargetType: 'ptAll', funcTargetTeam: 'player', functvals: [], funcquestTvals: [], buffs: [], svals: [{ Rate: 1000, Value: 1000 }, { Rate: 1000, Value: 2000 }] }] });
  it('the skills an AI casts, once each', () => {
    const act = (k: object | undefined) => ({ aiAct: { type: 'skillId', ...(k && { skill: k }) } });
    expect(aiSkillsOf({ mainAis: [act(skill(1)), act(undefined)], relatedAis: [act(skill(1)), act(skill(2))] }).map((k) => k.name)).toEqual(['s1', 's2']);
  });
  it('withAi puts them on the enemies, and says when one is missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('/91') ? { ok: true, status: 200, json: async () => ({ mainAis: [{ aiAct: { skill: skill(5) } }], relatedAis: [] }) } : { ok: false, status: 404 })));
    const e = (aiId: number) => ({ deck: 'enemy', deckId: 1, name: 'x', hp: 1, svt: { className: 'saber', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 }, ai: { aiId } });
    const a = await withAi('NA', { stages: [{ wave: 1, enemies: [e(91)] }] });
    expect([a.whole![0]!.enemies[0]!.aiSkills!.length, a.aiMissing]).toEqual([1, undefined]);
    expect((await withAi('NA', { stages: [{ wave: 1, enemies: [e(92)] }] })).aiMissing).toBe(true);
  });
  it('the Mystic Code of the quest, at the quest\'s level', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => skill(Number(url.split('/').at(-1))) })));
    const mc = await questMc('NA', { stages: [], extraDetail: { overwriteEquipSkills: { skills: [{ id: 71, lv: 2 }, { id: 72, lv: 1 }] } } });
    expect(mc!.skills.map((k) => [k.cooldown[9], k.effects[0]!.lv[9]!.value])).toEqual([[4, 2000], [5, 1000]]);
    expect(await questMc('NA', { stages: [] })).toBeNull();
  });
  it('story quests are only in the list that asks for them', () => {
    const q = (id: number, type: string) => ({ id, name: type, type, phases: [1], openedAt: 0, closedAt: 1 }), wars = [{ warId: 1, warName: 'w', eventId: 0, quests: [q(1, 'main'), q(2, 'free')] }];
    expect([questIndex(wars).map((x) => x.quest.id), questIndex(wars, true).map((x) => x.quest.id)]).toEqual([[2], [2, 1]]);
  });
});
