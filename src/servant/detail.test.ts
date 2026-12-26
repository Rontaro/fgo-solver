import { describe, expect, it } from 'vitest';
import altria from '../../test/fixtures/altria.json';
import { readDetail, rowsOf, visibleTraits, withEnglish } from './detail';

const f = (over: object) => ({ funcType: 'addStateShort', funcTargetType: 'self', funcTargetTeam: 'player', funcPopupText: 'X', functvals: [], buffs: [], svals: [], ...over });
const lv = (values: number[], over: object = {}) => values.map((Value) => ({ Rate: 1000, Value, ...over }));

describe('rowsOf', () => {
  it('gives each value its unit', () => {
    const [charge] = rowsOf([f({ funcType: 'gainNp', funcTargetType: 'ptAll', svals: lv([2000, 3000]) })]);
    expect(charge).toMatchObject({ target: 'party', by: 'lv', cells: [{ v: 20, pct: true }, { v: 30, pct: true }] });
    const [atk] = rowsOf([f({ buffs: [{ type: 'upAtk', name: 'ATK Up' }], svals: lv([100, 200], { Turn: 3, Count: -1 }) })]);
    expect(atk).toMatchObject({ label: 'ATK Up', turns: 3, times: 0, cells: [{ v: 10 }, { v: 20 }] });
    expect(rowsOf([f({ funcType: 'gainStar', svals: lv([5, 5]) })])[0].cells).toEqual([{ v: 5 }]);
  });
  it('shows no number for a value that is an id, only the chance', () => {
    const trigger = { buffs: [{ type: 'attackAfterFunction', name: 'Bonus' }] };
    expect(rowsOf([f({ ...trigger, svals: lv([962670, 962670]) })])).toEqual([]);
    expect(rowsOf([f({ ...trigger, svals: lv([962670, 962670], { Rate: 600 }) })])[0].cells).toEqual([{ chance: 60 }]);
  });
  it('leaves out what only works for enemies', () => {
    expect(rowsOf([f({ funcType: 'hastenNpturn', funcTargetTeam: 'enemy', svals: lv([1, 1]) })])).toEqual([]);
  });
  it('splits a Noble Phantasm by NP level and by Overcharge', () => {
    const np = (c: number) => lv([6000, 8000], { Correction: c });
    const rows = rowsOf([f({ funcType: 'damageNpIndividual', funcTargetType: 'enemy', svals: np(1500), svals2: np(1750) })]);
    expect(rows.map((r) => [r.kind, r.by, r.cells.map((c) => c.v)])).toEqual([['damage', 'lv', [600, 800]], ['super', 'oc', [150, 175]]]);
  });
});

describe('readDetail', () => {
  it('reads a whole servant, the current versions first', () => {
    const d = readDetail(altria);
    expect(d.skills).toHaveLength(3);
    expect(d.skills.every((l) => l.length > 0)).toBe(true);
    expect(d.nps[0].rank).toBe('A++');
    expect(d.deck).toHaveLength(5);
    expect(d.atk[1]).toBe(11221);
  });
  it('JP takes the English text of what NA has too', () => {
    const na = readDetail(altria);
    const jp = { ...na, name: 'アルトリア', nps: na.nps.map((n, i) => ({ ...n, id: i ? n.id : -1, text: '敵全体' })) };
    const r = withEnglish(jp, na);
    expect(r.name).toBe(na.name);
    expect(r.nps[0].text).toBe('敵全体');
    expect(r.nps.slice(1).map((n) => n.text)).toEqual(na.nps.slice(1).map((n) => n.text));
  });
});

it('visibleTraits drops the technical ones and what is shown elsewhere', () => {
  expect(visibleTraits(['unknown', 'genderFemale', 'classSaber', 'fiveStarServant', 'canBeInBattle', 'weakToEnumaElish', 'dragon'])).toEqual(['Weak To Enuma Elish', 'Dragon']);
});
