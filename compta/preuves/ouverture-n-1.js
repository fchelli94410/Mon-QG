// Lot AOUV (décision du coordinateur du 22/12/2026 : ouverture de l'exercice = clôture du bilan de l'an dernier déposé ;
// intangibilité du bilan d'ouverture : C. com. L123-19, PCG art. 112-2, CGI art. 38-4 bis). Fonctions pures, sans IA ni réseau,
// partagées par toutes les entités (LMNP, sociétés) : une seule règle.
//  - lirePage2033cN1 : page 2033-C de la plaquette de l'an dernier (texte « pdftotext -layout » rangé par le serveur) : repère
//    « DGFiP N° 2033-C » exigé ; exercice lu sur la page (toute date JJ/MM/AAAA imprimée doit être le 31/12 de an − 1) ; la page
//    2033-C des plaquettes lues n'imprime aucune date (vu sur la plaquette de l'exercice le 22/12/2026) : l'exercice est alors lu
//    sur l'état 39 C de la MÊME plaquette (même PDF, même empreinte), jamais supposé ; rangée lue par liasse-pages.js ›
//    lireLignesCodes ; rangée illisible ou où début + augmentations − diminutions ≠ fin (arrondis : 2 €) = rejetée ; total 490 ou
//    570 ≠ somme de ses rangées (arrondis : 1 € par terme) = rejeté ;
//  - jugerOuvertureN1 : case « début » d'une rangée de l'exercice contre (1) la case « fin » de la même rangée de l'an dernier et
//    (2) l'ouverture des comptes de la rangée au FEC de l'exercice (même ventilation que la liasse, donnée par l'appelant), à
//    l'euro. Égal aux deux = « ouverture-n-1 » (jamais « prouvee » : le dépôt de l'an dernier n'est pas prouvé) ; une égalité qui
//    manque = « controle-different » avec l'écart en euros (la valeur du cabinet n'est jamais remplacée) ; page ou rangée de l'an
//    dernier non lue, ouverture du FEC absente = « a-prouver » avec la raison. Case déjà « prouvee » (aucune écriture) : gardée si
//    la fin de l'an dernier est égale ou non lue, « controle-different » si elle diffère.
import { lireLignesCodes, RANGEES_2033C } from './liasse-pages.js';

export const SOURCE_OUVERTURE_N1 = 'repris du bilan de l’an dernier (PCG art. 112-2), dépôt non prouvé ; jamais une preuve';
/** case « début » de chaque rangée de la 2033-C (totaux 490 et 570 compris) → case « fin » de la même rangée */
export const FIN_DU_DEBUT = /** @type {Record<string, string>} */ (Object.fromEntries(RANGEES_2033C.map((q) => [q[0], q[3]])));
export const DEBUTS_2033C = RANGEES_2033C.map((q) => q[0]);
/** rangées (cases début) de chaque total de la colonne début */
export const RANGEES_DES_TOTAUX = /** @type {Record<string, string[]>} */ ({ 490: RANGEES_2033C.slice(0, 9).map((q) => q[0]), 570: RANGEES_2033C.slice(10, 18).map((q) => q[0]) });
const TOTAUX = /** @type {Record<string, string[][]>} */ ({ 490: RANGEES_2033C.slice(0, 9), 570: RANGEES_2033C.slice(10, 18) });
const datesDe = (/** @type {any} */ t) => [...String(t || '').matchAll(/\b\d\d\/\d\d\/\d{4}\b/g)].map((m) => m[0]);

/**
 * @param {any} texte page 2033-C de la plaquette de l'an dernier @param {number} an exercice jugé @param {any} [page39c] état 39 C de la même plaquette
 * @returns {{ ok: boolean, raison: string|null, exercice: { date: string, lu_sur: string }|null, fins: Record<string, number>, rejetees: Record<string, string> }}
 */
export function lirePage2033cN1(texte, an, page39c = null) {
  const non = (/** @type {string} */ raison) => ({ ok: false, raison, exercice: null, fins: {}, rejetees: {} });
  if (typeof texte !== 'string' || !texte.trim()) return non('page 2033-C absente de la plaquette de l’an dernier');
  if (!/DGFiP N° 2033-C/.test(texte)) return non('page 2033-C de l’an dernier sans le repère « DGFiP N° 2033-C »');
  const attendue = `31/12/${an - 1}`, surPage = datesDe(texte), sur39 = surPage.length ? [] : datesDe(page39c);
  const dates = surPage.length ? surPage : sur39, ou = surPage.length ? 'page 2033-C' : 'état 39 C de la même plaquette';
  if (!dates.length) return non('date de clôture imprimée ni sur la page 2033-C ni sur l’état 39 C de la plaquette de l’an dernier');
  const autre = dates.find((d) => d !== attendue);
  if (autre) return non(`date imprimée ${autre} (${ou}) ≠ clôture attendue ${attendue} : autre exercice`);
  const L = lireLignesCodes(texte, RANGEES_2033C), v = (/** @type {string} */ k) => L.cases[k];
  const lue = (/** @type {string[]} */ q) => q.every((k) => k in L.cases && !L.illisibles.includes(k));
  /** @type {Record<string, number>} */ const fins = {};
  /** @type {Record<string, string>} */ const rejetees = {};
  for (const q of RANGEES_2033C) {
    if (!lue(q)) { rejetees[q[0]] = 'rangée de l’an dernier illisible'; continue; }
    const tot = TOTAUX[q[0]];
    if (tot) {
      if (!tot.every(lue)) { rejetees[q[0]] = 'total de l’an dernier : une de ses rangées est illisible'; continue; }
      if ([0, 1, 2, 3].some((i) => Math.abs(tot.reduce((t, r) => t + v(r[i]), 0) - v(q[i])) > Math.ceil(tot.length / 2))) { rejetees[q[0]] = 'total de l’an dernier ≠ somme de ses rangées'; continue; }
    } else if (Math.abs(v(q[0]) + v(q[1]) - v(q[2]) - v(q[3])) > 2) { rejetees[q[0]] = 'rangée de l’an dernier incohérente : début + augmentations − diminutions ≠ fin'; continue; }
    fins[q[0]] = v(q[3]);
  }
  return { ok: true, raison: null, exercice: { date: attendue, lu_sur: ou }, fins, rejetees };
}

/**
 * Plaquette de l'an dernier telle que rangée (base-juge-liasse-prec › page_2033c, page) → fins lues et raison par case début.
 * @param {any} prec enregistrement rangé (null = non rangé) @param {number} an
 */
export function finsN1(prec, an) {
  const lu = !prec ? { raison: 'plaquette de l’an dernier non rangée' }
    : !('page_2033c' in prec) ? { raison: 'page 2033-C de l’an dernier non rangée' }
      : prec.page_2033c === null ? { raison: String(prec.raison_2033c || 'page 2033-C absente de la plaquette de l’an dernier ou sans son repère') }
        : lirePage2033cN1(prec.page_2033c, an, prec.page);
  const r = /** @type {any} */ (lu), fins = /** @type {Record<string, number>} */ (r.fins || {});
  return { fins, debuts: FIN_DU_DEBUT, exercice: r.exercice || null, raison: (/** @type {string} */ k) => r.raison || (r.rejetees || {})[k] || (k in fins ? null : 'case fin de l’an dernier non lue') };
}

/**
 * @param {{ debut: number, ouverture: number|null, finN1: number|null, raisonN1?: string|null, raisonFec?: string|null, statut?: string }} e
 *   debut = case début de l'exercice (euros) ; ouverture = ouverture des comptes de la rangée au FEC, même ventilation que la
 *   liasse (euros) ; finN1 = case fin de la même rangée de l'an dernier (euros, null = non lue) ; statut = statut d'avant
 * @returns {{ statut: string, cause: any, detail: any }}
 */
export function jugerOuvertureN1({ debut, ouverture, finN1, raisonN1 = null, raisonFec = null, statut = 'lu-cabinet' }) {
  const n1 = Number.isInteger(finN1) && !raisonN1 ? /** @type {number} */ (finN1) : null;
  const detail = { fin_n1: n1, ouverture_fec: Number.isInteger(ouverture) ? ouverture : null, ecart_n1_euros: n1 === null ? null : debut - n1, ecart_fec_euros: Number.isInteger(ouverture) ? debut - /** @type {number} */ (ouverture) : null };
  if (statut === 'prouvee') {
    if (n1 === null || n1 === debut) return { statut: 'prouvee', cause: null, detail };
    return { statut: 'controle-different', cause: { cause: `case début ≠ case fin de la même rangée de l’an dernier (écart ${debut - n1} €) : cause à trouver`, ecart_euros: debut - n1 }, detail };
  }
  if (raisonN1 || n1 === null) return { statut: 'a-prouver', cause: { cause: `ouverture non contrôlée : ${raisonN1 || 'case fin de l’an dernier non lue'}` }, detail };
  if (raisonFec || !Number.isInteger(ouverture)) return { statut: 'a-prouver', cause: { cause: `ouverture non contrôlée : ${raisonFec || 'ouverture des comptes de la rangée au FEC absente'}` }, detail };
  const e1 = detail.ecart_n1_euros, e2 = detail.ecart_fec_euros;
  if (!e1 && !e2) return { statut: 'ouverture-n-1', cause: { cause: SOURCE_OUVERTURE_N1, source: SOURCE_OUVERTURE_N1 }, detail };
  const quoi = [e1 ? `case fin de la même rangée de l’an dernier (écart ${e1} €)` : '', e2 ? `ouverture des comptes de la rangée au FEC de l’exercice (écart ${e2} €)` : ''].filter(Boolean).join(' et ');
  return { statut: 'controle-different', cause: { cause: `case début ≠ ${quoi} : valeur du cabinet gardée, cause à trouver`, ecart_euros: e1 || e2 }, detail };
}
