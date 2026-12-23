// Lot A28a (22/12/2026, action 28 de la feuille de route LMNP) : dotation de chaque immobilisation en jours réels, comparée au tableau
// du cabinet. Fonction pure, sans IA ni réseau, branchée dans compta/preuves/fin-lmnp.js (fin_lmnp.dotations).
//  - calcul : api/_compta_plan_amortissement.js › dotationTheorique, seule fonction de dotation (joursReels ; 360 jours = cabinet),
//    plafonnée au reste à amortir du tableau. base-fin (fin-annee.js) reste le contrôle du tableau du cabinet, en 360 jours ;
//  - statuts : « prouvee » (achat prouvé par acquisitions.js, mise en service déclarée avec sa source, durée sourcée), « egal-cabinet »
//    (entré avant l'exercice, égal au centime, base à prouver), « a-prouver » (avec ses raisons, liste fermée de la config) ;
//  - lot A23e : à côté, sans rien changer aux dotations ni aux sommes, dotation à la durée usuelle du texte officiel (durees-usuelles.js) ;
//  - lot A51n : bien entré avant l'exercice avec une mise en service déclarée pour son numéro : voir declarationAncien ;
//  - trois sommes jamais mélangées ; une ligne sans montant rend « à prouver » et le total absents (null), jamais partiels.
import { createRequire } from 'node:module';
import { dotationTheorique } from '../../api/_compta_plan_amortissement.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const FIN = req('../../config/fin-lmnp.json'), CFG = FIN.dotations;
const TERRAINS = /** @type {string[]} */ (FIN.acquisitions.comptes_terrain);
export const VERSION_DOTATIONS = 'dotations-4';
const LIMITES = [
  'prouvé = 0 tant qu’aucune durée n’a sa source lue (config acquisitions.composants_source) ni aucune mise en service sa pièce',
  'biens entrés avant l’exercice : valeur, durée et amortissements repris du tableau du cabinet, pas prouvés par leurs pièces',
  'sortie d’un bien remplacé ou cédé en cours d’exercice : non traitée ici (action 58), la dotation de l’ancien bien reste entière',
];
/** raison de la liste fermée (test config ↔ code) @param {string} x */
const R = (x) => x;
const cts = (/** @type {any} */ x) => (typeof x === 'number' && Number.isFinite(x) && Number.isSafeInteger(Math.round(x * 100)) ? Math.round(x * 100) : null);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const cle = (/** @type {any} */ compte, /** @type {any} */ date, /** @type {any} */ montant) => `${compte}|${date}|${montant}`;
/** somme des dotations ; null dès qu'une ligne n'a pas de montant @param {any[]} xs @returns {number | null} */
const somme = (xs) => xs.reduce((s, x) => (s == null || x.dotation == null ? null : s + x.dotation), /** @type {number | null} */ (0));

/** date de mise en service prouvée : une seule déclaration sourcée pour la ligne, jamais avant l'achat ; sinon null
 * @param {any} liste @param {any} l @returns {string | null} */
function miseEnService(liste, l) {
  const xs = (Array.isArray(liste) ? liste : []).filter((m) => m && m.numero === l.numero);
  return xs.length === 1 && dateOk(xs[0].date) && texte(xs[0].source) && xs[0].date >= l.debut ? xs[0].date : null;
}

/** lot A51n : bien déjà au tableau (début avant l'exercice) et déclarations de mise en service de son numéro ; null = aucune (inchangé),
 *  'douteuse' = sans source, en double ou date illisible, sinon la date déclarée si elle tombe dans l'exercice ou après (contredit le tableau) ;
 *  une date valide d'avant l'exercice ne change rien (cumul déposé gardé) @param {any} liste @param {any} l @param {number} an @returns {string | null} */
function declarationAncien(liste, l, an) {
  const xs = (Array.isArray(liste) ? liste : []).filter((m) => m && m.numero === l.numero);
  if (!xs.length) return null;
  if (xs.length !== 1 || !dateOk(xs[0].date) || !texte(xs[0].source)) return 'douteuse';
  return xs[0].date >= `${an}-01-01` ? xs[0].date : null;
}

/** dotation en jours plafonnée au reste, et en 360 jours pour nommer l'écart @param {any} l @param {number} an @param {string} debut */
const calculer = (l, an, debut) => {
  const reste = /** @type {number} */ (cts(l.valeur)) - /** @type {number} */ (cts(l.amortDebut));
  return { jours: Math.min(/** @type {number} */ (dotationTheorique({ ...l, debut }, an, { joursReels: true })), reste), cabinet: Math.min(/** @type {number} */ (dotationTheorique(l, an)), reste) };
};

/** lot A23e : dotation à la durée usuelle de l'achat relié, à côté de la dotation retenue ; null si aucune durée usuelle (rien de déduit)
 * @param {any} a achat relié ou null @param {any} l @param {number} an @param {string} debut @param {number} retenue */
function usuelle(a, l, an, debut, retenue) {
  const u = a && a.plan && a.plan.duree_usuelle;
  if (u && u.statut === 'charge') return { dotation_usuelle: 0, ecart_usuel: retenue === 0 ? 0 : -retenue, note_duree: R('charge-proposee') }; // lot A58c
  if (!u || u.statut !== 'usuelle' || !Number.isSafeInteger(u.ans) || u.ans <= 0) return { dotation_usuelle: null, ecart_usuel: null, note_duree: null };
  const { jours } = calculer({ ...l, duree: u.ans }, an, debut);
  return { dotation_usuelle: jours, ecart_usuel: jours - retenue, note_duree: u.ans === l.duree ? R('duree-usuelle-egale') : R('duree-cabinet-differente') };
}

/** raison qui empêche tout calcul de la ligne, sinon null @param {any} l @param {number} an @param {(n: any) => number} nb */
function illisible(l, an, nb) {
  if (!l || typeof l !== 'object') return R('ligne-illisible');
  if (!texte(l.numero) || nb(l.numero) !== 1) return R('numero-absent-ou-double');
  const v = cts(l.valeur), a = cts(l.amortDebut), d = cts(l.dotation);
  if (v == null || a == null || d == null || v <= 0 || a < 0 || a > v || d < 0 || !Number.isFinite(l.duree) || l.duree <= 0) return R('ligne-illisible');
  if (!dateOk(l.debut)) return R('date-impossible');
  if (l.debut > `${an}-12-31`) return R('debut-apres-exercice');
  // relecture (MOYEN) : bien entré dans l'exercice avec un cumul déjà amorti = incohérent ; terrain (211) jamais dans les biens amortis
  return (l.debut >= `${an}-01-01` && a !== 0) || TERRAINS.some((c) => String(l.compte).startsWith(c)) ? R('ligne-illisible') : null;
}

/**
 * @param {{ an: number, immos: any, acquisitions: any, misesEnService?: any }} e
 *   immos : config/lmnp.json › immobilisations (tableau du cabinet) ; acquisitions : résultat contrôlé d'acquisitions.js
 *   (controle vide exigé) ; misesEnService : déclarations de l'exercice (défaut : config)
 */
export function dotationsJours({ an, immos, acquisitions, misesEnService = (CFG.mises_en_service || {})[String(an)] || [] }) {
  const base = { version: VERSION_DOTATIONS, an, limites: LIMITES };
  const brutes = immos && Array.isArray(immos.lignes) ? immos.lignes : [];
  const refus = !brutes.length ? R('tableau-absent') : immos.au !== `${an}-12-31` ? R('tableau-autre-exercice') : null;
  if (refus) return { ...base, raisons: [refus], lignes: [], terrains: [], anomalies: [], sommes: { prouve: null, egal_cabinet: null, a_prouver: null, total: null }, cabinet: null };
  // achats du grand livre : débits hors terrain ; clé compte + date + montant, unique des deux côtés
  const lus = acquisitions && !acquisitions.erreur && Array.isArray(acquisitions.acquisitions) && Array.isArray(acquisitions.controle) && !acquisitions.controle.length;
  /** @type {any[]} */ const achats = lus ? acquisitions.acquisitions.filter((/** @type {any} */ a) => a && a.source === 'fec' && a.montant > 0 && !a.terrain) : [];
  const nb = (/** @type {any} */ n) => brutes.filter((/** @type {any} */ l) => l && l.numero === n).length;
  const cleLigne = (/** @type {any} */ l) => (l ? cle(l.compte, l.debut, cts(l.valeur)) : null);
  const achatsDe = (/** @type {any} */ l) => achats.filter((a) => cle(a.compte, a.date, a.montant) === cleLigne(l));
  const lignes = brutes.map((/** @type {any} */ l) => {
    const id = { numero: l?.numero ?? null, compte: l?.compte ?? null, bien: l?.bien ?? null, designation: l?.designation ?? null, debut: l?.debut ?? null };
    const nul = illisible(l, an, nb);
    if (nul) return { ...id, debut_retenu: null, dotation: null, cabinet: cts(l?.dotation), ecart: null, cause: null, statut: 'a-prouver', raisons: [nul] };
    const ancien = l.debut < `${an}-01-01`, mes = ancien ? null : miseEnService(misesEnService, l), debut = mes || l.debut;
    const { jours, cabinet: en360 } = calculer(l, an, debut), cabinet = /** @type {number} */ (cts(l.dotation)), ecart = jours - cabinet;
    const cause = !ecart ? null : en360 !== cabinet || ancien ? 'inexplique' : debut !== l.debut ? 'mise-en-service' : 'jours';
    /** @type {string[]} */ const raisons = cause === 'inexplique' ? [R('ecart-inexplique')] : [];
    const x = { ...id, debut_retenu: debut, dotation: jours, cabinet, ecart, cause };
    // lot A51n (BOI-BIC-AMT-20-10 § 120, 140, 240) : déclaration qui contredit le tableau = ni prorata d'office ni égal au cabinet :
    // à prouver sans dotation (aucune écriture), dotation du cabinet gardée à côté, debut_retenu null (rien n'est calculé) ; douteuse = dotation gardée
    const dec = ancien ? declarationAncien(misesEnService, l, an) : null;
    if (dec && dec !== 'douteuse') return { ...x, debut_retenu: null, dotation: null, ecart: null, cause: null, mise_en_service: dec, statut: 'a-prouver', raisons: [R('mise-en-service-contredit-tableau'), ...raisons] };
    if (dec) return { ...x, statut: 'a-prouver', raisons: [...raisons, R('mise-en-service-a-prouver')] };
    if (ancien) return { ...x, statut: raisons.length ? 'a-prouver' : 'egal-cabinet', raisons };
    if (!lus) return { ...x, statut: 'a-prouver', raisons: [...raisons, R('acquisitions-absentes')] };
    const xs = achatsDe(l), a = xs.length === 1 && brutes.filter((/** @type {any} */ y) => cleLigne(y) === cleLigne(l)).length === 1 ? xs[0] : null;
    if (!a) raisons.push(R('achat-non-relie'));
    else {
      if (a.statut !== 'prouvee') raisons.push(R('achat-non-prouve'));
      if (!a.plan || a.plan.statut !== 'sourcee' || a.plan.duree_ans !== l.duree) raisons.push(R('duree-non-sourcee'));
    }
    if (!mes) raisons.push(R('mise-en-service-a-prouver'));
    return { ...x, achat: a ? a.cle : null, achat_raisons: a ? a.raisons || [] : [], ...usuelle(a, l, an, debut, jours), statut: raisons.length ? 'a-prouver' : 'prouvee', raisons };
  });
  // lignes de l'exercice sans achat, achats sans ligne : listés, jamais complétés
  const entrees = brutes.filter((/** @type {any} */ l) => l && dateOk(l.debut) && l.debut.startsWith(`${an}-`));
  const anomalies = !lus ? [] : [
    ...entrees.filter((/** @type {any} */ l) => !achatsDe(l).length).map((/** @type {any} */ l) => ({ raison: R('ligne-sans-achat'), numero: l.numero ?? null, compte: l.compte })),
    ...achats.filter((a, i) => { const k = cle(a.compte, a.date, a.montant); // achat en trop compris : 2 achats identiques pour 1 ligne
      return achats.slice(0, i + 1).filter((y) => cle(y.compte, y.date, y.montant) === k).length > brutes.filter((/** @type {any} */ l) => cleLigne(l) === k).length; }).map((a) => ({ raison: R('achat-sans-ligne'), cle: a.cle, compte: a.compte })),
  ];
  const de = (/** @type {string} */ s) => somme(lignes.filter((/** @type {any} */ x) => x.statut === s));
  return {
    ...base, raisons: [], lignes,
    terrains: (Array.isArray(immos.terrains) ? immos.terrains : []).map((/** @type {any} */ t) => ({ compte: t?.compte ?? null, bien: t?.bien ?? null, valeur: cts(t?.valeur), dotation: 0 })),
    anomalies,
    sommes: { prouve: de('prouvee'), egal_cabinet: de('egal-cabinet'), a_prouver: de('a-prouver'), total: somme(lignes) },
    cabinet: somme(lignes.map((/** @type {any} */ x) => ({ dotation: x.cabinet }))),
  };
}

/** une panne = { erreur }, le reste de la fin d'année est gardé @param {any} e entrées de dotationsJours @returns {any} */
export function dotationsSur(e) {
  try { return dotationsJours(e); } catch (x) { return { erreur: `dotations en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
