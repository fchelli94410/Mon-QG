// Lot robot-ecran-2 (23/12/2026, étape 49, É-E8) : ce que le robot d'écran (robots/ecrans.mjs) exige de chaque écran « gardée » de
// config/inventaire.json. Table pure, contrôlée par tests/robot-ecran.test.js : un écran gardé absent d'ici = essai rouge.
// appels : lecture que la page demande en s'ouvrant, paramètres exacts (« sans » = paramètres qui ne doivent pas y être, la copie datée
// de la compta ne vaut jamais la lecture directe) et code attendu (200, ou 403 = refusé exprès par api/_session_ecran.js).
// repere : élément (ou texte) que la page n'affiche qu'après une bonne réponse, liste vide comprise.
const appel = (/** @type {string} */ chemin, /** @type {Record<string, string>} */ avec, code = 200, /** @type {string[]} */ sans = []) => ({ chemin, avec, code, sans });
const home = (/** @type {Record<string, string>} */ avec, code = 200) => appel('/api/home', avec, code);
const compta = (/** @type {Record<string, string>} */ avec, code = 200) => appel('/api/compta-etat', avec, code, ['vue', 'copie', 'r'].filter((x) => !(x in avec)));

/** @typedef {{ chemin: string, avec: Record<string, string>, code: number, sans: string[] }} Appel */
/** @type {{ fichier: string, adresse: string, appels: Appel[], repere?: string, texte?: RegExp }[]} */
export const ECRANS = [
  { fichier: 'public/index.html', adresse: '/jour?tel=1', appels: [home({ op: 'coeur', vue: 'huit' })], repere: '#contenu .a4.jt:not(.charge):not(.vue-gardee) .jt-jour[data-date]' },
  { fichier: 'public/a-toi.html', adresse: '/a-toi', appels: [home({ op: 'a-toi' })], repere: '#liste > .carte' },
  { fichier: 'public/compta.html', adresse: '/compta?e=lmnp', repere: '#app .main .card [data-onglet="1"]',
    appels: [compta({ s: 'liste' }), compta({ s: 'lmnp', vue: 'fraicheur' }), compta({ s: 'lmnp', vue: 'photo' }), compta({ s: 'lmnp' })] },
  { fichier: 'public/papiers-a-valider.html', adresse: '/papiers-a-valider?e=lmnp', appels: [home({ op: 'papiers-a-valider' })], repere: '#app .ecran main.panneau' },
  { fichier: 'public/lmnp-pieces-recherche.html', adresse: '/pieces', appels: [home({ op: 'pieces-recherche' })], repere: '#app header.haut' },
  { fichier: 'public/notifications.html', adresse: '/notifications.html', appels: [], repere: '#etat', texte: /^Ce téléphone (reçoit|ne reçoit pas encore) le résumé du jour\.$/ },
  { fichier: 'public/compta-reglages.html', adresse: '/reglages-compta?r=comptes', appels: [compta({ s: 'liste' }), compta({ s: 'reglages', r: 'comptes' }, 403), compta({ s: 'reglages', r: 'collecte' }, 403)] },
  { fichier: 'public/sites.html', adresse: '/sites', appels: [home({ op: 'sites' }, 403)] },
  { fichier: 'public/justificatifs.html', adresse: '/justificatifs', appels: [home({ op: 'sans-justificatif' }, 403)] },
  { fichier: 'public/sans-justificatif.html', adresse: '/sans-justificatif', appels: [home({ op: 'sans-justificatif' }, 403)] },
  { fichier: 'public/ecarts-constates.html', adresse: '/ecarts-constates', appels: [home({ op: 'ecarts-constates' }, 403)] },
  { fichier: 'public/grand-livre.html', adresse: '/grand-livre', appels: [home({ op: 'grand-livre-lmnp' }, 403), compta({ s: 'liste' })] },
  { fichier: 'public/valider-annee.html', adresse: '/valider-annee', appels: [home({ op: 'valider-annee' }, 403), compta({ s: 'liste' })] },
  { fichier: 'public/siri.html', adresse: '/siri.html', appels: [home({ op: 'siri-cle' }, 403)] }
];
/** Écran cassé exprès (entrée « casse » du lancement à la main) : toutes ses lectures attendues rendent 500. */
export const CASSE = 'public/a-toi.html';

/** Cette adresse est-elle cet appel ? @param {string} url @param {Appel} a */
export function estAppel(url, a) {
  const u = new URL(url);
  return u.pathname === a.chemin && Object.entries(a.avec).every(([k, v]) => u.searchParams.getAll(k).join('\n') === v) && a.sans.every((k) => !u.searchParams.has(k));
}
const ERREURS = ['erreur', 'photoErreur', 'biensErreur', 'cashflowErreur'];
/** Ce qui ne va pas dans une réponse attendue ('' = rien). @param {number} code @param {string} corps @param {number} attendu */
export function defautReponse(code, corps, attendu) {
  if (code !== attendu) return `code ${code} au lieu de ${attendu}`;
  if (attendu !== 200) return '';
  let j; try { j = JSON.parse(corps); } catch { return 'réponse coupée ou illisible'; }
  if (!j || typeof j !== 'object') return 'réponse vide';
  const e = ERREURS.filter((k) => j[k]);
  return e.length ? `réponse avec ${e.join(', ')}` : '';
}
