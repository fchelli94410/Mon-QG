// Lot A58a (22/12/2026, feuille de route LMNP 2025, action 58) : origine LUE de chaque crédit de banque, reprise par cessions.js. Un
// crédit dont l'origine est imprimée n'est pas un prix de cession ; les autres restent listés un par un. Fonction pure.
// Listes et sources : config/fin-lmnp.json › cessions.origines. Origines :
//  - payeur-nomme, remboursement-achat, remboursement-carte : règle de config/classement.json autorisée une par une ET
//    libellé reconnu à SA place (une règle seule ne suffit pas : son mot peut n'être que dans le texte libre d'un autre payeur) ;
//  - virement-annule : le libellé dit « annul » ou « rejet » et un débit égal est sorti avant du même compte (règle interne des deux
//    côtés : un virement vers un tiers puis annulé reste sans origine) ;
//  - entre-comptes-suivis : débit égal sorti d'un AUTRE compte suivi ; les deux lignes sont classées par la règle interne, le crédit
//    au plus tôt miroir_avance_j avant le débit ; une ligne annulée ou rejetée n'est jamais un miroir ; le payeur lu
//    à sa place est le titulaire (mots de la règle interne), sinon sans origine.
// Un motif libre n'est jamais une origine (loyers et frais versés par une société, gérants, Abritel par PayPal : refusés deux fois).
// Appariement au centime, à VIREMENT_J jours au plus, chaque débit une seule fois : apparierVirements (classement.js, seul calcul).
// Le libellé de notaire, de vente ou d'achat n'est pas jugé ici : cessions.js le bloque quelle que soit l'origine.
import { createRequire } from 'node:module';
import { apparierVirements, sansPied } from './classement.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').cessions.origines;
const re = (/** @type {any} */ m) => (m ? new RegExp(m) : null);
const REGLES = /** @type {any[]} */ (CFG.regles).map((r) => ({ regle: String(r.regle), origine: String(r.origine), payeur: re(r.payeur), banque: re(r.banque) }));
const ANNULE = new RegExp(CFG.annulation);
const TITULAIRE = new RegExp(req('../../config/classement.json').regles.find((/** @type {any} */ r) => r.id === CFG.interne).libelle, 'i');
/** libellé comparable : sans pied de page, minuscules, sans accents, un seul espace @param {any} s */
export const simple = (s) => sansPied(String(s || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Payeur d'un virement reçu, à la place où chaque banque l'imprime ; null = forme inconnue. Plusieurs « DE: » : tous rendus.
 * @param {string} t libellé rendu par simple() @returns {string | null}
 */
export function lirePayeur(t) {
  const [tete = '', ...suite] = t.split('|').map((x) => x.trim()).filter(Boolean);
  if (/^vir (?:recu|inst re) \S+$/.test(tete)) return suite.flatMap((x) => (x.startsWith('de: ') ? [x.slice(4).trim()] : [])).join(' / ') || null;
  if (/^virement (?:sepa|instantane) recu \S+$/.test(tete)) return suite[0] || null;
  const m = /^(?:virement|vir inst) (.+) \d\d\.\d\d\.\d\d$/.exec(tete) || /^\d\d\.\d\d virement (.+)$/.exec(tete);
  if (m) return m[1];
  return suite.length || /\d/.test(tete) ? null : tete || null; // banque qui n'imprime que le nom
}

/**
 * @param {any} lignes lignes de banque classées { compte, date, montant, libelle, regle } @param {number} an
 * @returns {Map<any, string>} ligne de crédit de l'exercice → origine lue (absente = sans origine)
 */
export function originesCredits(lignes, an) {
  /** @type {Map<any, string>} */ const out = new Map();
  const bl = (Array.isArray(lignes) ? lignes : []).filter((l) => l && typeof l === 'object' && typeof l.libelle === 'string' && Number.isSafeInteger(l.montant) && dateOk(l.date));
  for (const l of bl) {
    if (!(l.montant > 0 && l.date.startsWith(`${an}-`))) continue;
    const t = simple(l.libelle), r = REGLES.find((x) => x.regle === l.regle && (x.banque ? x.banque.test(t) : !!x.payeur?.test(lirePayeur(t) || '')));
    if (r) out.set(l, r.origine);
  }
  const it = bl.filter((l) => l.regle === CFG.interne).map((l) => ({ l, date: l.date, montant: l.montant, compte: String(l.compte), libelle: simple(l.libelle), annee: l.date.startsWith(`${an}-`) }));
  /** @type {Set<number>} */ const pris = new Set();
  const poser = (/** @type {string} */ origine, /** @type {(x: any, y: any) => boolean} */ predicat) => {
    for (const [, k] of apparierVirements(it, { predicat, depart: 'debits', ordre: 'paires', pris })) if (it[k].annee) out.set(it[k].l, origine);
  };
  const avance = (/** @type {any} */ x, /** @type {any} */ y) => (Date.parse(x.date) - Date.parse(y.date)) / 864e5; // jours du crédit avant le débit
  // x = débit, y = crédit ; l'annulation d'abord : son débit n'est pas arrivé ailleurs
  poser('virement-annule', (x, y) => x.compte === y.compte && x.date <= y.date && ANNULE.test(y.libelle));
  poser('entre-comptes-suivis', (x, y) => x.compte !== y.compte && TITULAIRE.test(lirePayeur(y.libelle) || '') && avance(x, y) <= CFG.miroir_avance_j && !ANNULE.test(x.libelle) && !ANNULE.test(y.libelle));
  return out;
}
