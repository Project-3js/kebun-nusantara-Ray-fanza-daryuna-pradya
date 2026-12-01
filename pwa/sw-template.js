/* Kebun Nusantara service worker. Generated at build time from pwa/sw-template.js. */
const VERSION = '__VERSION__';
const CACHE = `kebun-${VERSION}`;
/** The app shell and every built asset, so the game opens without a connection. */
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  // Cache everything first. The new version waits until the player chooses to update.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('kebun-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // The page itself: fresh when online, the cached shell when offline.
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(CACHE);
          return (await cache.match('./')) ?? (await cache.match('./index.html')) ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Built assets have content hashes in their names, so a cached copy is always right.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    })(),
  );
});
