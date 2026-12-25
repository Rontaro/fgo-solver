import { describe, expect, it } from 'vitest';
import type { CompactCE } from '../data/types';
import type { Enemy, Quest } from '../engine/state';
import { altria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { handleMessage, type AutocompletePayload, type OutMsg } from './worker-handler';

// The real solver on a team that only lacks NP charge.
const bare = { ...altria, skills: altria.skills.map((k) => ({ ...k, effects: [] })), passives: [] } as typeof altria;
const foe = { hp: 1, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 } as unknown as Enemy;
const quest: Quest = { waves: [[foe]] };
const full: CompactCE = kaleidoscope;
const fill = (mlb: boolean) => ({ ce: full, lv: mlb ? 100 : 20, mlb });
const send = async (extra: Partial<AutocompletePayload>) => {
  const out: OutMsg[] = [];
  // one skill effect so that the servant counts as a candidate
  const svt = { ...bare, skills: bare.skills.map((k, i) => (i ? k : { ...k, effects: [{ kind: 'atkUp', target: 'self', lv: [{ value: 100, turns: 3, count: -1 }] }] })) } as typeof altria;
  await handleMessage({ type: 'solve', id: 1, payload: {
    kind: 'autocomplete', slots: [{ free: true }], roster: [member(svt, 'r1')], supportPool: [], mc: mcCombat, mcLv: 10, quest, constants,
    maxMs: 5000, maxPerTeam: 1000, ownKeys: ['r1'], cePool: { own: [], any: [fill(true)] }, eventId: 0, ...extra } }, (m) => out.push(m));
  return out;
};

describe('CE hints of the autocomplete', () => {
  it('no team has a 3T: the closest one gets its CE hints, before "done"', async () => {
    const out = await send({});
    expect(out.filter((m) => m.type === 'ce')).toEqual([{ type: 'ce', id: 1, team: ['r1'], hint: { key: 'r1', ceNo: full.collectionNo, lv: 100, mlb: true, from: 'any' } }]);
    expect(out.at(-1)!.type).toBe('done');
  });
  it('also when every team comes from the cache of an earlier search', async () => {
    const first = (await send({ cePool: undefined })).at(-1) as Extract<OutMsg, { type: 'done' }>;
    expect(first.cache!.length).toBe(1);
    expect((await send({ cache: first.cache })).filter((m) => m.type === 'ce')).toHaveLength(1);
  });
  it('none when a team has a 3T, or without a pool', async () => {
    expect((await send({ cePool: undefined })).some((m) => m.type === 'ce' || m.type === 'hints')).toBe(false);
    const ok = await send({ slots: [{ locked: { ...member(bare, 'r1'), ce: full, ceLv: 100, ceMlb: true } }], roster: [] });
    expect(ok.some((m) => m.type === 'solution')).toBe(true);
    expect(ok.some((m) => m.type === 'ce')).toBe(false);
  });
});
