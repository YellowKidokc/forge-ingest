const CACHE_NAME = 'forge-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch event - serve from cache or network
self.addEventListener('fetch', (event) => {
  // Skip API calls - don't cache those
  if (event.request.url.includes('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((response) => {
      // Return cached version or fetch from network
      return response || fetch(event.request).then((fetchResponse) => {
        // Don't cache non-GET requests or non-successful responses
        if (event.request.method !== 'GET' || !fetchResponse || fetchResponse.status !== 200) {
          return fetchResponse;
        }

        // Clone the response before caching
        const responseToCache = fetchResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });

        return fetchResponse;
      });
    })
  );
});

// Handle push notifications (future)
self.addEventListener('push', (event) => {
  const options = {
    body: event.data?.text() || 'New notification from FORGE',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'forge-notification'
  };

  event.waitUntil(
    self.registration.showNotification('FORGE Ingest Engine', options)
  );
});
