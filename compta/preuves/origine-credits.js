// Lot A58a (22/12/2026, feuille de route LMNP 2025, action 58) : origine LUE de chaque crédit de banque, reprise par cessions.js. Un
// crédit dont l'origine est imprimée n'est pas un prix de cession ; les autres restent listés un par un. Fonction pure.
// Listes et sources : config/fin-lmnp.json › cessions.origines. Origines :
//  - payeur-nomme, motif-imprime, remboursement-achat, remboursement-carte : règle de config/classement.json autorisée une par une ET
//    libellé reconnu à SA place (une règle seule ne suffit pas : son mot peut n'être que dans le texte libre d'un autre payeur) ;
//  - virement-annule : le libellé dit « annul » ou « rejet » et un débit égal est sorti avant du même compte (règle interne des deux
//    côtés : un virement vers un tiers puis annulé reste sans origine) ;
//  - entre-comptes-suivis : débit égal sorti d'un AUTRE compte suivi ; les deux lignes sont classées par la règle interne, le crédit
//    au plus tôt miroir_avance_j avant le débit ; une ligne annulée ou rejetée n'est jamais un miroir.
// Appariement au centime, à VIREMENT_J jours au plus, chaque débit une seule fois : apparierVirements (classement.js, seul calcul).
// Le libellé de notaire, de vente ou d'achat n'est pas jugé ici : cessions.js le bloque quelle que soit l'origine.
import { createRequire } from 'node:module';
import { apparierVirements, sansPied } from './classement.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').cessions.origines;
const re = (/** @type {any} */ m) => (m ? new RegExp(m) : null);
const REGLES = /** @type {any[]} */ (CFG.regles).map((r) => ({ regle: String(r.regle), origine: String(r.origine), payeur: re(r.payeur), champs: re(r.champs), banque: re(r.banque) }));
const NEUTRE = new RegExp(CFG.champs_neutres), ANNULE = new RegExp(CFG.annulation);
/** libellé comparable : sans pied de page, minuscules, sans accents, un seul espace @param {any} s */
export const simple = (s) => sansPied(String(s || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Payeur et champs de motif ou de référence d'un virement reçu, selon la forme imprimée par la banque ; payeur null = forme inconnue.
 * @param {string} t libellé rendu par simple() @returns {{ payeur: string | null, champs: string[] }}
 */
export function lirePayeur(t) {
  const [tete, ...suite] = t.split('|').map((x) => x.trim()).filter(Boolean);
  const apres = (/** @type {RegExp} */ e) => suite.flatMap((x) => { const m = e.exec(x); return m ? [m[1].trim()] : []; });
  /** @type {RegExpExecArray | null} */ let m = null;
  if (/^vir (?:recu|inst re) \S+$/.test(tete || '')) return { payeur: apres(/^de: (.+)$/).join(' / ') || null, champs: apres(/^(?:motif|ref): (.+)$/) };
  if (/^virement sepa recu \d+$/.test(tete || '')) return { payeur: suite[0] || null, champs: suite.slice(1) };
  if ((m = /^virement (.+) \d\d\.\d\d\.\d\d$/.exec(tete || ''))) return { payeur: m[1], champs: apres(/^libelle: ?(.+)$/) };
  if ((m = /^\d\d\.\d\d virement (.+)$/.exec(tete || ''))) return { payeur: m[1], champs: suite };
  return { payeur: null, champs: [] };
}

/** @param {typeof REGLES[number]} r @param {string} t */
function reconnu(r, t) {
  if (r.banque) return r.banque.test(t);
  const { payeur, champs } = lirePayeur(t), c = r.champs;
  if (!payeur || !r.payeur?.test(payeur)) return false;
  return !c || (champs.some((x) => c.test(x)) && champs.every((x) => c.test(x) || NEUTRE.test(x) || x === payeur));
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
    const t = simple(l.libelle), r = REGLES.find((x) => x.regle === l.regle && reconnu(x, t));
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
  poser('entre-comptes-suivis', (x, y) => x.compte !== y.compte && avance(x, y) <= CFG.miroir_avance_j && !ANNULE.test(x.libelle) && !ANNULE.test(y.libelle));
  return out;
}
