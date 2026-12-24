// Lot A77-b11 (étape 77, 24/12/2026) : jamais une dotation (compte 28) sans son immobilisation (compte 21) au journal de la location meublée.
// Lu sur un premier journal (à-nouveaux et écritures de banque tels que le journal les a écrits, refus et décisions compris), puis passé à
// journal-fin-annee.js › dotations() (entrée « immobilisations »), qui écarte ligne par ligne la dotation dont l'immobilisation manque.
//  - achat de l'exercice écrit seulement s'il est payé par la banque (verdict « prouve-banque »), que chacune de ses lignes de paiement est une
//    écriture du journal, et que leurs débits au compte de l'achat égalent son montant au centime ; sinon sa raison (paiement à prouver, payé par
//    le gérant, remboursement lié, facture absente) : aucune écriture d'achat n'est faite ici (plan, étape 5 : 108 = pièce + paiement) ;
//  - achat prouvé payé par un gérant (lot A26j-11) : écrit si chacune de ses lignes du compte rendu est une écriture, débits égaux au montant ;
//  - immobilisation ancienne : à-nouveau débiteur du même compte 21 au journal ;
//  - contrôle du journal final : pour chaque compte 28 du plan, solde créditeur ≤ solde débiteur de son 21, sinon une raison.
// Comptes : config/plan-comptable-lmnp.json › immobilisations. Fonctions pures, centimes, aucun montant ni nom en dur.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** @type {any} */ const PLAN = req('../../config/plan-comptable-lmnp.json');
export const VERSION_IMMOBILISATIONS = 'immobilisations-journal-2';
/** compte 21 → compte 28 du plan (terrain sans amortissement : absent) */
const PAIRES = new Map(Object.values(PLAN.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c))
  .filter((/** @type {any} */ x) => x && x.compte && x.amort).map((/** @type {any} */ x) => [String(x.compte), String(x.amort)]));

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const liste = (/** @type {any} */ x) => (Array.isArray(x) ? x.filter(objet) : []);

/** débits nets d'un compte dans des écritures @param {any[]} es @param {any} compte */
const debitDe = (es, compte) => es.reduce((t, e) => t + liste(e.lignes).filter((l) => String(l.compte) === String(compte)).reduce((s, l) => s + (l.debit || 0) - (l.credit || 0), 0), 0);

/** raison pour laquelle un achat non payé par la banque n'est pas écrit @param {any} a */
function raisonNonEcrit(a) {
  const v = objet(a.verdict_paiement) ? a.verdict_paiement : {}, rs = [...(Array.isArray(a.raisons) ? a.raisons : []), ...(Array.isArray(v.raisons) ? v.raisons : [])];
  if (!texte(a.piece) || rs.includes('facture-absente')) return 'facture absente, achat non écrit';
  if (rs.includes('remboursement-lie')) return 'remboursement lié non tranché, achat non écrit';
  if (objet(a.paiement) && texte(a.paiement.gerant)) return 'achat payé par le gérant, non écrit au journal';
  return 'facture lue, paiement à prouver : achat non écrit';
}

/**
 * Entrée « immobilisations » de ecrituresFinAnnee, lue sur un premier journal.
 * @param {{ journal: any, acquisitions: any, an: number }} e journal : journalLmnp() ; acquisitions : base-liasse › fin_lmnp.acquisitions
 * @returns {{ achatsEcrits: Map<string, string | null>, ouvertures: Set<string>, ouverturesLues: boolean }}
 */
export function immobilisationsDuJournal({ journal: j, acquisitions: acq, an }) {
  const ecritures = objet(j) && Array.isArray(j.ecritures) ? j.ecritures.filter(objet) : [];
  const an0 = ecritures.filter((e) => e.origine === 'ouverture'), solde = new Map();
  for (const e of an0) for (const l of liste(e.lignes)) if (/^21/.test(String(l.compte))) solde.set(String(l.compte), (solde.get(String(l.compte)) || 0) + (l.debit || 0) - (l.credit || 0));
  const ouvertures = new Set([...solde].filter(([, s]) => s > 0).map(([c]) => c));
  /** @type {Map<string, string | null>} */ const achatsEcrits = new Map();
  const lisible = objet(acq) && acq.an === an && !acq.erreur && Array.isArray(acq.acquisitions);
  // écritures par identifiant de ligne de banque ou de part de carte (« #0 » = ligne entière, comme compta/faits/classement.js) ; jamais les à-nouveaux
  /** @type {Map<string, any[]>} */ const parLigne = new Map();
  for (const e of ecritures) if (e.origine !== 'ouverture' && texte(e.source)) { const k = String(e.source); parLigne.set(k, [...(parLigne.get(k) || []), e]); }
  const ecrituresDe = (/** @type {string} */ id) => parLigne.get(id) || parLigne.get(id.replace(/#0$/, '')) || [];
  for (const a of lisible ? acq.acquisitions.filter(objet) : []) {
    if (!texte(a.cle) || a.source === 'banque') continue; // ligne de banque seule : dédoublonnée avec l'achat qu'elle paie
    const v = objet(a.verdict_paiement) ? a.verdict_paiement : {}, ids = objet(a.paiement) && Array.isArray(a.paiement.lignes) ? a.paiement.lignes.map(String) : [];
    if (v.statut === 'prouve-gerant' && !ids.length) {
      const faits = Array.isArray(a.paiement && a.paiement.faits) ? a.paiement.faits.map(String) : [], es = faits.map((/** @type {string} */ f) => parLigne.get(`gerant|${an}|${f}`) || []);
      achatsEcrits.set(a.cle, faits.length && es.every((/** @type {any[]} */ x) => x.length === 1) && Number.isSafeInteger(a.montant) && a.montant > 0 && debitDe(es.flat(), a.compte) === a.montant ? null : raisonNonEcrit(a)); continue;
    }
    if (v.statut !== 'prouve-banque' || !ids.length) { achatsEcrits.set(a.cle, raisonNonEcrit(a)); continue; }
    const es = ids.map(ecrituresDe);
    if (es.some((x) => x.length !== 1)) { achatsEcrits.set(a.cle, 'ligne de banque du paiement absente du journal'); continue; }
    const debit = debitDe(es.flat(), a.compte);
    achatsEcrits.set(a.cle, !Number.isSafeInteger(a.montant) ? 'montant de l\'achat illisible' : debit === a.montant ? null
      : debit === 0 ? 'ligne de banque du paiement classée à un autre compte' : debit < a.montant ? 'paiement partiel au journal' : 'paiement supérieur à l\'achat au journal');
  }
  return { achatsEcrits, ouvertures, ouverturesLues: an0.length > 0 };
}

/** entrée du premier passage : chaque achat compté écrit, chaque compte ouvert (comme avant ce lot) @param {any} tableau fin_lmnp.dotations */
export function immobilisationsOuvertes(tableau) {
  const ls = objet(tableau) && Array.isArray(tableau.lignes) ? tableau.lignes.filter(objet) : [];
  return { achatsEcrits: new Map(ls.filter((l) => texte(l.achat)).map((l) => [l.achat, null])), ouvertures: new Set(ls.map((l) => String(l.compte))), ouverturesLues: true };
}

/** contrôle du journal final : comptes 28 dont le solde créditeur dépasse le solde débiteur de leur 21 @param {any} balance journalLmnp().balance */
export function amortissementsSuperieurs(balance) {
  const b = objet(balance) ? balance : {}, s = (/** @type {string} */ c) => (objet(b[c]) && Number.isSafeInteger(b[c].solde) ? b[c].solde : 0);
  return [...PAIRES].filter(([c21, c28]) => -s(c28) > s(c21)).map(([c21, c28]) => `amortissements supérieurs à l'immobilisation : ${c28} contre ${c21}`).sort();
}
