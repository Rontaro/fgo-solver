/**
 * Personal sync with rontaro-workers (api.rontaro.com/api/fgo): roster,
 * saved teams and saved results, one JSON document per region and kind. The
 * server accepts only the author's super-admin account. Shown in the personal
 * build (VITE_ENABLE_SYNC=true); on the public site the panel stays hidden
 * until the browser has opened a page with ?sync once (remembered in
 * localStorage) or already holds a session. The session token (an 8-hour admin
 * JWT) is kept in localStorage.
 */
import type { Region } from '../data/types';
import type { WatchDoc } from '../events/follow';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'https://api.rontaro.com';
const KEY = 'fgo-solver:sync';
const UNLOCK_KEY = 'fgo-solver:sync-unlocked';

/** ?sync in the address once: this browser shows the sync panel from then on. */
function unlocked(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('sync')) localStorage.setItem(UNLOCK_KEY, '1');
    return localStorage.getItem(UNLOCK_KEY) === '1' || !!localStorage.getItem(KEY);
  } catch { return false; }
}

export const SYNC_ENABLED = import.meta.env.VITE_ENABLE_SYNC === 'true' || unlocked();

export type SyncKind = 'roster' | 'teams' | 'results';
export interface SyncSession { token: string; username: string }
export type ServerDocs = Partial<Record<SyncKind, { data: unknown; updatedAt: string }>>;

export class SyncAuthError extends Error {}

export function getSession(): SyncSession | null {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) as SyncSession : null; } catch { return null; }
}
export function clearSession(): void {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}

async function call<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...init.headers },
  });
  if (res.status === 401 || res.status === 403) { if (token) clearSession(); throw new SyncAuthError(`HTTP ${res.status}`); }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function login(username: string, password: string): Promise<SyncSession> {
  const r = await call<{ token: string; username: string }>('/api/auth/fgo', { method: 'POST', body: JSON.stringify({ username, password }) });
  const s = { token: r.token, username: r.username };
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: session for this page only */ }
  return s;
}

export const fetchAll = (s: SyncSession, region: Region) => call<ServerDocs>(`/api/fgo/sync/${region}`, {}, s.token);

export const putDoc = (s: SyncSession, region: Region, kind: SyncKind, data: unknown) =>
  call<{ ok: true; updatedAt: string }>(`/api/fgo/sync/${region}/${kind}`, { method: 'PUT', body: JSON.stringify({ data }) }, s.token);

/** The followed servants and rate-ups: the server sends their Telegram alerts. */
export const fetchWatch = (s: SyncSession) => call<{ watch: WatchDoc | null }>('/api/fgo/watch', {}, s.token);
export const putWatch = (s: SyncSession, doc: WatchDoc) => call<{ ok: true }>('/api/fgo/watch', { method: 'PUT', body: JSON.stringify(doc) }, s.token);
export const testWatch = (s: SyncSession) => call<{ ok: true }>('/api/fgo/watch/test', { method: 'POST' }, s.token);
