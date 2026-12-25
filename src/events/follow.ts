import { useSyncExternalStore } from 'react';
import type { ExpectedItem, Forecast, Live } from './atlas';

/** A followed rate-up. `ids` are its banners (a GSSR has one per pool), the same on JP and NA; `margin` 0 = NA's real date. */
export interface Pin { ids: number[]; kind: 'banner' | 'gssr'; name: string; at: number; margin: number; svtIds: number[] }
export interface Follow {
  servants: { id: number; name: string }[]; pins: Pin[];
  /** Telegram alerts wanted (needs the personal sync session). */ telegram: boolean;
  /** Whose list on the server this browser's was already joined with, '' = nobody's. */ linked: string;
  /** When the user last changed the list (ISO), '' = never. */ updatedAt: string;
}
/** The document the server keeps (rontaro-workers, lib/fgoWatch.js). */
export interface WatchDoc { enabled: boolean; servants: Follow['servants']; pins: Pin[]; expected: Pin[]; updatedAt: string }

const KEY = 'fgo-solver:follow';
const AUTHOR = 'author';
export const ownerOf = (s: { username: string; account?: true }) => (s.account ? `account:${s.username}` : AUTHOR);
const EMPTY: Follow = { servants: [], pins: [], telegram: false, linked: '', updatedAt: '' };

function read(): Follow {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Follow> & { linked?: unknown };
    // it was true / false when only the author had a list on the server
    return { ...EMPTY, ...saved, linked: typeof saved.linked === 'string' ? saved.linked : saved.linked ? AUTHOR : '' };
  } catch { return EMPTY; }
}
let current: Follow | null = null;
const listeners = new Set<() => void>();
export const getFollow = (): Follow => (current ??= read());
export function setFollow(next: Follow) {
  current = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: kept until the page closes */ }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  const other = (e: StorageEvent) => { if (e.key === KEY) { current = null; f(); } };
  listeners.add(f); window.addEventListener('storage', other);
  return () => { listeners.delete(f); window.removeEventListener('storage', other); };
};
export const useFollow = () => useSyncExternalStore(subscribe, getFollow);

const change = (patch: Partial<Follow>) => setFollow({ ...getFollow(), ...patch, updatedAt: new Date().toISOString() });
export const setTelegram = (telegram: boolean) => change({ telegram });
export function toggleServant({ id, name }: { id: number; name: string }) {
  const { servants } = getFollow();
  change({ servants: servants.some((s) => s.id === id) ? servants.filter((s) => s.id !== id) : [...servants, { id, name }] });
}
export const samePin = (a: Pick<Pin, 'ids'>, b: Pick<Pin, 'ids'>) => a.ids.some((id) => b.ids.includes(id));
export function togglePin(pin: Pin) {
  const { pins } = getFollow();
  change({ pins: pins.some((p) => samePin(p, pin)) ? pins.filter((p) => !samePin(p, pin)) : [...pins, pin] });
}

export const pinOf = (x: ExpectedItem, name: string): Pin => ({
  ids: x.pools ? x.pools.map((p) => p.id) : [x.id], kind: x.kind === 'gssr' ? 'gssr' : 'banner', name, at: Math.round(x.at), margin: x.margin,
  svtIds: x.pools ? [] : x.servants.map((s) => s.id),
});

/** A pin with the date known now: NA's when it is out, else the latest estimate, else the one it was saved with. */
export function refreshPin(p: Pin, live: Live | null, data: Forecast | null): Pin {
  const real = live?.banners.find((b) => p.ids.includes(b.id)) ?? live?.gssr.find((g) => g.pools.some((x) => p.ids.includes(x.id)));
  if (real) return { ...p, at: real.start, margin: 0 };
  const x = data?.items.find((i) => i.kind !== 'event' && (i.pools ? i.pools.some((q) => p.ids.includes(q.id)) : p.ids.includes(i.id)));
  return x ? { ...p, at: Math.round(x.at), margin: x.margin } : p;
}

/**
 * What the server needs to send alerts. A pin keeps its estimate here even when NA's date is out: the server compares
 * the two and says "date confirmed".
 */
export function watchDoc(f: Follow, data: Forecast, nameOf: (x: ExpectedItem) => string): WatchDoc {
  const ids = new Set(f.servants.map((s) => s.id));
  const expected = data.items.filter((x) => x.kind !== 'event' && !x.rotation).flatMap((x): Pin[] => {
    const svtIds = [...new Set((x.pools ? x.pools.flatMap((p) => p.servants) : x.servants).map((s) => s.id))].filter((id) => ids.has(id));
    return svtIds.length ? [{ ...pinOf(x, nameOf(x)), svtIds }] : [];
  });
  return { enabled: f.telegram, servants: f.servants, pins: f.pins.map((p) => refreshPin(p, null, data)), expected, updatedAt: f.updatedAt };
}

/** This browser's list with the server's: the first time with this owner both are kept, afterwards the one changed last wins. */
export function joinServer(local: Follow, server: WatchDoc | null, owner: string): Follow {
  if (!server) return { ...local, linked: owner };
  if (local.linked !== owner && local.updatedAt) {
    return {
      servants: [...local.servants, ...server.servants.filter((s) => !local.servants.some((l) => l.id === s.id))],
      pins: [...local.pins, ...server.pins.filter((p) => !local.pins.some((l) => samePin(l, p)))],
      telegram: local.telegram || server.enabled, linked: owner, updatedAt: new Date().toISOString(),
    };
  }
  if (server.updatedAt <= local.updatedAt) return { ...local, linked: owner };
  return { servants: server.servants, pins: server.pins, telegram: server.enabled, linked: owner, updatedAt: server.updatedAt };
}
