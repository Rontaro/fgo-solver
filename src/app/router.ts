import { useEffect, useState } from 'react';

/** The top-level pages. Anything unknown falls back to the landing page. */
export type Page = 'landing' | 'app' | 'servant' | 'events' | 'drops' | 'story' | 'goals' | 'settings' | 'login' | 'about' | 'privacy';

export const PATHS: Record<Page, string> = { landing: '/', app: '/app', servant: '/servants', events: '/events', drops: '/drops', story: '/story', goals: '/goals', settings: '/settings', login: '/login', about: '/about', privacy: '/privacy' };

/** A servant's page, by its number in the game's list. */
export const servantPath = (collectionNo: number) => `${PATHS.servant}/${collectionNo}`;
/** The number in a servant's address, null when there is none. */
export const servantNo = (pathname: string): number | null => { const m = /^\/servants\/(\d+)\/*$/i.exec(pathname); return m && Number(m[1]); };

/** The nodes that drop an item. */
export const dropsPath = (item: number) => `${PATHS.drops}/${item}`;
export const dropsItem = (pathname: string): number | null => { const m = /^\/drops\/(\d+)\/*$/i.exec(pathname); return m && Number(m[1]); };

/** A chapter of the story. */
export const storyPath = (war: number) => `${PATHS.story}/${war}`;
export const storyWar = (pathname: string): number | null => { const m = /^\/story\/(\d+)\/*$/i.exec(pathname); return m && Number(m[1]); };

/** Maps a location pathname to its page: `/app` and `/app/...` are the app, the other known paths match exactly, the rest is Landing. */
export function pageFor(pathname: string): Page {
  const p = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (p === '/app' || p.startsWith('/app/')) return 'app';
  if (p.startsWith('/servants/')) return 'servant';
  if (p.startsWith('/drops/')) return 'drops';
  if (p.startsWith('/story/')) return 'story';
  return (Object.keys(PATHS) as Page[]).find((page) => PATHS[page] === p) ?? 'landing';
}

const EVENT = 'fgo-solver:navigate';

/** Goes to an in-app path without a reload. */
export function navigate(path: string) {
  if (path === window.location.pathname + window.location.search) return;
  window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo(0, 0);
}

/** The current address, kept in sync with pushState navigation and back/forward. */
export function usePath(): string {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(EVENT, sync);
    };
  }, []);
  return path;
}
