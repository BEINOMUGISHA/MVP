/**
 * The service worker.
 *
 * Uganda's connections drop. A customer looking for a house to rent between
 * offices is often on a patch of signal, and a site that shows the browser's
 * dinosaur has told them the platform is broken when it is not.
 *
 * So the worker does three things, and nothing else:
 *
 *  1. **Screens.** A navigation that cannot reach the network is answered with
 *     the offline page, which says what still works rather than showing an
 *     error.
 *  2. **Keeps the shell.** The build's own files are content-hashed and never
 *     change under the same name, so they are kept and served without the
 *     network. That is what makes the offline page look like the platform.
 *  3. **Stays out of the way.** The map, the listings and anything that
 *     belongs to a person are fetched from the network every time. A cached
 *     listing is a listing that might be somebody else's, and the platform
 *     shows a customer's own bookings on the same device.
 */

/** The cache of the build's own files. */
const SHELL_CACHE = 'webinfo-shell-v2';

/** The cache of the static assets. */
const ASSET_CACHE = 'webinfo-assets-v2';
const IMAGE_CACHE = 'webinfo-images-v1';
const MAX_IMAGE_ENTRIES = 80;

/** The pages that are worth having when the network is gone. */
const OFFLINE_URL = '/offline';

/** The build's own files, precached when the worker is installed. */
const SHELL_URLS = ['/', OFFLINE_URL];

/**
 * Google Maps is never cached.
 *
 * The tiles are licensed for the browser to display and the script is
 * delivered by Google; caching either of them breaks the terms under which the
 * key is issued, and a cached tile is a tile of somebody else's map.
 */
function isGoogle(request) {
  const url = request.url;
  return (
    url.startsWith('https://maps.googleapis.com') || url.startsWith('https://maps.gstatic.com')
  );
}

/** The Convex deployment, and the API routes that talk to it. */
function isPrivate(request) {
  const url = new URL(request.url);

  if (url.pathname.startsWith('/api/')) return true;
  if (url.hostname.endsWith('.convex.cloud')) return true;

  return false;
}

/** A file the build produced. These never change under the same name. */
function isBuildAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/placeholder/') ||
    url.pathname.startsWith('/brand/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE && key !== IMAGE_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Only GET is cacheable. A POST is somebody doing something, and doing it
  // twice because a response was cached would be worse than not caching.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only this origin. The map and the backend are somebody else's server.
  if (url.origin !== self.location.origin) return;
  if (isGoogle(request)) return;
  if (isPrivate(request)) return;

  // A navigation is a page. Network first, so a customer is never shown a
  // stale listing that has since been taken, and the offline page when there
  // is nothing to show.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => response)
        .catch(async () => {
          const cached = await caches.match(OFFLINE_URL);
          return (
            cached ||
            new Response('You are offline.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }),
    );
    return;
  }

  // Optimized listing image derivatives are public; cache them with a strict
  // limit for fast repeat loads on mobile connections. Never cache private or
  // no-store responses.
  if (url.pathname === '/_next/image') {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const refresh = fetch(request).then(async (response) => {
          const policy = response.headers.get('Cache-Control') || '';
          if (response.ok && !/private|no-store/i.test(policy)) {
            await cache.put(request, response.clone());
            const keys = await cache.keys();
            const excess = keys.slice(0, Math.max(0, keys.length - MAX_IMAGE_ENTRIES));
            await Promise.all(excess.map((key) => cache.delete(key)));
          }
          return response;
        });

        if (cached) {
          event.waitUntil(refresh.catch(() => undefined));
          return cached;
        }

        return refresh.catch(() => new Response('', { status: 504 }));
      }),
    );
    return;
  }

  // The build's own files: cache first. Their names carry a hash of their
  // contents, so a cached one is by definition the right one.
  if (isBuildAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;

        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // Everything else is fetched from the network, and the network's answer is
  // the answer. A customer's own data is never served from a cache.
  event.respondWith(fetch(request));
});
