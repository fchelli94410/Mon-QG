// Lot e48-1 (23/12/2026) : règles de la métrique 13 du tableau de nuit (compta/preuves/tableau-nuit.js) sorties dans un module
// léger, partagées avec l'écran « justes » (api/_compta_justes.js) : une seule règle, jamais recopiée. Fonctions pures.
import { MASQUE } from '../../api/_secret.js';

/** même texte, ou même texte dont une partie est masquée dans la copie (une suite de chiffres d'une empreinte prise pour un secret) */
export function meme(/** @type {string} */ a, /** @type {string} */ b) {
  if (a === b) return true;
  const [m, t] = a.includes(MASQUE) ? [a, b] : [b, a];
  return m.includes(MASQUE) && !t.includes(MASQUE) && new RegExp(`^${m.split(MASQUE).map((x) => x.replace(/[^\w:-]/g, '\\$&')).join('.+')}$`).test(t);
}

/** clés des jeux sources d'un jeu (sources, documents, relevés) ; lot e48-1 : partagé avec l'écran « justes » @param {any} v @returns {string[]} */
export function sourcesDe(v) {
  return [...Object.values((v && v.sources) || {}), ...Object.values((v && v.documents) || {}), v && v.releves].filter((s) => typeof s === 'string');
}

/** nom du premier jeu source qui n'est plus le jeu actif de son robot, sources des sources comprises ; null = à jour.
 * Lot e48-1 : exporté ; etat = tout objet qui a actif(robot, an) → { cle, valeur } | null */
export function perime(/** @type {{ actif: (robot: string, an: number) => { cle: string, valeur: any } | null }} */ etat, /** @type {any} */ v, vus = new Set()) {
  const sources = sourcesDe(v);
  for (const s of sources) {
    const m = /^jeu:([^:]+):(\d{4}):/.exec(s);
    if (!m || vus.has(s)) continue;
    vus.add(s);
    const a = etat.actif(m[1], Number(m[2]));
    if (!a || !meme(a.cle, s)) return m[1];
    const p = perime(etat, a.valeur, vus);
    if (p) return p;
  }
  return null;
}

/** cases justes d'un jeu de liasse, au format de nonRegression ; null = forme inconnue (lot e48-1 : exporté pour l'écran « justes ») */
export function justes(/** @type {any} */ v) {
  if (v && v.cases && typeof v.cases === 'object' && !Array.isArray(v.cases)) {
    const c = Object.entries(v.cases);
    return { total: c.length, jeu: { version: v.version_code, prouvees_journal: c.filter(([, x]) => x && /** @type {any} */ (x).statut === 'juste').map(([k]) => k) } };
  }
  if (!v || !Array.isArray(v.prouvees_journal) || !Array.isArray(v.prouvees_sans_ecriture) || !v.compteurs) return null;
  return { total: v.compteurs.cases, jeu: { ...v, prouvees_journal: [...v.prouvees_journal, ...v.prouvees_sans_ecriture], prouvees_sans_ecriture: [] } };
}
