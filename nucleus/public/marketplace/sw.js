const cacheName = 'afroledger-marketplace-shell-v2';
const shell = new Set(['./','app.js','config.js','manifest.webmanifest','vendor/ethers.min.js'].map(p => new URL(p,self.registration.scope).href));
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...shell]))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !shell.has(event.request.url)) return;
  event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(event.request))));
});
