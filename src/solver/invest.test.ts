import { describe, expect, it } from 'vitest';
import type { CompactCE } from '../data/types';
import type { Enemy, Quest, TeamMember } from '../engine/state';
import { altria, castoria, constants, kaleidoscope, mcCombat, member } from '../engine/test-helpers';
import { checkInvests, clearers, investKey, investNode, rankInvests, teamFor, withInvest, type Invest, type InvestNode } from './invest';
import { handleMessage, type OutMsg } from './worker-handler';

// Real solver, on a wave clearer without skills: only a CE or the append can charge the NP.
const bare = { ...altria, skills: altria.skills.map((k) => ({ ...k, effects: [] })), passives: [], append2: [500, 1000, 2000] } as typeof altria;
const foe = (hp: number): Enemy => ({ hp, className: 'saber', attribute: 'earth', traits: [], tdRate: 1000 } as unknown as Enemy);
const fill = (ce: CompactCE, mlb: boolean) => ({ ce, lv: mlb ? 100 : 20, mlb });
const node = (over: Partial<InvestNode> = {}): InvestNode => ({
  mc: mcCombat, mcLv: 10, quest: { waves: [[foe(1)]] } as Quest, constants, eventId: 0,
  roster: [member(bare, `r${altria.collectionNo}`)], friends: {}, helpers: {}, pool: { own: [], any: [] }, ...over,
});
const run = (over: Partial<InvestNode> = {}) => investNode(node(over), { maxMs: 8000 });
const no = altria.collectionNo;

describe('what to upgrade', () => {
  it('a CE the user has is enough: the node is done, wearing it', () => {
    const r = run({ roster: [{ ...member(bare, `r${no}`), append2Lv: 3 }], pool: { own: [fill(kaleidoscope, false)], any: [] } });
    expect(r.ready?.map((m) => [m.key, m.ce?.collectionNo, m.ceMlb])).toEqual([[`r${no}`, kaleidoscope.collectionNo, false]]);
    expect(r.options).toEqual([]);
  });

  it('a new CE, and the append with the CE the user has: each alone gives a 3T', () => {
    const r = run({ pool: { own: [fill(kaleidoscope, false)], any: [fill(kaleidoscope, true)] } });
    expect(r.ready).toBeNull();
    const keys = r.options.map((o) => investKey(o.invest));
    expect(keys).toContain(`ce:${kaleidoscope.collectionNo}:1`);
    expect(keys).toContain(`${no}:append2:`);
    // Fou or levels do not charge an NP
    expect(keys.some((k) => /fou|lv|np/.test(k))).toBe(false);
  });

  it('without a wave clearer in the roster there is nothing to try', () => {
    const friend = member(bare, `s${no}`);
    const r = investNode(node({ roster: [member({ ...bare, np: null }, 'r9')], friends: { buster: friend } }), { maxMs: 3000 });
    expect(r.ready).toBeNull();
    expect(r.tried).toEqual([]);
  });

  it('nothing helps against an enemy no NP can beat', () => {
    const r = run({ quest: { waves: [[foe(1e9)]] } as Quest, pool: { own: [fill(kaleidoscope, true)], any: [fill(kaleidoscope, true)] } });
    expect([r.ready, r.options]).toEqual([null, []]);
    expect(r.tried.length).toBeGreaterThan(0);
  });

  it('an upgrade of another node is tried here on the same servant, or a CE on the wave clearer', () => {
    const n = node({ pool: { own: [], any: [fill(kaleidoscope, true)] } }), { tried } = investNode(n, { maxMs: 4000 });
    const ce: Invest = { kind: 'newCe', ceNo: kaleidoscope.collectionNo, lv: 100, mlb: true };
    expect(checkInvests(n, tried, [ce, { kind: 'skills', no }, { kind: 'append2', no: 999 }], { maxMs: 3000 })).toEqual([no, null, null]);
    expect(withInvest([member(castoria, 'r284')], ce, n.pool, () => true)).toEqual([]);
    expect(withInvest([member(bare, 's1')], ce, n.pool, () => false)).toEqual([]);
  });

  it('teams: the clearer, the friend of its card, the preferred helpers of the user first', () => {
    const own = [member(altria, 'r2'), member(castoria, 'r284')], f = member(castoria, 's284');
    const card = altria.np!.card;
    expect(teamFor(own[0]!, node({ roster: own, friends: { [card]: f }, helpers: { [card]: [castoria.collectionNo] } })).map((m: TeamMember) => m.key)).toEqual(['r2', 's284', 'r284']);
    expect(clearers(node({ roster: own })).map((m) => m.key)).toEqual(['r2']);
  });

  it('most nodes first, then the easier one; the same upgrade is one entry', () => {
    const np = (npLv: number): Invest => ({ kind: 'np', no: 1, npLv }), sk: Invest = { kind: 'skills', no: 1 };
    const r = rankInvests([{ node: 0, invest: np(2), no: 1 }, { node: 0, invest: sk, no: 1 }, { node: 1, invest: np(3), no: 1 }, { node: 0, invest: np(3), no: 1 }, { node: 0, invest: np(3), no: 1 }]);
    expect(r.map((x) => [investKey(x.invest), x.nodes.map((n) => n.node)])).toEqual([['1:np:3', [1, 0]], ['1:skills:', [0]], ['1:np:2', [0]]]);
  });

  it('through the worker', async () => {
    const out: OutMsg[] = [], n = node({ pool: { own: [], any: [fill(kaleidoscope, true)] } });
    await handleMessage({ type: 'solve', id: 3, payload: { ...n, kind: 'invest', maxMs: 4000 } }, (m) => out.push(m));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ type: 'invest', id: 3, result: { ready: null } });
  });
});
