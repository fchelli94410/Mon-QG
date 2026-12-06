// Lecture de l'état du serveur (table qg_etat, 06/12/2026). etatLire (api/_souvenirs.js) rend toujours un objet :
//  - clé absente → {} ;
//  - valeur liste → { 0: …, 1: …, _maj } (la liste est étalée dans un objet).
// Ces deux aides donnent la vraie forme : une liste reste une liste, une valeur absente vaut null. À utiliser partout où
// l'on lit l'état (jamais `.filter` ou `if (!v)` directement sur ce que rend etatLire).

/** Vrai si une valeur a été lue (un objet vide {} = clé absente). @param {any} v */
export function existe(v) {
  if (Array.isArray(v)) return true;
  return Boolean(v && typeof v === 'object' && Object.keys(v).length > 0);
}

/** Valeur d'objet lue, ou null si absente. @param {any} v */
export function valeurEtat(v) {
  return existe(v) ? v : null;
}

/** Liste lue (forme réelle d'etatLire acceptée), sans la date « _maj » ; [] si absente. @param {any} v @returns {any[]} */
export function listeDe(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  return Object.keys(v).filter((k) => /^\d+$/.test(k)).sort((a, b) => Number(a) - Number(b)).map((k) => v[k]);
}

/**
 * Liste gardée dans l'état du serveur sous `cle`.
 * @param {string} cle @param {(k: string) => Promise<any>} [lire] lecteur injectable (tests) ; par défaut etatLire
 * @returns {Promise<{ lue: boolean, liste: any[] }>} lue = faux si la clé est absente ou illisible
 */
export async function listeEtat(cle, lire) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const v = await lit(cle).catch(() => null);
  return { lue: existe(v), liste: listeDe(v) };
}
