// Lot A77lh (24/12/2026, étape 77) : compte tenu par un gérant sans récapitulatif par lot, relié à la banque.
// Règle : config/decisions-compta.json › lmnp-gerant-compte-courant. Fonctions pures, centimes entiers.
//  - virement imprimé et ligne de banque : même montant, même sens, chacun seul candidat de l'autre ;
//  - mois soldé : son solde de fin est payé par un virement relié du mois suivant, et rien d'autre n'est resté sans son pendant jusque-là ;
//  - honoraires d'un mois soldé : jugés sur leur propre calcul imprimé, jamais sur le loyer.
// Un doute laisse les lignes telles quelles. Cas : docs/lancements/LOT-A77lh.json.
import { createRequire } from 'node:module';
import { net } from './joindre.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url), CFG = req('../../config/journal-gerants.json'), S = CFG.compte_courant;
const HONORAIRES = new RegExp(S.honoraires, 'iu'), MOIS = /** @type {string[]} */ (S.mois);

const entier = (/** @type {any} */ n) => Number.isSafeInteger(n) && n > 0;
const signe = (/** @type {any} */ l) => (l.sens === 'credit' ? l.montant : -l.montant);
const jours = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const ligneDe = (/** @type {any} */ u) => String((u || {}).id).replace(/#\d+$/, ''), cleBanque = (/** @type {any} */ l) => (l ? `${l.compte}|${l.releve}|${l.rang}` : '');
/** nombre imprimé (« 1 234,5 ») en centièmes, ou null @param {string} t */
const centiemes = (t) => { const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(t.replace(/[\s\u00a0\u202f]/g, '')); return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : null; };
const ENTIER = 100 * 100; // cent pour cent, en centièmes de pour cent
/** part d'un montant, taux en centièmes de pour cent, au centime le plus proche (demi-centime vers le haut) */
const part = (/** @type {number} */ montant, /** @type {number} */ taux) => Math.round((montant * taux) / ENTIER);

/**
 * Virements imprimés reliés à leur ligne de banque.
 * @param {{ imprimes: any[], gerant: any[], suivantes: any[], classement: any[], banque: any[], documente: (l: any) => boolean }} e imprimes : lignes du compte rendu ; gerant : lignes de banque de l'exercice à son compte ; suivantes : lignes à son nom après la clôture, candidates elles aussi, jamais reliées ; documente : son document est connu
 * @returns {{ imprime: any, ligne: any }[]}
 */
export function virementsRelies({ imprimes, gerant, suivantes, classement, banque, documente }) {
  const mouvements = [...classement, ...banque].filter((u) => u && dateOk(u.date)), parts = classement.map(ligneDe);
  /** mêmes refus que le journal : ligne entière, lue une fois, vérifiée au classement, égale à celle de la banque ; sinon un mois serait dit soldé par un virement que le journal garde « à prouver » */
  const entiere = (/** @type {any} */ u) => {
    const ls = banque.filter((l) => cleBanque(l) === ligneDe(u)), l = ls[0];
    return String(u.id).endsWith('#0') && u.journal_ok === true && ls.length === 1 && parts.filter((x) => x === ligneDe(u)).length === 1 && l.compte === u.compte && l.date === u.date && l.montant === u.montant;
  };
  const va = (/** @type {any} */ l, /** @type {any} */ u) => l.controlee && entier(l.montant) && dateOk(l.date) && u.montant === -signe(l) && Math.abs(jours(l.date, u.date)) <= CFG.delai_virement_jours;
  return imprimes.flatMap((l) => {
    const us = gerant.filter((u) => va(l, u)), u = us[0];
    if (us.length !== 1 || suivantes.some((x) => dateOk(x.date) && va(l, x)) || imprimes.filter((x) => va(x, u)).length !== 1 || !entiere(u) || !documente(l)) return [];
    const rendu = mouvements.some((x) => x.montant === -u.montant && jours(u.date, x.date) >= 0 && jours(u.date, x.date) <= CFG.delai_banque_jours);
    return rendu ? [] : [{ imprime: l, ligne: u }];
  });
}

/**
 * Dernier mois soldé, ou null.
 * @param {{ debuts: Map<string, number>, imprimes: any[], gerant: any[], relies: { imprime: any, ligne: any }[] }} e debuts : solde imprimé au début de chaque mois, donc à la fin du mois d'avant
 * @returns {string | null}
 */
export function dernierMoisSolde({ debuts, imprimes, gerant, relies }) {
  const mois = [...debuts.keys()].sort(), pris = new Set(relies.map((x) => x.imprime)), lus = new Set(relies.map((x) => x.ligne)), regle = (/** @type {string} */ p) => relies.filter((x) => x.imprime.periode === p && x.ligne.montant === debuts.get(p));
  if (!mois.length || (debuts.get(mois[0]) !== 0 && !regle(mois[0]).length)) return null;
  for (let i = mois.length - 1; i > 0; i--) {
    const r = regle(mois[i]).find((x) => x.ligne.montant > 0 && imprimes.every((l) => pris.has(l) || (dateOk(l.date) && l.date > x.imprime.date)) && gerant.every((u) => lus.has(u) || u.date > x.ligne.date));
    if (r) return mois[i - 1];
  }
  return null;
}

/** honoraires de gestion justes : mois et année du compte rendu, taux × base = montant, base = recettes du mois
 * @param {any} l ligne imprimée @param {number} recettes total des recettes du mois */
export function honorairesJustes(l, recettes) {
  const m = HONORAIRES.exec(String(l.libelle || '')), nom = m ? net(m[1]) : '', noms = nom.length < 3 ? [] : MOIS.filter((x) => x.startsWith(nom));
  if (!m || noms.length !== 1 || l.sens !== 'debit') return false;
  const base = centiemes(m[3]), taux = centiemes(m[4]);
  return `${m[2]}-${String(MOIS.indexOf(noms[0]) + 1).padStart(2, '0')}` === l.periode && base !== null && taux !== null && taux > 0 && base > 0 && base === recettes && part(base, taux) === l.montant;
}

/** TVA au taux normal des honoraires @param {any} l @param {number} honoraires */
export const tvaJuste = (l, honoraires) => l.sens === 'debit' && part(honoraires, S.taux_tva) === l.montant;
