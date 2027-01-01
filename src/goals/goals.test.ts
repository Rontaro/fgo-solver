import { describe, expect, it } from 'vitest';
import type { MatsData } from '../events/mats';
import { emptyRoster, importJson } from '../roster/store';
import type { Goal, OwnedServant, Snapshot } from '../roster/types';
import { goalNeed, goalOf, isReady, levelsOf, moved, newGoal, planGoals, progress, withGoal } from './goals';

const nine = (id: number): [number, number][][] => Array.from({ length: 9 }, (_, i) => [[id, i + 1]]);
const m = { a: [[[1, 5]], [[1, 10]], [[2, 5]], [[2, 10]]], s: nine(3), p: nine(4) } as MatsData['servants'][string];
const mats: MatsData = { items: {}, servants: { 7: m, 8: m } };
const goal = (collectionNo: number, x: Partial<Goal> = {}): Goal => ({ collectionNo, lv: 1, skillLv: [1, 1, 1], append2Lv: 0, append3Lv: 0, append5Lv: 0, ...x });
const own = (x: Partial<OwnedServant> = {}): OwnedServant => ({ collectionNo: 7, lv: 90, npLv: 1, skillLv: [9, 9, 9], append2Lv: 0, fou: 0, ...x });

describe('goals', () => {
  it('counts only the steps between now and the goal', () => {
    expect([...goalNeed(m, 5, goal(7), goal(7, { lv: 70 }))]).toEqual([[1, 15]]);           // 50 and 60 are passed, 70 is not
    expect([...goalNeed(m, 5, goal(7, { lv: 80 }), goal(7, { lv: 90 }))]).toEqual([[2, 10]]);
    expect([...goalNeed(m, 5, goal(7, { skillLv: [9, 1, 10] }), goal(7, { skillLv: [10, 3, 4] }))]).toEqual([[3, 12]]);  // 9, 1 + 2; a lower goal takes nothing
  });

  it('counts append skills, and the coins to open them', () => {
    expect([...goalNeed(m, 5, goal(7), goal(7, { append2Lv: 1 }))]).toEqual([]);
    expect([...goalNeed(m, 5, goal(7, { append2Lv: 9 }), goal(7, { append2Lv: 10, append5Lv: 3 }))]).toEqual([[4, 12]]);
    const { steps } = planGoals([goal(7, { append2Lv: 10, append5Lv: 1 })], [own({ append2Lv: 4 })], mats, () => 5);
    expect(steps[0]!.coins).toBe(120);
  });

  it('is ready only with enough coins, when they are known', () => {
    const at = (coins?: number) => isReady(planGoals([goal(7, { append2Lv: 1 })], [own({ ...(coins !== undefined && { coins }) })], mats, () => 5).steps[0]!);
    expect([at(), at(119), at(120)]).toEqual([true, false, true]);
    const doc = { ...emptyRoster('JP'), servants: [own({ coins: 430 })] };
    expect(importJson(JSON.stringify(doc), 'JP').servants[0]!.coins).toBe(430);
  });

  it('starts from the bottom for a servant that is not owned', () => {
    expect(levelsOf(8, [own()])).toEqual(goal(8));
    const { steps } = planGoals([newGoal(levelsOf(8, []), 5)], [], mats, () => 5);
    expect(steps[0]).toMatchObject({ owned: false, done: false, grails: 0 });
    expect([...steps[0]!.need!]).toEqual([[1, 15], [2, 15], [3, 108]]);
  });

  it('gives the bag to the first goals', () => {
    const goals = [goal(7, { lv: 90, skillLv: [10, 9, 9] }), goal(8, { skillLv: [5, 1, 1] })];
    const a = planGoals(goals, [own()], mats, () => 5, { 3: 12 });
    expect(a.steps.map((s) => [...s.lacks])).toEqual([[], [[3, 7]]]);
    expect([...a.total]).toEqual([[3, 19]]);
    expect([...a.lacks]).toEqual([[3, 7]]);
    const b = planGoals(moved(goals, 8, -1), [own()], mats, () => 5, { 3: 12 });
    expect(b.steps.map((s) => [...s.lacks])).toEqual([[], [[3, 7]]]);
    expect(b.steps[0]!.goal.collectionNo).toBe(8);
  });

  it('knows what is done, and proposes the next step', () => {
    expect(planGoals([goal(7, { lv: 90, skillLv: [9, 9, 9] })], [own()], mats, () => 5).steps[0]!.done).toBe(true);
    expect(newGoal(levelsOf(7, [own()]), 5).skillLv).toEqual([10, 10, 10]);
    expect(newGoal(levelsOf(7, [own({ lv: 100, skillLv: [10, 4, 6] })]), 5)).toMatchObject({ lv: 100, skillLv: [10, 9, 9] });
    expect(planGoals([goal(99)], [], mats, () => undefined).steps[0]!.need).toBeNull();
  });

  it('moves only inside the list', () => {
    const l = [goal(7), goal(8)];
    expect(moved(l, 7, -1)).toEqual(l);
    expect(moved(l, 8, 1)).toEqual(l);
    expect(moved(l, 99, 1)).toEqual(l);
  });

  it('is kept with the roster, once per servant, and refused when it is wrong', () => {
    const doc = { ...emptyRoster('NA'), goals: [goal(7, { append5Lv: 3 }), goal(8), goal(7)] };
    expect(importJson(JSON.stringify(doc), 'NA').goals).toEqual(doc.goals.slice(0, 2));
    expect('goals' in importJson(JSON.stringify(emptyRoster('NA')), 'NA')).toBe(false);
    expect(() => importJson(JSON.stringify({ ...doc, goals: [goal(7, { lv: 200 })] }), 'NA')).toThrow('goals[0].lv');
  });

  it('turns an upgrade of the solver into a goal', () => {
    const now = levelsOf(7, [own({ skillLv: [9, 4, 6] })]);
    expect(goalOf({ kind: 'skills', no: 7, skill: 2 }, now, 120)!.skillLv).toEqual([9, 10, 6]);
    expect(goalOf({ kind: 'all', no: 7 }, now, 120)).toMatchObject({ lv: 120, skillLv: [10, 10, 10], append2Lv: 10 });
    expect(goalOf({ kind: 'np', no: 7, npLv: 2 }, now, 120)).toBeNull();
    expect(goalOf({ kind: 'newCe', ceNo: 1, lv: 1, mlb: false }, now, 120)).toBeNull();
  });

  it('adds a goal once, and never lowers it', () => {
    const doc = { ...emptyRoster('NA'), goals: [goal(7, { lv: 100, skillLv: [10, 1, 1] }), goal(8)] };
    expect(withGoal(doc, goal(7, { lv: 90, skillLv: [9, 9, 1], append2Lv: 10 })).goals).toEqual([goal(7, { lv: 100, skillLv: [10, 9, 1], append2Lv: 10 }), goal(8)]);
    expect(withGoal(emptyRoster('NA'), goal(8)).goals).toEqual([goal(8)]);
  });

  it('tells what changed from one reading to the next', () => {
    const history: Snapshot[] = [
      { at: 'a', servants: { 7: [80, 1, 4, 4, 4, 0, 0, 0] }, items: { 1: 5, 2: 3 } },
      { at: 'b', servants: { 7: [80, 1, 4, 4, 4, 0, 0, 0] }, items: { 1: 5, 2: 3 } },
      { at: 'c', servants: { 7: [90, 1, 9, 9, 9, 0, 0, 0], 8: [1, 1, 1, 1, 1, 0, 0, 0] }, items: { 1: 9 } },
    ];
    const p = progress(history, [goal(7, { lv: 90, skillLv: [9, 9, 9] }), goal(8, { lv: 90 })]);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ from: 'b', to: 'c', arrived: [8], items: [[1, 4], [2, -3]], reached: [7] });
    expect(p[0]!.raised.map((r) => r.no)).toEqual([7]);
    expect(importJson(JSON.stringify({ ...emptyRoster('NA'), history }), 'NA').history).toEqual(history);
  });
});
