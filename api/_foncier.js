// Déclaration des revenus fonciers 2044 (05/12, faille A06) : chaque ligne et chaque case, refaites à partir des montants
// par immeuble (config/perso.json › anneeAAAA.d2044), à recopier soi-même sur impots.gouv. Règles : notice 2044 et CGI art. 156, I, 3°
// (config/fiscalite.json › revenusFonciers2044 et deficitFoncier). Une ligne absente n'est jamais prise pour 0 : elle est signalée.

import { FISCALITE } from './_config.js';
import { eurosFiscaux } from './_fiscalite.js';

const RECETTES = ['211', '212', '213', '214'];
const FRAIS = ['221', '222', '223', '224', '225', '226', '227', '228', '229'];
const OBLIGATOIRES = ['211', '250'];

// 07/12 (P2, audit des données d'entrée) : d'où vient chaque ligne obligatoire, pour la case de collecte quand elle manque
// (cases de config/gestion.json › perso › justificatifs ; jamais Fideliance : les loyers et intérêts ont leurs propres sources).
export const SOURCES_LIGNES = {
  211: { quoi: 'loyers bruts encaissés', case: 'perso|justificatifs|recapbaltard', ou: 'récapitulatif annuel de gérance (Immo Baltard) ou relevés bancaires des loyers' },
  250: { quoi: 'intérêts d’emprunt payés', case: 'perso|justificatifs|interetslcl', ou: 'attestation annuelle des intérêts du prêt (LCL, espace client, février)' }
};

/**
 * Un immeuble : lignes 215, 240, 261, 263 (lignes 211 à 250 en euros).
 * 07/12 (P2) : une ligne obligatoire absente ou une ligne illisible rend INCONNUS (null) les totaux qui en dépendent : jamais
 * un total calculé comme si elle valait 0.
 * @param {{ nom: string, locaux?: number, lignes: Record<string, number|null> }} im
 * @param {string[]} erreurs
 * @param {any[]} aCollecter
 */
function immeuble(im, erreurs, aCollecter) {
  const l = im.lignes || {};
  /** @type {Record<string, number|null>} */ const v = {}; // null = absente (vaut 0 si facultative) ; NaN = illisible
  for (const k of [...RECETTES, ...FRAIS, '230', '250', '262']) {
    if (l[k] == null) { v[k] = null; continue; }
    const n = Number(l[k]);
    if (!Number.isFinite(n)) { erreurs.push(`${im.nom} : ligne ${k} illisible (${l[k]})`); v[k] = NaN; } else v[k] = Math.round(n);
  }
  for (const k of OBLIGATOIRES) if (l[k] == null) {
    const src = /** @type {Record<string, { quoi: string, case: string, ou: string }>} */ (SOURCES_LIGNES)[k];
    erreurs.push(`${im.nom} : ligne ${k} non remplie (inconnue, jamais comptée 0)${src ? ` : ${src.quoi}, à prendre sur ${src.ou}` : ''}`);
    aCollecter.push({ immeuble: im.nom, ligne: k, ...(src || {}) });
  }
  const forfait = FISCALITE.revenusFonciers2044.fraisParLocal * (im.locaux || 1);
  if (v['222'] != null && Number.isFinite(v['222']) && v['222'] !== forfait) erreurs.push(`${im.nom} : ligne 222 = ${v['222']} €, la notice donne ${forfait} € (${eurosFiscaux('revenusFonciers2044', 'fraisParLocal')} par local)`);
  // somme connue seulement si aucune ligne n'est illisible ni obligatoire absente
  const somme = (/** @type {string[]} */ ks) => (ks.some((k) => Number.isNaN(v[k]) || (OBLIGATOIRES.includes(k) && v[k] == null)) ? null : ks.reduce((s, k) => s + (v[k] || 0), 0));
  const recettes = somme(RECETTES), frais = somme(FRAIS), d230 = somme(['230']);
  /** @type {Record<string, number|null>} */ const c = { 215: recettes, 240: frais == null || d230 == null ? null : frais - d230, 250: somme(['250']), 262: somme(['262']) };
  c[261] = c[215] == null || c[240] == null || c[250] == null ? null : c[215] - c[240] - c[250];
  c[263] = c[261] == null || c[262] == null ? null : c[261] + c[262];
  return { nom: im.nom, lignes: Object.fromEntries(Object.entries(v).filter(([, x]) => x != null && Number.isFinite(x))), ...c };
}

/**
 * Résultat foncier et répartition du déficit (cadre 4 de la 2044), cases 4BA, 4BB, 4BC, 4BD de la 2042.
 * 07/12 (P2) : un montant inconnu (ligne absente, illisible, déficits d'avant non renseignés) laisse les cases qui en dépendent
 * à null (« inconnu » à l'écran), les contrôles « impossibles » (jamais verts) et une case de collecte (aCollecter).
 * @param {{ immeubles: any[], deficitsAnterieurs?: { annee: number, montant: number }[], travauxEnergie?: number, cosse?: boolean, declare?: Record<string, number> }} d
 * @param {number} [annee] année des revenus : dit si un déficit d'avant est encore reportable
 */
export function calculer2044(d, annee) {
  const erreurs = [], points = [], aCollecter = [];
  if (!d || !Array.isArray(d.immeubles) || !d.immeubles.length) return { erreurs: ['2044 : aucun immeuble'], immeubles: [], cases: {}, controles: [], points, aCollecter, comparee: false };
  const ims = d.immeubles.map((im) => immeuble(im, erreurs, aCollecter));
  const somme = (/** @type {string} */ k) => (ims.some((x) => x[k] == null) ? null : ims.reduce((s, x) => s + /** @type {number} */ (x[k]), 0));
  const plus = (/** @type {(number|null)[]} */ ...xs) => (xs.some((x) => x == null) ? null : xs.reduce((s, x) => /** @type {number} */ (s) + /** @type {number} */ (x), 0));
  // 07/12 (relecture F2) : valeur absente ou illisible = null avec un point à vérifier, jamais 0
  const nombre = (/** @type {any} */ v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));
  /** @type {Record<string, any>} */
  const cases = { 420: somme('263'), 431: plus(somme('215'), somme('262')), 432: somme('250'), 433: somme('240'), 434: nombre(d.travauxEnergie) };
  const base = d.cosse ? FISCALITE.revenusFonciers2044.plafondCosse : FISCALITE.deficitFoncier.plafondRevenuGlobal;
  const plafond = cases[434] === null ? null : Math.min(base + cases[434], FISCALITE.revenusFonciers2044.plafondAvecTravaux);
  // déficits des années d'avant : imputés du plus ancien au plus récent sur un bénéfice, reportables dix ans (CGI art. 156, I, 3° ; cadre 450 :
  // lignes N-10 à N), puis perdus, quel que soit leur montant. Année ou montant douteux : inconnu, jamais compté ni oublié (lot FON-1)
  const anterieursConnus = Array.isArray(d.deficitsAnterieurs), duree = FISCALITE.deficitFoncier.dureeReport;
  const tous = (d.deficitsAnterieurs || []).map((x) => { const n = nombre(x && x.annee), a = n !== null && n >= 1900 ? n : null, m = nombre(x && x.montant); return { annee: a, montant: m !== null && m < 0 ? null : m, age: a === null || !Number.isInteger(annee) ? null : /** @type {number} */ (annee) - a }; });
  const perdus = tous.filter((x) => x.age !== null && x.age > duree && x.montant !== 0);
  const anterieurs = tous.filter((x) => x.age === null || x.age <= duree).sort((a, b) => (a.annee || 0) - (b.annee || 0));
  const illisibles = anterieurs.filter((x) => x.montant === null || x.age === null || x.age < 1);
  if (illisibles.length) points.push({ titre: 'Déficits d’avant illisibles', detail: `${illisibles.map((x) => x.annee || '?').join(', ')} : ${Number.isInteger(annee) ? 'année ou montant absent, illisible ou impossible' : 'année de la déclaration non donnée'} (inconnu, pas 0) : cases 451 et 4BD inconnues, à vérifier.` });
  if (perdus.length) points.push({ titre: 'Déficits d’avant perdus', detail: `${perdus.map((x) => `${x.annee} : ${x.montant === null ? 'montant illisible' : `${x.montant} €`}`).join(', ')} : plus de ${duree} ans, plus imputables, hors des cases 451 et 4BD (CGI art. 156, I, 3°).` });
  const total451 = anterieursConnus && !illisibles.length ? anterieurs.reduce((s, x) => s + /** @type {number} */ (x.montant), 0) : null;
  let aImputer = Math.max(0, cases[420] || 0);
  const report450 = cases[420] == null || total451 == null ? [] : anterieurs.map((x) => { const m = /** @type {number} */ (x.montant), b = Math.min(m, aImputer); aImputer -= b; return { annee: x.annee, montant: m, impute: b, reste: m - b }; });
  const finis = report450.filter((x) => x.reste > 0 && x.annee === /** @type {number} */ (annee) - duree);
  if (finis.length) points.push({ titre: 'Déficits d’avant : dernière année', detail: `${finis.reduce((s, x) => s + x.reste, 0)} € de ${finis[0].annee} non imputés : ne se reportent plus l’année suivante (${duree} ans).` });
  if (cases[420] == null || cases[431] == null || cases[432] == null || cases[433] == null) {
    cases['4BA'] = null; cases['4BB'] = null; cases['4BC'] = null; // résultat inconnu : aucune case de la 2042 devinée
  } else if (cases[420] >= 0) {
    cases['4BA'] = cases[420];
    cases['4BB'] = 0; cases['4BC'] = 0;
  } else if (plafond === null) { // déficit, plafond inconnu (ligne 434 non renseignée) : rien de deviné
    cases['4BA'] = 0; cases['4BB'] = null; cases['4BC'] = null;
    points.push({ titre: 'Travaux de rénovation énergétique (ligne 434)', detail: 'Non renseignés (inconnus, pas 0) : à vérifier (travauxEnergie, 0 s’il n’y en a pas). Le plafond du déficit imputable en dépend : 4BB et 4BC inconnues.' });
  } else if (cases[432] > cases[431]) { // le déficit vient des intérêts : lignes 435 à 439
    cases[436] = Math.min(cases[433], plafond); cases[437] = cases[433] - cases[436]; cases[438] = cases[432] - cases[431]; cases[439] = cases[437] + cases[438];
    cases['4BA'] = 0; cases['4BC'] = cases[436]; cases['4BB'] = cases[439];
  } else { // lignes 440 à 442
    cases[441] = Math.min(-cases[420], plafond); cases[442] = -cases[420] - cases[441];
    cases['4BA'] = 0; cases['4BC'] = cases[441]; cases['4BB'] = cases[442];
  }
  cases[451] = total451; cases['4BD'] = total451;
  const connus = cases[420] != null && cases[431] != null && cases[432] != null && cases[433] != null;
  /** @type {{ nom: string, ok: boolean, impossible?: boolean, attendu?: number, calcule?: number|null }[]} */
  const controles = connus ? [
    { nom: 'ligne 420 = somme des lignes 263 des immeubles', ok: cases[420] === somme('263') },
    { nom: 'ligne 431 − 432 − 433 = ligne 420', ok: cases[431] - cases[432] - cases[433] === cases[420] }
  ] : [{ nom: 'Contrôle impossible : une ligne obligatoire est inconnue ou illisible (résultat non calculé)', ok: false, impossible: true }];
  if (d.declare) for (const [k, v] of Object.entries(d.declare)) controles.push(cases[k] == null ? { nom: `case ${k} : contrôle impossible, montant inconnu (déclaration : ${v} €)`, ok: false, impossible: true, attendu: v, calcule: null } : { nom: `case ${k} = ${v} € de la déclaration déposée`, ok: cases[k] === v, attendu: v, calcule: cases[k] });
  if (cases[420] > 0 && total451 != null && total451 > 0) points.push({ titre: 'Déficits d’avant', detail: `${report450.reduce((s, x) => s + x.impute, 0)} € imputés sur le bénéfice (colonne B du cadre 450).` });
  if (!anterieursConnus) {
    points.push({ titre: 'Déficits d’avant', detail: 'Non renseignés (cases 451 et 4BD inconnues, pas 0) : à reprendre de la 2044 de l’an dernier (cadre 450, colonne C).' });
    aCollecter.push({ ligne: '451', quoi: 'déficits fonciers d’avant non encore imputés', case: 'perso|declaration|decla', ou: 'ta 2044 de l’an dernier, cadre 450 colonne C (impots.gouv, Mes documents)' });
  }
  return { immeubles: ims, cases, report450, controles, points, erreurs, aCollecter, comparee: !!d.declare };
}

/**
 * Les 2044 de config/perso.json, par année.
 * @param {Record<string, any>} perso
 */
export function declarations2044(perso) {
  return Object.keys(perso).filter((k) => /^annee\d{4}$/.test(k) && perso[k].d2044)
    .map((k) => ({ annee: Number(k.slice(5)), source: perso[k].d2044.source, ...calculer2044(perso[k].d2044, Number(k.slice(5))) }));
}
