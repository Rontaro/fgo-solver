import { describe, expect, it } from 'vitest';
import { altria, constants, mcCombat, member, prisonRuins } from '../engine/test-helpers';
import { initBattle } from '../engine/state';
import { simulate } from '../solver/solve';
import { teamKey } from '../solver/autocomplete';
import { NO_SCORE, readBoardMaps, readClassBoards, readGrandGroups, scoreOfSquares } from './boards';

const TRAIT = { buster: 4002, arts: 4001, quick: 4003 };
const square = (id: number, type: string, step: number, card?: keyof typeof TRAIT) => ({ id, upSkillLv: 1, targetSkill: { functions: [{ svals: [1, 2, 3].map((n) => ({ Value: n * step })), buffs: [{ type, ckSelfIndv: card ? [{ id: TRAIT[card] }] : [] }] }] } });
// The Saber board of the Atlas export (JP and NA): 4 squares of 2% and 3 of 4% per card, 2 of 5% NP damage, and others that are not for NPs.
const cards = (['buster', 'arts', 'quick'] as const).flatMap((c, i) => [20, 20, 20, 20, 40, 40, 40].map((v, n) => square(i * 10 + n, 'upCommandatk', v, c)));
const saber = { id: 1, parentClassBoardBaseId: 0, classes: [{ className: 'saber' }], squares: [...cards, square(40, 'upNpdamage', 50), square(41, 'upNpdamage', 50), square(50, 'upCriticaldamage', 20, 'buster'), { id: 60, upSkillLv: 0 }] };

describe('class boards', () => {
  const [board, ...others] = readClassBoards([saber, { ...saber, id: 10001, parentClassBoardBaseId: 1 }]);
  it('a finished board gives 20% per card and 10% NP damage; the Grand ones are left out', () => {
    expect(others).toEqual([]);
    expect(board!.max).toEqual({ buster: 200, arts: 200, quick: 200, np: 100 });
    expect(board!.step).toEqual({ buster: 20, arts: 20, quick: 20, np: 50 });
  });
  it('unlocked squares add up, unknown ones do not count', () => {
    expect(scoreOfSquares(board!, [0, 4, 4, 40, 50, 999])).toEqual({ ...NO_SCORE, buster: 60, np: 50 });
  });
});

describe('the map of a board', () => {
  const item = (id: number, amount: number) => ({ item: { id }, amount });
  const at = (s: object, i: number) => ({ posX: i, posY: -i, items: [item(50, 30)], ...s });
  const raw = (lines: number[][]) => [{ id: 1, parentClassBoardBaseId: 0, lines: lines.map(([a, b]) => ({ prevSquareId: a, nextSquareId: b })), squares: [
    at(square(1, 'upCriticaldamage', 20, 'arts'), 1), at(square(2, 'upCommandatk', 20, 'buster'), 2), { id: 3, posX: 3, posY: -3, items: [], upSkillLv: 0, lock: { items: [item(51, 1)] } }, { id: 4, posX: 4, posY: -4, items: [], upSkillLv: 0 }] }];
  it('keeps place, path, what it gives and costs', () => {
    expect(readBoardMaps(raw([[1, 2], [2, 3], [3, 4]]))[0]!.squares).toEqual([
      { id: 1, x: 1, y: -1, kind: 'crit', value: 20, card: 'arts', items: [[50, 30]] },
      { id: 2, x: 2, y: -2, prev: 1, kind: 'buster', value: 20, items: [[50, 30]] },
      { id: 3, x: 3, y: -3, prev: 2, kind: 'lock', items: [], lock: [[51, 1]] },
      { id: 4, x: 4, y: -4, prev: 3, kind: 'blank', items: [] }]);
  });
  it('stops the data build if a square had two ways', () => expect(() => readBoardMaps(raw([[1, 3], [2, 3]]))).toThrow('two ways to square 3'));
});

it('graphs with the same classes are places of one group', () => {
  const g = (id: number, ...classes: string[]) => ({ id, condSvtLv: 100, condSkillLv: 10, details: classes.map((baseClass) => ({ baseClass })) });
  expect(readGrandGroups([g(1, 'saber'), g(8, 'ruler', 'avenger'), g(9, 'avenger', 'ruler')])).toEqual([
    { classes: ['saber'], slots: 1, lv: 100, skillLv: 10 }, { classes: ['ruler', 'avenger'], slots: 2, lv: 100, skillLv: 10 }]);
  expect(readGrandGroups([])).toEqual([]);
});

describe('in battle', () => {
  const start = (over: object) => initBattle([member(altria, 'a', over)], mcCombat, 10, prisonRuins, constants).front[0]!;
  const score = { buster: 200, arts: 0, quick: 60, np: 100 };
  it('a Grand servant has 1000 ATK more', () => expect(start({ grand: true }).atk - start({}).atk).toBe(1000));
  it('the score is a set of permanent buffs that cannot be removed', () => {
    const had = start({}).buffs.length, got = start({ score }).buffs.slice(-3);
    expect(start({ score }).buffs.length).toBe(had + 3);
    expect(got.map((b) => [b.kind, b.cards?.[0], b.value, b.turns, b.passive])).toEqual([['cardUp', 'buster', 200, -1, true], ['cardUp', 'quick', 60, -1, true], ['npDmgUp', undefined, 100, -1, true]]);
  });
  it('both make the NP hit harder by what they say', () => {
    // Altria's Buster NP with a full gauge on the first wave; no other card or NP buff, so x1.2 x1.1 and ATK + 1000.
    const wave = { ...prisonRuins, waves: [prisonRuins.waves[0]!.map((e) => ({ ...e, hp: 1 }))], layouts: undefined };
    const full = { ...altria, passives: [], append2: [10_000] };
    const margin = (over: object) => { const r = simulate([member(full, 'a', { append2Lv: 1, ...over })], mcCombat, 10, wave, constants, [[{ kind: 'np', unit: 'a' }]]); if (!r.ok) throw new Error(r.reason); return r.margins![0]!; };
    const base = margin({}), atk = full.atkGrowth[89]!;
    expect(margin({ score }) / base).toBeCloseTo(1.2 * 1.1, 2);
    expect(margin({ grand: true }) / base).toBeCloseTo((atk + 1000) / atk, 2);
  });
  it('teams that differ only in them are not the same', () => {
    expect(new Set([{}, { grand: true }, { score }].map((o) => teamKey([member(altria, 'a', o as object)]))).size).toBe(3);
  });
});
