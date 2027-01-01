/** JSON export / import of saved teams and results (light validation: malformed entries are dropped). */
import { SCORE_KINDS } from '../data/boards';
import { okStats } from '../solverui/slotStats';
import type { SavedResult, SavedTeam } from './store';

export function download(name: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

function list(text: string): unknown[] {
  const v: unknown = JSON.parse(text);
  if (!Array.isArray(v)) throw new Error('expected a JSON array');
  return v;
}

const okSlot = (s: unknown) => isObj(s) && typeof s.kind === 'string' && (s.collectionNo === null || isInt(s.collectionNo))
  && (s.ceNo === null || isInt(s.ceNo)) && isInt(s.ceLv) && typeof s.ceMlb === 'boolean' && (s.stats === undefined || okStats(s.stats));

export function parseTeams(text: string): SavedTeam[] {
  return list(text).filter((x): x is SavedTeam => isObj(x) && typeof x.name === 'string' && typeof x.createdAt === 'string'
    && Array.isArray(x.slots) && x.slots.length === 6 && x.slots.every(okSlot) && (x.mcId === null || isInt(x.mcId)));
}

const okScore = (s: unknown) => isObj(s) && SCORE_KINDS.every((k) => isInt(s[k]) && (s[k] as number) >= 0 && (s[k] as number) <= 1000);

const okMember = (m: unknown) => isObj(m) && typeof m.key === 'string' && isInt(m.collectionNo) && isInt(m.lv) && isInt(m.npLv)
  && Array.isArray(m.skillLv) && m.skillLv.length === 3 && isInt(m.append2Lv) && isInt(m.fou)
  && (m.append3Lv === undefined || isInt(m.append3Lv)) && (m.append5Lv === undefined || isInt(m.append5Lv))
  && (m.grand === undefined || m.grand === true) && (m.bond5 === undefined || m.bond5 === true) && (m.score === undefined || okScore(m.score))
  && (m.ceNo === null || isInt(m.ceNo)) && isInt(m.ceLv) && typeof m.ceMlb === 'boolean' && typeof m.support === 'boolean';

const okHold = (h: unknown) => isObj(h) && isInt(h.wave) && typeof h.odds === 'number' && Array.isArray(h.risks)
  && Array.isArray(h.foes) && h.foes.every((f) => isObj(f) && typeof f.name === 'string' && typeof f.left === 'number' && typeof f.max === 'number');

export function parseResults(text: string): SavedResult[] {
  return list(text).filter((x): x is SavedResult => isObj(x) && typeof x.name === 'string' && typeof x.createdAt === 'string'
    && isObj(x.quest) && isInt(x.quest.id) && isInt(x.quest.phase) && typeof x.quest.label === 'string'
    && Array.isArray(x.members) && x.members.every(okMember) && Array.isArray(x.front) && Array.isArray(x.back)
    && isInt(x.mcId) && (x.kind === 'solution' || x.kind === 'closest') && Array.isArray(x.turns) && x.turns.every(Array.isArray)
    && (x.hold === undefined || okHold(x.hold)) && (x.chance === undefined || (typeof x.chance === 'number' && x.chance > 0 && x.chance <= 1)) && isInt(x.actions) && typeof x.usesSwap === 'boolean' && typeof x.dataVersion === 'string');
}
