import { describe, it, expect } from 'vitest';
import type { CompactCE, Effect } from '../data/types';
import { applyCeFilter, describeCe, emptyCeFilter, fmtValue, groupValue, isFilterEmpty, type CeFilter } from './ceFilter';

const eff = (kind: Effect['kind'], value: number, extra: Partial<Effect> = {}): Effect =>
  ({ kind, target: 'self', lv: [{ value, turns: -1, count: -1 }], ...extra });
const ce = (no: number, effects: Effect[], effectsMlb = effects, extra: Partial<CompactCE> = {}): CompactCE =>
  ({ id: no, collectionNo: no, name: `ce${no}`, face: '', atkGrowth: [], effects, effectsMlb, unsupported: [], ...extra });

const kaleido = ce(34, [eff('gainNp', 8000)], [eff('gainNp', 10000)]);
const aerial = ce(683, [eff('cardUp', 80, { cards: ['buster'] }), eff('gainNp', 4000)], [eff('cardUp', 100, { cards: ['buster'] }), eff('gainNp', 5000)]);
const grail = ce(48, [eff('npDmgUp', 600)], [eff('npDmgUp', 800)]);
const carp = ce(212, [eff('gainNp', 5000), eff('powerUp', 1000, { target: 'ptAll', fieldTraits: [94000037] })]);
const aura = ce(900, [eff('atkUp', 150, { target: 'ptAll' })], undefined, { bonus: [{ eventId: 1, item: 0, kind: 'drop', value: 1 }], bonusMlb: [{ eventId: 1, item: 0, kind: 'drop', value: 2 }] });
const none = ce(1, []);
const all = [kaleido, aerial, grail, carp, aura, none];
const f = (p: Partial<CeFilter>): CeFilter => ({ ...emptyCeFilter(), ...p });
const nos = (xs: CompactCE[]) => xs.map((c) => c.collectionNo);

describe('applyCeFilter', () => {
  it('keeps every CE (newest first) with no filter', () => {
    expect(isFilterEmpty(emptyCeFilter())).toBe(true);
    expect(nos(applyCeFilter(all, emptyCeFilter(), true))).toEqual([900, 683, 212, 48, 34, 1]);
  });

  it('needs every chosen group (AND)', () => {
    expect(nos(applyCeFilter(all, f({ groups: ['np'] }), true))).toEqual([683, 212, 34]);
    expect(nos(applyCeFilter(all, f({ groups: ['np', 'card'] }), true))).toEqual([683]);
  });

  it('filters the card group by card', () => {
    expect(nos(applyCeFilter(all, f({ groups: ['card'], cards: ['arts'] }), true))).toEqual([]);
    expect(nos(applyCeFilter(all, f({ groups: ['card'], cards: ['arts', 'buster'] }), true))).toEqual([683]);
  });

  it('applies the minimum to the first group, at the MLB state', () => {
    expect(nos(applyCeFilter(all, f({ groups: ['np'], min: 80 }), true))).toEqual([34]);
    expect(nos(applyCeFilter(all, f({ groups: ['np'], min: 80 }), false))).toEqual([34]);
    expect(nos(applyCeFilter(all, f({ groups: ['np'], min: 81 }), false))).toEqual([]);
    expect(nos(applyCeFilter(all, f({ groups: ['np'], min: 50 }), false))).toEqual([212, 34]);
  });

  it('sorts by the first group value', () => {
    expect(nos(applyCeFilter(all, f({ groups: ['np'], sort: 'value' }), true))).toEqual([34, 683, 212]);
  });

  it('filters by target and conditions', () => {
    expect(nos(applyCeFilter(all, f({ target: 'party' }), true))).toEqual([900, 212]);
    expect(nos(applyCeFilter(all, f({ groups: ['power'], always: true }), true))).toEqual([]);
    expect(nos(applyCeFilter(all, f({ groups: ['power'] }), true))).toEqual([212]);
  });

  it('filters by event bonus and roster', () => {
    expect(nos(applyCeFilter(all, f({ bonus: true }), true))).toEqual([900]);
    expect(nos(applyCeFilter(all, f({ owned: true }), true, new Set([48, 34])))).toEqual([48, 34]);
  });
});

describe('values', () => {
  it('converts units: NP in 0.01%, buffs in permille, stars plain', () => {
    expect(groupValue(kaleido, true, 'np')).toBe(100);
    expect(groupValue(grail, true, 'npDmg')).toBe(80);
    expect(fmtValue('np', 100)).toBe('100%');
    expect(fmtValue('npDmg', 80)).toBe('+80%');
    expect(fmtValue('stars', 3)).toBe('3');
  });
});

describe('what a CE brings home', () => {
  const give = (collectionNo: number, farm: CompactCE['farm']) => ({ collectionNo, effects: [], effectsMlb: [], farm, farmMlb: farm } as unknown as CompactCE);
  const list = [give(1, [{ kind: 'bond', value: 20 }]), give(2, [{ kind: 'bond', value: 100 }]), give(3, [{ kind: 'qp', value: 100 }]),
    give(4, [{ kind: 'bond', value: 500, eventId: 7 }]), give(5, undefined)];
  it('shows only the ones for bond, the best that always works first', () => {
    expect(applyCeFilter(list, { ...emptyCeFilter(), farm: 'bond' }, true).map((c) => c.collectionNo)).toEqual([2, 1, 4]);
    expect(isFilterEmpty({ ...emptyCeFilter(), farm: 'bond' })).toBe(false);
  });
  it('is written on the CE', () => {
    const t = { ceCards: {}, ceGroups: {}, ceTargets: {}, ceCond: 'cond', ceNoEffects: 'none' } as never;
    const kinds = { bond: 'Bond', qp: 'QP', fp: 'FP', mc: 'MC', exp: 'EXP' };
    expect(describeCe(list[1]!, true, t, kinds)).toBe('Bond +10%');
    expect(describeCe(list[3]!, true, t, kinds)).toBe('Bond +50% [cond]');
    expect(describeCe(give(6, [{ kind: 'fp', value: 75, flat: true }]), true, t, kinds)).toBe('FP +75');
    expect(describeCe(list[4]!, true, t, kinds)).toBe('none');
  });
});
