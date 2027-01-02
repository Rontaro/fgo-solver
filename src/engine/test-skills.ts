/* Servants made for a test out of Atlas-like functions: skills with the effects a rule is about, an NP of Altria's without extras. */
import castoriaRaw from '../../test/fixtures/castoria.json';
import { compactServant } from '../data/compact';
import type { CompactServant } from '../data/types';
import { altria } from './test-helpers';

export const t = (...ids: number[]) => ids.map((id) => ({ id: Math.abs(id), name: '', ...(id < 0 && { negative: true }) }));
export const func = (funcType: string, target: string, sval: object, more: object = {}) => ({ funcType, funcTargetType: target, funcTargetTeam: 'playerAndEnemy', functvals: [], funcquestTvals: [], traitVals: [], buffs: [], svals: Array(10).fill({ Rate: 1000, ...sval }), ...more });
export const buff = (type: string, target: string, sval: object, b: object = {}, more: object = {}) => func('addStateShort', target, { Turn: 3, Count: -1, ...sval }, { buffs: [{ type, buffGroup: 0, ckSelfIndv: [], ckOpIndv: [], vals: t(3004), script: {}, ...b }], ...more });
export const raw = (skills: object[][], more: object = {}) => ({
  ...(castoriaRaw as any), id: 9935, collectionNo: 9935, appendPassive: [], classPassive: [], noblePhantasms: [],
  skills: skills.map((functions, i) => ({ id: i + 1, num: i + 1, priority: 1, coolDown: Array(10).fill(5), functions, script: {} })), ...more,
});
export const made = (skills: object[][], more: object = {}, triggers?: ReadonlyMap<number, any>) => ({ ...(compactServant(raw(skills, more) as any, triggers as any) as CompactServant), np: { ...altria.np!, extra: [] } }) as CompactServant;
