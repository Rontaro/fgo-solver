import { describe, expect, it } from 'vitest';
import type { CompactServant } from '../data/types';
import type { Enemy, Quest } from '../engine/state';
import { storyFromAtlas } from '../engine/story';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { poolSize, SolverPool, type PoolWorker } from './pool';
import { handleMessage, type AutocompletePayload, type InMsg, type OutMsg, type SolvePayload } from './worker-handler';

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
function run(n: number, extra: Partial<AutocompletePayload>, fail: number[] = [], whole?: SolvePayload) {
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
    pool.postMessage({ type: 'solve', id: 1, payload: whole ?? payload(extra) });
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
  const team = (extra: Partial<SolvePayload>): SolvePayload => ({ kind: 'team', team: [attacker(1, 10_000), attacker(2, 10_000), attacker(3, 10_000)], mc: mcCombat, mcLv: 10, constants,
    quest: { waves: [[foe], [foe], [foe]] }, maxMs: 5000, ownKeys: [], ...extra } as SolvePayload);
  it('one team: each worker its share of the first turn, every line once, no hints when somebody has one', async () => {
    const lines = (out: OutMsg[]) => out.flatMap((m) => (m.type === 'solution' ? [JSON.stringify(m.solution.turns)] : []));
    const one = await run(1, {}, [], team({})), three = await run(3, {}, [], team({}));
    expect(lines(one.out).length).toBeGreaterThan(1);
    // Two ends of the first turn that lead to the same place later are two lines here, when two workers have them.
    expect(new Set(lines(three.out)).size).toBe(lines(three.out).length);
    expect(lines(one.out).filter((x) => !lines(three.out).includes(x))).toEqual([]);
    expect(three.sent.map((x) => x.flatMap((m) => (m.type === 'solve' ? [(m.payload as SolvePayload).part] : [])))).toEqual([0, 1, 2].map((i) => [{ i, n: 3 }]));
    expect(three.out.at(-1)).toMatchObject({ type: 'done', result: { exhausted: true } });
    expect(three.out.some((m) => m.type === 'hints')).toBe(false);
  });
  it('one team without a 3T: the hints once; with a worker that crashed, not every line was tried', async () => {
    const hard = team({ quest: { waves: [[foe], [foe], [{ ...foe, hp: 3_000_000 }]] }, maxMs: 2000 }), r = await run(3, {}, [], hard), broken = await run(3, {}, [1], hard);
    expect(r.out.filter((m) => m.type === 'hints')).toHaveLength(1);
    expect(r.out.filter((m) => m.type === 'done')).toHaveLength(1);
    expect(r.out.at(-1)).toMatchObject({ type: 'done', result: { exhausted: true, solutions: [], best: { wave: 3 }, upgrades: expect.anything() } });
    expect(r.sent.map((x) => x.length)).toEqual([2, 1, 1]);
    expect(broken.out.at(-1)).toMatchObject({ type: 'done', result: { exhausted: false } });
    expect((await run(2, {}, [0, 1], hard)).error).toBe('out of memory');
  }, 30_000);
  it('one team: nobody waits long for a worker that has nothing when another is through with its share', async () => {
    const workers: PoolWorker[] = [], out: OutMsg[] = [], t0 = performance.now(), stats = { ms: 10, nodes: 1, memoHits: 0 }, solution = { turns: [[{ kind: 'np', unit: 'r1' }]] };
    await new Promise<void>((end) => {
      const pool = new SolverPool(() => { const w: PoolWorker = { onmessage: null, onerror: null, terminate: () => {}, postMessage: () => {} }; workers.push(w); return w; }, 2);
      pool.onmessage = ({ data }) => { out.push(data); if (data.type === 'done') end(); };
      pool.postMessage({ type: 'solve', id: 1, payload: team({}) });
      const say = (i: number, m: unknown) => workers[i]!.onmessage!({ data: m } as MessageEvent<OutMsg>);
      say(1, { type: 'solution', id: 1, solution, team: ['r1@k0'] });
      say(0, { type: 'solution', id: 1, solution });
      say(0, { type: 'solution', id: 1, solution });
      say(1, { type: 'solution', id: 1, solution, team: ['r1@k1'] });
      say(0, { type: 'done', id: 1, result: { solutions: [solution], exhausted: true, best: null, stats } });
    });
    expect(performance.now() - t0).toBeLessThan(3000);
    // With a CE of the user's only before there is a line without it, and no line twice.
    expect(out.map((m) => (m.type === 'solution' ? m.team?.[0] ?? 'as it is' : m.type))).toEqual(['r1@k0', 'as it is', 'done']);
    expect(out.at(-1)).toMatchObject({ result: { exhausted: false } });
  });
  it('how many: a core for the page, two at most on a phone', () => {
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'Windows' })).toBe(4);
    expect(poolSize({ hardwareConcurrency: 2, userAgent: 'Windows' })).toBe(1);
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'iPhone Mobile' })).toBe(2);
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'Macintosh', maxTouchPoints: 5 })).toBe(2);
    expect(poolSize({ hardwareConcurrency: 8, userAgent: 'Windows', deviceMemory: 4 })).toBe(2);
    expect(poolSize({})).toBe(1);
  });
  it('a long battle: every team once over the workers, and one end, of who went furthest', async () => {
    const foeOf = (hp: number) => storyFromAtlas({ stages: [{ wave: 1, enemies: [{ deck: 'enemy', deckId: 1, name: 'Foe', hp, atk: 9000, svt: { className: 'saber', attribute: 'earth' }, traits: [], serverMod: { tdRate: 1000 } }] }] });
    const teams = [[attacker(1)], [member(castoria, 'c')], [attacker(2), member(castoria, 'd'), member(castoria, 'e')]], out: OutMsg[] = [], parts: unknown[] = [];
    await new Promise<void>((end) => {
      const pool = new SolverPool(() => { const w: PoolWorker = { onmessage: null, onerror: null, terminate: () => {}, postMessage: (m) => { if (m.type === 'solve') parts.push((m.payload as { part: unknown }).part); void handleMessage(m, (data) => w.onmessage?.({ data } as MessageEvent<OutMsg>)); } }; return w; }, 2);
      pool.onmessage = ({ data }) => { out.push(data); if (data.type === 'storyDone' || data.type === 'error') end(); };
      pool.postMessage({ type: 'solve', id: 1, payload: { kind: 'story', story: foeOf(50_000_000), teams, mc: mcCombat, mcLv: 10, constants, maxMs: 12_000 } });
    });
    expect(parts).toEqual([{ i: 0, n: 2 }, { i: 1, n: 2 }]);
    expect(out.filter((m) => m.type === 'storyDone')).toHaveLength(1);
    expect(out.at(-1)).toMatchObject({ type: 'storyDone', team: ['r2', 'd', 'e'] });
    expect(out.flatMap((m) => (m.type === 'progress' && 'triedTeams' in m.stats ? [m.stats.triedTeams] : [])).at(-1)).toBe(3);
  }, 20_000);
});
