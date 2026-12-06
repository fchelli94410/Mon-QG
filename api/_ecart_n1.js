// Contrôle d'écart N / N-1 (06/12/2026, DC4, demandé par Franck : bloquer une erreur imprévue).
// Générique (FCI, Chelsy, LMNP, toute année) : chaque poste de l'année N est comparé au même poste de N-1. Un écart de plus
// de 20 % ET d'au moins 500 €, un poste nouveau ou un poste disparu (d'au moins 500 €) = alerte, sauf s'il a sa cause écrite
// dans config/commun.json › ecartsExpliques (même libellé, même année N, même écart en centimes : le mécanisme existant).
// Attrape ce qu'aucun contrôle de calcul ne voit : une charge saisie deux fois, une recette oubliée, un compte nouveau.
// Règles pures, sans réseau (tests/ecart-n1.test.js). Montants en euros.
import { classer } from './_liasse_is.js';
import { LIASSE_IS } from './_config.js';

export const SEUIL_POURCENT = 0.2;
export const SEUIL_EUROS = 500;

// Noms en clair des cases 2033 comparées (les autres gardent leur seul numéro)
const NOMS = {
  210: 'ventes de marchandises', 214: 'production vendue (biens)', 218: 'production vendue (services, loyers)', 222: 'production stockée', 224: 'production immobilisée',
  226: 'subventions d’exploitation', 230: 'autres produits', 234: 'achats de marchandises', 236: 'variation de stock (marchandises)', 238: 'achats de matières',
  240: 'variation de stock (matières)', 242: 'autres charges externes', 244: 'impôts et taxes', 250: 'salaires', 252: 'charges sociales', 254: 'dotations aux amortissements',
  256: 'dotations aux provisions', 262: 'autres charges', 280: 'produits financiers', 290: 'produits exceptionnels', 294: 'charges financières', 300: 'charges exceptionnelles',
  306: 'impôt sur les bénéfices', '010': 'fonds commercial', '014': 'autres immobilisations incorporelles', '028': 'immobilisations corporelles', '040': 'immobilisations financières',
  '050': 'stocks de matières', '060': 'marchandises', '064': 'avances et acomptes versés', '068': 'créances clients', '072': 'autres créances', '080': 'valeurs mobilières de placement',
  '084': 'disponibilités', '092': 'charges constatées d’avance', 120: 'capital', 124: 'écarts de réévaluation', 126: 'réserve légale', 130: 'réserves réglementées',
  132: 'autres réserves', 134: 'report à nouveau', 136: 'résultat de l’exercice', 140: 'provisions réglementées', 154: 'provisions pour risques et charges',
  156: 'emprunts et dettes assimilées', 164: 'avances et acomptes reçus', 166: 'fournisseurs', 172: 'autres dettes', 173: 'dettes fiscales et sociales', 174: 'produits constatés d’avance', 175: 'dettes sur immobilisations'
};
const B_POSTES = ['210', '214', '218', '222', '224', '226', '230', '234', '236', '238', '240', '242', '244', '250', '252', '254', '256', '262', '280', '290', '294', '300', '306'];
const A_ACTIF = ['010', '014', '028', '040', '050', '060', '064', '068', '072', '080', '084', '092'];
const A_PASSIF = ['120', '124', '126', '130', '132', '134', '136', '140', '154', '156', '164', '166', '172', '173', '174', '175'];
const nom = (f, c) => `${f} ${c}${NOMS[c] ? ` (${NOMS[c]})` : ''}`;

/** Liste [{ libelle, montant }] ou objet { libelle: montant } → { libelle: total } (deux lignes au même libellé s'additionnent). */
function totaux(postes) {
  const out = {};
  const liste = Array.isArray(postes) ? postes.map((p) => [p && (p.libelle ?? p.poste), p && p.montant]) : Object.entries(postes || {});
  for (const [lib, m] of liste) {
    if (lib == null || typeof m !== 'number' || !Number.isFinite(m)) continue;
    out[String(lib)] = (out[String(lib)] || 0) + m;
  }
  return out;
}

/**
 * Compare les postes de N à ceux de N-1. Rend les alertes non expliquées : { poste, n, n1, ecart, pct, type }.
 * type = 'ecart' (plus de 20 % et au moins 500 €), 'nouveau' (absent ou nul en N-1), 'disparu' (absent ou nul en N).
 * @param {Record<string, number> | Array<{ libelle?: string, poste?: string, montant: number }>} postesN
 * @param {Record<string, number> | Array<{ libelle?: string, poste?: string, montant: number }>} postesN1
 * @param {Array<{ libelle: string, an?: number, ecart: number, cause: string }>} [explications] config/commun.json › ecartsExpliques (écart en centimes)
 * @param {{ an?: number, seuilPourcent?: number, seuilEuros?: number }} [o]
 */
export function comparerAnnees(postesN, postesN1, explications = [], { an, seuilPourcent = SEUIL_POURCENT, seuilEuros = SEUIL_EUROS } = {}) {
  const N = totaux(postesN), N1 = totaux(postesN1);
  const alertes = [];
  for (const poste of [...new Set([...Object.keys(N), ...Object.keys(N1)])].sort()) {
    const n = Math.round((N[poste] || 0) * 100) / 100, n1 = Math.round((N1[poste] || 0) * 100) / 100;
    const ecart = Math.round((n - n1) * 100) / 100;
    if (Math.abs(ecart) < seuilEuros) continue; // petit poste ou petit écart : ignoré
    const type = !n1 ? 'nouveau' : !n ? 'disparu' : 'ecart';
    const pct = n1 ? Math.round((ecart / Math.abs(n1)) * 1000) / 10 : null;
    if (type === 'ecart' && Math.abs(ecart) <= seuilPourcent * Math.abs(n1)) continue;
    const cent = Math.round(ecart * 100);
    const explique = (explications || []).find((e) => e && e.libelle === poste && (an == null || e.an === an) && e.ecart === cent);
    if (explique) continue;
    alertes.push({ poste, n, n1, ecart, pct, type });
  }
  return alertes;
}

/** Phrase simple d'une alerte (pour l'écran et la feuille de contrôle). */
export function phraseAlerte(a) {
  const e = (x) => `${Math.round(x).toLocaleString('fr-FR')} €`;
  if (a.type === 'nouveau') return `Écart N/N-1 : ${a.poste} nouveau (${e(a.n)}, rien l’an dernier)`;
  if (a.type === 'disparu') return `Écart N/N-1 : ${a.poste} disparu (${e(a.n1)} l’an dernier, rien cette année)`;
  return `Écart N/N-1 : ${a.poste} ${e(a.n)} contre ${e(a.n1)} l’an dernier (${a.pct > 0 ? '+' : ''}${a.pct} %)`;
}

/** Alertes → contrôles bloquants (format des liasses : { nom, libelle, ok, detail, bloquant }). */
export function controlesEcartN1(alertes) {
  return alertes.map((a) => ({ nom: phraseAlerte(a), libelle: phraseAlerte(a), ok: false, bloquant: true, code: 'ecart_n1',
    detail: `sans explication écrite : vérifier (poste doublé, oublié, mal classé ?) ou ajouter la cause dans config/commun.json › ecartsExpliques (libellé « ${a.poste} », écart ${Math.round(a.ecart * 100)} centimes)` }));
}

/** Postes d'une liasse IS (api/_liasse_is.js, cases en euros) : 2033-B ligne par ligne, 2033-A actif net et passif. @returns {Record<string, number>} */
export function postesLiasseIS(r, prefixe = '') {
  /** @type {Record<string, number>} */ const out = {};
  const B = (r && r.b && r.b.cases) || {}, net = (r && r.a && r.a.net) || {}, A = (r && r.a && r.a.cases) || {};
  for (const c of B_POSTES) if (B[c]) out[prefixe + nom('2033-B', c)] = B[c];
  for (const c of A_ACTIF) if (net[c]) out[prefixe + nom('2033-A', c)] = net[c];
  for (const c of A_PASSIF) if (A[c]) out[prefixe + nom('2033-A', c)] = A[c];
  return out;
}

/** Postes du compte de résultat d'une liasse LMNP (lignes b en centimes) → euros, mêmes libellés que les sociétés. @returns {Record<string, number>} */
export function postesLiasseLMNP(b, prefixe = '') {
  /** @type {Record<string, number>} */ const out = {};
  for (const c of B_POSTES) if (b && typeof b[c] === 'number' && b[c]) out[prefixe + nom('2033-B', c)] = b[c] / 100;
  return out;
}

/** Postes du compte de résultat lus dans un FEC (parseFEC) : comptes 6 et 7 classés dans les cases 2033-B. @returns {Record<string, number>} */
export function postesResultatFEC(fec, prefixe = '') {
  /** @type {Record<string, number>} */ const out = {};
  if (!fec || !fec.comptes) return out;
  const res = classer(fec.comptes, /** @type {any} */ (LIASSE_IS).resultat, (n) => /^[67]/.test(n));
  for (const c of B_POSTES) if (res.centimes[c]) out[prefixe + nom('2033-B', c)] = res.centimes[c] / 100;
  return out;
}

// LMNP : compte de résultat de la liasse comparé au FEC N-1. Ajoute les contrôles rouges à la liasse (et un point si N-1 manque) ;
// rend les anomalies { code, detail } pour l'autocontrôle. FEC N-1 sans aucune recette (aucun compte 7 : FEC partiel, par exemple
// les seules provisions) = pas comparable : un point le dit, aucune alerte inventée.
/** @param {any} liasse @param {any} fecPrec @param {number} an @param {any[]} [explications] */
export function ecartN1LMNP(liasse, fecPrec, an, explications = []) {
  const avant = postesResultatFEC(fecPrec, 'LMNP — ');
  const recettes = Object.entries((fecPrec && fecPrec.comptes) || {}).some(([n, c]) => n.startsWith('7') && c.credit !== c.debit);
  if (!recettes || !Object.keys(avant).length) {
    liasse.points.push(`Comparaison avec ${an - 1} impossible (FEC ${an - 1} absent, non lu ou sans recette) : les écarts N/N-1 (poste doublé, oublié, nouveau) ne sont pas contrôlés cette fois.`);
    return [];
  }
  const alertes = comparerAnnees(postesLiasseLMNP(liasse.b, 'LMNP — '), avant, explications || [], { an });
  liasse.controles.push(...controlesEcartN1(alertes).map((c) => ({ libelle: c.libelle, ok: false })));
  return alertes.map((a) => ({ code: 'ecart_n1', detail: phraseAlerte(a) }));
}
