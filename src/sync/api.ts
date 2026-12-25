/**
 * Accounts on rontaro-workers (api.rontaro.com): roster, saved teams and saved results, one JSON document per region and
 * kind. Two kinds of login: the invited people's accounts (/api/fgo/account, a 30-day session) and the author's own
 * admin user (/api/fgo), which alone has the Telegram alerts. What an account sends and keeps is described in
 * pages/PrivacyPage.tsx: change both together.
 */
import type { Region } from '../data/types';
import type { WatchDoc } from '../events/follow';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'https://api.rontaro.com';
const KEY = 'fgo-solver:sync';
const UNLOCK_KEY = 'fgo-solver:sync-unlocked';

/** ?sync in the address once: this browser shows the author's extras (Telegram alerts) from then on. */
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
/** The server's reason for a refusal: 'credentials', 'invite', 'taken', 'limit'... */
export class SyncRefusal extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

export function getSession(): SyncSession | null {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) as SyncSession : null; } catch { return null; }
}
export function getAdminSession(): SyncSession | null {
  const s = getSession();
  return s && !s.account ? s : null;
}
function keep(s: SyncSession): SyncSession {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: session for this page only */ }
  return s;
}
export function clearSession(): void {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}

async function call<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...init.headers },
  });
  if (res.ok) return (await res.json()) as T;
  const code = ((await res.json().catch(() => ({}))) as { error?: unknown }).error;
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

export const putDoc = (s: SyncSession, region: Region, kind: SyncKind, data: unknown) =>
  call<{ ok: true; updatedAt: string }>(`${syncPath(s)}/${region}/${kind}`, { method: 'PUT', body: JSON.stringify({ data }) }, s.token);

/** The followed servants and rate-ups: the server sends their Telegram alerts. */
export const fetchWatch = (s: SyncSession) => call<{ watch: WatchDoc | null }>('/api/fgo/watch', {}, s.token);
export const putWatch = (s: SyncSession, doc: WatchDoc) => call<{ ok: true }>('/api/fgo/watch', { method: 'PUT', body: JSON.stringify(doc) }, s.token);
export const testWatch = (s: SyncSession) => call<{ ok: true }>('/api/fgo/watch/test', { method: 'POST' }, s.token);
