// Lot d6-ouverture-havre-1 (27/12/2026, étape 77, d6) : ouverture au 1er janvier du compte (467) d'un gérant sans récapitulatif, absent des à-nouveaux.
// Règle : config/decisions-compta.json › lmnp-gerant-ouverture-passage. Fonction pure, centimes entiers.
//  - montant = « Solde précédent » imprimé sur le compte rendu de janvier, contre le compte de l'exploitant (108), comme les comptes de passage ;
//  - écrite seulement si ce solde est lu une fois, son versement relié au centime à une seule ligne de banque, les à-nouveaux lus et vides de lui,
//    le document connu (page et ligne si le texte gardé les place) et le compte de l'exploitant lisible ; sinon rien, avec la raison.
// Cas : docs/lancements/LOT-d6-ouverture-havre-1.json.
import { dateOk } from './ligne-fec.js';

export const SOURCE_OUVERTURE = 'gerant-ouverture';
/** réserve de l'expert : les comptes rendus de l'année d'avant ne sont jamais lus ici */
export const RESERVE_OUVERTURE = 'ouverture du compte du gérant : loyers de l\'année d\'avant peut-être oubliés dans le solde précédent (omission de cette année-là, à corriger sur elle) ; comptes rendus de l\'année d\'avant non lus : contrôle non fait';

const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const signe = (/** @type {any} */ l) => (l.sens === 'credit' ? l.montant : -l.montant);
const lisible = (/** @type {any} */ l) => !!l && l.controlee === true && (l.sens === 'credit' || l.sens === 'debit') && entier(l.montant) && l.montant > 0;
const non = (/** @type {string} */ raison) => ({ od: null, raison });

/**
 * Écriture d'ouverture du 467 d'un gérant, ou la raison de ne pas l'écrire.
 * @param {{ an: number, id: string, compte: string, exploitant: any, janvier: any[], debuts: Map<string, number>, ouvertures: any[] | null, relies: { imprime: any, ligne: any }[],
 *   estOuverture: (l: any) => boolean, place: (l: any) => any, piece: (ref: any) => string, dater?: (ref: any) => { pieceDate?: string }, journal: string, journalLib: string }} x
 *   janvier : lignes lues du compte rendu de janvier ; debuts : solde imprimé au début de chaque mois ; relies : virements imprimés reliés à la banque (virementsRelies)
 * @returns {{ od: any | null, raison: string | null }}
 */
export function ouvertureGerant(x) {
  const p = `${x.an}-01`, mois = [...x.debuts.keys()].sort(), debut = x.debuts.get(p);
  if (mois[0] !== p || !entier(debut)) return non('compte rendu de janvier non lu, ou sa période ne commence pas le 1er janvier');
  if (!debut) return { od: null, raison: null };
  const ouvre = x.janvier.filter((l) => l && x.estOuverture(l)), l = ouvre[0];
  if (ouvre.length !== 1 || !lisible(l) || signe(l) !== debut) return non('solde précédent de janvier illisible ou en double');
  if (!Array.isArray(x.ouvertures)) return non('à-nouveaux absents');
  const m = Math.abs(debut);
  if (x.ouvertures.some((o) => o && /^(411|467|512)/.test(String(o.compte)) && [o.debit || 0, o.credit || 0, Math.abs((o.debit || 0) - (o.credit || 0))].includes(m))) return non('à-nouveaux portant peut-être déjà ce solde');
  const exploitant = typeof x.exploitant === 'string' ? x.exploitant : '';
  if (!/^\d{3,}$/.test(exploitant) || exploitant === String(x.compte)) return non('compte de l\'exploitant absent ou illisible');
  if (x.relies.filter((r) => r && r.imprime && r.ligne && r.imprime.periode === p && r.ligne.montant === debut).length !== 1) return non('versement du solde précédent non relié à la banque');
  const ref = x.place(l);
  // lot d6-ouverture-havre-2 : la pièce peut être le document seul (texte gardé masqué : page et ligne non placées), comme les autres lignes des gérants ;
  // document inconnu (ou clé du fait absente ou en double) : rien
  if (!ref || typeof ref.doc !== 'string' || !ref.doc) return non('document du solde précédent inconnu');
  const ligne = (/** @type {string} */ c, /** @type {number} */ s) => ({ compte: c, debit: Math.max(s, 0), credit: Math.max(-s, 0), statut: 'prouve', raison: null });
  return { raison: null, od: { journal: x.journal, journalLib: x.journalLib, date: `${x.an}-01-01`, ...(x.dater ? x.dater(ref) : {}), piece: x.piece(ref), piece_ref: ref, source: `${SOURCE_OUVERTURE}|${x.an}|${x.id}`,
    lib: 'Ouverture du compte du gérant : solde précédent du compte rendu de janvier', statut: 'prouve', ouverture_gerant: x.id, lignes: [ligne(String(x.compte), debut), ligne(exploitant, -debut)] } };
}

/** le libellé porte une seule date complète, réelle, de cette année-là @param {any} texte @param {number} annee */
function dateDe(texte, annee) {
  const ds = [...String(texte ?? '').matchAll(/(?<!\d)(\d{2})\/(\d{2})\/(\d{4})(?!\d)/g)];
  return ds.length === 1 && Number(ds[0][3]) === annee && dateOk(`${ds[0][3]}-${ds[0][2]}-${ds[0][1]}`);
}

/**
 * Lot soldes-tiers-1 (règle lmnp-gerant-solde-papier) : le solde du 1er janvier, dû à l'exploitant, a été réglé l'année d'avant : rien à reprendre au 467.
 * Vrai seulement si tous les virements imprimés en janvier sont datés de l'année d'avant et font ce solde, si un virement de janvier est rapproché
 * (relevé de janvier lu) et si aucun crédit non rapproché, de ce montant ou au nom du gérant, n'est en banque pendant le délai d'un virement.
 * L'appelant a déjà vérifié : soldes suivis, à-nouveaux lus et nuls, douze virements rapprochés de leurs récapitulatifs.
 * @param {{ an: number, debut: any, virements: any[], payes: { virement: any }[], banque: any, classement: any, motif: RegExp, delai: number }} x
 *   virements : lignes « virement » imprimées de l'année ; payes : virements de banque rapprochés d'un récapitulatif @returns {boolean}
 */
export function ouvertureRegleeAvant(x) {
  const { an, debut } = x, p = `${an}-01`, janvier = x.virements.filter((v) => v && v.periode === p);
  if (!entier(debut) || debut <= 0 || !Array.isArray(x.banque) || !Array.isArray(x.classement)) return false;
  if (!janvier.length || !janvier.every((v) => lisible(v) && v.sens === 'debit' && dateDe(v.libelle, an - 1)) || janvier.reduce((t, v) => t - signe(v), 0) !== debut) return false;
  if (!x.payes.some((y) => String(y.virement.date).startsWith(`${p}-`))) return false;
  const ligneDe = (/** @type {any} */ id) => String(id).split('#')[0], pris = new Set(x.payes.map((y) => ligneDe(y.virement.id))), limite = new Date(Date.parse(`${p}-01T00:00:00Z`) + x.delai * 864e5).toISOString().slice(0, 10);
  const credits = [...x.banque.filter(Boolean).map((/** @type {any} */ l) => ({ ...l, id: `${l.compte}|${l.releve}|${l.rang}` })), ...x.classement.filter(Boolean)];
  return !credits.some((l) => l.montant > 0 && String(l.date) >= `${p}-01` && String(l.date) <= limite && !pris.has(ligneDe(l.id)) && (l.montant === debut || x.motif.test(String(l.libelle ?? ''))));
}
