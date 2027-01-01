import { describe, expect, it } from 'vitest';
import { givesOf, planMissions, readFoes, readMission, type RawMission } from './missions';
import type { Node } from './where';

const same = (s: string) => s;
const raw = (id: number, missionCondType: number, targetIds: number[], targetNum: number): RawMission =>
  ({ id, detail: `m${id}`, conds: [{ missionProgressType: 'clear', condType: 'missionConditionDetail', targetNum, details: [{ missionCondType, targetIds, addTargetIds: [], targetQuestIndividualities: [] }] }] });
// Conditions of NA's week of 28 December 2026 (Atlas nice_master_mission 100499).
const neutral = readMission(raw(1, 13, [302, 1000], 3), same), king = readMission(raw(2, 2, [2113], 5), same), quests = readMission(raw(3, 31, [0], 10), same);

describe('weekly missions', () => {
  it('reads what each one counts', () => {
    expect(neutral).toEqual({ id: 1, text: 'm1', need: 3, goal: { on: 'all', ids: [302, 1000] } });
    expect(king.goal).toEqual({ on: 'any', ids: [2113] });
    expect(quests.goal).toEqual({ on: 'quest' });
    expect(readMission(raw(4, 15, [3, 5], 3), same).goal).toEqual({ on: 'class', ids: [3, 5], who: 'servants' });
    expect(readMission({ id: 5, detail: 'all', conds: [{ missionProgressType: 'clear', condType: 'eventMissionClear', targetNum: 6 }] }, same)).toMatchObject({ all: true });
    // a summon, a quest of one kind: nothing to tell a node for
    expect(readMission(raw(6, 21, [1, 2, 3], 70), same).goal).toBeUndefined();
    expect(readMission(raw(7, 24, [94006805], 10), same).goal).toBeUndefined();
  });
  const foes = readFoes({ kinds: [[1, 302, 1000, 2113], [3, 302], [5, 1000]], nodes: { 10: [0, 1, 1], 20: [1, 1, 1], 30: [2] } });
  it('counts enemies by trait, all traits, class', () => {
    const f = foes.get(10)!;
    expect([givesOf(neutral.goal!, f), givesOf({ on: 'any', ids: [302] }, f), givesOf(quests.goal!, f)]).toEqual([1, 3, 1]);
    expect(givesOf({ on: 'class', ids: [3, 5], who: 'servants' }, [...f, ...foes.get(30)!])).toBe(1);
    expect(givesOf({ on: 'class', ids: [3, 5], who: 'others' }, [...f, ...foes.get(30)!])).toBe(2);
  });
  const node = (id: number, ap: number, over: Partial<Node> = {}): Node => ({ id, phase: 1, ap, runs: 1, list: [], ...over });
  const day = Date.UTC(2027, 0, 1) / 1000; // a Friday
  it('one enemy counts for several missions, the rest goes where it costs least', () => {
    const p = planMissions([neutral, king, quests], foes, [node(10, 20), node(20, 5)], [], 'NA', day, day + 86400);
    expect(p.runs.map((r) => [r.node.id, r.times])).toEqual([[10, 5], [20, 5]]);
    expect(p).toMatchObject({ ap: 125, missing: [] });
  });
  it('an AP campaign counts, a node closed until the end or that takes a Storm Pod does not', () => {
    const cut = { end: day + 1e6, quests: new Map([[10, 0]]), times: 0.5 };
    expect(planMissions([king], foes, [node(10, 20)], [cut], 'NA', day, day + 86400).ap).toBe(50);
    expect(planMissions([king], foes, [node(10, 20, { days: 1 << 2 })], [], 'NA', day, day + 3600).missing).toEqual([2]);
    expect(planMissions([king], foes, [node(10, 20, { also: { name: 'Storm Pod', n: 1 } })], [], 'NA', day, day + 3600).missing).toEqual([2]);
  });
});
