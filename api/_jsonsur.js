// Lecture OneDrive sans aucune dépendance (20/11, contre-audit) : utilisée par _lmnp.js ET _commun.js
// (_lmnp.js importe _commun.js : la lecture stricte vit ici pour éviter la boucle entre les deux fichiers).
const G = 'https://graph.microsoft.com/v1.0';

// GET Graph : 404 → null ; 401/403 → erreur « reconnect » ; 429/5xx → 3 essais, puis erreur
export async function g(at, url) {
  for (let essai = 0; essai < 3; essai++) {
    const r = await fetch(url.startsWith('http') ? url : G + url, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 401 || r.status === 403) { throw Object.assign(new Error('Accès OneDrive refusé'), { reconnect: true }); }
    if (r.status === 404) return null;
    // 07/12 : OneDrive qui demande d'attendre (429, « Retry-After » en secondes) : attente demandée suivie, 5 s au plus
    // (avant : 0,6 puis 1,2 s, trop court sous une lecture lourde = « OneDrive ne répond pas » = lecture incomplète)
    if ((r.status === 429 || r.status >= 500) && essai < 2) { const ra = Number(r.headers && r.headers.get && r.headers.get('retry-after')); await new Promise((ok) => setTimeout(ok, ra > 0 ? Math.min(5000, ra * 1000) : 600 * (essai + 1))); continue; }
    if (r.status === 429 || r.status >= 500) break; // 07/12 (relecture) : pas d'attente inutile après le dernier essai
    if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
    return r.json();
  }
  throw new Error('OneDrive ne répond pas');
}
// 06/12 (relecture lenteur de nuit) : fetch avec 3 essais sur 429 et 5xx, attente qui grandit (comme g) ; renvoie la dernière
// réponse (l'appelant garde sa façon de dire l'erreur) ; 401/403/404 et autres rendus tout de suite
/** @param {string} url @param {RequestInit} [init] @param {{ essais?: number, attente?: number }} [o] @returns {Promise<Response>} */
export async function fetchEssais(url, init, { essais = 3, attente = 600 } = {}) {
  let r;
  for (let essai = 0; essai < essais; essai++) {
    if (essai) await new Promise((ok) => setTimeout(ok, attente * essai));
    r = await fetch(url, init);
    if (!(r.status === 429 || r.status >= 500)) return r;
  }
  return /** @type {Response} */ (r);
}
export const cheminApi = (p) => '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/');

// 20/11 (audit) : lecture avant réécriture d'un fichier JSON. Seul un fichier absent (404) permet de partir de zéro ;
// une lecture en échec (OneDrive en panne, JSON illisible) refuse l'écriture : sinon le PUT effacerait tout ce qui était gardé.
export async function lireJsonStrict(at, chemin) {
  let d;
  try { d = await g(at, cheminApi(chemin) + ':/content'); } catch (e) {
    if (e.reconnect) throw e;
    const err = /** @type {Error & { lecture?: boolean }} */ (new Error(`Impossible de relire « ${String(chemin).split('/').pop()} » (${e.message}) : rien n'est enregistré, pour ne pas effacer ce qui est déjà enregistré. Réessaie dans une minute.`));
    err.lecture = true; throw err;
  }
  if (d === null) return {};
  if (typeof d !== 'object' || Array.isArray(d)) {
    const err = /** @type {Error & { lecture?: boolean }} */ (new Error(`« ${String(chemin).split('/').pop()} » est illisible : rien n'est enregistré, pour ne pas effacer ce qui est déjà enregistré.`));
    err.lecture = true; throw err;
  }
  return d;
}
