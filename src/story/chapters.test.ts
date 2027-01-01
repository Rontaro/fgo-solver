import { describe, expect, it } from 'vitest';
import type { QuestWar } from '../data/types';
import { chaptersOf, current, doneIn, mark } from './chapters';

const q = (id: number, phases: number[], type = 'main') => ({ id, name: `Q${id}`, type, phases, openedAt: 0, closedAt: 0 });
const wars: QuestWar[] = [
  { warId: 101, warName: 'Two', eventId: 0, quests: [q(20, [1])] },
  { warId: 100, warName: 'One', eventId: 0, quests: [q(12, [2, 3]), q(11, [1]), q(90, [1], 'free')] },
  { warId: 9001, warName: 'Event', eventId: 7, quests: [q(70, [1])] },
  { warId: 102, warName: 'No battles', eventId: 0, quests: [q(91, [1], 'free')] },
];
const all = chaptersOf(wars), [one, two] = all as [typeof all[0], typeof all[0]];

describe('the chapters', () => {
  it('main story only, chapters and quests in order, one battle for each phase', () => {
    expect(all.map((c) => c.id)).toEqual([100, 101]);
    expect(one.battles.map((b) => [b.key, b.n, b.of])).toEqual([['11-1', 1, 1], ['12-2', 1, 2], ['12-3', 2, 2]]);
  });
  it('battles are counted by section, where the map has them', () => {
    const [c] = chaptersOf([{ warId: 100, warName: 'One', eventId: 0, quests: [{ ...q(1, [1, 2]), sec: '4' }, { ...q(2, [1]), sec: '4' }, { ...q(3, [1]), sec: '5' }] }]);
    expect(c!.battles.map((b) => `${b.quest.sec} ${b.n}/${b.of}`)).toEqual(['4 1/3', '4 2/3', '4 3/3', '5 1/1']);
  });
  it('a battle won counts all the ones before; taking it back, all the ones after', () => {
    const p = mark(one, {}, 1);
    expect(p).toEqual({ 100: '12-2' });
    expect(doneIn(one, p)).toBe(2);
    expect(doneIn(one, mark(one, p, 2))).toBe(3);
    expect(doneIn(one, mark(one, p, 0))).toBe(0);
  });
  it('a battle that is no longer there keeps its place', () => expect(doneIn(one, { 100: '12-1' })).toBe(1));
  it('where the user is', () => {
    expect(current(all, {})).toBe(one);
    expect(current(all, { 100: '11-1' })).toBe(one);
    expect(current(all, { 100: '12-3' })).toBe(two);
    // started a later chapter first
    expect(current([...all, { ...two, id: 103, battles: [...two.battles, { ...two.battles[0]!, key: '20-2', phase: 2 }] }], { 103: '20-1' })!.id).toBe(103);
    expect(current(all, { 100: '12-3', 101: '20-1' })).toBeNull();
  });
});
