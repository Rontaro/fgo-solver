import { get, set } from 'idb-keyval';
import { SCORE_KINDS, type ClassScore, type ClassScores } from '../data/boards';
import { localChanged } from '../sync/changes';
import type { Friend, Goal, Snapshot, OwnedCE, OwnedServant, Region, RosterDoc, RosterStore } from './types';

export function emptyRoster(region: Region): RosterDoc {
  return { version: 1, region, servants: [], ces: [], mcs: [], friends: [], updatedAt: new Date(0).toISOString() };
}

const key = (region: Region) => `roster:${region}`;

export class IdbRosterStore implements RosterStore {
  private readonly clock: () => Date;
  constructor(clock: () => Date = () => new Date()) {
    this.clock = clock;
  }

  async load(region: Region): Promise<RosterDoc> {
    const doc = await get<RosterDoc>(key(region));
    return doc ?? emptyRoster(region);
  }

  async save(doc: RosterDoc): Promise<RosterDoc> {
    const saved: RosterDoc = { ...doc, updatedAt: this.clock().toISOString() };
    await set(key(doc.region), saved);
    localChanged(doc.region, 'roster');
    return saved;
  }
}

/** A roster that comes from the account: kept as it is, and not a change to upload. */
export const writeRoster = (doc: RosterDoc): Promise<void> => set(key(doc.region), doc);

export class RosterValidationError extends Error {
  readonly path: string;
  constructor(path: string, problem: string) {
    super(`${path}: ${problem}`);
    this.name = 'RosterValidationError';
    this.path = path;
  }
}

export function exportJson(doc: RosterDoc): string {
  return JSON.stringify(doc, null, 2);
}

function obj(v: unknown, path: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw new RosterValidationError(path, 'expected an object');
  }
  return v as Record<string, unknown>;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) throw new RosterValidationError(path, 'expected an array');
  return v;
}

function int(v: unknown, path: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new RosterValidationError(path, 'expected an integer');
  if (v < min || v > max) throw new RosterValidationError(path, `expected ${min}..${max}, got ${v}`);
  return v;
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string') throw new RosterValidationError(path, 'expected a string');
  return v;
}

const ID_MAX = Number.MAX_SAFE_INTEGER;

function parseServant(v: unknown, path: string): OwnedServant {
  const o = obj(v, path);
  const skills = arr(o.skillLv, `${path}.skillLv`);
  if (skills.length !== 3) throw new RosterValidationError(`${path}.skillLv`, 'expected 3 entries');
  const s: OwnedServant = {
    collectionNo: int(o.collectionNo, `${path}.collectionNo`, 1, ID_MAX),
    lv: int(o.lv, `${path}.lv`, 1, 120),
    npLv: int(o.npLv, `${path}.npLv`, 1, 5),
    skillLv: [
      int(skills[0], `${path}.skillLv[0]`, 1, 10),
      int(skills[1], `${path}.skillLv[1]`, 1, 10),
      int(skills[2], `${path}.skillLv[2]`, 1, 10),
    ],
    append2Lv: int(o.append2Lv, `${path}.append2Lv`, 0, 10),
    fou: int(o.fou, `${path}.fou`, 0, 2000),
  };
  for (const k of ['append3Lv', 'append5Lv'] as const) if (o[k] !== undefined && o[k] !== 0) s[k] = int(o[k], `${path}.${k}`, 0, 10);
  if (o.grand === true) s.grand = true;
  if (o.grandPlan === true) s.grandPlan = true;
  if (o.bond5 === true) s.bond5 = true;
  if (o.coins !== undefined) s.coins = int(o.coins, `${path}.coins`, 0, 99_999);
  if (o.defaultCe !== undefined) s.defaultCe = int(o.defaultCe, `${path}.defaultCe`, 1, ID_MAX);
  return s;
}

function parseCE(v: unknown, path: string): OwnedCE {
  const o = obj(v, path);
  const collectionNo = int(o.collectionNo, `${path}.collectionNo`, 1, ID_MAX);
  const lv = int(o.lv, `${path}.lv`, 1, 100);
  if (typeof o.mlb !== 'boolean') throw new RosterValidationError(`${path}.mlb`, 'expected a boolean');
  return { collectionNo, lv, mlb: o.mlb };
}

function parseFriend(v: unknown, path: string): Friend {
  const o = obj(v, path);
  const f: Friend = { name: str(o.name, `${path}.name`), servant: parseServant(o.servant, `${path}.servant`) };
  if (o.ce !== undefined) f.ce = parseCE(o.ce, `${path}.ce`);
  return f;
}

function parseItems(v: unknown): Record<number, number> {
  return Object.fromEntries(Object.entries(obj(v, 'items')).map(([id, n]) => [int(Number(id), 'items', 1, ID_MAX), int(n, `items.${id}`, 0, ID_MAX)]));
}

function parseGoals(v: unknown): Goal[] {
  const seen = new Set<number>();
  return arr(v, 'goals').map((x, i): Goal => {
    const p = `goals[${i}]`, { collectionNo, lv, skillLv, append2Lv, append3Lv = 0, append5Lv = 0 } = parseServant({ ...obj(x, p), npLv: 1, fou: 0 }, p);
    return { collectionNo, lv, skillLv, append2Lv, append3Lv, append5Lv };
  }).filter((g) => !seen.has(g.collectionNo) && seen.add(g.collectionNo));
}

const SNAPSHOTS = 60;
function parseHistory(v: unknown): Snapshot[] {
  return arr(v, 'history').slice(-SNAPSHOTS).map((x, i): Snapshot => {
    const p = `history[${i}]`, o = obj(x, p);
    return {
      at: str(o.at, `${p}.at`), items: parseItems(o.items),
      servants: Object.fromEntries(Object.entries(obj(o.servants, `${p}.servants`)).map(([no, l]) => [
        int(Number(no), `${p}.servants`, 1, ID_MAX), arr(l, `${p}.servants.${no}`).map((n, k) => int(n, `${p}.servants.${no}[${k}]`, 0, 120)),
      ])),
    };
  });
}

function parseScores(v: unknown): ClassScores {
  return Object.fromEntries(Object.entries(obj(v, 'classScore')).map(([id, x]) => {
    const p = `classScore.${id}`, s = obj(x, p);
    return [int(Number(id), 'classScore', 1, ID_MAX), Object.fromEntries(SCORE_KINDS.map((k) => [k, int(s[k], `${p}.${k}`, 0, 1000)])) as unknown as ClassScore];
  }));
}

function parseSquares(v: unknown): Record<number, number[]> {
  return Object.fromEntries(Object.entries(obj(v, 'boardSquares')).map(([id, x]) => {
    const p = `boardSquares.${id}`;
    if (!Array.isArray(x)) throw new RosterValidationError(p, 'expected an array');
    return [int(Number(id), 'boardSquares', 1, ID_MAX), x.map((n, i) => int(n, `${p}[${i}]`, 1, ID_MAX))];
  }));
}

/** Parses and validates a roster JSON export for `region`; unknown fields are dropped. */
export function importJson(text: string, region: Region): RosterDoc {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new RosterValidationError('$', 'invalid JSON');
  }
  const o = obj(raw, '$');
  if (o.version !== 1) throw new RosterValidationError('version', 'expected 1');
  if (o.region !== 'NA' && o.region !== 'JP') throw new RosterValidationError('region', "expected 'NA' or 'JP'");
  if (o.region !== region) throw new RosterValidationError('region', `expected ${region}, got ${o.region}`);
  return {
    version: 1,
    region,
    servants: arr(o.servants, 'servants').map((s, i) => parseServant(s, `servants[${i}]`)),
    ces: arr(o.ces, 'ces').map((c, i) => parseCE(c, `ces[${i}]`)),
    mcs: arr(o.mcs, 'mcs').map((m, i) => {
      const mo = obj(m, `mcs[${i}]`);
      return { id: int(mo.id, `mcs[${i}].id`, 1, ID_MAX), lv: int(mo.lv, `mcs[${i}].lv`, 1, 10) };
    }),
    friends: arr(o.friends, 'friends').map((f, i) => parseFriend(f, `friends[${i}]`)),
    ...(o.items !== undefined && { items: parseItems(o.items) }),
    ...(o.goals !== undefined && { goals: parseGoals(o.goals) }),
    ...(o.history !== undefined && { history: parseHistory(o.history) }),
    ...(o.classScore !== undefined && { classScore: parseScores(o.classScore) }),
    ...(o.boardSquares !== undefined && { boardSquares: parseSquares(o.boardSquares) }),
    ...(o.maxCost !== undefined && { maxCost: int(o.maxCost, 'maxCost', 20, 200) }),
    updatedAt: str(o.updatedAt, 'updatedAt'),
  };
}
