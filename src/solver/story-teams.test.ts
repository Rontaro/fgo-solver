import { describe, expect, it } from 'vitest';
import type { RawEnemy, RawQuest } from '../engine/quest';
import { storyFromAtlas } from '../engine/story';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import type { Slot } from './autocomplete';
import { compareTried, searchStory } from './story-search';
import { protection, storyTeams } from './story-teams';

const foe = (hp: number, over: object = {}): RawEnemy => ({ deck: 'enemy', deckId: 1, npcId: 1, name: 'Foe', hp, atk: 3000, criticalRate: 0, chargeTurn: 0, svt: { className: 'lancer', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 }, ai: { maxActNum: 3 }, ...over });
const story = storyFromAtlas({ stages: [{ wave: 1, enemies: [foe(60_000, { enemyScript: { shift: [2] } }), foe(60_000, { deck: 'shift', npcId: 2 })] }] } as RawQuest);
/** The same servant with another class, number and NP level. */
const as = (no: number, className: string, npLv = 1) => member({ ...altria, id: no, collectionNo: no, className, passives: [] }, `r${no}`, { npLv });
const ks = { ce: kaleidoscope, lv: 100, mlb: true }, roster = [as(1, 'archer', 5), as(2, 'saber', 5), member(castoria, 'r3')], supportPool = [member(castoria, 'p3'), as(2, 'saber', 1)].map((m) => ({ ...m, key: `p${m.svt.collectionNo}` }));
const req = { roster, supportPool, ownKeys: ['r1', 'r2', 'r3'], mc: mcCombat, mcLv: 10, story, constants }, free: Slot = { free: true };
const keys = (l: { key: string }[][]) => l.map((t) => t.map((m) => m.key));

describe('the teams of a long battle', () => {
  it('the class that hits harder and is hit less comes first, with who helps it', () => {
    const [first] = keys(storyTeams({ ...req, slots: [free, free, { support: true }] }));
    expect(first![0]).toBe('r2');
    expect(first).toEqual(expect.arrayContaining(['r3', `p${castoria.collectionNo}`]));
  });
  it('the user\'s CEs go on the own servants, one copy each, and who was chosen stays', () => {
    const teams = storyTeams({ ...req, usual: [ks], slots: [{ locked: roster[0]! }, free, free] });
    expect(teams.every((t) => t[0]!.key.split('@')[0] === 'r1' && t.filter((m) => m.ce).length <= 1)).toBe(true);
    expect(teams.some((t) => t.some((m) => /@k0$/.test(m.key)))).toBe(true);
  });
  it('a friend who helps wears what charges, never a damage CE; one who attacks may', () => {
    const grail = { ce: { ...kaleidoscope, id: 48, collectionNo: 48, effects: [{ kind: 'npDmgUp' as const, target: 'self' as const, lv: [{ value: 800, turns: -1, count: -1 }] }], effectsMlb: [{ kind: 'npDmgUp' as const, target: 'self' as const, lv: [{ value: 800, turns: -1, count: -1 }] }] }, lv: 100, mlb: true };
    const worn = (friendCes: (typeof ks)[], pool = supportPool.slice(0, 1)) => storyTeams({ ...req, supportPool: pool, friendCes, slots: [free, free, { support: true }] }).flatMap((t) => t.filter((m) => m.key.startsWith('p')).map((m) => m.ce?.collectionNo));
    expect(new Set(worn([grail, ks]))).toEqual(new Set([ks.ce.collectionNo]));
    expect(new Set(worn([grail]))).toEqual(new Set([undefined]));
    expect(worn([grail], supportPool.slice(1))).toContain(48);
  });
  it('a team chosen whole is tried as it is first, and nobody is twice in a team', () => {
    expect(keys(storyTeams({ ...req, usual: [ks], slots: roster.map((locked) => ({ locked })) }))[0]).toEqual(['r1', 'r2', 'r3']);
    for (const t of storyTeams({ ...req, slots: [{ pool: roster.slice(0, 2) }, free, free, free] })) expect(new Set(t.map((m) => m.svt.collectionNo)).size).toBe(t.length);
  });
  it('protection: for everybody over one, and nothing over nobody', () => {
    const g = (target: 'ptAll' | 'self') => member({ ...altria, skills: [{ num: 1, cooldown: [5], effects: [], guard: [{ kind: 'invincible', target, values: [1], turns: 1, count: -1 }] }] }, 'x');
    expect(protection(g('ptAll'))).toBeGreaterThan(protection(g('self')));
    expect(protection(member({ ...altria, skills: [] }, 'x'))).toBe(0);
  });
  it('the search gives the time to who goes furthest, and the best comes first', async () => {
    const teams = [[member(castoria, 'B')], [as(2, 'saber', 5), member(castoria, 'B'), member(castoria, 'C')]], told: number[] = [];
    const r = await searchStory(story, teams, mcCombat, 10, constants, { maxMs: 4000, onTeam: (n) => told.push(n) });
    expect(r[0]!.team).toBe(teams[1]);
    expect(r[0]!.best).toBeDefined();
    expect([told[0], told.at(-1)]).toEqual([1, 2]);
    expect(compareTried(r[0]!, r[1]!)).toBeLessThan(0);
  }, 20_000);
});
