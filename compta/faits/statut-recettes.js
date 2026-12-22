// Lot A5c4 (22/12/2026, action 61) : les deux mesures lues du statut du loueur en meublé, sans le journal du cabinet.
//  - recettesA2 : recettes de l'exercice lues dans les jeux déjà rangés des plateformes et des gérants (config/intermediaires.json).
//    C'est un MINIMUM : jeu absent, ligne illisible, dépôt de garantie, indemnité ou bureau sans plateforme ni gérant n'y sont pas ;
//    il prouve un dépassement, jamais à lui seul une recette sous un seuil. Un même loyer peut être dans l'export d'une plateforme
//    et dans la facture de la conciergerie : par bien, les plateformes s'additionnent entre elles, puis on garde le plus grand des
//    totaux (plateformes, chaque conciergerie, chaque gérant), jamais leur somme.
//  - activiteDeclaree : salaires et rémunérations de gérant de la déclaration déposée, moins la déduction de 10 % par déclarant,
//    recoupés avec le net de l'avis. Pas égal = inconnu (frais réels, déduction plafonnée, autre revenu), jamais deviné.
// Fonctions pures, montants en centimes entiers. Aucun montant ni nom dans ce fichier.

/** @typedef {{ id: string, plateforme?: boolean, faits?: { type?: string, sections?: Record<string, string> } }} Source */
/** @typedef {{ total: number, biens: { bien: string, total: number, retenu: string[] }[], sources: { id: string, jeu: string }[], manquantes: string[], illisibles: number, hors_recettes: number }} RecettesA2 */

/** sources de config qui portent une recette de location (le récapitulatif des virements d'un gérant n'en porte pas)
 * @param {Source[]} sources */
export const sourcesRecettes = (sources) => sources.filter((s) => {
  const t = (s.faits || {}).type;
  return t === 'plateforme' || t === 'facture' || (t === 'gerant' && !!((s.faits || {}).sections || {}).recette);
});

/** apport d'une ligne d'un jeu à la recette de son bien ; null = ligne sans objet, NaN = illisible
 * @param {any} l @param {any} v valeur du jeu @param {string} type @param {RegExp} hors */
function apport(l, v, type, hors) {
  const lu = (/** @type {any} */ x) => (Number.isInteger(x) ? x : NaN);
  if (type === 'facture') return lu(l.montant);
  if (type === 'plateforme') {
    const types = v.config && v.config.types;
    // liste fermée des types de l'export : une ligne sans frais attendus (indemnité, régularisation) ne compte que si elle réduit
    if (types && !(types[l.type] && types[l.type].frais === true)) return Number.isInteger(l.brut) && l.brut >= 0 ? null : lu(l.brut);
    return lu(l.brut);
  }
  if (hors.test(String(l.libelle || ''))) return l.sens === 'detail' || l.sens === 'memoire' ? -Math.abs(lu(l.montant)) : null; // retiré du « total période » qui le contient
  if (l.classe !== 'recette' || (l.sens !== 'credit' && l.sens !== 'debit')) return null;
  if (l.controlee !== true) return NaN;
  return l.sens === 'credit' ? lu(l.montant) : -lu(l.montant);
}

/**
 * @param {Source[]} sources config/intermediaires.json › sources @param {Record<string, { cle: string, valeur: any } | null>} jeux jeu actif par source
 * @param {string} horsRecettes motif des libellés de gérant qui ne sont pas une recette (config/fiscalite.json)
 * @returns {RecettesA2 | null} null si aucun jeu n'est rangé
 */
export function recettesA2(sources, jeux, horsRecettes) {
  const hors = new RegExp(horsRecettes, 'i');
  /** @type {Map<string, Map<string, number>>} */ const biens = new Map(); // bien → groupe (« plateformes » ou source) → centimes
  /** @type {{ id: string, jeu: string }[]} */ const lues = [];
  /** @type {string[]} */ const manquantes = [];
  let illisibles = 0, horsNb = 0;
  for (const s of sourcesRecettes(sources)) {
    const j = jeux[s.id], v = j && j.valeur;
    if (!j || !v || !Array.isArray(v.lignes)) { manquantes.push(s.id); continue; }
    lues.push({ id: s.id, jeu: j.cle });
    const type = String((s.faits || {}).type), groupe = s.plateforme ? 'plateformes' : s.id;
    for (const l of v.lignes) {
      if (!l || typeof l !== 'object') { illisibles++; continue; }
      const m = apport(l, v, type, hors);
      if (type === 'gerant' && hors.test(String(l.libelle || ''))) horsNb++;
      if (m === null) continue;
      if (!Number.isFinite(m) || typeof l.bien !== 'string' || !l.bien) { illisibles++; continue; }
      const g = biens.get(l.bien) || new Map();
      g.set(groupe, (g.get(groupe) || 0) + m); biens.set(l.bien, g);
    }
  }
  if (!lues.length) return null;
  const parBien = [...biens].map(([bien, g]) => {
    const total = Math.max(0, ...g.values());
    return { bien, total, retenu: [...g].filter(([, x]) => x === total).map(([k]) => k).sort() };
  }).sort((a, b) => a.bien.localeCompare(b.bien));
  return { total: parBien.reduce((s, x) => s + x.total, 0), biens: parBien, sources: lues, manquantes, illisibles, hors_recettes: horsNb };
}

/**
 * Net déclaré = salaires et rémunérations de gérant de chaque déclarant, moins la déduction ; égal au net de l'avis à 1 € par déclarant.
 * @param {any} d lecture de la déclaration @param {number | null} netAvis centimes @param {{ declarants: string[][], deduction: number }} regle deduction en pour cent (entier)
 * @returns {{ brut: number, net: number, cases: string[] } | null}
 */
export function activiteDeclaree(d, netAvis, regle) {
  if (!d || !d.cases || netAvis === null) return null;
  /** @type {string[]} */ const lues = [];
  let brut = 0, net = 0, n = 0;
  for (const cases of regle.declarants) {
    const ici = cases.filter((k) => k in d.cases);
    if (ici.some((k) => !Number.isInteger(d.cases[k]) || d.cases[k] < 0 || (d.fois || {})[k] !== 1)) return null;
    if (!ici.length) continue;
    const s = ici.reduce((t, k) => t + d.cases[k], 0);
    brut += s; net += s - Math.round((s * regle.deduction) / 100); n++; lues.push(...ici);
  }
  const toutes = regle.declarants.flat();
  if ((d.illisibles || []).some((/** @type {any} */ x) => toutes.includes(String(x && x.cle)))) return null;
  return Math.abs(net - netAvis) <= n * 100 ? { brut, net, cases: lues } : null;
}
