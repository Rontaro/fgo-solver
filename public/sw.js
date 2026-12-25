// Offline copy of the site. Pages and data come from the network when it answers, from the copy when it does not;
// files under /assets/ have a hash in their name and never change. Atlas Academy's live data is kept by the page
// itself (src/events/atlas.ts); other servers (the sync) are never touched.
const CACHE = 'fgo-solver-v1', MAX_ASSETS = 80;
const isPage = (res) => (res.headers.get('content-type') || '').includes('text/html');

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), res = await fetch('/', { cache: 'no-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const html = await res.clone().text();
  await cache.put('/', res);
  await cache.addAll([...new Set(html.match(/\/assets\/[\w.-]+/g) || [])]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const offline = () => new Response('', { status: 503, statusText: 'Offline' });
async function fresh(e, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(e.request);
    // an unknown address answers with the page: never kept in place of a file
    if (res.ok && isPage(res) === (key === '/')) { const copy = res.clone(); e.waitUntil(cache.put(key, copy).catch(() => {})); }
    return res;
  } catch { return (await cache.match(key)) || offline(); }
}
async function asset(e) {
  const cache = await caches.open(CACHE), old = await cache.match(e.request.url);
  if (old) return old;
  const res = await fetch(e.request);
  if (res.ok && !isPage(res)) {
    const copy = res.clone();
    e.waitUntil((async () => {
      await cache.put(e.request.url, copy);
      const all = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith('/assets/'));
      for (const r of all.slice(0, -MAX_ASSETS)) await cache.delete(r);   // the oldest versions
    })().catch(() => {}));
  }
  return res;
}
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  // no-store: the check for a new version (ReloadButton) must see the network
  if (r.method !== 'GET' || u.origin !== location.origin || r.cache === 'no-store') return;
  if (r.mode === 'navigate') e.respondWith(fresh(e, '/'));
  else if (u.pathname.startsWith('/assets/')) e.respondWith(asset(e));
  else e.respondWith(fresh(e, u.pathname));
});
