import { SYNC_ENABLED } from '../sync/api';

const UNLOCK_KEY = 'fgo-solver:fga-unlocked';

/** ?fga in the address once: this browser shows the FGA export from then on. */
function unlocked(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('fga')) localStorage.setItem(UNLOCK_KEY, '1');
    return localStorage.getItem(UNLOCK_KEY) === '1';
  } catch { return false; }
}

/**
 * The FGA export is hidden on the public site (automating the game is against its terms of service): shown with
 * VITE_ENABLE_FGA=true, or in a browser that has opened a page with ?fga once or shows the author's extras (?sync).
 */
export const FGA_ENABLED = import.meta.env.VITE_ENABLE_FGA === 'true' || SYNC_ENABLED || unlocked();
