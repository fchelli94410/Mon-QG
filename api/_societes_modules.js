// Modules de calcul propres à chaque société tenue (07/12/2026, exigence T13).
// Seul endroit qui relie l'identifiant d'une société (config/gestion.json) au fichier qui fait ses calculs (estimation,
// impôt, état de l'écran). Chemins écrits en entier : l'outil de mise en ligne Vercel voit ainsi chaque fichier et l'embarque.
// Une société ajoutée dans les réglages sans module ici : « calculs non disponibles » (jamais un chiffre inventé).
const MODULES = {
  fci: () => import('./_fci.js'),
  chelsy: () => import('./_chelsy.js')
};
/** Module de calcul d'une société, ou null si elle n'en a pas. @param {string} id @returns {Promise<any>} */
export async function moduleSociete(id) {
  return Object.hasOwn(MODULES, id) ? MODULES[id]() : null;
}
/** État de l'écran d'une société (etatFci, etatChelsy…) : la seule fonction exportée dont le nom commence par « etat ». @param {string} id @param {any} [base] */
export async function etatSociete(id, base) {
  const m = await moduleSociete(id);
  const f = m && Object.entries(m).find(([k, v]) => /^etat[A-Z]/.test(k) && typeof v === 'function');
  return f ? f[1](base) : null;
}
