import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clear } from 'idb-keyval';
import { IdbRosterStore, emptyRoster } from '../roster/store';
import { loadTeams, saveTeams } from '../saved/store';
import { autoOn, decide, resolve, sameContent, setAuto, syncNow, syncStatus } from './auto';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } });

/** The server's rules (rontaro-workers lib/fgoSync.js putDoc). */
const docs = new Map<string, { data: unknown; updatedAt: string }>();
let clock = 0, puts: string[] = [], beforePut: (() => void) | null = null;
const stamp = () => new Date(Date.UTC(2027, 0, 1) + ++clock * 1000).toISOString();
const serverSave = (k: string, data: unknown) => docs.set(k, { data: JSON.parse(JSON.stringify(data)), updatedAt: stamp() });
let down = false;
vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
  if (down) throw new TypeError('Failed to fetch');
  const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const [region, kind] = url.split('/sync/')[1].split('/');
  if (o.method !== 'PUT') return j(Object.fromEntries([...docs].filter(([k]) => k.startsWith(region)).map(([k, v]) => [k.split('/')[1], v])));
  beforePut?.(); beforePut = null;
  const { data, base } = JSON.parse(String(o.body)) as { data: unknown; base?: string | null }, k = `${region}/${kind}`;
  if (base !== undefined && (docs.get(k)?.updatedAt ?? null) !== base) return j({ error: 'changed', updatedAt: docs.get(k)?.updatedAt ?? null }, 409);
  serverSave(k, data); puts.push(k);
  return j({ ok: true, updatedAt: docs.get(k)!.updatedAt });
});

const store = new IdbRosterStore();
const svt = (collectionNo: number, lv = 90) => ({ collectionNo, lv, npLv: 1, skillLv: [10, 10, 10] as [number, number, number], append2Lv: 0, fou: 1000 });
const roster = (...nos: number[]) => ({ ...emptyRoster('JP'), servants: nos.map((n) => svt(n)) });
const mine = async () => (await store.load('JP')).servants.map((s) => s.collectionNo);
const theirs = () => (docs.get('JP/roster')?.data as ReturnType<typeof roster> | undefined)?.servants.map((s) => s.collectionNo);

beforeEach(async () => {
  await clear(); mem.clear(); docs.clear(); puts = []; beforePut = null; down = false;
  setAuto(false);
  localStorage.setItem('fgo-solver:sync', JSON.stringify({ token: 't', username: 'Mash', account: true }));
  localStorage.setItem('fgo-solver:auto-sync', 'a:mash');
});

describe('decide', () => {
  const at = { base: 'v1', rev: 3 };
  it.each([
    ['nothing new', at, 3, 'v1', false, false, 'none'], ['changed here', at, 4, 'v1', false, false, 'push'], ['emptied here on purpose', at, 4, 'v1', true, false, 'push'],
    ['changed there', at, 3, 'v2', false, false, 'pull'], ['changed on both', at, 4, 'v2', false, false, 'conflict'], ['the same change on both', at, 4, 'v2', false, true, 'adopt'],
    ['first time, server empty', undefined, 1, null, false, false, 'push'], ['first time, both empty', undefined, 0, null, true, false, 'adopt'],
    ['first time, nothing here', undefined, 0, 'v1', true, false, 'pull'], ['first time, both full', undefined, 1, 'v1', false, false, 'conflict'],
    ['gone from the server', at, 3, null, false, false, 'push'],
  ] as const)('%s', (_n, agreed, rev, server, empty, same, want) => { expect(decide(agreed, rev, server, empty, same)).toBe(want); });
});

it('sameContent ignores key order, missing values and the save date of a roster', () => {
  expect(sameContent({ a: 1, b: [{ x: 1, y: undefined }], updatedAt: '1' }, { updatedAt: '2', b: [{ x: 1 }], a: 1 })).toBe(true);
  expect(sameContent([{ updatedAt: '1' }], [{ updatedAt: '2' }])).toBe(false);
  expect(sameContent({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
});

describe('automatic sync', () => {
  it('uploads what is here the first time, then only what changes', async () => {
    await store.save(roster(1, 2));
    await syncNow(true);
    expect(theirs()).toEqual([1, 2]);
    expect(puts).toEqual(['JP/roster']);
    await syncNow(true);
    expect(puts).toHaveLength(1);
    await saveTeams('JP', [{ id: 'a', name: 'x', createdAt: '', slots: [], mcId: null }]);
    await syncNow(false, ['JP']);
    expect(puts).toEqual(['JP/roster', 'JP/teams']);
  });

  it('an empty device takes the account, and never uploads its nothing', async () => {
    serverSave('JP/roster', roster(5));
    await syncNow(true);
    expect(await mine()).toEqual([5]);
    expect(puts).toEqual([]);
    expect(syncStatus().pulls).toBeGreaterThan(0);
    await syncNow(true);
    expect(puts).toEqual([]);
  });

  it('newer data while the page is in use waits for the user', async () => {
    await store.save(roster(1)); await syncNow(true);
    serverSave('JP/roster', roster(1, 2));
    await syncNow(false);
    expect(await mine()).toEqual([1]);
    expect(syncStatus().newer).toBe(true);
    await syncNow(true);
    expect(await mine()).toEqual([1, 2]);
    expect(syncStatus().newer).toBe(false);
  });

  it('both changed: nothing is lost until the user chooses', async () => {
    for (const keep of ['device', 'server'] as const) {
      await store.save(roster(1)); docs.clear(); mem.delete('fgo-solver:sync-state'); await syncNow(true);
      await store.save(roster(1, 7)); serverSave('JP/roster', roster(1, 8));
      await syncNow(true);
      expect([await mine(), theirs()]).toEqual([[1, 7], [1, 8]]);
      const [c] = syncStatus().clashes;
      expect(c).toMatchObject({ region: 'JP', kind: 'roster' });
      await resolve(c, keep);
      const want = keep === 'device' ? [1, 7] : [1, 8];
      expect([await mine(), theirs()]).toEqual([want, want]);
      expect(syncStatus().clashes).toEqual([]);
    }
  });

  it('a save by someone else during the upload is not overwritten', async () => {
    await store.save(roster(1)); await syncNow(true);
    await store.save(roster(1, 7));
    beforePut = () => serverSave('JP/roster', roster(1, 8));
    await syncNow(false);
    expect([await mine(), theirs()]).toEqual([[1, 7], [1, 8]]);
    expect(syncStatus().clashes).toHaveLength(1);
  });

  it('a change made during the upload is uploaded next', async () => {
    await store.save(roster(1));
    let late: Promise<unknown> = Promise.resolve();
    beforePut = () => { late = store.save(roster(1, 2)); };
    await syncNow(false); await late; await syncNow(false);
    expect(theirs()).toEqual([1, 2]);
  });

  it('without network the change waits; changes made while logged out count too', async () => {
    await store.save(roster(1)); await syncNow(true);
    down = true; await store.save(roster(1, 2)); await syncNow(false);
    expect(syncStatus().error).toBeTruthy();
    down = false;
    const login = mem.get('fgo-solver:sync')!; mem.delete('fgo-solver:sync');
    await store.save(roster(1, 2, 3)); await syncNow(true);
    expect(theirs()).toEqual([1]);
    mem.set('fgo-solver:sync', login); await syncNow(true);
    expect(theirs()).toEqual([1, 2, 3]);
    expect(syncStatus().error).toBeNull();
  });

  it('a malformed document from the server replaces nothing', async () => {
    await store.save(roster(1)); await syncNow(true);
    serverSave('JP/roster', { version: 1, region: 'JP', servants: 'no' });
    await syncNow(true);
    expect(await mine()).toEqual([1]);
    expect(syncStatus().error).toBeTruthy();
  });

  it('does nothing when it is off or on for another login', async () => {
    await store.save(roster(1)); setAuto(false); await syncNow(true);
    localStorage.setItem('fgo-solver:auto-sync', 'a:other'); await syncNow(true);
    expect(docs.size).toBe(0);
    expect(autoOn({ token: '', username: 'mash' })).toBe(false);
    expect(await loadTeams('JP')).toEqual([]);
  });
});
