// Lot tva-commissions-1 (24/12/2026, action 56) : TVA due par le preneur (autoliquidation) sur les factures d'une plateforme non établie en
// France, écrite au journal de la location meublée. Règle : config/decisions-compta.json › lmnp-tva-franchise-en-base ; réglages :
// config/taxe-tva.json › tva.autoliquidation (taux, compte, factures, non_juges).
//  - une écriture par facture rangée : débit du compte des commissions, crédit du 4452, taux × total dû hors taxe, au centime, à la fin du
//    mois facturé ; toujours « à prouver » : cette TVA n'est ni déclarée ni payée, régulariser est la décision de l'utilisateur ;
//  - écrite seulement si la facture imprime la mention d'autoliquidation, un émetteur hors de France, et des lignes qui font le total dû ;
//  - ce qui n'est pas écrit est dans « ecartees » ou dans les raisons de sa famille. Fonctions pures, montants en centimes.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { lecteurFacture, versionsMemesMontants } from '../faits/factures.js';
import { statutTva } from '../faits/taxe-tva.js';
import { lignesVersements, versementsDe } from '../faits/taxe-releves.js';
import { finDeMois } from './journal-plateformes.js';

const req = createRequire(import.meta.url);
const SOURCES = req('../../config/intermediaires.json').sources, REG = req('../../config/fin-lmnp.json').regularisation;
const COMMISSION = req('../../config/plan-comptable-lmnp.json').charges.regles.find((/** @type {any} */ x) => x.categorie === 'Commissions');
export const VERSION_TVA_COMMISSIONS = 'journal-tva-commissions-2';
/** part de la configuration qui décide de ces écritures (son empreinte va dans les sources du journal) */
export const CONFIG_TVA_COMMISSIONS = [req('../../config/taxe-tva.json').tva];
/** jeux de factures lus @param {any} tva config taxe-tva.json › tva @returns {string[]} */
export const jeuxTvaCommissions = (tva) => { const l = tva && tva.autoliquidation && tva.autoliquidation.factures; return [...new Set((Array.isArray(l) ? l : []).map((/** @type {any} */ x) => String(x && x.jeu)))].sort(); };

const RESERVE = 'TVA due par le preneur, ni déclarée ni payée : régularisation à décider';
const SOURCE = 'tva-commission';
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** réglages valides, sinon une exception dite dans « erreur » @param {any} tva */
function reglages(tva) {
  const a = tva && tva.autoliquidation;
  if (!a || !Number.isInteger(a.taux) || a.taux <= 0 || a.taux > 100) throw new Error('TVA des commissions : taux absent ou invalide dans la configuration');
  if (typeof a.comptes !== 'string' || !/^4452\d*$/.test(String(a.compte)) || !new RegExp(a.comptes).test(String(a.compte))) throw new Error('TVA des commissions : compte absent ou invalide dans la configuration');
  if (typeof tva.comptes !== 'string' || !new RegExp(tva.comptes).test(String(a.compte))) throw new Error('TVA des commissions : comptes de TVA à contrôler absents ou invalides dans la configuration');
  if (!Array.isArray(a.factures) || !a.factures.length || !a.factures.every((/** @type {any} */ x) => x && SOURCES.some((/** @type {any} */ s) => s.id === x.jeu && s.faits && lecteurFacture(s.faits.lecteur)?.montants.includes(x.etiquette)))) throw new Error('TVA des commissions : liste des factures absente ou invalide dans la configuration');
  return a;
}

/** le bien est-il assujetti prouvé (sa TVA serait déductible : hors de cette règle) @param {any} tva @param {string} bien @param {number} an */
function assujetti(tva, bien, an) {
  const k = Object.keys(tva.biens || {}).find((x) => memeBien(x, bien));
  if (!k) throw new Error('TVA des commissions : bien sans statut dans la configuration');
  return statutTva(tva.biens[k], tva, an).statut === 'assujetti';
}

/** pourquoi la TVA de cette facture n'est pas écrite, ou null @param {any} l ligne du jeu @param {number | undefined} base */
function refusFacture(l, base) {
  const t = l.tva;
  if (!entier(base) || /** @type {number} */ (base) < 0) return 'montant illisible ou avoir : TVA à juger à la main';
  if (!t) return 'mentions de TVA pas lues sur la facture';
  if (!t.pays || t.pays === 'FR') return 'émetteur établi en France, ou pays pas lu sur la facture';
  if (!t.mention) return 'aucune mention d\'autoliquidation lue sur la facture';
  return !entier(t.commission) || !entier(t.frais) || t.commission + t.frais !== base ? 'commission et frais lus différents du total dû : ligne inconnue ou TVA facturée' : null;
}

/** @param {any} g { jeu, etiquette } @param {any} a réglages @param {any} e */
function famille(g, a, e) {
  const { an, tva } = e, id = String(g.jeu), v = e.jeux && e.jeux[id] && e.jeux[id].valeur;
  /** @type {any} */ const f = { famille: id, etat: 'complete', raisons: [], lignes: 0, ecrites: 0, base: 0, tva: 0, ecartees: 0 };
  const od = /** @type {any[]} */ ([]), ecartees = /** @type {any[]} */ ([]);
  const fermer = (/** @type {string} */ etat, /** @type {string} */ raison) => ({ f: { ...f, etat, raisons: [raison] }, od, ecartees });
  const incomplet = (/** @type {string} */ r) => { f.etat = 'incomplete'; if (!f.raisons.includes(r)) f.raisons.push(r); };
  if (!v) return fermer('absente', 'jeu de factures absent');
  if (!Array.isArray(v.lignes) || !Array.isArray(v.a_prouver)) return fermer('refusee', 'jeu de factures illisible');
  const lecteur = SOURCES.find((/** @type {any} */ s) => s.id === id).faits.lecteur;
  // les mentions de TVA ne sont lues que par la version courante : jamais une TVA supposée
  if (v.version_code !== lecteurFacture(lecteur)?.version) return fermer('refusee', versionsMemesMontants(lecteur).includes(v.version_code) ? 'factures à relire : mentions de TVA pas lues par l\'ancien lecteur, TVA non écrite' : 'jeu de factures d\'une autre version que le lecteur');

  const vus = new Set();
  for (const l of v.lignes) {
    const base = l.montants && l.montants[g.etiquette], date = finDeMois(l.periode);
    f.lignes += 1;
    const non = !l.doc || vus.has(l.doc) ? 'document absent ou déjà écrit' : !date || !date.startsWith(`${an}-`) ? 'période illisible ou hors de l\'exercice' : refusFacture(l, base) || (assujetti(tva, l.bien, an) ? 'bien assujetti prouvé : TVA déductible, hors de cette règle' : null);
    vus.add(l.doc);
    if (non) { f.ecartees += 1; ecartees.push({ famille: id, source: String(l.doc || '?'), montant: entier(base) ? base : null, raison: non }); incomplet('factures écartées : voir la liste'); continue; }
    if (!base) continue; // facture à zéro : aucune TVA due
    const m = Math.round(base * a.taux / 100), x = { statut: 'a-prouver', raison: RESERVE };
    od.push({ journal: REG.journal_od, date, piece: String(l.doc), source: `${SOURCE}|${an}|${l.doc}`, lib: `TVA due sur commission ${id} ${l.periode}`, statut: 'a-prouver',
      lignes: [{ compte: String(COMMISSION.compte), debit: m, credit: 0, ...x }, { compte: String(a.compte), debit: 0, credit: m, ...x }] });
    f.ecrites += 1; f.base += base; f.tva += m;
  }
  if (v.a_prouver.length) incomplet(`factures ou complétude à prouver dans le jeu : ${v.a_prouver.length}`);
  return { f, od, ecartees };
}

/** commissions lues au récapitulatif des versements, sans facture rangée pour ce bien et ce mois : TVA non écrite, dite par bien et par mois @param {any} e @param {any[]} lignes factures du jeu */
function sansFacture(e, lignes) {
  const { an } = e, pieces = e.versements || [], ecartees = /** @type {any[]} */ ([]);
  const biens = [...new Set(pieces.filter((/** @type {any} */ p) => p.sorte === 'versements-booking').map((/** @type {any} */ p) => String(p.bien)))].sort();
  if (!biens.length && e.attendus) ecartees.push({ famille: 'sans-facture', source: '?', montant: null, raison: 'aucun récapitulatif des versements lu : commissions sans facture non cherchées' });
  for (const bien of biens) {
    if (pieces.some((/** @type {any} */ p) => p.sorte === 'versements-booking' && String(p.bien) === bien && (p.illisible || !Array.isArray(p.faits) || !p.faits.length))) ecartees.push({ famille: 'sans-facture', source: bien, montant: null, raison: 'récapitulatif des versements illisible ou sans ligne : TVA du bien non jugée' });
    /** @type {Map<string, number | null>} */ const mois = new Map();
    for (const l of lignesVersements(versementsDe({ pieces }, bien))) {
      const m = /^\d{4}-\d\d-\d\d$/.test(String(l.depart)) ? String(l.depart).slice(0, 7) : '?', avant = mois.has(m) ? mois.get(m) : 0;
      if (m !== '?' && !m.startsWith(`${an}-`)) continue;
      mois.set(m, avant === null || avant === undefined || !entier(l.commission) || !entier(l.frais) ? null : avant - l.commission - l.frais);
    }
    for (const [m, montant] of [...mois].sort((x, y) => parTexte(x[0], y[0]))) if (montant !== 0 && !lignes.some((l) => memeBien(l.bien, bien) && l.periode === m)) ecartees.push({ famille: 'sans-facture', source: `${bien}|${m}`, montant, raison: 'commission lue au récapitulatif des versements, aucune facture rangée pour ce mois : TVA non écrite' });
  }
  return ecartees;
}

/**
 * Écritures de TVA due sur les commissions ; jamais une exception ({ od: [], erreur }).
 * @param {{ an: number, tva: any, jeux: Record<string, { cle: string, valeur: any } | null>, versements: any[], attendus?: boolean }} e attendus : un bien a ses commissions au récapitulatif des versements ; tva : config taxe-tva.json › tva ; jeux : jeux de factures ; versements : pièces du
 *   jeu « taxe-tva » avec leurs faits (récapitulatifs des versements)
 * @returns {{ version: string, od: any[], familles: any[], ecartees: any[], erreur?: string }}
 */
export function ecrituresTvaCommissions(e) {
  try {
    const a = reglages(e.tva), r = a.factures.map((/** @type {any} */ g) => famille(g, a, e));
    const lignes = jeuxTvaCommissions(e.tva).flatMap((id) => { const v = e.jeux && e.jeux[id] && e.jeux[id].valeur; return v && Array.isArray(v.lignes) ? v.lignes : []; }), sans = sansFacture(e, lignes);
    const familles = [...r.map((/** @type {any} */ x) => x.f), ...(sans.length ? [{ famille: 'sans-facture', etat: 'incomplete', raisons: ['commissions sans facture rangée : TVA non écrite'], lignes: sans.length, ecrites: 0, base: 0, tva: 0, ecartees: sans.length }] : []),
      ...(a.non_juges || []).map((/** @type {any} */ pf) => ({ famille: String(pf), etat: 'incomplete', raisons: ['TVA des frais de cette plateforme non jugée : facture à lire'], lignes: 0, ecrites: 0, base: 0, tva: 0, ecartees: 0 }))];
    return { version: VERSION_TVA_COMMISSIONS, od: r.flatMap((/** @type {any} */ x) => x.od).sort((/** @type {any} */ x, /** @type {any} */ y) => parTexte(x.source, y.source)), familles, ecartees: [...r.flatMap((/** @type {any} */ x) => x.ecartees), ...sans] };
  } catch (x) { return { version: VERSION_TVA_COMMISSIONS, od: [], familles: [], ecartees: [], erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}

/** jambes du journal sur un compte de TVA qui ne sont ni une dette écrite ici ou reprise à l'ouverture, ni un paiement (débit) de cette dette ; réglages invalides : 0, l'erreur est déjà dite @param {any[]} ecritures @param {any} tva @returns {number} */
export function tvaInattendue(ecritures, tva) {
  try { reglages(tva); } catch { return 0; }
  const tous = new RegExp(tva.comptes), dette = new RegExp(tva.autoliquidation.comptes);
  return (ecritures || []).flatMap((w) => (w.lignes || []).map((/** @type {any} */ l) => [w, l])).filter(([w, l]) => tous.test(String(l.compte)) && !(dette.test(String(l.compte)) && (String(w.source).startsWith(`${SOURCE}|`) || String(w.source).startsWith('ouverture-') || l.debit > 0))).length;
}
