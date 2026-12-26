import { describe, expect, it } from 'vitest';
import type { CompactServant } from '../data/types';
import type { Enemy, Quest } from '../engine/state';
import { altria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { poolSize, SolverPool, type PoolWorker } from './pool';
import { handleMessage, type AutocompletePayload, type InMsg, type OutMsg } from './worker-handler';

const foe = { hp: 1, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 } as unknown as Enemy;
const quest: Quest = { waves: [[foe]] };
/** An attacker with this much charge on its first skill (0: a small ATK up). */
const attacker = (no: number, charge = 0) => member({ ...altria, id: no, collectionNo: no, passives: [], skills: altria.skills.map((k, i) => ({ ...k, effects: i ? [] : [charge
  ? { kind: 'gainNp', target: 'self', lv: Array(10).fill({ value: charge, turns: -1, count: -1 }) }
  : { kind: 'atkUp', target: 'self', lv: Array(10).fill({ value: 100, turns: 3, count: -1 }) }] })) } as CompactServant, `r${no}`);
const payload = (extra: Partial<AutocompletePayload>): AutocompletePayload => ({
  kind: 'autocomplete', slots: [{ free: true }], roster: [1, 2, 3, 4, 5, 6, 7].map((n) => attacker(n)), supportPool: [], mc: mcCombat, mcLv: 10, quest, constants,
  maxMs: 5000, maxPerTeam: 1000, ownKeys: [], eventId: 0, ...extra } as AutocompletePayload);

/** Runs a search on n workers that live in this thread. fail: the workers that crash. */
function run(n: number, extra: Partial<AutocompletePayload>, fail: number[] = []) {
  const sent: InMsg[][] = [];
  const make = (): PoolWorker => {
    const got: InMsg[] = [], at = sent.push(got) - 1;
    const w: PoolWorker = { onmessage: null, onerror: null, terminate: () => {}, postMessage: (m) => {
      got.push(m);
      if (fail.includes(at)) queueMicrotask(() => w.onerror?.({ message: 'out of memory' } as ErrorEvent));
      else void handleMessage(m, (data) => w.onmessage?.({ data } as MessageEvent<OutMsg>));
    } };
    return w;
  };
  return new Promise<{ out: OutMsg[]; error?: string; sent: InMsg[][] }>((end) => {
    const out: OutMsg[] = [], pool = new SolverPool(make, n);
    pool.onmessage = ({ data }) => { out.push(data); if (data.type === 'done' || data.type === 'error') end({ out, sent }); };
    pool.onerror = ({ message }) => end({ out, error: message, sent });
    pool.postMessage({ type: 'solve', id: 1, payload: payload(extra) });
  });
}
const teamsOf = (out: OutMsg[]) => out.flatMap((m) => (m.type === 'solution' ? [m.team!.join()] : []));

describe('SolverPool', () => {
  it('the workers together try every team once, and one "done" comes at the end', async () => {
    const roster = [1, 2, 3, 4, 5, 6, 7].map((n) => attacker(n, 10_000)), one = await run(1, { roster }), three = await run(3, { roster });
    expect(new Set(teamsOf(one.out)).size).toBe(7);
    expect(new Set(teamsOf(three.out))).toEqual(new Set(teamsOf(one.out)));
    expect(teamsOf(three.out).length).toBe(teamsOf(one.out).length);
    expect(three.out.filter((m) => m.type === 'done')).toHaveLength(1);
    expect(three.out.at(-1)).toMatchObject({ type: 'done', result: { triedTeams: 7, exhausted: true } });
    expect((three.out.at(-1) as Extract<OutMsg, { type: 'done' }>).cache).toHaveLength(7);
  });
  it('no 3T anywhere: the CE hints once, on the closest teams of all the shares', async () => {
    const cePool = { own: [], any: [{ ce: kaleidoscope, lv: 100, mlb: true }] };
    const r = await run(3, { cePool });
    expect(r.out.filter((m) => m.type === 'hints')).toHaveLength(1);
    expect(r.out.some((m) => m.type === 'ce')).toBe(true);
    expect(r.out.at(-1)!.type).toBe('done');
    // The closest team is told with where it stopped.
    expect(r.out.at(-1)).toMatchObject({ near: [expect.anything(), expect.anything(), expect.anything()], far: { wave: 1 } });
    // Only the first worker was asked again.
    expect(r.sent.map((x) => x.length)).toEqual([2, 1, 1]);
  });
  it('a worker that crashes does not stop the others; all of them do', async () => {
    const roster = [1, 2, 3, 4].map((n) => attacker(n, 10_000)), r = await run(2, { roster }, [0]);
    expect(new Set(teamsOf(r.out)).size).toBe(2);
    expect(r.out.at(-1)).toMatchObject({ type: 'done', result: { exhausted: false } });
    expect((await run(2, {}, [0, 1])).error).toBe('out of memory');
  });
  it('how many: a core for the page, two at most on a phone', () => {
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'Windows' })).toBe(4);
    expect(poolSize({ hardwareConcurrency: 2, userAgent: 'Windows' })).toBe(1);
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'iPhone Mobile' })).toBe(2);
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'Macintosh', maxTouchPoints: 5 })).toBe(2);
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'Windows', deviceMemory: 4 })).toBe(2);
    expect(poolSize({})).toBe(1);
  });
});
