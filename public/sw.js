// Garde l'appli disponible même avec un réseau faible.
// Les données (/api) passent toujours par internet, jamais par le cache.
const VERSION = 'qg-v305';
// 27/11 refonte : le nouvel écran (jour.js) est l'accueil ; l'ancien écran a été retiré le 03/12
const SHELL = ['/', '/index.html', '/jour.css?v=34', '/jour.js?v=91', '/jour-plus.js?v=4', '/micro.js?v=2', '/accueil.js?v=16', '/carte.js?v=7', '/v4.css?v=10', '/pages-v4.css?v=7', '/tout.js?v=4', '/fiche.js?v=9', '/ajouter.js?v=7', '/agenda.js?v=4', '/appareil.js?v=1', '/attends.js?v=7', '/attente.js?v=4', '/dossiers.js?v=10', '/question.js?v=5', '/bord.js?v=1', '/retour.js?v=1', '/pages6.js?v=3', '/pages6.css?v=2', '/reponses.js?v=3', '/faitseul.js?v=3', '/asavoir.js?v=3', '/agenda.css?v=1', '/idees.js?v=9', '/pages7.js?v=10', '/reglages-ecran.js?v=4', '/pages7.css?v=1', '/huit.js?v=22', '/huit-glisser.js?v=3', '/glisse-doux.js?v=1', '/huit-fiche.js?v=9', '/huit-ecrire.js?v=1', '/huit.css?v=14', '/tel.css?v=19', '/jours-tel.js?v=23', '/fiche-tel.js?v=4', '/plus-tel.js?v=4', '/compteur.js?v=1', '/jours-gardes.js?v=1', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

// C152 (15/12, « entre 9 et 11 secondes pour l'ouvrir ») : un fichier qui porte son numéro (?v=) ne change jamais sous ce numéro :
// il vient de l'appareil, sans redemander au serveur (avant : une trentaine d'allers-retours à chaque ouverture). La page d'accueil,
// elle, est toujours redemandée : c'est elle qui apporte les nouveaux numéros.
const ATTENTE_MS = 1000;
const NUMEROTES = new Set(SHELL.filter((f) => /\?v=\d+$/.test(f)));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const reseau = () => fetch(e.request, { cache: 'no-cache' }) // toujours redemander au serveur (sinon l'iPhone garde une vieille version)
    .then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    })
    .catch(() => caches.match(e.request).then((r) => r || caches.match('/')));
  // C155 : l'accueil attend le réseau 1 s au plus, puis la copie de l'appareil s'affiche ; la page neuve finit d'arriver pour la fois d'après
  if (e.request.mode === 'navigate' && url.pathname === '/') {
    const neuve = reseau();
    e.waitUntil(neuve.catch(() => {}));
    const copie = new Promise((ok) => setTimeout(ok, ATTENTE_MS)).then(() => caches.open(VERSION)).then((c) => c.match('/')).catch(() => null);
    e.respondWith(Promise.race([neuve, copie.then((c) => c || neuve)]));
    return;
  }
  // Fichier numéroté : cache d'abord ; le reste : réseau d'abord, cache en secours.
  e.respondWith(NUMEROTES.has(url.pathname + url.search) ? caches.open(VERSION).then((c) => c.match(e.request)).catch(() => null).then((r) => r || reseau()) : reseau());
});

// Point 34 (07/12/2026) : résumé du jour en notification. La notification arrive SANS contenu (le service d'Apple ne voit
// rien) : le téléphone relit le texte dans l'appli (session de l'utilisateur), puis l'affiche ; un toucher ouvre l'appli.
self.addEventListener('push', (e) => {
  e.waitUntil(fetch('/api/home?op=push&quoi=resume', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((t) => self.registration.showNotification((t && t.titre) || 'Mon QG', { body: (t && t.corps) || 'Résumé du jour : ouvrir l’appli (session à rouvrir).', icon: '/icons/icon-192.png', tag: 'resume-du-jour', data: { lien: t && /^\/[^/\s\\][^\s\\]*$/.test(String(t.lien || '')) ? t.lien : '/' } })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const lien = (e.notification.data && e.notification.data.lien) || '/'; // D225 : bouton vers l'endroit exact de la demande « À toi de faire »
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => (l.length && lien === '/' ? l[0].focus() : self.clients.openWindow(lien))));
});
