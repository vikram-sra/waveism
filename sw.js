/**
 * Waveism Service Worker
 * Enables offline PWA support with intelligent caching strategies
 */

const CACHE_VERSION = 'waveism-v1.6.0';
const STATIC_CACHE = CACHE_VERSION + '-static';
const DYNAMIC_CACHE = CACHE_VERSION + '-dynamic';
const MAX_DYNAMIC_ENTRIES = 60;

// Core assets that should always be cached.
const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './components/shared.css?v=6',
    './components/shared.js?v=6',
    './components/hamiltonian_physics.js',
    './components/physics_ontology.js',
    './favicon.png',
    './icons/icon-180.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-512-maskable.png'
];

// HTML pages for offline access
const PAGE_ASSETS = [
    './modules/quantum.html',
    './modules/uncertainty.html',
    './modules/wave_theory.html',
    './modules/resonance.html',
    './modules/chaos.html',
    './modules/arrow.html',
    './modules/fabric.html',
    './modules/wormhole.html',
    './modules/spacetime.html',
    './modules/blackhole.html',
    './modules/expansion.html',
    './modules/cosmic.html'
];

// CDN assets to cache
const CDN_ASSETS = [
    'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
    'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500&family=JetBrains+Mono:wght@300;400;500;600&display=swap'
];

function trimCache(cacheName, maxEntries) {
    caches.open(cacheName).then(cache => {
        cache.keys().then(keys => {
            if (keys.length > maxEntries) {
                const excess = keys.length - maxEntries;
                return Promise.all(keys.slice(0, excess).map(key => cache.delete(key)));
            }
        });
    });
}

// Install event - cache core assets
self.addEventListener('install', (event) => {
    console.log('[SW] Installing Waveism Service Worker...');

    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then(cache => {
                console.log('[SW] Caching core assets...');
                // Both lists are non-blocking: addAll() rejects atomically, so a
                // single 404 would otherwise abort the whole install and leave
                // the site with no offline cache at all.
                return cache.addAll(CORE_ASSETS)
                    .catch(err => console.warn('[SW] Some core assets failed to cache:', err))
                    .then(() => {
                        return cache.addAll(PAGE_ASSETS).catch(err => {
                            console.warn('[SW] Some page assets failed to cache:', err);
                        });
                    })
                    .then(() => {
                        // Store CDN assets in STATIC_CACHE so dynamic FIFO trimming never evicts Three.js
                        return Promise.all(
                            CDN_ASSETS.map(url =>
                                fetch(url, { mode: 'cors' })
                                    .then(response => {
                                        if (response.ok) {
                                            return cache.put(url, response);
                                        }
                                    })
                                    .catch(() => console.warn('[SW] CDN cache failed for:', url))
                            )
                        );
                    });
            })
            .then(() => self.skipWaiting())
    );
});

// Activate event - clean old caches
self.addEventListener('activate', (event) => {
    console.log('[SW] Activating new service worker...');

    event.waitUntil(
        caches.keys()
            .then(keys => {
                return Promise.all(
                    keys
                        .filter(key => key !== STATIC_CACHE && key !== DYNAMIC_CACHE)
                        .map(key => {
                            console.log('[SW] Deleting old cache:', key);
                            return caches.delete(key);
                        })
                );
            })
            .then(() => self.clients.claim())
    );
});

// Fetch event - serve from cache, fall back to network
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests
    if (request.method !== 'GET') return;

    // Skip chrome-extension and other non-http(s) requests
    if (!url.protocol.startsWith('http')) return;

    // Strategy: Cache First for static assets, Network First for HTML
    if (request.destination === 'document' || url.pathname.endsWith('.html')) {
        // Network First for HTML pages (always get fresh content if online)
        event.respondWith(
            fetch(request)
                .then(response => {
                    // Clone and cache the response
                    const responseClone = response.clone();
                    caches.open(DYNAMIC_CACHE)
                        .then(cache => {
                            cache.put(request, responseClone);
                            trimCache(DYNAMIC_CACHE, MAX_DYNAMIC_ENTRIES);
                        });
                    return response;
                })
                .catch(() => {
                    // Offline - try exact match, then clean-URL .html alias, then index fallback
                    return caches.match(request, { ignoreSearch: true })
                        .then(cachedResponse => {
                            if (cachedResponse) {
                                return cachedResponse;
                            }
                            if (!url.pathname.endsWith('.html') && url.pathname !== '/') {
                                return caches.match(url.pathname + '.html').then(aliasRes => {
                                    return aliasRes || caches.match('./index.html');
                                });
                            }
                            return caches.match('./index.html');
                        });
                })
        );
    } else {
        // Cache First for exact static asset URLs so ?v= bumps fetch fresh files;
        // fall back to ignoreSearch only if the network request fails offline.
        event.respondWith(
            caches.match(request)
                .then(cachedResponse => {
                    if (cachedResponse) {
                        return cachedResponse;
                    }

                    // Not in exact cache - fetch and cache
                    return fetch(request)
                        .then(response => {
                            // Don't cache non-successful responses
                            if (!response || response.status !== 200) {
                                return response;
                            }

                            // Clone and cache
                            const responseClone = response.clone();
                            caches.open(DYNAMIC_CACHE)
                                .then(cache => {
                                    cache.put(request, responseClone);
                                    trimCache(DYNAMIC_CACHE, MAX_DYNAMIC_ENTRIES);
                                });

                            return response;
                        })
                        .catch(() => caches.match(request, { ignoreSearch: true }));
                })
        );
    }
});

// Handle messages from clients
self.addEventListener('message', (event) => {
    if (event.data === 'skipWaiting') {
        self.skipWaiting();
    }

    if (event.data === 'getVersion') {
        event.ports[0].postMessage({ version: CACHE_VERSION });
    }
});
