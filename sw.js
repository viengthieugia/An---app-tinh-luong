const CACHE_NAME = 'salon-pln-pwa-v85';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json?v=15',
  '/icons/logo-v4.svg?v=15',
  '/icons/apple-touch-icon.png?v=15',
  '/favicon-32x32.png?v=15',
  '/favicon.ico?v=15',
  '/icon-192.png?v=15',
  '/icon-512.png?v=15'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first so app updates and data stay fresh, falling back to cache offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
