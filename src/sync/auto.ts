/**
 * Automatic sync of roster, teams and results with the account, both regions. Every upload names the server version it
 * replaces (`base`), and the server refuses it if someone else (another device, the roster key) saved meanwhile: nothing is
 * overwritten unseen. When both sides changed, the user chooses. Off until turned on, per device.
 */
import { useSyncExternalStore } from 'react';
import type { Region } from '../data/types';
import { IdbRosterStore, importJson, writeRoster } from '../roster/store';
import type { RosterDoc } from '../roster/types';
import { parseResults, parseTeams } from '../saved/io';
import { loadResults, loadTeams, writeResults, writeTeams } from '../saved/store';
import { fetchAll, getSession, putDoc, SyncAuthError, SyncChanged, type ServerDocs, type SyncKind, type SyncSession } from './api';
import { localRev, onLocalChange } from './changes';

export const KINDS: SyncKind[] = ['roster', 'teams', 'results'];
const REGIONS: Region[] = ['NA', 'JP'];
const ON = 'fgo-solver:auto-sync', STATE = 'fgo-solver:sync-state', PULLED = 'fgo-solver:sync-pulled';

/** What this device and the server last agreed on: the server's version and the local change count at that moment. */
export interface Agreed { base: string | null; rev: number }
export type Action = 'none' | 'adopt' | 'push' | 'pull' | 'conflict';

export function decide(agreed: Agreed | undefined, rev: number, server: string | null, localEmpty: boolean, same: boolean): Action {
  const dirty = !agreed || agreed.rev !== rev, moved = !agreed || agreed.base !== server;
  if (!moved) return dirty ? 'push' : 'none';
  if (server === null) return localEmpty ? 'adopt' : 'push';
  if (!dirty) return 'pull';
  if (same) return 'adopt';
  return !agreed && localEmpty ? 'pull' : 'conflict';
}

/** Key order and the roster's own save date do not count. */
export function sameContent(a: unknown, b: unknown): boolean {
  const norm = (v: unknown, top: boolean): unknown => Array.isArray(v) ? v.map((x) => norm(x, false))
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && !(top && k === 'updatedAt')).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => [k, norm(x, false)])) : v;
  return JSON.stringify(norm(a, true)) === JSON.stringify(norm(b, true));
}

export const isEmpty = (kind: SyncKind, v: unknown): boolean => {
  if (kind !== 'roster') return (v as unknown[]).length === 0;
  const r = v as RosterDoc;
  return !r.servants.length && !r.ces.length && !r.mcs.length && !r.friends.length && !r.items && !r.goals?.length && !r.classScore && !r.boardSquares && r.maxCost === undefined;
};

const rosters = new IdbRosterStore();
const local = (region: Region, kind: SyncKind): Promise<unknown> => (kind === 'roster' ? rosters.load(region) : kind === 'teams' ? loadTeams(region) : loadResults(region));
/** Checked like a file that is imported: a malformed document throws and nothing is written. */
const checked = (region: Region, kind: SyncKind, data: unknown): unknown => {
  const text = JSON.stringify(data);
  return kind === 'roster' ? importJson(text, region) : kind === 'teams' ? parseTeams(text) : parseResults(text);
};
const write = (region: Region, kind: SyncKind, v: unknown): Promise<void> =>
  kind === 'roster' ? writeRoster(v as RosterDoc) : kind === 'teams' ? writeTeams(region, v as never) : writeResults(region, v as never);

// ── What is remembered, per login ──
const ownerOf = (s: SyncSession) => `${s.account ? 'a' : 'u'}:${s.username.toLowerCase()}`;
const readAll = (): Record<string, Record<string, Agreed>> => { try { return JSON.parse(localStorage.getItem(STATE) ?? '{}'); } catch { return {}; } };
const agreedOn = (s: SyncSession, region: Region, kind: SyncKind): Agreed | undefined => readAll()[ownerOf(s)]?.[`${region}:${kind}`];
function agree(s: SyncSession, region: Region, kind: SyncKind, a: Agreed): void {
  const all = readAll(), o = ownerOf(s);
  localStorage.setItem(STATE, JSON.stringify({ ...all, [o]: { ...all[o], [`${region}:${kind}`]: a } }));
}

export const autoOn = (s: SyncSession | null): boolean => { try { return !!s && localStorage.getItem(ON) === ownerOf(s); } catch { return false; } };

// ── Status ──
export interface Clash { region: Region; kind: SyncKind; server: string }
export interface SyncStatus { busy: boolean; savedAt: string | null; error: string | null; expired: boolean; clashes: Clash[]; /** Newer data on the server, not taken yet: the page is in use. */ newer: boolean; /** Goes up when data on this device was replaced: pages read it again. */ pulls: number }
let status: SyncStatus = { busy: false, savedAt: null, error: null, expired: false, clashes: [], newer: false, pulls: 0 };
const watchers = new Set<() => void>();
const set = (p: Partial<SyncStatus>) => { status = { ...status, ...p }; watchers.forEach((f) => f()); };
export const syncStatus = () => status;
export const useSyncStatus = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f); }; }, syncStatus);

// ── The work, one at a time across the tabs ──
let chain: Promise<void> = Promise.resolve();
const alone = (f: () => Promise<void>): Promise<void> => {
  const locked = () => (navigator.locks ? navigator.locks.request('fgo-solver:sync', f) as Promise<void> : f());
  return (chain = chain.then(locked, locked));
};

async function syncRegion(s: SyncSession, region: Region, pull: boolean, again = true): Promise<{ pulled: boolean; newer: boolean; clashes: Clash[] }> {
  const docs: ServerDocs = await fetchAll(s, region);
  const out = { pulled: false, newer: false, clashes: [] as Clash[] };
  for (const kind of KINDS) {
    const rev = localRev(region, kind), mine = await local(region, kind), theirs = docs[kind];
    const server = theirs?.updatedAt ?? null;
    const act = decide(agreedOn(s, region, kind), rev, server, isEmpty(kind, mine), !!theirs && sameContent(mine, theirs.data));
    if (act === 'adopt') agree(s, region, kind, { base: server, rev });
    else if (act === 'conflict') out.clashes.push({ region, kind, server: server! });
    else if (act === 'pull') {
      if (!pull) { out.newer = true; continue; }
      const next = checked(region, kind, theirs!.data);
      if (localRev(region, kind) !== rev) continue; // changed just now: looked at again on the next run
      await write(region, kind, next);
      agree(s, region, kind, { base: server, rev });
      out.pulled = true;
    } else if (act === 'push') {
      try {
        const { updatedAt } = await putDoc(s, region, kind, mine, server);
        agree(s, region, kind, { base: updatedAt, rev });
      } catch (e) {
        if (!(e instanceof SyncChanged) || !again) throw e;
        const r = await syncRegion(s, region, pull, false); // someone saved in between: look again, once
        return { pulled: out.pulled || r.pulled, newer: r.newer, clashes: r.clashes };
      }
    }
  }
  return out;
}

/** Brings device and server together. `pull` = newer data from the server may replace what the pages are showing. */
export function syncNow(pull: boolean, regions: Region[] = REGIONS): Promise<void> {
  return alone(async () => {
    const s = getSession();
    if (!s || !autoOn(s)) return;
    set({ busy: true });
    let clashes = status.clashes.filter((c) => !regions.includes(c.region)), pulled = false, newer = false;
    try {
      for (const region of regions) {
        const r = await syncRegion(s, region, pull);
        clashes = [...clashes, ...r.clashes]; pulled ||= r.pulled; newer ||= r.newer;
      }
      set({ savedAt: new Date().toISOString(), error: null, expired: false });
    } catch (e) {
      set({ expired: e instanceof SyncAuthError, error: e instanceof Error ? e.message : String(e) });
    } finally {
      if (pulled) localStorage.setItem(PULLED, String(Date.now())); // the other tabs show the old data: they hear of it
      set({ busy: false, clashes, newer: newer || (!pull && status.newer && regions.length < REGIONS.length), pulls: status.pulls + (pulled ? 1 : 0) });
    }
  });
}

/** The user's answer when both sides changed. */
export async function resolve(c: Clash, keep: 'device' | 'server'): Promise<void> {
  const s = getSession();
  if (!s) return;
  const rev = localRev(c.region, c.kind);
  // the device's copy replaces exactly the version the user was told about; the server's counts as newer than an unchanged copy
  agree(s, c.region, c.kind, keep === 'device' ? { base: c.server, rev: -1 } : { base: null, rev });
  await syncNow(true, [c.region]);
}

export function setAuto(on: boolean): void {
  const s = getSession();
  if (on && s) { localStorage.setItem(ON, ownerOf(s)); void syncNow(true); }
  else { localStorage.removeItem(ON); set({ error: null, expired: false, clashes: [], newer: false }); }
}

const SAVE_AFTER = 3000, LOOK_EVERY = 60_000;

/** Called once by the app, which also calls syncNow(true) on opening and on login: saves shortly after each change, looks again on coming back. */
export function startAutoSync(): () => void {
  const timers = new Map<Region, ReturnType<typeof setTimeout>>();
  let looked = Date.now();
  const look = () => {
    if (document.visibilityState !== 'visible' || Date.now() - looked < LOOK_EVERY) return;
    looked = Date.now();
    void syncNow(false);
  };
  const online = () => { looked = 0; look(); };
  const otherTab = (e: StorageEvent) => { if (e.key === PULLED) set({ newer: true }); };
  const off = onLocalChange((region) => {
    clearTimeout(timers.get(region));
    timers.set(region, setTimeout(() => void syncNow(false, [region]), SAVE_AFTER));
  });
  document.addEventListener('visibilitychange', look);
  window.addEventListener('online', online);
  window.addEventListener('storage', otherTab);
  return () => {
    off(); timers.forEach(clearTimeout);
    document.removeEventListener('visibilitychange', look);
    window.removeEventListener('online', online);
    window.removeEventListener('storage', otherTab);
  };
}

/** "Update" on the notice: takes the newer data, and has the pages read again what another tab already took. */
export async function takeNewer(): Promise<void> {
  await syncNow(true);
  set({ newer: false, pulls: status.pulls + 1 });
}
