// Vista's service worker (the user's: Vista installable as an app). Every request goes to the network first, so a new
// version shows at once; what comes back is kept, and given instead only when there is no network (Vista opened
// offline, as an app, shows what it has shown before). Only GETs, and only answers that can be read (this site's, the
// CDN's), are kept. Google's analytics (its tag and the visits it sends) is left to the browser: never kept, never
// given from here, so that it loads as on any page and a visit sent as a page closes is not lost with the worker.
const CACHE = 'vista';
const ANALYTICS = /(^|\.)(googletagmanager\.com|google-analytics\.com|doubleclick\.net|google\.com)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith('http') || ANALYTICS.test(new URL(request.url).hostname)) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && (response.type === 'basic' || response.type === 'cors')) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
    }
    return response;
  }, async error => (await caches.match(request)) ?? Promise.reject(error)));
});
