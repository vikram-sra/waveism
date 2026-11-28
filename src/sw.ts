/// <reference lib="webworker" />
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';

declare let self: ServiceWorkerGlobalScope;

// Activate updated service workers immediately instead of stalling in waiting state
self.addEventListener('install', () => {
    void self.skipWaiting();
});

// HTML navigations: always try the network first, so an installed app (e.g. a phone home-screen
// bookmark) picks up a new deploy on its next launch. This route must be registered BEFORE
// precacheAndRoute: Workbox matches routes in registration order, and the precache route would
// otherwise serve the index.html captured when this service worker was installed.
registerRoute(
    ({ request, url }) => request.mode === 'navigate' || url.pathname.endsWith('.html'),
    new NetworkFirst({
        cacheName: 'waveism-pages-v3',
        networkTimeoutSeconds: 4,
        plugins: [
            new CacheableResponsePlugin({ statuses: [0, 200] }),
            new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 14 * 24 * 60 * 60 }),
            // Offline with nothing cached for this URL: fall back to the precached app shell
            { handlerDidError: async () => (await matchPrecache('/index.html')) ?? (await matchPrecache('index.html')) },
        ],
    }),
);

// Precache Vite App Shell, bundled Three.js, self-hosted fonts & icons
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Purge legacy v1 caches and stale v2 HTML caches on activate, then claim all open clients
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => /^waveism-v1\./.test(k) || k === 'waveism-pages-v2')
                        .map((k) => caches.delete(k)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

// Content-hashed bundles & self-hosted fonts: CacheFirst
registerRoute(
    ({ request }) => ['script', 'style', 'font'].includes(request.destination),
    new CacheFirst({
        cacheName: 'waveism-static-v2',
        plugins: [
            new CacheableResponsePlugin({ statuses: [0, 200] }),
            new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 }),
        ],
    }),
);
