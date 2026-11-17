// Garde l'appli disponible même avec un réseau faible.
// Les données (/api) passent toujours par internet, jamais par le cache.
const VERSION = 'qg-v213';
// V2 = page d'accueil depuis le 03/11 (l'ancien écran reste sur /ancien.html)
const SHELL = ['/', '/index.html', '/v2.css?v=61', '/v2.js?v=115', '/dominos.js?v=3', '/etat.js?v=4', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Réseau d'abord, cache en secours.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // toujours redemander au serveur (sinon l'iPhone garde une vieille version)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/')))
  );
});
