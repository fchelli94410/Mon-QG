// Lot C1, sous-lot 3 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro », feuille de route 79) :
// moteur COMMUN du journal en partie double, pour toutes les entités (Chelsy C1, FCI 78a, LMNP 77). Interface figée : une
// modification passe par le fil Chelsy (décision du coordinateur du 21/12). Fonctions pures, aucune lecture réseau.
// Entrées :
//   - lignes : lignes du jeu « classement-<entité> » (id, compte suivi, date, montant signé en centimes, règle, statut, raison) ;
//     une ligne de l'exercice = UNE écriture dans le journal de son compte : compte bancaire ↔ compte de SA règle (config) ;
//     le statut (reliee / a-prouver + raison) est porté par la jambe de contrepartie ; la jambe bancaire est prouvée par le relevé ;
//     aux, auxLib, preuve, lettrage de la ligne (facultatifs) passent sur la jambe de contrepartie (règlement d'une facture lettré) ;
//     contre (facultatif, lot C2-SCI-B) : compte de contrepartie choisi par l'appelant pour cette ligne (nom imprimé dans le libellé),
//     à la place du compte de la règle ; un numéro de compte, sinon la ligne est refusée ;
//     ligne sans règle, ou règle sans compte unique (null) → compte d'attente 471 (PCG art. 944-47 : imputation incertaine) ;
//   - ouvertures : à-nouveaux (compte, aux facultatif, débit, crédit), une écriture au 1er jour de l'exercice ;
//   - od et pieces : écritures déjà calculées à N jambes (journal, date, pièce, libellé, source, lignes avec aux facultatif, statut) ;
//     « pieces » = écritures nées d'une pièce (factures de vente ou d'achat à la date de facture, TVA comprise) ;
//     une jambe peut porter preuve (clés du fait et du document) et lettrage (ex. n° de facture : 401/411 lettré au règlement) ;
//     piece_ref (document, page, ligne) d'une écriture et causes d'une jambe : recopiés s'ils sont fournis (lot A77cg, accord du fil Chelsy).
// Sorties : écritures numérotées sans trou par journal (tri journal, date, source), balance, comptes auxiliaires, contrôles.
// Une écriture déséquilibrée ou hors exercice n'est jamais écrite : elle est listée dans controles.refusees.
import { createRequire } from 'node:module';
import { genererFEC } from '../../api/_fec.js';
import { LIASSE_CASES, idCase } from './liasse-cases.js'; // lot FCI-34-471-2 : cases nommées en config contrôlées
export { datesLettrage } from '../../api/_fec_lettrage.js'; // lot FCI-71g : date de lettrage, moteur commun

const req = createRequire(import.meta.url);
/** @type {{ entites: Record<string, any> }} */
const CONFIG = req('../../config/journal-entites.json');

export const VERSION_JOURNAL = 'journal-17'; // 17 : garde de la clôture des titres (journal-entite.js › clotureTitres) : verdict « pro » de la règle fci-titres-cloture-releve d'abord, puis passage « PCG art. 1021-3 : « … » » recopié, non vide, sans « non vérifié » (texte dans « passage », donc dans l'empreinte du choix) ; champ passage_l123_12 retiré et plus lu ; contrôles 1 à 5, montants et écritures inchangés (FCI-78-titres-garde-1) ; 16 : contrôle du restant dû des emprunts d'une société (controles.emprunts, compta/preuves/restant-du-entite.js, réglage emprunts) : solde de chaque compte 16 hors 165 au 31/12 comparé au capital restant dû lu sur le tableau du prêt (annuelsControles, aucune relecture), statut par compte et statut global ; lecture seule : aucun statut, montant ni écriture changé (FCI-164-controle-1) ; 15 : OD de CA3 trimestrielles depuis le jeu TVA (compta/faits/od-ca3.js, réglage od.ca3), gardées seulement si la TVA collectée et la TVA déductible du journal construit sans elles égalent au centime les cases du jeu, sinon aucune OD et « à prouver » avec la cause chiffrée ; paiements reliés par la raison, statut inchangé ; contrôle (d′) controles.tva_ca3 (FCI-78-ca3od-2) ; 14 : journal des achats AC à la date de facture depuis les factures d'achat lues (réglage « achats », compta/faits/achats-journal.js), TVA virée de l'attente au déductible au paiement relié, lignes de banque gardées levées seulement quand toutes leurs factures sont écrites au même auxiliaire et que le débit est égal au centime à la somme de leurs TTC ; jambes 401 et TVA en attente « prouve » seulement si la facture est seule payée par une ligne levée (règle 2 de l'utilisateur), sinon « à prouver » avec la raison lue (aucun paiement relié dans l'exercice ; paiement non relié : ligne non levée ; ligne pour plusieurs factures) ; condition d'entite-achat-paye-1 reprise (achatsPayes) ; compte rendu controles.achats (FCI-78-achats-2, repris de FCI-78-achats-1 ; 12 et 13 pris par entite-achat-paye-1 et FCI-78-br-releve-1) ; 13 : réglage banque_cabinet.mode « releve » (critère (a′) de l'étape 78, règle fci-banque-sans-releve) : aucune écriture tirée du grand livre du cabinet pour le compte de banque sans relevé lu ; lignes du journal de banque du cabinet listées à part (lignes_sans_releve, « à prouver : relevé absent ») ; seules passent les lignes prouvées par un relevé lu du compte ou un virement interne reçu sur un compte suivi (date et pièce lues) ; statuts « banque sans relevé » avec comptes (jamais la cause globale « banque reprise du cabinet ») ; cause de comparaison « sans-releve-lu » (compta/faits/banque-sans-releve.js, FCI-78-br-releve-1) ; mode absent = reprise, inchangé ; 12 : écriture AC « prouve » seulement si son paiement est relié en banque au centime (journal-entite.js › achatsPayes, appelée après relierReglements, règle 2 de l'utilisateur du 28/12/2026) : sinon jambes, écriture et statut lié « 408 <cle> » « à prouver », raison faite de faits lus (paiement non relié ; solde lu de l'auxiliaire créditeur), papier nommé (pieceManque « paiement-non-relie ») ; montants, dates, comptes, balance et auxiliaires inchangés (entite-achat-paye-1 ; 11 pris par FCI-34-471-causes-1 ; fusionné avec journal-11 : les deux comportements gardés) ; 11 : fusion de FCI-34-471-causes-1 (journal-8) et de la tête du fil Chelsy (chelsy-qp-prouve-1, journal-10) : les deux comportements gardés, aucun statut ni montant changé par la fusion ; 10 : règle chelsy-qp-sci-cc-releve (oui de l'utilisateur du 29/12/2026) : quote-part de bénéfice de SCI au compte courant décidé, prouvée par le PV de l'AG, dont l'inscription est lue au relevé du compte courant chez la SCI (date de l'AG, sens opposé) pour un montant lu égal à la quote-part imprimée du PV (od-fin.js › contrepartieQpProuvee) : jambe du compte courant, écriture et statut de la SCI « prouve » ; montants, dates et autres lignes inchangés ; papier P-QP-PAIEMENT retiré (chelsy-qp-prouve-1 ; 8 et 9 réservés par d'autres lots) ; 8 : raison d'origine d'une ligne au compte d'attente admise quand elle est EXACTEMENT le texte générique de sa famille (banque-entite.js › raisonGenerique), familles 4 et 10, entrée de leve_attente avec raison_famille_admise { autres_preuves, recherche notée }, famille 4 : recherche de l'entrée plus récente que celle de la famille ; raison admise gardée en texte (pieceManque.raison_origine) ; aucun statut ni montant changé (FCI-34-471-causes-1) ; 7 : PV listé d'une SCI en perte lu même sans statuts (od-fin.js › lirePvSci) : raison de la quote-part (statuts introuvables, décision de l'utilisateur sur une règle de quote-part de perte, plus de demande de PV), champ perte_lue du statut et motif lu des lignes de comparaison dont l'écart vaut au centime la quote-part lue ; aucun statut, montant ni écriture changé (chelsy-pv-sci3-4) ; 6 : relevé du compte courant de la société chez une SCI rangé (sorte « cc ») et rapproché au centime (cc-sci.js › rapprocherCc) : raison de la jambe de compte courant d'une quote-part (inscription lue, papier P-QP-PAIEMENT) et des lignes de banque famille 10 (mouvement lu, convention seule) ; aucun statut ni montant changé ; contrôle releve_cc (chelsy-cc-sci-3) ; 5 : statut « clôture des titres » (position de clôture prouvée par le relevé de portefeuille rangé, réglage od.inventaire.titres.cloture, FCI-34-portefeuille-1) ; 4 : 4 : statut « banque reprise du cabinet » avec ses contrôles en champ structuré et la preuve de la recherche, pièce nommée (pieceManque, avec le texte de la recherche) sur l'écriture d'une ligne restée au compte d'attente dont la raison d'origine n'a aucune autre cause (FCI-34-attente-cg-1 et -2) ; 3 : payeur du notaire comparé par multiensemble complet de mots, ordre libre (notaire-tiers.js cleNom), papier nommé dans la raison des quotes-parts au compte courant décidé (chelsy-notaire-ordre-2) ; 2 : lot FCI-34-471-2 (compte de la nature lue pour une ligne à prouver d'un contrat lu, statuts « creances » et « cases »)
const PROUVES = new Set(['prouve', 'reliee']);
/** jambe prouvée au sens du moteur commun (relevé ou pièce reliée) ; lot grand-livre-entite-1 : seule règle, lue aussi par le grand livre @param {any} y */
export const prouvee = (y) => PROUVES.has(y.statut);
/**
 * Lot grand-livre-entite-1 : SEULE fonction de solde. Cumul d'une jambe sur un compte (ou un tiers) : débit, crédit, solde = débit − crédit,
 * en centimes. Appelée par la balance et les auxiliaires ci-dessous, et par compta/faits/grand-livre.js pour le solde après chaque ligne.
 * @template {{ debit: number, credit: number, solde: number }} T
 * @param {T} b @param {{ debit: number, credit: number }} y @returns {T}
 */
export function cumuler(b, y) {
  b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit;
  return b;
}

/** configuration d'une entité (null si absente) @param {string} entite */
export const journalDe = (entite) => CONFIG.entites[entite] || null;

/** erreurs de forme d'une configuration (liste vide = valide) @param {any} c */
export function controlerConfigJournal(c, societe = false) {
  const err = [];
  const num = (/** @type {any} */ x) => typeof x === 'string' && /^\d{6,}$/.test(x);
  if (!c || typeof c !== 'object') return ['config absente'];
  for (const k of ['attente', 'virement_interne']) if (!num(c[k])) err.push(`${k} : numéro de compte attendu`);
  if (!c.ouverture || !/^[A-Z0-9]{2,6}$/.test(c.ouverture.code || '')) err.push('ouverture : code de journal attendu');
  // lot FCI-B3-34-8 : banque reprise du grand livre du cabinet (compte, journal du cabinet, mention « Non prouvé » affichée)
  if (c.banque_cabinet !== undefined) {
    const B = c.banque_cabinet || {};
    if (!num(B.compte)) err.push('banque_cabinet.compte : numéro de compte attendu');
    if (!/^[A-Z0-9]{1,6}$/.test(B.journal || '')) err.push('banque_cabinet.journal : code de journal du cabinet attendu');
    if (typeof B.mention !== 'string' || !B.mention.startsWith('Non prouvé : ') || B.mention.length < 60) err.push('banque_cabinet.mention : texte « Non prouvé : … » attendu');
    if (!Array.isArray(B.exercices) || !B.exercices.length || !B.exercices.every((/** @type {any} */ a) => Number.isInteger(a) && a >= 2000)) err.push('banque_cabinet.exercices : liste d\'années attendue');
    if (B.delai_jours !== undefined && !(Number.isInteger(B.delai_jours) && B.delai_jours >= 0 && B.delai_jours <= 10)) err.push('banque_cabinet.delai_jours : entier de 0 à 10 attendu');
    // lot FCI-78-br-releve-1 : mode absent = reprise (comportement d'avant) ; « releve » = aucune écriture sans relevé lu ; autre = erreur, jamais un retour silencieux à la reprise
    if (B.mode !== undefined && !['reprise', 'releve'].includes(B.mode)) err.push('banque_cabinet.mode : « reprise » ou « releve » attendu');
    if (B.mode === 'releve') {
      const R = B.releves;
      if (!R || typeof R !== 'object' || typeof R.compte_dossier !== 'string' || !/^[a-z0-9-]+$/.test(R.compte_dossier)) err.push('banque_cabinet.releves.compte_dossier : compte suivi du même dossier attendu');
      if (!R || typeof R.motif !== 'string' || !R.motif.startsWith('^') || !R.motif.endsWith('$')) err.push('banque_cabinet.releves.motif : motif ancré du nom des relevés attendu');
      if (!R || typeof R.fin_compte !== 'string' || !/^\d{4}$/.test(R.fin_compte)) err.push('banque_cabinet.releves.fin_compte : 4 derniers chiffres du numéro imprimé attendus');
      if (!R || typeof R.banque !== 'string' || !/^[A-Z0-9]{2,6}$/.test(R.banque)) err.push('banque_cabinet.releves.banque : code de banque du lecteur attendu');
    }
  }
  for (const [id, n] of Object.entries(c.comptes || {})) if (!num(n)) err.push(`comptes.${id} : numéro de compte attendu`);
  for (const [id, j] of Object.entries(c.journaux || {})) if (!j || !/^[A-Z0-9]{2,6}$/.test(j.code || '')) err.push(`journaux.${id} : code attendu`);
  for (const id of Object.keys(c.comptes || {})) if (!(c.journaux || {})[id]) err.push(`journaux.${id} : journal absent`);
  for (const [id, n] of Object.entries(c.contreparties || {})) if (n !== null && !num(n)) err.push(`contreparties.${id} : numéro de compte ou null attendu`);
  if (c.compte_libelle !== undefined) { // lot C2-SCI-B ; lot FCI-B3-78a-1a : objet ou tableau d'objets, une règle dans un seul objet
    const ts = Array.isArray(c.compte_libelle) ? c.compte_libelle : [c.compte_libelle];
    if (!ts.length) err.push('compte_libelle : au moins un objet attendu');
    for (const t of ts) {
      if (!t || !Array.isArray(t.regles) || !t.regles.length || !t.regles.every((/** @type {any} */ r) => Object.hasOwn(c.contreparties || {}, r))) err.push('compte_libelle.regles : règles de contreparties attendues');
      if (!t || !t.noms || !Object.keys(t.noms).length || !Object.entries(t.noms).every(([k, n]) => /^[A-Z0-9][A-Z0-9 ]{2,}$/.test(k) && num(n))) err.push('compte_libelle.noms : nom en majuscules → numéro de compte attendu');
      if (t && t.verifier_gl !== undefined && typeof t.verifier_gl !== 'boolean') err.push('compte_libelle.verifier_gl : vrai ou faux attendu');
      // lot FCI-B3-33-1c : compte selon le type de contrat imprimé sur la pièce d'assureur (clés fermées)
      if (t && t.natures !== undefined && !(t.natures && typeof t.natures === 'object' && Object.keys(t.natures).length && Object.entries(t.natures).every(([k, n]) => ['retraite', 'prevoyance'].includes(k) && num(n)))) err.push('compte_libelle.natures : « retraite » / « prevoyance » → numéro de compte attendu');
      // lot FCI-34-471-2 (M2) : comptes d'autres créances cités par le statut d'une ligne à prouver d'un contrat lu
      if (t && t.creances !== undefined && !(t.natures && Array.isArray(t.creances) && t.creances.length && t.creances.every((/** @type {any} */ n) => num(n)))) err.push('compte_libelle.creances : liste de numéros de compte attendue (avec natures)');
    }
    const rs = ts.flatMap((t) => (t && Array.isArray(t.regles) ? t.regles : []));
    if (new Set(rs).size !== rs.length) err.push('compte_libelle : une règle dans plusieurs objets');
  }
  // lot FCI-34-471-2 (M3) : conditions de déduction de la prévoyance du gérant : natures fermées, raison, cases de la liasse connues
  if (c.remuneration_gerant !== undefined) {
    const R = c.remuneration_gerant, ids = new Set(LIASSE_CASES.cases.map((/** @type {any} */ x) => idCase(x.formulaire, x.case)));
    if (!R || !Array.isArray(R.natures) || !R.natures.length || !R.natures.every((/** @type {any} */ n) => ['retraite', 'prevoyance'].includes(n))) err.push('remuneration_gerant.natures : « retraite » / « prevoyance » attendus');
    if (!R || typeof R.raison !== 'string' || R.raison.length < 15) err.push('remuneration_gerant.raison : raison attendue');
    if (!R || !Array.isArray(R.cases) || !R.cases.length || !R.cases.every((/** @type {any} */ x) => ids.has(String(x)))) err.push('remuneration_gerant.cases : cases connues de la liasse attendues (« formulaire|case »)');
  }
  // lot FCI-B3-78a-1a : options facultatives du journal d'une entité (absentes = comportement d'avant)
  if (c.annulation !== undefined && !num(c.annulation)) err.push('annulation : numéro de compte attendu');
  if (c.plan_comptes !== undefined && typeof c.plan_comptes !== 'boolean') err.push('plan_comptes : vrai ou faux attendu');
  if (c.lignes_a_prouver !== undefined && !(c.lignes_a_prouver && typeof c.lignes_a_prouver === 'object' && Object.entries(c.lignes_a_prouver).every(([k, r]) => num(k) && typeof r === 'string' && r.length >= 10))) err.push('lignes_a_prouver : compte → raison attendus');
  if (c.ouverture && c.ouverture.a_prouver !== undefined && !(typeof c.ouverture.a_prouver === 'string' && c.ouverture.a_prouver.length >= 10)) err.push('ouverture.a_prouver : raison attendue');
  // lot reprise-n1-2 : soldes de départ contredits par une pièce lue (compte → raison), écrit même vide : absent = personne n'a cherché ; sociétés seulement (la location meublée ne reprend rien ainsi)
  const kd = c.ouverture && c.ouverture.contredits;
  if ((societe || kd !== undefined) && !(kd && typeof kd === 'object' && !Array.isArray(kd) && Object.entries(kd).every(([k, r]) => num(k) && typeof r === 'string' && r.length >= 10))) err.push('ouverture.contredits : compte → raison attendus (vide si aucune pièce ne contredit un solde)');
  if (c.comparaison !== undefined && c.comparaison !== 'a-comparer') err.push('comparaison : « a-comparer » ou absent');
  if (c.aux_libelle && c.aux_libelle.obligatoire !== undefined && typeof c.aux_libelle.obligatoire !== 'boolean') err.push('aux_libelle.obligatoire : vrai ou faux attendu');
  return err;
}

const somme = (/** @type {any[]} */ l, /** @type {'debit'|'credit'} */ k) => l.reduce((s, x) => s + (x[k] || 0), 0);

/**
 * @param {{ an: number, cfg: any, lignes?: any[], ouvertures?: any[], od?: any[], pieces?: any[],
 *   soldes?: Record<string, { date: string, solde: number }>, attendu?: number }} e
 *   soldes : solde prouvé de chaque compte suivi à une date d'arrêté (action 35) ; attendu : nombre de lignes de l'exercice
 *   lu dans compteurs.lignes du jeu de classement (sinon le nombre de lignes reçues de l'exercice)
 */
export function construireJournal({ an, cfg, lignes = [], ouvertures = [], od = [], pieces = [], soldes = {}, attendu }) {
  const dansAn = (/** @type {string} */ d) => String(d || '').startsWith(`${an}-`);
  const refusees = [];
  /** @type {any[]} */ const brutes = [];
  // à-nouveaux
  const ouv = ouvertures.filter((o) => o.debit || o.credit);
  if (ouv.length) {
    brutes.push({ journal: cfg.ouverture.code, journalLib: cfg.ouverture.lib || cfg.ouverture.code, date: `${an}-01-01`, piece: `AN${an}`, lib: 'À-nouveaux', source: `ouverture-${an}`, origine: 'ouverture',
      lignes: ouv.map((o) => ({ compte: o.compte, aux: o.aux || null, auxLib: o.auxLib || null, debit: o.debit || 0, credit: o.credit || 0, statut: o.statut || 'prouve', raison: o.raison || null })) });
  }
  // lignes de banque
  let n = 0;
  for (const l of lignes) {
    if (!dansAn(l.date)) continue;
    n++;
    const banque = (cfg.comptes || {})[l.compte], jr = (cfg.journaux || {})[l.compte];
    if (!banque || !jr) throw new Error(`compte « ${l.compte} » sans numéro en config`);
    let contre;
    if (!l.regle) contre = cfg.attente;
    else if (!Object.prototype.hasOwnProperty.call(cfg.contreparties || {}, l.regle)) throw new Error(`règle « ${l.regle} » sans contrepartie en config`);
    else contre = cfg.contreparties[l.regle] || cfg.attente;
    if (l.contre !== undefined && l.contre !== null) { if (!/^\d{6,}$/.test(String(l.contre))) throw new Error(`ligne « ${l.id} » : compte de contrepartie illisible`); contre = String(l.contre); }
    const m = Math.abs(l.montant), entre = l.montant > 0;
    const statut = l.statut === 'reliee' || l.statut === 'annulee' ? 'reliee' : 'a-prouver';
    brutes.push({ journal: jr.code, journalLib: jr.lib || jr.code, date: l.date, piece: l.id, lib: String(l.libelle || '').slice(0, 200), source: l.id, origine: 'banque',
      lignes: [
        { compte: banque, aux: null, auxLib: null, debit: entre ? m : 0, credit: entre ? 0 : m, statut: 'prouve', raison: null },
        { compte: contre, aux: l.aux || null, auxLib: l.auxLib || null, debit: entre ? 0 : m, credit: entre ? m : 0, statut, raison: statut === 'reliee' ? null : (l.raison || 'à prouver'), preuve: l.preuve || null, lettrage: l.lettrage || null }
      ] });
  }
  for (const [origine, liste] of /** @type {[string, any[]][]} */ ([['od', od], ['piece', pieces]])) {
    for (const x of liste) {
      brutes.push({ journal: x.journal, journalLib: x.journalLib || x.journal, date: x.date, piece: x.piece || x.source, pieceDate: x.pieceDate || null, ...(x.pieceManque ? { pieceManque: x.pieceManque } : {}), lib: x.lib || '', source: x.source, origine, ...(x.piece_ref !== undefined ? { piece_ref: x.piece_ref } : {}),
        lignes: (x.lignes || []).map((/** @type {any} */ y) => ({ compte: y.compte, aux: y.aux || null, auxLib: y.auxLib || null, debit: y.debit || 0, credit: y.credit || 0, statut: y.statut || x.statut || 'a-prouver', raison: y.raison || x.raison || null, preuve: y.preuve || null, lettrage: y.lettrage || null, ...(y.causes !== undefined ? { causes: y.causes } : {}) })) });
    }
  }
  // garde : équilibre, centimes entiers, exercice
  const ecritures = brutes.filter((e) => {
    const d = somme(e.lignes, 'debit'), c = somme(e.lignes, 'credit');
    const ok = e.lignes.length >= 2 && Number.isInteger(d) && Number.isInteger(c) && d === c && e.lignes.every((/** @type {any} */ y) => /^\d{3,}$/.test(String(y.compte)));
    if (!ok) { refusees.push({ source: e.source, raison: `écriture déséquilibrée ou compte illisible (${d} / ${c})` }); return false; }
    if (!dansAn(e.date)) { refusees.push({ source: e.source, raison: 'date hors exercice' }); return false; }
    return true;
  });
  // numérotation : à-nouveaux d'abord, puis journaux par code ; dans un journal, date puis source
  const rang = (/** @type {any} */ e) => (e.origine === 'ouverture' ? 0 : 1);
  ecritures.sort((a, b) => rang(a) - rang(b) || a.journal.localeCompare(b.journal) || a.date.localeCompare(b.date) || String(a.source).localeCompare(String(b.source)));
  /** @type {Record<string, number>} */ const compteur = {};
  for (const e of ecritures) { compteur[e.journal] = (compteur[e.journal] || 0) + 1; e.num = `${e.journal}-${String(compteur[e.journal]).padStart(6, '0')}`; }
  // balance et auxiliaires
  /** @type {Record<string, any>} */ const balance = {};
  /** @type {Record<string, Record<string, any>>} */ const auxiliaires = {};
  for (const e of ecritures) for (const y of e.lignes) {
    const b = cumuler(balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 }), y);
    if (!prouvee(y)) { b.statut = 'a-prouver'; b.a_prouver++; }
    if (y.aux) {
      const t = (auxiliaires[y.compte] || (auxiliaires[y.compte] = {}));
      cumuler(t[y.aux] || (t[y.aux] = { lib: y.auxLib || null, debit: 0, credit: 0, solde: 0 }), y);
    }
  }
  // contrôles
  const td = Object.values(balance).reduce((s, b) => s + b.debit, 0), tc = Object.values(balance).reduce((s, b) => s + b.credit, 0);
  const soldesBanque = Object.entries(soldes).map(([id, s]) => {
    const numero = (cfg.comptes || {})[id];
    const journal = ecritures.filter((e) => e.date <= s.date).reduce((t, e) => t + e.lignes.filter((/** @type {any} */ y) => y.compte === numero).reduce((u, /** @type {any} */ y) => u + y.debit - y.credit, 0), 0);
    return { compte: id, num: numero, date: s.date, attendu: s.solde, journal, egal: journal === s.solde };
  });
  const vi = balance[cfg.virement_interne] ? balance[cfg.virement_interne].solde : 0;
  const aProuver = ecritures.flatMap((e) => e.lignes.filter((/** @type {any} */ y) => !prouvee(y)).map((/** @type {any} */ y) => ({ num: e.num, source: e.source, compte: y.compte, montant: y.debit - y.credit, raison: y.raison })));
  const nb = ecritures.filter((e) => e.origine === 'banque').length;
  const lignesBanque = { attendu: attendu ?? n, recues: n, ecritures: nb };
  const controles = {
    equilibre: td === tc, total_debit: td, total_credit: tc, lignes_banque: lignesBanque, soldes_banque: soldesBanque,
    virement_interne_solde: vi, a_prouver: aProuver, refusees,
    ok: td === tc && lignesBanque.attendu === nb && soldesBanque.every((s) => s.egal) && vi === 0 && refusees.length === 0
  };
  return { version: VERSION_JOURNAL, an, ecritures, balance, auxiliaires, controles };
}

/** FEC de contrôle (non transmissible) par l'écrivain commun api/_fec.js @param {any[]} ecritures @param {{ an: number }} o */
export function ecrituresVersFec(ecritures, { an }) {
  return genererFEC(ecritures, { an });
}

/**
 * À-nouveaux de l'exercice depuis les faits du FEC de N-1 (jeu « fec-<entité> » ; PCG art. 112-2 : bilan d'ouverture = bilan de
 * clôture de N-1 avant répartition). Comptes de bilan (classes 1 à 5) : solde de N-1, par compte auxiliaire s'il y en a ;
 * classes 6 et 7 : leur solde net va au compte de résultat de N-1 (120000 bénéfice, 129000 perte), en attente d'affectation.
 * @param {{ compte_fec: string, champs: { debit: number, credit: number, aux_num?: string | null, aux_lib?: string | null } }[]} faits
 */
export function aNouveauxDuFec(faits) {
  /** @type {Map<string, { compte: string, aux: string | null, auxLib: string | null, solde: number }>} */ const m = new Map();
  let resultat = 0;
  for (const f of faits) {
    const c = String(f.compte_fec || ''), d = f.champs.debit || 0, k = f.champs.credit || 0;
    if (!/^\d{3,}$/.test(c)) throw new Error('à-nouveaux : compte illisible');
    if (/^[67]/.test(c)) { resultat += k - d; continue; }
    if (!/^[1-5]/.test(c)) throw new Error('à-nouveaux : compte hors classes 1 à 7');
    const aux = f.champs.aux_num || null, cle = `${c}|${aux || ''}`;
    const x = m.get(cle) || { compte: c, aux, auxLib: f.champs.aux_lib || null, solde: 0 };
    x.solde += d - k; m.set(cle, x);
  }
  /** @type {{ compte: string, aux: string | null, auxLib: string | null, debit: number, credit: number, statut: string, resultat_n1?: true }[]} */
  const out = [...m.values()].filter((x) => x.solde !== 0).map((x) => ({ compte: x.compte, aux: x.aux, auxLib: x.auxLib, debit: x.solde > 0 ? x.solde : 0, credit: x.solde < 0 ? -x.solde : 0, statut: 'prouve' }));
  // lot A77t : ligne marquée « resultat_n1 » (distincte d'un 120 ou 129 ancien repris du bilan) ; le journal ne recopie que des champs nommés
  if (resultat) out.push({ compte: resultat > 0 ? '120000' : '129000', aux: null, auxLib: null, debit: resultat < 0 ? -resultat : 0, credit: resultat > 0 ? resultat : 0, statut: 'prouve', resultat_n1: true });
  return out.sort((a, b) => a.compte.localeCompare(b.compte) || String(a.aux || '').localeCompare(String(b.aux || '')));
}

/**
 * Lot chelsy-c1 (étape 79 b′) : contrôle du résultat de N-1 sur les faits du FEC de N-1 : Σ classe 7 − Σ classe 6, calculé hors de l'écriture
 * de détermination du résultat, égal au solde 12x de cette écriture. Écriture de détermination = écriture (journal + n° d'écriture) qui porte
 * une ligne 12x ET une ligne de classe 6 ou 7 (un 12x seulement repris du bilan ou affecté n'en est pas une). Lecture seule : aucun montant
 * des à-nouveaux n'en dépend, jamais bloquant. Statut : « prouve » (égal), « a-prouver » (écart, compte 6/7 à prouver, montant illisible,
 * ligne 12x sans n° d'écriture, raison de l'appelant ; clôture en deux temps : 12x dans une écriture qui touche un 89x, ou 6 et 7 soldés avec
 * un 12x, sans écriture 12x + 6/7, resultat_calcule null), « sans-objet » (aucune écriture de détermination ni 12x de clôture : résultat
 * Σ7 − Σ6 d'aNouveauxDuFec ; resultat_calcule null).
 * @param {{ compte_fec: string, journal_fec?: string | null, champs: { debit: number, credit: number, ecriture_num?: string | null } }[]} faits
 * @param {{ aProuver?: string[], reprise?: Record<string, string>, douteux?: string[] }} [o] aProuver : comptes « à prouver » (numéro du FEC ou
 *   numéro repris de l'appli) ; reprise : FEC → appli ; douteux : raisons de l'appelant qui rendent le résultat de N-1 « à prouver »
 */
export function controleResultatN1(faits, o = {}) {
  const ap = new Set((o.aProuver || []).map(String)), rep = o.reprise || {};
  /** @type {string[]} */ const raisons = [...(o.douteux || [])];
  const cle = (/** @type {any} */ f) => (f.champs && f.champs.ecriture_num ? `${f.journal_fec || ''}|${f.champs.ecriture_num}` : null);
  const avec12 = new Set(), avec67 = new Set(), horsBilan = new Set();
  let sansNum = false, lignes67 = false;
  for (const f of faits) {
    const c = String(f.compte_fec || ''), k = cle(f);
    if (/^[67]/.test(c)) lignes67 = true;
    // relecture MOYEN 2 : écriture qui touche un compte hors des classes 1 à 5 autre que 6 ou 7 (ex. 89x de clôture)
    if (k !== null && !/^[1-7]/.test(c)) horsBilan.add(k);
    if (!/^(12|[67])/.test(c)) continue;
    if (k === null) { if (/^12/.test(c)) sansNum = true; continue; }
    (/^12/.test(c) ? avec12 : avec67).add(k);
  }
  const det = new Set([...avec12].filter((k) => avec67.has(k)));
  if (sansNum) raisons.push('ligne 12x sans n° d\'écriture : écriture de détermination du résultat non repérable');
  let calcule = 0, lu = 0, illisible = false;
  /** @type {Set<string>} */ const douteux = new Set();
  for (const f of faits) {
    const c = String(f.compte_fec || '');
    if (!/^(12|[67])/.test(c)) continue;
    const d = f.champs.debit ?? 0, k = f.champs.credit ?? 0, dans = det.has(String(cle(f)));
    if (!Number.isSafeInteger(d) || !Number.isSafeInteger(k)) { illisible = true; continue; }
    if (/^[67]/.test(c) && (ap.has(c) || ap.has(String(rep[c] || '')))) douteux.add(c);
    if (/^[67]/.test(c) && !dans) calcule += k - d;
    if (/^12/.test(c) && dans) lu += k - d;
  }
  if (illisible) raisons.push('montant illisible sur une ligne 12x, 6 ou 7 du FEC de l\'exercice précédent');
  for (const c of [...douteux].sort()) raisons.push(`compte ${c} à prouver`);
  const determination = det.size > 0;
  // relecture MOYEN 2 : clôture en deux temps (6 et 7 soldés contre un compte de passage, 89x ou autre, puis ce compte contre 12x) :
  // aucune écriture 12x + 6/7, mais un 12x dans une écriture qui touche un 89x, ou 6 et 7 soldés (Σ7 − Σ6 = 0) avec un 12x mouvementé
  const deuxTemps = !determination && avec12.size > 0 && ([...avec12].some((k) => horsBilan.has(k)) || (lignes67 && !illisible && calcule === 0));
  if (deuxTemps) raisons.push('écriture de détermination non repérée (clôture en deux temps)');
  const ecart = determination && !illisible ? calcule - lu : null;
  if (ecart) raisons.push(`Σ7 − Σ6 hors écriture de détermination différent du 12x lu (écart ${ecart} centimes)`);
  const statut = raisons.length ? 'a-prouver' : determination ? 'prouve' : 'sans-objet';
  return {
    // relecture FAIBLE : « sans-objet » ou clôture en deux temps : aucun résultat calculé rendu (null, jamais un 0 trompeur)
    determination, ecritures: [...det].sort(), resultat_calcule: illisible || deuxTemps || statut === 'sans-objet' ? null : calcule, resultat_lu: determination && !illisible ? lu : null,
    ecart, egal: ecart === null ? null : ecart === 0,
    statut, raison: raisons.length ? raisons.join(' ; ') : null
  };
}
