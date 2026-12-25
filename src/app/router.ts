import { useEffect, useState } from 'react';

/** The top-level pages. Anything unknown falls back to the landing page. */
export type Page = 'landing' | 'app' | 'events' | 'settings' | 'login' | 'about' | 'privacy';

export const PATHS: Record<Page, string> = { landing: '/', app: '/app', events: '/events', settings: '/settings', login: '/login', about: '/about', privacy: '/privacy' };

/** Maps a location pathname to its page: `/app` and `/app/...` are the app, the other known paths match exactly, the rest is Landing. */
export function pageFor(pathname: string): Page {
  const p = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (p === '/app' || p.startsWith('/app/')) return 'app';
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

/** The current page, kept in sync with pushState navigation and back/forward. */
export function usePage(): Page {
  const [page, setPage] = useState<Page>(() => pageFor(window.location.pathname));
  useEffect(() => {
    const sync = () => setPage(pageFor(window.location.pathname));
    window.addEventListener('popstate', sync);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(EVENT, sync);
    };
  }, []);
  return page;
}
