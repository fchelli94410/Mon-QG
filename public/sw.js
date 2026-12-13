// Garde l'appli disponible même avec un réseau faible.
// Les données (/api) passent toujours par internet, jamais par le cache.
const VERSION = 'qg-v270';
// 27/11 refonte : le nouvel écran (jour.js) est l'accueil ; l'ancien écran a été retiré le 03/12
const SHELL = ['/', '/index.html', '/jour.css?v=34', '/jour.js?v=61', '/jour-plus.js?v=4', '/micro.js?v=2', '/accueil.js?v=14', '/carte.js?v=5', '/v4.css?v=9', '/pages-v4.css?v=6', '/tout.js?v=3', '/fiche.js?v=6', '/ajouter.js?v=4', '/agenda.js?v=3', '/appareil.js?v=1', '/attends.js?v=2', '/attente.js?v=3', '/dossiers.js?v=5', '/question.js?v=4', '/bord.js?v=1', '/pages6.js?v=2', '/pages6.css?v=2', '/reponses.js?v=2', '/faitseul.js?v=2', '/asavoir.js?v=2', '/agenda.css?v=1', '/idees.js?v=4', '/pages7.js?v=4', '/reglages-ecran.js?v=2', '/pages7.css?v=1', '/huit.js?v=7', '/huit-glisser.js?v=1', '/huit-fiche.js?v=6', '/huit-ecrire.js?v=1', '/huit.css?v=7', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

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

// Point 34 (07/12/2026) : résumé du jour en notification. La notification arrive SANS contenu (le service d'Apple ne voit
// rien) : le téléphone relit le texte dans l'appli (session de l'utilisateur), puis l'affiche ; un toucher ouvre l'appli.
self.addEventListener('push', (e) => {
  e.waitUntil(fetch('/api/home?op=push&quoi=resume', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((t) => self.registration.showNotification((t && t.titre) || 'Mon QG', { body: (t && t.corps) || 'Résumé du jour : ouvrir l’appli (session à rouvrir).', icon: '/icons/icon-192.png', tag: 'resume-du-jour' })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => (l.length ? l[0].focus() : self.clients.openWindow('/'))));
});
