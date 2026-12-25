import { useSyncExternalStore } from 'react';
import { INCOME, type Savings } from './quartz';

/** A small object kept in localStorage and shared by every component that uses it. */
export function stored<T extends object>(key: string, empty: T) {
  let current: T | null = null;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (!current) try { current = { ...empty, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T>) }; } catch { current = empty; }
    return current;
  };
  const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
  const save = (patch: Partial<T>) => {
    current = { ...get(), ...patch };
    try { localStorage.setItem(key, JSON.stringify(current)); } catch { /* storage unavailable: kept until the page closes */ }
    listeners.forEach((f) => f());
  };
  return { use: () => useSyncExternalStore(subscribe, get), save };
}

/** What the user has and earns, for every calculator of the page. */
export const savings = stored<Savings>('fgo-solver:quartz', { quartz: 0, tickets: 0, monthly: INCOME.all });
