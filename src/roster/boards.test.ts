import { describe, expect, it } from 'vitest';
import { NO_SCORE, type ClassBoard, type GrandGroup } from '../data/boards';
import type { CompactServant } from '../data/types';
import { altria } from '../engine/test-helpers';
import { grandNeed, grandPicks, boardWorth, goalWeight, isReady, setGrand, withBoards } from './boards';
import { newOwned } from './defaults';
import { grailsBetween, parseChaldeaBackup } from './chaldea';
import { emptyRoster, exportJson, importJson } from './store';

const svt = (collectionNo: number, className: string, over: Partial<CompactServant> = {}): CompactServant => ({ ...altria, id: collectionNo, collectionNo, className, ...over });
const st = { ...altria.np!, aoe: false };
const servants = new Map([svt(1, 'saber'), svt(2, 'saber', { np: st }), svt(3, 'saber', { np: null }), svt(4, 'ruler'), svt(5, 'avenger'), svt(6, 'ruler')].map((s) => [s.collectionNo, s]));
const saber: GrandGroup = { classes: ['saber'], slots: 1, lv: 100, skillLv: 10 }, extra: GrandGroup = { classes: ['ruler', 'avenger'], slots: 2, lv: 100, skillLv: 10 };
const max = { buster: 200, arts: 200, quick: 200, np: 100 };
const board = (id: number, ...classes: string[]): ClassBoard => ({ id, classes, max, step: { ...max }, squares: { 7: ['buster', 40], 8: ['np', 50] } });
const constants = { boards: [board(1, 'saber'), board(8, 'ruler', 'avenger')], grand: [saber, extra], classAtk: {} };
const own = (...nos: number[]) => nos.map(newOwned);
const grands = (l: { grand?: true; collectionNo: number }[]) => l.filter((o) => o.grand).map((o) => o.collectionNo);

describe('choosing Grand servants', () => {
  it('one per class: the new one takes the place', () => {
    const one = setGrand(own(1, 2, 4), 1, true, saber, servants);
    expect(grands(one)).toEqual([1]);
    expect(grands(setGrand(one, 2, true, saber, servants))).toEqual([2]);
    expect(grands(setGrand(one, 1, false, saber, servants))).toEqual([]);
  });
  it('the Extra classes share theirs, and leave the others alone', () => {
    const two = [1, 4, 5].reduce((l, no) => setGrand(l, no, true, no === 1 ? saber : extra, servants), own(1, 4, 5, 6));
    expect(grands(two)).toEqual([1, 4, 5]);
    expect(grands(setGrand(two, 6, true, extra, servants))).toEqual([1, 5, 6]);
  });
  it('the strongest NP first, with what is still needed; who does no damage is not there', () => {
    const picks = grandPicks([newOwned(3), newOwned(2), { ...newOwned(1), lv: 100, skillLv: [10, 9, 10] }], servants, saber);
    expect(picks.map((p) => [p.svt.collectionNo, p.needLv, p.needSkills])).toEqual([[1, false, 1], [2, true, 0]]);
    expect(picks[0]!.gain).toBeCloseTo(100_000 / altria.atkGrowth[99]!, 5);
  });
});

describe('preparing them', () => {
  it('a plan has its own places and is never counted in a fight', () => {
    const l = setGrand(setGrand(own(1, 2), 1, true, saber, servants), 2, true, saber, servants, 'grandPlan');
    expect([grands(l), l.filter((o) => o.grandPlan).map((o) => o.collectionNo)]).toEqual([[1], [2]]);
    expect(setGrand(l, 1, true, saber, servants, 'grandPlan').filter((o) => o.grandPlan).map((o) => o.collectionNo)).toEqual([1]);
    expect(importJson(exportJson({ ...emptyRoster('NA'), servants: l }), 'NA').servants).toEqual(l);
    expect(withBoards(l, undefined, servants, { ...constants, grand: [] }).some((o) => o.grand)).toBe(false);
  });
  it('grails by rarity', () => {
    expect([grailsBetween(5, 90, 100), grailsBetween(5, 94, 100), grailsBetween(4, 80, 100), grailsBetween(5, 100, 100), grailsBetween(5, 120, 100)]).toEqual([5, 3, 7, 0, 0]);
  });
  it('says what is missing', () => {
    const mats = { items: {}, servants: { 1: { a: [[], [], [], [[6001, 5]]] as [number, number][][], s: Array.from({ length: 9 }, (_, i): [number, number][] => [[6500 + i, 1]]) } } };
    const n = grandNeed({ ...newOwned(1), skillLv: [10, 9, 8] }, servants.get(1)!, saber, mats);
    expect([n.lv, n.grails, n.skills, isReady(n)]).toEqual([true, grailsBetween(altria.rarity, 90, 100), true, false]);
    expect([...n.mats!].sort()).toEqual([[6507, 1], [6508, 2]]);
    expect(isReady(grandNeed({ ...newOwned(1), lv: 100 }, servants.get(1)!, saber, null))).toBe(true);
  });
});

describe('class score', () => {
  it('goes to the servants of the board; Grand only where the region has it', () => {
    const list = setGrand(own(1, 4), 1, true, saber, servants), scores = { 1: { ...NO_SCORE, np: 50 }, 8: NO_SCORE };
    expect(withBoards(list, scores, servants, constants)).toEqual([{ ...newOwned(1), grand: true, score: scores[1] }, newOwned(4)]);
    expect(grands(withBoards(list, scores, servants, { ...constants, grand: [] }))).toEqual([]);
  });
  it('first the card the attackers use and NP damage, on the class with more strength; nothing when complete', () => {
    const roster = [newOwned(2), { ...newOwned(4), npLv: 5 }];
    const [one, eight] = boardWorth(roster, servants, constants);
    expect([one!.board.id, eight!.board.id]).toEqual([1, 8]);
    // The kinds nobody uses are worth nothing; NP damage more than a card, since a 3T has more card buffs.
    for (const b of [one!, eight!]) { expect(b.weight.arts + b.weight.quick).toBe(0); expect(b.weight.np).toBeGreaterThan(b.weight.buster); }
    expect(eight!.weight.buster).toBeGreaterThan(one!.weight.buster);
    expect(boardWorth([], servants, constants).every((b) => !b.who.length && b.weight.np === 0)).toBe(true);
    expect(goalWeight(['arts'])).toEqual({ ...NO_SCORE, arts: 0.5, np: 1 / 1.5 });
  });
});

describe('kept with the roster', () => {
  it('in the JSON file, without the joined score', () => {
    const doc = { ...emptyRoster('JP'), servants: [{ ...newOwned(1), grand: true as const }], classScore: { 1: { ...max } }, boardSquares: { 1: [7, 8] } };
    expect(importJson(exportJson(doc), 'JP')).toEqual(doc);
    expect(importJson(exportJson({ ...doc, servants: [{ ...newOwned(1), score: max }] }), 'JP').servants).toEqual([newOwned(1)]);
    expect(() => importJson(exportJson({ ...doc, classScore: { 1: { ...max, np: -5 } } }), 'JP')).toThrow('classScore.1.np');
    expect(() => importJson(exportJson({ ...doc, boardSquares: { 1: [0] } }), 'JP')).toThrow('boardSquares.1[0]');
  });
  it('from a Chaldea backup', () => {
    const user = (classBoards: object) => ({ version: 1, users: [{ region: 'jp', servants: { 1: { cur: { favorite: true, ascension: 4 }, grandSvt: true }, 2: { cur: { favorite: true }, grandSvt: false } }, classBoards }] });
    const r = parseChaldeaBackup(user({ 1: { unlockedSquares: [8], enhancedSquares: [7] }, 8: { enhancedSquares: [] } }), 'JP', { boards: constants.boards });
    expect(grands(r.servants)).toEqual([1]);
    expect(r.classScore).toEqual({ 1: { ...NO_SCORE, buster: 40 } });
    expect(r.boardSquares).toEqual({ 1: [7] });
    expect(parseChaldeaBackup(user({}), 'JP', { boards: constants.boards }).classScore).toBeUndefined();
  });
});
