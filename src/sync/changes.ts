/**
 * Counts the changes made on this device to what an account keeps, so that the automatic sync knows what is still to be
 * uploaded, also after a reload and for what was changed while logged out. The stores call localChanged at every save.
 */
import type { Region } from '../data/types';
import type { SyncKind } from './api';

const KEY = 'fgo-solver:local-revs';
type Revs = Record<string, number>;
const read = (): Revs => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Revs; } catch { return {}; } };
const listeners = new Set<(region: Region) => void>();

export const localRev = (region: Region, kind: SyncKind): number => read()[`${region}:${kind}`] ?? 0;

export function localChanged(region: Region, kind: SyncKind): void {
  const all = read(), k = `${region}:${kind}`;
  try { localStorage.setItem(KEY, JSON.stringify({ ...all, [k]: (all[k] ?? 0) + 1 })); } catch { /* storage blocked: no automatic sync either */ }
  listeners.forEach((f) => f(region));
}

export function onLocalChange(f: (region: Region) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
