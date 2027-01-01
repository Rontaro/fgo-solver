/**
 * Accounts on rontaro-workers (api.rontaro.com): roster, saved teams and saved results, one JSON document per region and
 * kind. Two kinds of login: the invited people's accounts (/api/fgo/account, a 30-day session) and the author's own
 * admin user (/api/fgo). What an account sends and keeps is described in
 * pages/PrivacyPage.tsx: change both together.
 */
import { useSyncExternalStore } from 'react';
import type { Region } from '../data/types';
import type { WatchDoc } from '../events/follow';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'https://api.rontaro.com';
const KEY = 'fgo-solver:sync';
const UNLOCK_KEY = 'fgo-solver:sync-unlocked';

/** ?sync in the address once: this browser shows the author's extras (fga/enabled.ts) from then on. */
function unlocked(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('sync')) localStorage.setItem(UNLOCK_KEY, '1');
    return localStorage.getItem(UNLOCK_KEY) === '1' || !!getAdminSession();
  } catch { return false; }
}

export const SYNC_ENABLED = import.meta.env.VITE_ENABLE_SYNC === 'true' || unlocked();

export type SyncKind = 'roster' | 'teams' | 'results';
/** `account` is missing for the author's admin user (and in the sessions saved before accounts existed). */
export interface SyncSession { token: string; username: string; account?: true }
export type ServerDocs = Partial<Record<SyncKind, { data: unknown; updatedAt: string }>>;

export class SyncAuthError extends Error {}
/** The server has another version than the one the save was meant to replace. */
export class SyncChanged extends Error {}
/** The server's reason for a refusal: 'credentials', 'invite', 'taken', 'limit'... */
export class SyncRefusal extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

let raw: string | null = null, parsed: SyncSession | null = null;
export function getSession(): SyncSession | null {
  try {
    const now = localStorage.getItem(KEY);
    if (now !== raw) { parsed = now ? JSON.parse(now) as SyncSession : null; raw = now; }
    return parsed;
  } catch { return null; }
}
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
/** The login of this browser, kept in step with every part of the page and the other tabs. */
export const useSession = () => useSyncExternalStore((f) => {
  listeners.add(f); window.addEventListener('storage', f);
  return () => { listeners.delete(f); window.removeEventListener('storage', f); };
}, getSession);
export function getAdminSession(): SyncSession | null {
  const s = getSession();
  return s && !s.account ? s : null;
}
function keep(s: SyncSession): SyncSession {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: not logged in */ }
  changed();
  return s;
}
export function clearSession(): void {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  changed();
}

async function call<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...init.headers },
  });
  if (res.ok) return (await res.json()) as T;
  const code = ((await res.json().catch(() => ({}))) as { error?: unknown }).error;
  if (res.status === 409 && code === 'changed') throw new SyncChanged('changed');
  if (res.status === 429) throw new SyncRefusal('limit');
  // a 403 about the password typed is an answer, not a session that ended
  if (typeof code === 'string' && REASONS.has(code)) throw new SyncRefusal(code);
  if (res.status === 401 || res.status === 403) { if (token) clearSession(); throw new SyncAuthError(`HTTP ${res.status}`); }
  throw new Error(`HTTP ${res.status}`);
}
const REASONS = new Set(['credentials', 'username', 'password', 'terms', 'invite', 'taken']);

const ACCOUNT = '/api/fgo/account';
const post = <T,>(path: string, body: unknown, token?: string) => call<T>(path, { method: 'POST', body: JSON.stringify(body) }, token);
type Entered = { token: string; username: string };

/** An account first, then the author's admin user, which is asked for only when no account matches. */
export async function login(username: string, password: string): Promise<SyncSession> {
  try {
    const r = await post<Entered>(`${ACCOUNT}/login`, { username, password });
    return keep({ token: r.token, username: r.username, account: true });
  } catch (e) {
    if (!(e instanceof SyncRefusal && e.code === 'credentials')) throw e;
  }
  try {
    const r = await post<Entered>('/api/auth/fgo', { username, password });
    return keep({ token: r.token, username: r.username });
  } catch (e) {
    throw e instanceof SyncAuthError ? new SyncRefusal('credentials') : e;
  }
}

type WithCode = Entered & { recoveryCode: string };
const entered = (r: WithCode) => ({ session: keep({ token: r.token, username: r.username, account: true }), recoveryCode: r.recoveryCode });
export const register = async (username: string, password: string, invite: string, terms: string) =>
  entered(await post<WithCode>(`${ACCOUNT}/register`, { username, password, invite, terms }));
export const recover = async (username: string, recoveryCode: string, password: string) =>
  entered(await post<WithCode>(`${ACCOUNT}/recover`, { username, recoveryCode, password }));
export const changePassword = async (s: SyncSession, password: string, newPassword: string) => {
  const r = await post<Entered>(`${ACCOUNT}/password`, { password, newPassword }, s.token);
  return keep({ token: r.token, username: r.username, account: true });
};
export const logoutAll = (s: SyncSession) => post<{ ok: true }>(`${ACCOUNT}/logout-all`, {}, s.token);
export const deleteAccount = (s: SyncSession, password: string) => post<{ ok: true }>(`${ACCOUNT}/delete`, { password }, s.token);
export const exportAccount = (s: SyncSession) => call<unknown>(`${ACCOUNT}/export`, {}, s.token);

const syncPath = (s: SyncSession) => (s.account ? `${ACCOUNT}/sync` : '/api/fgo/sync');
export const fetchAll = (s: SyncSession, region: Region) => call<ServerDocs>(`${syncPath(s)}/${region}`, {}, s.token);

export const putDoc = (s: SyncSession, region: Region, kind: SyncKind, data: unknown, base?: string | null) =>
  call<{ ok: true; updatedAt: string }>(`${syncPath(s)}/${region}/${kind}`, { method: 'PUT', body: JSON.stringify({ data, base }) }, s.token);

/** The roster key of a login: dates only, the key itself is in the answer that makes it. */
export interface KeyInfo { createdAt: string; lastUsedAt: string | null }
const keyPath = (s: SyncSession) => (s.account ? `${ACCOUNT}/key` : '/api/fgo/key');
export const fetchKey = async (s: SyncSession) => (await call<{ key: KeyInfo | null }>(keyPath(s), {}, s.token)).key;
export const createKey = (s: SyncSession) => post<{ key: string; createdAt: string }>(keyPath(s), {}, s.token);
export const deleteKey = (s: SyncSession) => call<{ ok: true }>(keyPath(s), { method: 'DELETE' }, s.token);

/** The followed servants and rate-ups: the server sends their alerts to the linked Telegram chat (`telegram` = there is one). */
const watchPath = (s: SyncSession) => (s.account ? `${ACCOUNT}/watch` : '/api/fgo/watch');
export const fetchWatch = (s: SyncSession) => call<{ watch: WatchDoc | null; telegram?: boolean }>(watchPath(s), {}, s.token);
export const putWatch = (s: SyncSession, doc: WatchDoc) => call<{ ok: true }>(watchPath(s), { method: 'PUT', body: JSON.stringify(doc) }, s.token);
export const testWatch = (s: SyncSession) => call<{ ok: true }>(`${watchPath(s)}/test`, { method: 'POST' }, s.token);
/** Accounts only: a t.me link that connects the chat it is opened from. The author's chat is the tracker's. */
export const telegramLink = (s: SyncSession) => post<{ url: string }>(`${ACCOUNT}/telegram`, {}, s.token);
export const unlinkTelegram = (s: SyncSession) => call<{ ok: true }>(`${ACCOUNT}/telegram`, { method: 'DELETE' }, s.token);
