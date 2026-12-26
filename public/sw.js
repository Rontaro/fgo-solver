// Offline copy of the site. Pages and data come from the network when it answers, from the copy when it does not;
// files under /assets/ have a hash in their name and never change. Atlas Academy's live data is kept by the page
// itself (src/events/atlas.ts); other servers (the sync) are never touched, but for Atlas Academy's small icons: their
// CDN hands out copies already past their one-day life, so the browser asks for every icon again at each visit. Here an
// icon seen once shows at once, and is asked for again after a month.
const CACHE = 'fgo-solver-v1', MAX_ASSETS = 80;
const ICONS = 'fgo-solver-icons-v1', MAX_ICONS = 2500, ICON_LIFE = 30 * 864e5, SEEN = 'x-seen';
const isIcon = (u) => u.origin === 'https://static.atlasacademy.io' && /^\/(NA|JP)\/(Items|Faces|EquipFaces|SkillIcons|ClassIcons|BuffIcons|MasterFace)\//.test(u.pathname);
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
  for (const k of await caches.keys()) if (k !== CACHE && k !== ICONS) await caches.delete(k);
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
let puts = 0;
async function getIcon(url) {
  // cors: the answer to a plain <img> request is opaque, and weighs megabytes in the browser's count of our space
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) return res;
  const body = await res.blob(), headers = { 'content-type': body.type, [SEEN]: String(Date.now()) };
  const cache = await caches.open(ICONS);
  await cache.put(url, new Response(body, { headers })).catch(() => {});
  if (++puts % 100 === 1) { const all = await cache.keys(); for (const r of all.slice(0, -MAX_ICONS)) await cache.delete(r); }
  return new Response(body, { headers });
}
async function icon(e) {
  const old = await (await caches.open(ICONS)).match(e.request.url);
  if (!old) return getIcon(e.request.url).catch(() => fetch(e.request));
  if (Date.now() - Number(old.headers.get(SEEN)) > ICON_LIFE) e.waitUntil(getIcon(e.request.url).catch(() => {}));
  return old;
}
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method === 'GET' && isIcon(u)) return e.respondWith(icon(e));
  // no-store: the check for a new version (ReloadButton) must see the network
  if (r.method !== 'GET' || u.origin !== location.origin || r.cache === 'no-store') return;
  if (r.mode === 'navigate') e.respondWith(fresh(e, '/'));
  else if (u.pathname.startsWith('/assets/')) e.respondWith(asset(e));
  else e.respondWith(fresh(e, u.pathname));
});
