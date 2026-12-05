/**
 * public/sw.js
 * Service Worker for Inner SPARC Lead Center PWA.
 * - Caches static shell assets (/manifest.json, icons)
 * - Leaves /api/ and navigation requests network-only (never served stale)
 * - Holds updates in waiting state when an active worker exists until
 *   the user clicks "Update Now" (SKIP_WAITING message)
 */
const CACHE_NAME = 'innersparc-crm-v3';
const STATIC_ASSETS = ['/manifest.json', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  // Activate immediately on first install; wait for user confirmation on updates
  if (!self.registration.active) {
    self.skipWaiting();
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache dynamic API / RPC endpoints
  if (url.pathname.startsWith('/api/')) return;

  // Static icon/manifest shell assets: cache-first
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
    return;
  }

  // Navigation requests: always network-first so CRM updates appear immediately
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req));
  }
});
