// Conservative service worker: only static shell assets are cached.
// API calls, HTML pages and anything with credentials always go to the network,
// so login state and live Etsy data are never served stale.
const CACHE = 'erh-static-v1';
const PREFIXES = ['/css/', '/js/', '/icons/'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([
    '/css/styles.css',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
  ])).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!PREFIXES.some((p) => url.pathname.startsWith(p))) return;

  event.respondWith(
    caches.match(request).then((hit) => {
      const live = fetch(request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {});
        }
        return res;
      });
      return hit || live;
    })
  );
});
