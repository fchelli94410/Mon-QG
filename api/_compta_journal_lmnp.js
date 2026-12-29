// Lot A77d (actions 77 et 63, 23/12/2026) : journal en partie double de la location meublée et sa comparaison au FEC du cabinet, sur les
// données rangées de l'exercice. POST /api/compta?op=journallmnp&an=AAAA, robot « Classement » seulement, après basebanque et taxefaits.
// Rien n'est calculé ici : ce module lit la base et passe ses entrées à compta/preuves/journal-fin-annee.js, journal-lmnp.js et
// fec-comptes.js. Aucun document relu. Écrit trois clés, toujours écrasées (aucun historique : base près de sa limite) :
//   base-journal-lmnp:<an>  { calcul, sources, erreur? , journal, fin_annee, plateformes, autre_profil, gerants, conciergerie, tva_commissions, lettrage, ouverture, ouverture_banque }
//   base-fec-comptes:<an>   { calcul, sources, erreur? , comparaison }
//   base-cases-lmnp:<an>    { calcul, sources, erreur? , liasse_maj, cases, … } (lot A26j-1, compta/preuves/cases-lmnp.js) ; liasse_maj = liasse
//     du passage : réécrite seule quand la liasse est refaite et que le calcul ne change pas
// « calcul » = empreinte des sources et du résultat, la même sur les trois clés : un lecteur refuse des clés différentes. Mêmes sources et
// même résultat = rien d'écrit. Une entrée obligatoire absente ou périmée = les trois clés disent l'erreur, jamais un ancien chiffre ;
// une lecture ratée = rien d'écrit. Année validée (lot journal-fige-lmnp-1) : ni erreur ni autres écritures ne remplacent le journal. Toujours « brouillon ». Réponse en codes et en nombres (compta/preuves/journal-message.js).
// Cas : docs/lancements/LOT-A77d.json.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { CLE_TEXTE, lireGroupe, ecrireGroupe, lignesFec, piecesDeLAnnee } from './_compta_base.js';
import { liasseFraiche } from './_compta_fin_table.js';
import { veilleDuJournal } from './_compta_veille.js';
import { facturesDuJournal } from './_compta_factures_etat.js';
import { VERSION_FACTURES_ETAT } from '../compta/preuves/factures-etat.js';
import { VERSION_FACTURES_DITES } from '../compta/preuves/factures-dites.js';
import { detteCarteDe } from './_compta_dette_carte.js';
import { pretsPourLiasse } from './_compta_liasse_juge.js';
import { empreinteConfig, VERSION_JEU_CLASSEMENT } from '../compta/faits/classement.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { aNouveauxDuFec } from '../compta/faits/journal.js';
import { lireOuverture, REGLAGES as REGLAGES_OUVERTURE, LMNP as ENTITE_LMNP } from '../compta/preuves/ouverture-lue.js';
import { fecEgalOuverture } from '../compta/faits/ouverture-journal.js';
import { BIENS_LMNP, QUOTE_PART_A_PROUVER, biensAQuotePart } from '../compta/preuves/config-lmnp.js';
import { ecrituresFinAnnee, VERSION_FIN_ANNEE } from '../compta/preuves/journal-fin-annee.js';
import { odAffectation, journalAvecAffectation, VERSION_AFFECTATION } from '../compta/preuves/affectation.js';
import { avisFonciers, avisRanges } from '../compta/preuves/impots-payes.js';
import { reglesAbonnements } from '../compta/preuves/abonnements.js';
import { journalLmnp, VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { VERSION_JOURNAL_PRETS } from '../compta/preuves/journal-prets.js';
import { lireDecisions, lireMisesAPart } from '../compta/preuves/sans-justificatif.js';
import { lirePapiersLus } from '../compta/preuves/papiers-lus.js';
import { dotationsManquantes, tableauxDesPrets } from '../compta/preuves/fec-causes.js';
import { LECTEURS_ATTESTATION } from '../compta/preuves/prets-bilan.js';
import { comparerFec, VERSION_FEC_COMPTES } from '../compta/preuves/fec-comptes.js';
import { CONFIG_PLATEFORMES, JEUX_PLATEFORMES, VERSION_PLATEFORMES, ecrituresPlateformes, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { CONFIG_PAYPAL_LIEN } from '../compta/preuves/paypal-lien.js';
import { aucunSejourACheval } from '../compta/preuves/booking-cloture.js';
import { TYPE_BOOKING_MOIS } from '../compta/faits/booking-mois.js';
import { avecSommesDues, soldesDifferents } from '../compta/preuves/somme-due-plateformes.js';
import { lettrageLmnp, VERSION_LETTRAGE } from '../compta/preuves/lettrage-lmnp.js';
import { VERSION_LETTRAGE_STATUT, virementsLettres } from '../compta/preuves/lettrage-statut.js';
import { VERSION_VIREMENTS_GERANTS, partsReliees, virementsGerants } from '../compta/preuves/virements-gerants.js';
import { CONFIG_GERANTS, JEUX_GERANTS, JEUX_LUS_GERANTS, VERSION_JOURNAL_GERANTS, ecrituresGerants, empreintesGerants } from '../compta/preuves/journal-gerants.js';
import { CONFIG_CONCIERGERIE, JEUX_CONCIERGERIE, VERSION_CONCIERGERIE, ecrituresConciergerie, empreintesConciergerie, piecesConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { CONFIG_AUTRE_PROFIL, VERSION_AUTRE_PROFIL, biensDuPercu, ecrituresAutreProfil, exportsAutresProfils, jeuxAutreProfil } from '../compta/preuves/journal-autre-profil.js';
import { CONFIG_TVA_COMMISSIONS, VERSION_TVA_COMMISSIONS, ecrituresTvaCommissions, jeuxTvaCommissions, nomDeFacture, nomsFactures, tvaInattendue } from '../compta/preuves/journal-tva-commissions.js';
import { NOM_COMPLET } from './_config.js';
import { memeBien } from './_meme_bien.js';
import { ouvertureSourceDe } from './_compta_ouverture_source.js';
import { VERSION_OUVERTURE_SOURCE } from '../compta/preuves/ouverture-source.js';
import { configTaxeTva, LECTEUR_TAXE } from './_compta_faits_taxe.js';
import { versementsDesExports } from '../compta/faits/export-booking.js';
import { casesDuJournal, VERSION_CASES_LMNP } from '../compta/preuves/cases-lmnp.js';
import { codesPublics } from '../compta/preuves/journal-message.js';
import { etatGelLmnp, refusLmnp, remettreLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { amortissementsSuperieurs, immobilisationsDuJournal, immobilisationsOuvertes, VERSION_IMMOBILISATIONS } from '../compta/preuves/immobilisations-journal.js';
import { CONFIG_EXTOURNES, VERSION_EXTOURNES_OUVERTURE, extournesOuverture } from '../compta/preuves/extournes-ouverture.js';
import { CONFIG_PART_PRIVEE, controlePartPrivee, VERSION_PART_PRIVEE_CONTROLE } from '../compta/preuves/part-privee-controle.js';
import { clesDeLAnnee, VERSION_CLE_EN_ATTENTE } from '../compta/preuves/cle-en-attente.js';
import { CONFIG_DETTES_REGLEES, VERSION_DETTES_REGLEES, dettesEcrites as dettesDuJournal, dettesReglees, listeDAvant } from '../compta/preuves/dettes-reglees.js';
import { piecesDAvant } from '../compta/preuves/pieces-reportees.js';
import { CLE_CONTROLE, traceDe } from '../compta/preuves/controle-complet.js';

const req = createRequire(import.meta.url);
const CLASSEMENT = req('../config/classement.json');
const JOURNAL = req('../config/journal-entites.json').lmnp;
const REGLES_CASES = req('../config/liasse_is.json').resultat;
/** case de la 2033-B des dotations : celle du compte de dotation du plan (lot A77-b11) */
export const CASE_DOTATIONS = (REGLES_CASES.find((/** @type {any} */ r) => r.p.some((/** @type {string} */ x) => String(req('../config/plan-comptable-lmnp.json').dotations.compte).startsWith(x))) || {}).case || null;
/** journaux d'ouverture du FEC (lot A77g1 : jamais extournés) */
const JOURNAUX_OUVERTURE = req('../config/liasse_is.json').journauxOuverture || [];
/** jeux lus pour les plateformes : leurs lignes, les nuits, les versements reçus sur PayPal et la taxe de séjour */
const JEUX_LUS_PLATEFORMES = [...JEUX_PLATEFORMES, 'nuits', 'paypal', 'taxe-tva', 'paypal-banque'];
export const VERSION_BRANCHEMENT = 'journal-lmnp-base-54'; // lot attente-restes-1 : deux constats et tableau « entrees » de la liste des papiers lus (54) ; lot attente-cherchee-1 : lignes cherchées de la liste des papiers lus (53) ; fusion attente-papiers-1 et papiers-lus-1 : 51 → 52 ; lot attente-papiers-1 : code fin-annee-en-attente-papiers (51) ; lot papiers-lus-1 : lignes dont le papier est lu, lues en base (51) ; lot a-part-1 : dépenses mises à part lues en base (50) ; lot soldes-tiers-1 : biens prouvés par le total perçu donnés à la conciergerie (49) ; lot restes-plateformes-1 : relevés Booking de l'année suivante, récapitulatifs et familles donnés à la somme due (48) ; lot factures-dites-1 : état des factures de l'exercice demandé dans le passage (47) ; lot dette-reglee-2 : dettes écrites au 401 rangées avec les cases, réglées l'année suivante (46) ; lot achats-decembre-carte-1 : veille de clôture branchée (45) ; lot intermediaires-papier-1 : fait « ouverture_reprise » des gérants (44) ; lot d6-ouverture-havre-2 : pièce de l'ouverture au niveau du document (43) ; lot d6-ouverture-havre-1 : ouverture du 467 d'un gérant (42) ; lot a7-part-privee-1 : contrôle de la part privée du bien à usage mixte (41) ; lot d6-gerant-havre-1 : lignes des gérants au compte d'attente (40) ; lot lmnp-attente-en-face-1 : paires annulées du compte d'attente lettrées (39) ; lot ouverture-source-2 : source de chaque ouverture de banque (38) ; lot A77vg : virements d'un gérant et parts des autres lots reliés, mois payés (37) ; lot A77lc : factures réglées de la conciergerie passées au lettrage (36) ; lot A77ls : virements lettrés des plateformes dits reliés (35) ; lot A77b1 : biens sur les lignes de banque et de carte (34) ; lot A26j-11 : liens, factures et achats du gérant (33) ; lot ouverture-lmnp-2 : marque du résultat de la clé (31) ; lot A77n3 : journal PG des intermédiaires (30) ; lot ouverture-lmnp-1 : à-nouveaux de la clé d'ouverture à partir de la première année réglée (29) ; lots A77t (affectation du résultat de N-1), A77g1 (extournes d'ouverture) et tva-factures-texte-2 (27) ; lot A77-b11 : jamais une dotation sans son immobilisation (28) ; lot tva-plateformes-1 : TVA des frais des plateformes jugée d'après leurs factures (32)
/** dépenses sans justificatif tranchées par l'utilisateur (lot SJ-1) : lues ici, jamais écrites */
export const CLE_DECISIONS = (/** @type {number} */ an) => `sans-justificatif:${an}`;
/** dépenses mises à part d'un seul accord de l'utilisateur (lot a-part-1, règle lmnp-non-rattache) : lues ici, jamais écrites par l'appli */
export const CLE_MISES_A_PART = (/** @type {number} */ an) => `non-rattache:${an}`;
/** lignes dont un papier a été lu et ne montre aucune location (lot papiers-lus-1, règle lmnp-papier-lu-non-deduit) : lues ici, jamais écrites par l'appli */
export const CLE_PAPIERS_LUS = (/** @type {number} */ an) => `papiers-lus:${an}`;
export const CLES = (/** @type {number} */ an) => [`base-journal-lmnp:${an}`, `base-fec-comptes:${an}`, `base-cases-lmnp:${an}`];

const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const sha = (/** @type {any} */ v) => createHash('sha256').update(canon(v) ?? 'null').digest('hex');
export { sha as empreinte };
/** versions du code qui a calculé le journal */
export const VERSIONS = [VERSION_FACTURES_ETAT, VERSION_FACTURES_DITES, VERSION_DETTES_REGLEES, VERSION_JEU_CLASSEMENT, VERSION_PLATEFORMES, VERSION_AUTRE_PROFIL, VERSION_JOURNAL_GERANTS, VERSION_CONCIERGERIE, VERSION_TVA_COMMISSIONS, VERSION_LETTRAGE, VERSION_LETTRAGE_STATUT, VERSION_VIREMENTS_GERANTS, VERSION_BRANCHEMENT, VERSION_JOURNAL_LMNP, VERSION_JOURNAL_PRETS, VERSION_FIN_ANNEE, VERSION_AFFECTATION, VERSION_FEC_COMPTES, VERSION_CASES_LMNP, VERSION_EXTOURNES_OUVERTURE, VERSION_IMMOBILISATIONS, VERSION_OUVERTURE_SOURCE, VERSION_PART_PRIVEE_CONTROLE];
/** id de ligne → libellé de base-banque @param {any[]} lignes @returns {Record<string, any>} */
export const libellesDe = (lignes) => Object.fromEntries(lignes.filter((x) => x && x.id).map((x) => [String(x.id), x.libelle]));
/** empreinte des réglages qui décident d'une dépense sans justificatif, sans les tableaux de prêt (lus sur des documents) @param {any} cfgClassement @param {any} cfg @param {any[]} biensConnus */
export const empreinteReglages = (cfgClassement, cfg, biensConnus) => sha([cfgClassement, cfg, biensAPart(cfgClassement.quotesParts), biensConnus, CONFIG_PLATEFORMES, CONFIG_AUTRE_PROFIL, CONFIG_GERANTS, CONFIG_CONCIERGERIE, CONFIG_TVA_COMMISSIONS]);
/** part de « sources » que l'écran refait pour savoir si le journal est à jour (lot SJ-2c) : une seule fonction pour l'écriture et la lecture
 * @param {{ cl: any, verdicts: any, choix: any, libelles: any, cfgClassement: any, cfg: any, biensConnus: any[] }} e cl : jeu « classement » actif */
export const sourcesComparees = (e) => ({ classement: e.cl ? e.cl.cle : null, verdicts_sha: e.verdicts.sha ?? null, decisions_sha: sha(e.choix), lignes_sha: sha(e.libelles), reglages_sha: empreinteReglages(e.cfgClassement, e.cfg, e.biensConnus), versions: VERSIONS });
const vide = (/** @type {any} */ l) => Array.isArray(l) && l.length === 0;

/** noms (id, nom, nom court) des biens à quote-part non prouvée, plus tout bien d'une part écrite : sa part privée n'est écrite nulle part
 * @param {any} parts config/classement.json › quotesParts @param {any[]} [biens] @param {any} [aProuver] @returns {string[]} */
export function biensAPart(parts, biens = BIENS_LMNP, aProuver = QUOTE_PART_A_PROUVER) {
  const ids = biensAQuotePart(biens, aProuver);
  return [...new Set([...biens.filter((b) => ids.includes(b.id)).flatMap((b) => [b.id, b.nom, b.nomCourt]).filter(Boolean).map(String), ...Object.keys(parts || {})])];
}

/** jeu « releves » → entrées du journal : compte = banque (jamais l'identifiant du compte suivi), relevé = empreinte de son document ; un
 * solde absent reste absent ; null si illisible @param {any} jeu */
export function relevesDuJournal(jeu) {
  const cs = jeu && Array.isArray(jeu.comptes) ? jeu.comptes : null;
  if (!cs || !cs.length || !cs.every((/** @type {any} */ c) => c && typeof c.banque === 'string' && c.banque && Array.isArray(c.releves)) || new Set(cs.map((/** @type {any} */ c) => c.banque)).size !== cs.length) return null;
  const soldes = (/** @type {string} */ k) => Object.fromEntries(cs.filter((/** @type {any} */ c) => Number.isSafeInteger(c[k])).map((/** @type {any} */ c) => [c.banque, c[k]]));
  const releves = cs.flatMap((/** @type {any} */ c) => c.releves.map((/** @type {any} */ r) => {
    const m = /^doc:([^:]+):[^:]+$/.exec(String(r && r.doc)); // autre forme : aucune ligne ne s'y rattache, relevé « non fourni »
    return { compte: c.banque, releve: m ? m[1] : `illisible|${String(r && r.doc)}`, debut: r && r.du, fin: r && r.au, solde_debut: r && r.ancien, solde_fin: r && r.nouveau };
  }));
  return { releves, ouverture: soldes('solde_ouverture'), fin: soldes('solde_31_12') };
}

/** les achats de l'exercice ont été comparés au tableau, sans réserve @param {any} a base-liasse › fin_lmnp.acquisitions @param {number} an */
export const acquisitionsLues = (a, an) => !!a && a.an === an && !a.erreur && vide(a.controle) && vide(a.raisons) && vide(a.gerants_sans_jeu)
  && Array.isArray(a.acquisitions) && a.acquisitions.every((/** @type {any} */ x) => x && x.source !== 'banque');

/** code d'arrêt du journal pour une ouverture lue en erreur : codes de lireOuverture déjà préfixés gardés, les autres préfixés (lot ouverture-lmnp-1) @param {string} e */
export const arretOuverture = (e) => (String(e).startsWith('ouverture-') ? String(e) : `ouverture-${e}`);

/**
 * à-nouveaux. Avant la première année réglée (config/ouverture-lue.json) : clôture du FEC de N-1, faits bruts et complets ; sinon null et la raison.
 * À partir d'elle (lot ouverture-lmnp-1, étape 66b) : lignes de l'ouverture rangée en base, sans retouche ; le FEC de N-1 ne sert plus qu'aux extournes
 * d'ouverture, et seulement s'il est égal à la clé au centime (compta/faits/ouverture-journal.js › fecEgalOuverture). Une lecture ratée lève.
 * @param {any} faits @param {number} an @param {any} lue réponse de lireOuverture (source « fec » ou « cle » ; une erreur n'arrive pas ici)
 */
async function aNouveaux(faits, an, lue) {
  const cle = lue && lue.source === 'cle';
  if (lue && lue.erreur) return { jeu: null, ouvertures: null, faits: null, code: null };
  const jeu = await faits.jeuActif('fec', an - 1);
  /** @type {any[] | null} */ let ouvertures = null, fs = null;
  if (jeu && jeu.valeur && jeu.valeur.doc) {
    const lus = await faits.faitsDuDoc('fec', jeu.valeur.doc, { max: 50000 });
    if (lus.length && lus.length === jeu.valeur.lignes && lus.every((/** @type {[string, any]} */ [, v]) => v && v.champs && Number.isSafeInteger(v.champs.debit) && Number.isSafeInteger(v.champs.credit))) {
      try { ouvertures = aNouveauxDuFec(lus.map((/** @type {[string, any]} */ [, v]) => v)); fs = lus; } catch { ouvertures = null; }
    }
  }
  if (!cle) {
    if (!jeu || !jeu.valeur || !jeu.valeur.doc) return { jeu: null, ouvertures: null, faits: null, code: 'fec-precedent-absent' };
    return ouvertures && ouvertures.length ? { jeu: jeu.cle, ouvertures, faits: fs, code: null } : { jeu: jeu.cle, ouvertures: null, faits: null, code: 'fec-precedent-illisible' };
  }
  // ouverture de la clé : lignes recopiées champ par champ ; la ligne marquée « résultat de l'exercice » dans la clé (lot ouverture-lmnp-2) devient le résultat de N-1
  // de l'affectation (resultat_n1, compta/preuves/affectation.js) ; aucune marque n'est jamais déduite du compte
  const lignes = lue.lignes.map((/** @type {any} */ l) => ({ compte: l.compte, aux: l.aux, auxLib: l.auxLib, debit: l.debit, credit: l.credit, statut: l.statut, raison: l.raison, ...(l.resultat_exercice === true ? { resultat_n1: true } : {}) }));
  const egal = !!(ouvertures && ouvertures.length && fs && fecEgalOuverture(lignes, fs.map((/** @type {[string, any]} */ [, v]) => v), {}));
  return { jeu: jeu ? jeu.cle : null, ouvertures: lignes, faits: egal ? fs : null, code: null, cle: lue.cle, calcul: lue.calcul, fecOuverture: egal ? 'egal' : ouvertures && ouvertures.length ? 'different' : 'absent' };
}

/** pièces déjà prises par une ligne de banque de l'exercice : lignes du classement (parts de carte comprises) et verdicts tranchés ; null si l'un manque
 * @param {any} jeu @param {any} verdicts */
function piecesReliees(jeu, verdicts) {
  if (!jeu || !Array.isArray(jeu.lignes) || !verdicts.ok) return null;
  const ls = [...jeu.lignes.filter((/** @type {any} */ x) => x && x.statut !== 'piece-attendue'), ...[...verdicts.parLigne.values()].flat().filter((v) => v.verdict !== 'a-prouver')];
  return [...new Set(ls.flatMap((x) => (Array.isArray(x.pieces) ? x.pieces.map(String) : [])))].sort();
}

/** clés des pièces reliées à un débit de l'exercice (verdict d'une ligne inconnue du classement : compté comme un débit) ; null si l'un manque
 * @param {any} jeu @param {any} verdicts */
function clesDebits(jeu, verdicts) {
  if (!jeu || !Array.isArray(jeu.lignes) || !verdicts.ok) return null;
  const credits = new Set(jeu.lignes.filter((/** @type {any} */ x) => x && x.montant > 0).map((/** @type {any} */ x) => String(x.id)));
  return piecesReliees({ lignes: jeu.lignes.filter((/** @type {any} */ x) => x && !credits.has(String(x.id))) }, { ok: true, parLigne: new Map([...verdicts.parLigne].filter(([k]) => !credits.has(k))) });
}

/** lignes de banque de l'exercice reliées à une pièce (classement ou verdict tranché), sans dire laquelle ; null si l'un manque @param {any} jeu @param {any} verdicts */
function lignesAvecPiece(jeu, verdicts) {
  if (!jeu || !Array.isArray(jeu.lignes) || !verdicts.ok) return null;
  const a = (/** @type {any} */ x) => Array.isArray(x.pieces) && x.pieces.length > 0;
  return [...new Set([...jeu.lignes.filter((/** @type {any} */ x) => x && x.statut !== 'piece-attendue' && a(x)).map((/** @type {any} */ x) => String(x.id)), ...[...verdicts.parLigne].filter(([, vs]) => vs.some((/** @type {any} */ v) => v.verdict !== 'a-prouver' && a(v))).map(([k]) => String(k))])].sort();
}

/** jeux des plateformes, des nuits, PayPal et taxe, les faits de leurs lignes (montant de la ligne, taxe, dates) et tout l'export Airbnb du profil principal ; une lecture ratée lève
 * @param {any} faits @param {number} an */
async function lirePlateformes(faits, an) {
  const ids = JEUX_LUS_PLATEFORMES, lus = await Promise.all(ids.map((id) => faits.jeuActif(id, an))), jeux = Object.fromEntries(ids.map((id, i) => [id, lus[i]]));
  // export cumulé : le plus récent, premier de la liste (comme api/_compta_faits_taxe.js)
  const doc = jeux.airbnb && jeux.airbnb.valeur && (jeux.airbnb.valeur.docs || [])[0], principal = doc && doc.doc ? await faits.faitsDuDoc('airbnb', doc.doc, { max: 50000 }) : [];
  const deja = new Map(principal), cles = JEUX_PLATEFORMES.flatMap((id) => { const j = jeux[id]; return j && j.valeur && Array.isArray(j.valeur.lignes) ? j.valeur.lignes : []; }).map((/** @type {any} */ l) => l && l.fait).filter((/** @type {any} */ k) => typeof k === 'string');
  const reste = cles.filter((k) => !deja.has(k)), autres = reste.length ? await faits.lire(reste) : new Map();
  return { jeux, faits: new Map([...cles.filter((k) => deja.has(k)).map((k) => /** @type {[string, any]} */ ([k, deja.get(k)])), ...autres]), principal: principal.length ? principal : null, cles: lus.map((j) => (j ? j.cle : null)) };
}

/** lot restes-plateformes-1 : relevés mensuels Booking de l'année suivante et leurs faits ; lecture ratée ou absente = rien de prouvé, jamais une panne du journal
 * @param {any} faits @param {number} an @param {any} nuits jeu de l'exercice */
async function lireBookingSuivant(faits, an, nuits) {
  try {
    const j = await faits.jeuActif('nuits', an + 1), v = j && j.valeur;
    if (!v) return { cle: j ? j.cle : null, sans: false, lu: true };
    const releves = await Promise.all(((v.entrees && v.entrees.releves_mois) || []).map(async (/** @type {any} */ p) => ({ ...p, faits: p.doc ? await faits.faitsDuDoc(TYPE_BOOKING_MOIS, p.doc, { max: 5000 }) : [] })));
    return { cle: j.cle, lu: true, sans: aucunSejourACheval({ an, nuits: nuits && nuits.valeur, suivant: v, releves: releves.map((p) => ({ ...p, illisible: p.illisible || (p.doc ? null : 'document absent') })) }) };
  } catch { return { cle: null, sans: false, lu: false }; }
}

/** jeu « taxe-tva », jeux qu'il a lus, faits des pièces des biens d'un autre profil (lot arles-brut-1) et des récapitulatifs Booking de tous les biens ; une lecture ratée lève
 * @param {any} faits @param {number} an @param {any} config configTaxeTva() */
async function lireAutreProfil(faits, an, config) {
  const autres = config.taxe.autresProfils || [], ids = autres.length ? ['taxe-tva', 'nuits', ...jeuxAutreProfil(config.taxe)] : ['taxe-tva'];
  const lus = await Promise.all(ids.map((id) => faits.jeuActif(id, an))), jeux = Object.fromEntries(ids.map((id, i) => [id, lus[i]])), v = jeux['taxe-tva'] && jeux['taxe-tva'].valeur;
  const siennes = ((v && v.entrees && v.entrees.pieces) || []).filter((/** @type {any} */ p) => ['versements-booking', 'export-booking'].includes(p.sorte) || autres.some((/** @type {any} */ x) => memeBien(p.bien, x.bien) && p.sorte === x.releve));
  const lues = await Promise.all(siennes.map(async (/** @type {any} */ p) => ({ ...p, faits: p.doc ? await faits.faitsDuDoc(LECTEUR_TAXE.typeDe(p.sorte), p.doc, { max: 50000 }) : [] }))), pieces = versementsDesExports(lues, config.biens);
  return { ids, jeux, pieces, exports: exportsAutresProfils(an, autres, pieces), cles: lus.map((j) => (j ? j.cle : null)) };
}

/** champs d'une pièce qui décident du compte, et eux seuls (leur empreinte est dans « sources ») */
const pieceUtile = (/** @type {any} */ p) => Object.fromEntries(['cle', 'domaine', 'type', 'theme', 'bien', 'bien_du_dossier', 'vendeur', 'remarque', 'date', 'montant', 'montant_verifie', 'montant_ocr', 'devise', 'periode_du', 'periode_au', 'nom', 'empreinte_fichier', 'numero'].map((k) => [k, p[k] ?? null]));

/** écritures de fin d'année de la liasse rangée, seulement si elle est à jour ; sinon od = null (jamais une liste vide) */
function finAnnee(/** @type {{ l: any, fr: { ok: boolean, raison?: string } }} */ { l, fr }, /** @type {number} */ an, /** @type {string[]} */ biensQuotePart, /** @type {any} */ calcul, /** @type {any} */ dePieces) {
  if (!fr.ok) return { od: null, resultat: null, codes: [{ code: fr.raison === 'absente' ? 'liasse-absente' : 'liasse-perimee' }] };
  const f = l.fin_lmnp;
  if (!f || f.erreur) return { od: null, resultat: null, codes: [{ code: 'fin-annee-en-erreur' }] };
  const r = calcul({ an, dotations: f.dotations, interetsCourus: l.interets_courus, sejours: f.sejours_a_recevoir, chargesAvance: f.charges_avance, dettes: f.dettes_cloture, sorties: f.sorties, cessions: f.cessions, ...dePieces, biensQuotePart, acquisitionsLues: acquisitionsLues(f.acquisitions, an) });
  if (r.erreur) return { od: null, resultat: r, codes: [{ code: 'fin-annee-en-erreur' }] };
  // lot attente-papiers-1 : une famille en attente de papiers (recherche finie, aucun blocage) a son propre code, non bloquant
  const n = r.familles.filter((/** @type {any} */ x) => !['complete', 'en-attente-papiers'].includes(x.etat)).length, p = r.familles.filter((/** @type {any} */ x) => x.etat === 'en-attente-papiers').length;
  return { od: r.od, resultat: r, codes: [...(n ? [{ code: 'fin-annee-incomplete', nombre: n }] : []), ...(p ? [{ code: 'fin-annee-en-attente-papiers', nombre: p }] : [])] };
}

/** erreur de la comparaison : FEC du cabinet en cause, ou non */
const enErreur = (/** @type {string} */ e) => (/^FEC du cabinet/.test(String(e)) ? 'fec-en-erreur' : 'comparaison-en-erreur');
/** nombre de comptes de banque dont le solde et chaque relevé sont justes @param {any} j journal @param {any} cfg */
function comptesControles(j, cfg) {
  const cb = j.controles_banque, faux = new Set([...cb.ruptures, ...cb.ecarts, ...cb.releves.filter((/** @type {any} */ r) => !['juste', 'à cheval', 'hors exercice'].includes(r.etat))].map((/** @type {any} */ x) => x.compte));
  return Object.keys(cfg.comptes).filter((c) => !faux.has(c) && cb.releves.some((/** @type {any} */ r) => r.compte === c) && cb.soldes.some((/** @type {any} */ s) => s.compte === c && s.egal)).length;
}

/**
 * Calcule et range ; réponse { ok, code?, deja?, ... } sans montant, compte ni nom ; jamais une exception.
 * @param {number} an
 * @param {{ depot?: any, faits?: any, banque?: (an: number) => Promise<any>, porte?: () => Promise<any>, maintenant?: () => string, cfgClassement?: any, cfg?: any, cfgTaxe?: any, biensConnus?: any[],
 *   modules?: { ecrituresFinAnnee?: any, journalLmnp?: any, comparerFec?: any, ecrituresPlateformes?: any, ecrituresAutreProfil?: any, biensDuPercu?: any, ecrituresGerants?: any, ecrituresConciergerie?: any, ecrituresTvaCommissions?: any } }} [d] modules : remplacés par les tests seulement
 * @param {any} [factures] état des factures demandé dans ce passage (api/_compta_factures_etat.js › facturesDuPassage), donné par l'op
 * @returns {Promise<any>}
 */
export async function rangerJournalLmnp(an, d = undefined, factures = undefined) {
  if (d) return calculer(an, d);
  // lot calcul-a-part : robot qui redemande après une réponse perdue = le calcul déjà en route, jamais deux à la fois. Le serveur répond 504 à 300 s et le robot
  // redemande jusqu'à 90 s après : il doit encore rejoindre le premier. Au-delà de 600 s, suspendu = plus attendu
  const deja = enCours.get(an); if (deja && Date.now() - deja.le < 600e3) return deja.p;
  const c = { le: Date.now(), p: calculer(an, { factures }) }; enCours.set(an, c);
  try { return await c.p; } finally { if (enCours.get(an) === c) enCours.delete(an); }
}
/** @type {Map<number, { le: number, p: Promise<any> }>} */ const enCours = new Map();
/** @param {number} an @param {any} d */
async function calculer(an, d) {
  // lot factures-dites-1 : liste des factures demandée en même temps ; sa réponse (codes et nombres) accompagne toujours celle du journal
  // lot valider-fraicheur-1 : passage complet (factures demandées) = trace du contrôle, à l'heure du début ; annulée avant le calcul, bonne seulement si tout a été lu et rangé
  const horloge = () => (d.maintenant || (() => new Date().toISOString()))(), passage = d.factures ? { le: horloge(), ecrite: false, factures: false, suite: false, calcul: /** @type {string | null} */ (null), tracer: /** @type {any} */ (null) } : null;
  const factures = d.factures ? Promise.resolve().then(() => d.factures(an)).catch(() => ({ reponse: { ok: false, code: 'lecture-ratee' }, valeur: null })) : null;
  /** @type {any} */ let r;
  try { r = await ranger(an, { ...d, facturesLues: factures, passage }); } catch { r = { ok: false, code: 'lecture-ratee' }; }
  if (passage && r.fige !== true) {
    const bon = r.ok === true && passage.factures && passage.suite ? passage.calcul : null;
    if (passage.tracer && (bon || !passage.ecrite)) await passage.tracer(bon);
    r = { ...r, verifie: !!bon && passage.ecrite };
  }
  return factures ? { ...r, factures: (await factures).reponse } : r;
}

/** @param {number} an @param {any} d */
async function ranger(an, d) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { ok: false, code: 'annee-illisible' };
  const depot = d.depot || depotSupabase(), faits = d.faits || depot.faits || creerFaits(stockageQgEtat());
  const cfgClassement = d.cfgClassement || CLASSEMENT, cfg = d.cfg || JOURNAL, cfgTaxe = d.cfgTaxe || configTaxeTva(), M = { ecrituresFinAnnee, journalLmnp, comparerFec, ecrituresPlateformes, ecrituresAutreProfil, biensDuPercu, ecrituresGerants, ecrituresConciergerie, ecrituresTvaCommissions, odAffectation, extournesOuverture, ouvertureSourceDe, ...(d.modules || {}) };
  // lot journal-fige-lmnp-1 : année validée ? fiche et journal vivant contrôlés avant tout calcul ; un journal vivant faux est remis
  const illisible = { ok: false, code: 'journal-valide-illisible', fige: true }, remettre = (/** @type {any} */ g) => remettreLmnp(an, g, { cles: CLES(an), lire: (c) => lireGroupe(depot, c), ecrire: (p) => ecrireGroupe(depot, p), porte: d.porte || porteEcriture, maj: (d.maintenant || (() => new Date().toISOString()))() });
  const gel0 = await etatGelLmnp(faits, an);
  if (gel0.etat === 'erreur') return illisible;
  if (gel0.etat === 'ok') { const code = await remettre(gel0); if (code) return { ok: false, code, fige: true }; }
  if (d.passage && gel0.etat !== 'ok') {
    d.passage.tracer = async (/** @type {string | null} */ calcul) => { try { await (d.porte || porteEcriture)(); await depot.etatEcrire(CLE_CONTROLE(an), traceDe(an, calcul, d.passage.le)); d.passage.ecrite = true; } catch { d.passage.ecrite = false; } };
    await d.passage.tracer(null);
  }
  // par clé : la base rend les lignes sans ordre ; libellés lus avec la date de la même banque
  const lireTete = async () => { const ks = [`base-banque:${an}`, `base-liens:${an}`, CLE_DECISIONS(an), CLE_MISES_A_PART(an), CLE_PAPIERS_LUS(an)], m = await lireGroupe(depot, ks), [b, l, choix, aPart, papiersLus] = ks.map((k) => m.get(k) ?? null); return { banqueMaj: b ? b.maj ?? null : null, liensMaj: l ? l.maj ?? null : null, choix, aPart, papiersLus, liens: l && Array.isArray(l.liens) && l.gerants ? { gerants: l.gerants, liens: l.liens } : null, lignes: b && Array.isArray(b.lignes) ? b.lignes : [] }; };
  const tete0 = await lireTete(), { banqueMaj, liensMaj } = tete0; // lue en premier, relue avant l'écriture
  const lues = lireDecisions(tete0.choix), aPart = lireMisesAPart(tete0.aPart, an), papiersLus = lirePapiersLus(tete0.papiersLus, an), libelles = libellesDe(tete0.lignes);
  const banque = d.banque || (async (/** @type {number} */ a) => (await import('./_compta_intermediaires.js')).lignesDuJournal(a));
  const avecFaits = Object.assign(Object.create(depot), { faits });
  const idsTva = jeuxTvaCommissions(cfgTaxe.tva);
  /** @type {any} */ let fec = null;
  /** @type {(string | null)[] | null} */ let clesReleves = null; // jeux des relevés de N et N-1 qui ont jugé les ouvertures
  let fecFaux = false;
  /** @type {any} */ let veilleSig = null; // empreinte de la veille de clôture (lot achats-decembre-carte-1), null tant qu'elle n'est pas lue
  // lot ouverture-lmnp-1 : dès la première année réglée, l'ouverture rangée en base est la seule source des à-nouveaux ; base muette = lecture ratée (rien d'écrit)
  const reglagesOuverture = d.premiereAnnee === undefined ? REGLAGES_OUVERTURE : { ...REGLAGES_OUVERTURE, premiereAnnee: d.premiereAnnee };
  const lireOuv = () => lireOuverture({ an, entite: ENTITE_LMNP, lire: (/** @type {string} */ c) => depot.etatLire(c), reglages: reglagesOuverture });
  const lue = await lireOuv();
  if (lue.erreur === 'lecture-ratee') throw new Error('ouverture : lecture ratée');
  const [jb, cl, rl, vs, liasse, ouv, jeuFec, pf, jg, jc, ap, jt] = await Promise.all([banque(an), faits.jeuActif('classement', an), faits.jeuActif('releves', an), depot.etatLire(`base-verdicts:${an}`), liasseFraiche(avecFaits, an, () => faits), aNouveaux(faits, an, lue), faits.jeuActif('fec', an), lirePlateformes(faits, an), Promise.all(JEUX_LUS_GERANTS.map((id) => faits.jeuActif(id, an))), Promise.all(JEUX_CONCIERGERIE.map((id) => faits.jeuActif(id, an))), lireAutreProfil(faits, an, cfgTaxe), Promise.all(idsTva.map((id) => faits.jeuActif(id, an))),
    lignesFec(avecFaits, an).then((/** @type {any} */ x) => { fec = x; }, (/** @type {any} */ e) => { if (!/^FEC : /.test(String(e && e.message))) throw e; fecFaux = true; })]);
  if (jeuFec && (!fec || !Number.isInteger(jeuFec.valeur.lignes))) { fec = null; fecFaux = true; } // jeu sans document ou sans nombre de lignes : jamais « absent »
  const verdicts = verdictsDuJeu(vs, banqueMaj, liensMaj), lignes = jb && jb.ok && Array.isArray(jb.lignes) ? jb.lignes : null;
  const jeu = cl && cl.valeur, rel = rl ? relevesDuJournal(rl.valeur) : null, biens = biensAPart(cfgClassement.quotesParts), biensConnus = d.biensConnus || BIENS_LMNP;
  const arret = !lignes ? 'banque-illisible' : !lignes.length || !banqueMaj ? 'banque-absente' : !jeu || !Array.isArray(jeu.lignes) ? 'classement-absent'
    : jeu.version_code !== VERSION_JEU_CLASSEMENT || jeu.config_sha !== empreinteConfig(cfgClassement) || (jeu.verdicts_sha ?? null) !== (verdicts.sha ?? null) ? 'classement-perime' : !rl ? 'releves-absents' : !rel ? 'releves-illisibles' : !lues.ok ? 'decisions-illisibles' : lue.erreur ? arretOuverture(lue.erreur) : null;
  // pièces des lignes reliées (lot A77f) et des dettes de clôture (lot A77g), tous domaines : une clé présente deux fois doit se voir ; relues juste avant l'écriture
  const utiles = new Set((jeu && Array.isArray(jeu.lignes) ? jeu.lignes : []).filter((/** @type {any} */ x) => x && x.statut === 'piece-reliee' && Array.isArray(x.pieces)).flatMap((/** @type {any} */ x) => x.pieces.map(String)));
  if (verdicts.ok) for (const vs of verdicts.parLigne.values()) for (const v of vs) for (const c of Array.isArray(v.reportees) ? v.reportees : []) utiles.add(String(c)); // factures de l'année d'avant (lot virements-2026-1)
  // factures des abonnements mensuels (lot A26j-6)
  const abos = new Set(reglesAbonnements(cfg.abonnements)); if (jeu && Array.isArray(jeu.lignes) && verdicts.ok) for (const x of jeu.lignes) if (x && abos.has(String(x.regle))) for (const v of verdicts.parLigne.get(String(x.id)) || []) for (const c of Array.isArray(v.pieces) ? v.pieces : []) utiles.add(String(c));
  const dc = liasse.fr.ok && liasse.l && liasse.l.fin_lmnp ? liasse.l.fin_lmnp.dettes_cloture : null;
  for (const x of dc && Array.isArray(dc.dettes) ? dc.dettes : []) if (x && x.cle != null) utiles.add(String(x.cle));
  // vendeur des pièces reliées à un débit (lot A77h) : une facture de plateforme déjà en charge ; vendeur non lu = nom du fichier, sinon null
  const debits = clesDebits(jeu, verdicts), reliees = piecesReliees(jeu, verdicts), duGerant = new Set((tete0.liens ? tete0.liens.liens : []).filter((/** @type {any} */ x) => x && x.gerant && JEUX_GERANTS.includes(x.gerant.source)).map((/** @type {any} */ x) => String(x.piece))), aLire = new Set([...utiles, ...(debits || []), ...duGerant]), aussi = jc.some(Boolean); // pièces de la conciergerie (lot A77L) : celles des documents de ses jeux, à son nom, ou reliées
  // détail imprimé des factures de la conciergerie (lot A26j-5) : texte gardé, par clé exacte ; vide = détail non lu
  const empreintes = empreintesConciergerie(jc), textesDe = async (/** @type {string[]} */ shas) => { const m = shas.length ? await lireGroupe(depot, shas.map((x) => CLE_TEXTE + x)) : new Map(); return Object.fromEntries(shas.map((x) => [x, m.get(CLE_TEXTE + x) ?? null])); };
  // texte gardé des comptes rendus des gérants (lot A77cg) : page et ligne de chaque pièce
  const deGerants = empreintesGerants(jg);
  // avis de taxe foncière prouvés par la liasse (lot foncier-prouve-1) : leur texte gardé, tous les avis rangés de l'année et le jugement des immeubles
  const finL = liasse.fr.ok && liasse.l && liasse.l.fin_lmnp ? liasse.l.fin_lmnp : null, fonciers = new Set(avisFonciers(finL && finL.impots));
  const lirePieces = async () => {
    const toutes = aLire.size || aussi ? await piecesDeLAnnee(avecFaits, an) : [], rangees = new Set(toutes.map((/** @type {any} */ p) => String(p.cle))), lues = [...toutes.filter((/** @type {any} */ p) => aLire.has(String(p.cle))), ...await piecesDAvant({ an, cles: [...aLire].filter((c) => !rangees.has(c)), lire: (c) => depot.etatLire(c), lirePieces: (a) => piecesDeLAnnee(avecFaits, a) })], deJeu = aussi ? new Set([...piecesConciergerie(toutes, jc), ...toutes.filter((/** @type {any} */ p) => utiles.has(String(p.cle)) || (reliees || []).includes(String(p.cle)))]) : new Set();
    const deTaxe = [...new Set(lues.filter((/** @type {any} */ p) => fonciers.has(String(p.cle)) && p.empreinte_fichier).map((/** @type {any} */ p) => String(p.empreinte_fichier)))].sort();
    return { textes: await textesDe(empreintes), textes_avis: await textesDe(deTaxe), textes_gerants: await textesDe(deGerants), avis: avisRanges(toutes), conciergerie: [...deJeu].map(pieceUtile), pieces: lues.filter((/** @type {any} */ p) => utiles.has(String(p.cle))).map(pieceUtile), pieces_gerants: lues.filter((/** @type {any} */ p) => duGerant.has(String(p.cle))).map(pieceUtile), debits: debits && debits.flatMap((cle) => { const ps = lues.filter((/** @type {any} */ p) => String(p.cle) === cle); return ps.length ? ps.map((/** @type {any} */ p) => ({ cle, vendeur: p.vendeur || p.nom || null })) : [{ cle, vendeur: null }]; }) };
  };
  const relues = await lirePieces(), { pieces } = relues, pieces_sha = sha(relues);
  // lot A77-b11 : premier passage comme avant (chaque immobilisation comptée au journal), refait après un premier journal (plus bas)
  const fl0 = liasse.fr.ok && liasse.l && liasse.l.fin_lmnp ? liasse.l.fin_lmnp : null, deFin = { pieces, biensConnus, comptesPieces: cfg.comptes_pieces, piecesReliees: reliees };
  let fin = finAnnee(liasse, an, biens, M.ecrituresFinAnnee, { ...deFin, immobilisations: immobilisationsOuvertes(fl0 && fl0.dotations) }), prets = pretsPourLiasse(an, liasse.jr);
  const recevoir = liasse.fr.ok && liasse.l.fin_lmnp ? liasse.l.fin_lmnp.sejours_a_recevoir : null;
  // séjours d'un bien à facture annuelle de conciergerie (lot arles-brut-1), avant les plateformes : ses séjours ne leur manquent plus
  const duPercu = { an, comptes: cfg.intermediaires || {}, biensConnus, config: cfgTaxe, taxeTva: ap.jeux['taxe-tva'] || null, jeux: ap.jeux, pieces: ap.pieces, airbnbPrincipal: pf.principal, liasseFraiche: liasse.fr.ok, sejoursARecevoir: recevoir, od: fin.od, classement: jeu && jeu.lignes, piecesDebits: relues.debits }, aut = M.ecrituresAutreProfil(duPercu);
  const bkSuivant = await lireBookingSuivant(faits, an, pf.jeux.nuits);
  if (d.passage) d.passage.suite = bkSuivant.lu;
  const plat = M.ecrituresPlateformes({ an, sansBookingACheval: bkSuivant.sans, comptes: cfg.intermediaires || {}, exploitant: cfg.exploitant, biensConnus, jeux: pf.jeux, nuits: pf.jeux.nuits, faits: pf.faits, liasseFraiche: liasse.fr.ok, sejoursARecevoir: recevoir,
    od: fin.od, classement: jeu && jeu.lignes, banque: lignes, piecesDebits: relues.debits, ouvertures: ouv.ouvertures, ecritsAilleurs: aut.ecrits,
    airbnbPrincipal: pf.principal, airbnbAutres: ap.exports, paypal: pf.jeux.paypal, taxeTva: pf.jeux['taxe-tva'], versementsBooking: ap.pieces });
  // comptes rendus des gérants (lot A77j)
  // lot A77g1 : extournes au 1/1 des charges à payer de N-1, tirées des faits du FEC de N-1 déjà lus (une seule lecture)
  /** @type {any} */ let ext;
  const jo = d.journauxOuverture || JOURNAUX_OUVERTURE; // essais : autre liste de journaux d'ouverture
  try { ext = M.extournesOuverture({ an, faits: ouv.ouvertures ? ouv.faits : null, ouvertures: ouv.ouvertures, journauxOuverture: jo }); } catch { ext = null; }
  // réponse illisible ou module en panne : aucune extourne, dettes gardées ouvertes, panne dite dans les causes
  if (!ext || !Array.isArray(ext.od) || !Array.isArray(ext.comptes)) ext = { od: [], comptes: [{ compte: null, aux: null, ouverture: null, extourne: 0, cause: 'extourne-illisible', reglement: null }] };
  // lot dette-reglee-2 : dettes écrites au 401 par le journal de N-1, rangées avec ses cases ; leur paiement en N
  const lireDettes = async () => listeDAvant(await depot.etatLire(CLES(an - 1)[2]), an >= reglagesOuverture.premiereAnnee), dettesN1 = await lireDettes();
  const dettesAvant = dettesN1.etat === 'aucune' ? null : dettesReglees({ an, avant: dettesN1, banque: lignes, classement: jeu && jeu.lignes, verdicts, ouvertures: ouv.ouvertures, extournes: ext, regles: cfgClassement.regles });
  /** la ligne qui règle une dette n'est plus au 467 d'un gérant ; elle reste une charge déjà connue : la même dépense imprimée par le gérant est un double compte possible */
  const reglees = dettesAvant ? dettesAvant.dettes.filter((x) => dettesAvant.lignes.has(x.ligne)) : [], chargeDe = new Map(reglees.map((x) => [x.ligne, (dettesN1.dettes.find((y) => y.source === x.source) || {}).charge]));
  const classementGerants = jeu && reglees.length ? jeu.lignes.map((/** @type {any} */ u) => (u && chargeDe.has(String(u.id)) ? { ...u, type: 'dette', statut: 'classee', regle: null, pcg: chargeDe.get(String(u.id)), dette: true } : u)) : jeu && jeu.lignes;
  const cles_gerants = jg.map((j) => (j ? j.cle : null)), ger = M.ecrituresGerants({ an, comptes: cfg.intermediaires || {}, exploitant: cfg.exploitant, biensConnus, biensQuotePart: biens, jeux: Object.fromEntries(JEUX_LUS_GERANTS.map((id, i) => [id, jg[i]])), od: fin.od, classement: classementGerants, banque: lignes, lignesAvecPiece: lignesAvecPiece(jeu, verdicts), ouvertures: ouv.ouvertures, textes: relues.textes_gerants, liens: tete0.liens, pieces: relues.pieces_gerants, acquisitions: fl0 && fl0.acquisitions, attente: cfg.attente });
  // factures mensuelles de la conciergerie (lot A77L)
  const cles_conciergerie = jc.map((j) => (j ? j.cle : null)), con = M.ecrituresConciergerie({ an, comptes: cfg.intermediaires || {}, comptesPieces: cfg.comptes_pieces, biensConnus, biensQuotePart: biens, jeux: Object.fromEntries(JEUX_CONCIERGERIE.map((id, i) => [id, jc[i]])), od: fin.od, classement: jeu && jeu.lignes, banque: lignes, pieces: relues.conciergerie, piecesReliees: reliees, ouvertures: ouv.ouvertures, textes: relues.textes, dettesAvant, biensPercu: M.biensDuPercu(duPercu) });
  // TVA due sur les commissions des plateformes étrangères (lot tva-commissions-1)
  // factures des biens sans jeu (lot tva-factures-texte-2) : noms filtrés par la base, puis le texte des seules factures de la plateforme
  const shasTva = new Set(); if (typeof depot.etatNoms === 'function') for (const mot of nomsFactures(cfgTaxe.tva)) for (const x of await depot.etatNoms(CLE_TEXTE, mot)) if (nomDeFacture(x.nom, mot)) shasTva.add(String(x.cle).slice(CLE_TEXTE.length));
  const textesTva = Object.entries(await textesDe([...shasTva].sort())).map(([x, texte]) => ({ sha: x, texte }));
  const profils = cfgTaxe.taxe.autresProfils || [], ex = ap.exports, profilsLus = profils.length && !ex ? null : profils.map((/** @type {any} */ x, /** @type {number} */ i) => ({ bien: x.bien, annonce: x.annonce, faits: ex ? ex[i] : [] })), cles_tva = jt.map((j) => (j ? j.cle : null)), tvaC = M.ecrituresTvaCommissions({ an, tva: cfgTaxe.tva, jeux: Object.fromEntries(idsTva.map((id, i) => [id, jt[i]])), versements: ap.pieces, textes: textesTva, loueur: NOM_COMPLET, attendus: profils.length > 0,
    nuits: pf.jeux.nuits, reservations: pf.jeux, autresProfils: profilsLus });
  const codesDe = (/** @type {string} */ quoi, /** @type {any} */ r) => { const nb = (/** @type {string[]} */ etats) => r.familles.filter((/** @type {any} */ x) => etats.includes(x.etat)).length, refusees = nb(['refusee']), incompletes = nb(['incomplete', 'absente']);
    return [...(r.erreur ? [{ code: `${quoi}-en-erreur` }] : []), ...(refusees ? [{ code: `${quoi}-refusees`, nombre: refusees }] : []), ...(incompletes ? [{ code: `${quoi}-incompletes`, nombre: incompletes }] : [])]; };
  const codesPlat = [...codesDe('plateformes', plat), ...codesDe('autre-profil', aut), ...codesDe('gerants', ger), ...codesDe('conciergerie', con), ...codesDe('tva-commissions', tvaC)];
  const sources = { ...sourcesComparees({ cl, verdicts, choix: tete0.choix, libelles, cfgClassement, cfg, biensConnus }), releves: rl ? rl.cle : null, fec: fec ? fec.jeu : null, fec_precedent: ouv.jeu, ...(ouv.cle ? { ouverture: ouv.cle, ouverture_calcul: ouv.calcul, fec_precedent_ouverture: ouv.fecOuverture } : {}), ...(tete0.aPart ? { non_rattache_sha: sha(tete0.aPart) } : {}), ...(tete0.papiersLus ? { papiers_lus_sha: sha(tete0.papiersLus) } : {}), banque_sha: sha(lignes), pieces_sha, fin_sha: sha([fin.od, fin.codes, fin.resultat && fin.resultat.extournes]),
    prets_sig: liasse.jr ? liasse.jr.sig ?? null : null, ...(bkSuivant.cle ? { nuits_suivant: bkSuivant.cle } : {}), plateformes: pf.cles, plateformes_sha: sha(plat), autre_profil: ap.cles, autre_profil_sha: sha(aut), gerants: cles_gerants, gerants_sha: sha(ger), conciergerie: cles_conciergerie, conciergerie_sha: sha(con), tva_commissions: cles_tva, tva_commissions_sha: sha(tvaC), extournes_sha: sha(ext), config_sha: sha([cfgClassement, cfg, prets.tableaux, biens, biensConnus, CONFIG_PLATEFORMES, CONFIG_AUTRE_PROFIL, CONFIG_GERANTS, CONFIG_CONCIERGERIE, CONFIG_TVA_COMMISSIONS, CONFIG_EXTOURNES, CONFIG_PAYPAL_LIEN, jo, CONFIG_DETTES_REGLEES]), ...(dettesAvant ? { dettes_avant_sha: dettesN1.sha } : {}) };
  if (arret || !rel) return finir({ erreur: arret }, { erreur: arret }, { ok: false, code: arret });
  // lot ouverture-source-2 : source de chaque ouverture de banque, jugée sur le jeu des relevés du journal lui-même ; une lecture ratée ou une réponse illisible lève
  const relevesDAvant = await faits.jeuActif('releves', an - 1), memesJeux = Object.assign(Object.create(faits), { jeuActif: async (/** @type {string} */ n, /** @type {number} */ a) => (n !== 'releves' ? faits.jeuActif(n, a) : a === an ? rl : relevesDAvant) });
  const ouverture_banque = await M.ouvertureSourceDe(memesJeux, an, { ...(d.base ? { base: d.base } : {}), ...(d.comptesReleves ? { comptes: d.comptesReleves } : {}) });
  if (!ouverture_banque || typeof ouverture_banque.ok !== 'boolean' || !Array.isArray(ouverture_banque.comptes) || !Array.isArray(ouverture_banque.raisons)) throw new Error('source des ouvertures illisible');
  clesReleves = [rl ? rl.cle : null, relevesDAvant ? relevesDAvant.cle : null];
  Object.assign(sources, { releves_precedent: clesReleves[1], ouverture_banque_sha: sha(ouverture_banque) });
  // lot achats-decembre-carte-1 : veille de clôture (achats de carte de décembre débités en janvier), données déjà rangées, rien relu ;
  // janvier de an + 1 pas fini à Paris : rien lu (non lus) ; lecture ratée : lève (rien d'écrit) ; empreinte relue avant l'écriture
  const dettesEcrites = (dc && Array.isArray(dc.dettes) ? dc.dettes : []).filter((/** @type {any} */ x) => x && x.cle != null).map((/** @type {any} */ x) => String(x.cle));
  const lireVeille = () => (d.veilleDuJournal || veilleDuJournal)({ an, faits, lignes, clos: rl, dettesEcrites, maintenant: d.maintenant ? new Date(d.maintenant()) : new Date(),
    lirePieces: (/** @type {number} */ a) => piecesDeLAnnee(avecFaits, a, 'lmnp'), lireLiens: (/** @type {number} */ a) => depot.etatLire(`base-liens:${a}`), detteCarte: () => (d.detteCarte || detteCarteDe)(faits, an) });
  const vc = await lireVeille(), veille = vc.veille;
  veilleSig = vc.sig; Object.assign(sources, vc.sig);

  // lot factures-dites-1 : état des factures, de ce passage seulement ; son contenu (sans sa date) et le délai entrent dans les sources
  const factures = d.facturesLues ? facturesDuJournal(await d.facturesLues, { an, liensMaj, banqueMaj, maintenant: d.maintenant ? new Date(d.maintenant()) : new Date() }) : null;
  if (factures) Object.assign(sources, { factures_sha: sha(factures) });
  if (d.passage) d.passage.factures = !!factures && factures.raison === null;

  // lot A77t (étape 77, a11) : affectation du résultat de N-1 en OD du 1er janvier ; à-nouveaux écartés par le journal = calcul refait sans elle
  const journal = (/** @type {any[]} */ od, /** @type {string[]} */ lettres = [], /** @type {any[]} */ duGerant = ger.od) => journalAvecAffectation({ an, affectation: M.odAffectation({ an, ouvertures: ouv.ouvertures, exploitant: cfg.exploitant }),
    calculer: (/** @type {any[]} */ aff) => M.journalLmnp({ an, banque: lignes, classement: jeu.lignes, cfgClassement, cfg, verdicts, releves: rel.releves, soldesOuverture: rel.ouverture, soldesFin: rel.fin, ouvertures: ouv.ouvertures, od, odPlateformes: [...plat.od, ...aut.od, ...duGerant, ...con.od, ...tvaC.od, ...aff], odExtournes: ext.od, dettesAvant, causesExtournes: ext.comptes.filter((/** @type {any} */ c) => c.cause), biensQuotePart: biens, tableaux: prets.tableaux, lus: prets.lus, pieces, biensConnus, decisions: lues.ok ? lues.decisions : null, aPart, papiersLus, libelles, paypalBanque: pf.jeux['paypal-banque'], lettres, taxes: finL ? { impots: finL.impots ?? null, immeubles: finL.immeubles ?? null, avis: relues.avis, textes: relues.textes_avis } : null, veille, factures }) });
  // lot A77-b11 : immobilisations lues sur un premier journal (à-nouveaux et banque tels qu'écrits), puis dotations sans immobilisation écartées
  const j0 = journal(fin.od).j;
  if (!j0.erreur) { fin = finAnnee(liasse, an, biens, M.ecrituresFinAnnee, { ...deFin, immobilisations: immobilisationsDuJournal({ journal: j0, acquisitions: fl0 && fl0.acquisitions, an }) }); sources.fin_sha = sha([fin.od, fin.codes, fin.resultat && fin.resultat.extournes]); }
  const lettrer = (/** @type {any} */ jx) => lettrageLmnp({ an, journal: jx, comptes: cfg.intermediaires, jeux: pf.jeux, airbnbPrincipal: pf.principal, airbnbAutres: ap.exports, paypal: pf.jeux.paypal, versementsBooking: ap.pieces, conciergerie: con.familles, attente: cfg.attente, annulations: jx.annulations, classement: jeu.lignes, banque: lignes });
  // lot A77ls : virements dont le lettrage prouve le document, lus sur ce premier journal ; le journal rendu doit donner les mêmes, sinon il est refait sans eux
  // lot A77vg : virements d'un gérant pour un mois payé, avec la part des autres lots ; ils ne dépendent pas du lettrage et restent si lui tombe
  const lettres = j0.erreur ? [] : virementsLettres(lettrer(j0), j0), payes = j0.erreur ? [] : virementsGerants(ger.familles, j0), odGerants = partsReliees(ger.od, payes), virGerants = payes.map((x) => x.source);
  let rendu = j0.erreur ? { j: j0, codes: [] } : journal(fin.od, [...lettres, ...virGerants], odGerants);
  if (lettres.length && !rendu.j.erreur && canon(virementsLettres(lettrer(rendu.j), rendu.j)) !== canon(lettres)) rendu = journal(fin.od, virGerants, odGerants);
  // lot lmnp-attente-en-face-1 : la liste des paires annulées sert au lettrage seulement ; le journal rangé garde sa forme
  const { codes: codesAff } = rendu, j = { ...rendu.j };
  delete j.annulations;
  if (j.erreur) return finir({ erreur: 'journal-en-erreur', detail: j.erreur }, { erreur: 'journal-en-erreur' }, { ok: false, code: 'journal-en-erreur' });
  const fl = liasse.fr.ok && liasse.l.fin_lmnp ? liasse.l.fin_lmnp : null;
  // lot a7-part-privee-1 : part privée du bien à usage mixte contrôlée sur le journal rendu, sans écriture (famille de fin d'année + détail)
  const { detail: partPrivee, ...famillePP } = controlePartPrivee({ an, ecritures: j.ecritures, partPrivee: fl ? fl.part_privee || null : null, journalCarte: cfg.journal_carte ? cfg.journal_carte.code : null });
  Object.assign(sources, { part_privee_sha: sha([VERSION_PART_PRIVEE_CONTROLE, CONFIG_PART_PRIVEE, fl ? fl.part_privee || null : null]) });
  // lot nuits-directes-2026-1 : dès 2026, clé du bien à usage mixte depuis le jeu des nuits, calculée ou « en attente » avec ses papiers ; aucune part
  const cles_pp = clesDeLAnnee({ an, nuits: pf.jeux.nuits ? pf.jeux.nuits.valeur : null });
  if (cles_pp) Object.assign(sources, { part_privee_cles_sha: sha([VERSION_CLE_EN_ATTENTE, cles_pp]) });
  const avecPP = !!(fin.resultat && Array.isArray(fin.resultat.familles));
  if (avecPP && famillePP.etat !== 'complete') { const k = fin.codes.find((/** @type {any} */ x) => x.code === 'fin-annee-incomplete'); if (k) k.nombre += 1; else fin.codes.push({ code: 'fin-annee-incomplete', nombre: 1 }); }
  const manquantes = fl && fin.resultat ? dotationsManquantes({ an, tableau: fl.dotations, achatsLus: acquisitionsLues(fl.acquisitions, an), ecartees: fin.resultat.ecartees, refusees: j.listes && j.listes.refusees }) : null;
  // lot causes-pret-expliquees-1 : empreintes des tableaux de prêts lus, citées par les causes de prêt « mêmes montants »
  const tp = tableauxDesPrets({ tableaux: prets.tableaux, lus: prets.lus, ids: (j.prets || []).map((/** @type {any} */ p) => p && p.pret), attestations: LECTEURS_ATTESTATION });
  const c = fec ? M.comparerFec({ an, cfg, journal: j, fec: fec.lignes, causes: null, calculees: true, dotationsEcartees: manquantes, biensQuotePart: biens, tableauxPrets: tp.tableauxPrets, pieces: tp.pieces }) : { erreur: fecFaux ? 'FEC du cabinet : jeu sans document ou nombre de lignes différent' : 'fec-absent' };
  const lettrage = lettrer(rendu.j);
  const restes = avecSommesDues(restesIntermediaires(cfg.intermediaires, j.balance, [...plat.familles, ...ger.familles, ...con.familles]), { an, journal: j, jeux: pf.jeux, airbnbPrincipal: pf.principal, airbnbAutres: ap.exports, paypal: pf.jeux.paypal, classement: jeu.lignes, banque: lignes, taxeTva: ap.jeux['taxe-tva'], versementsBooking: ap.pieces, familles: [...plat.familles, ...aut.familles] }), inattendus = (/** @type {boolean} */ oui) => restes.filter((/** @type {any} */ x) => x.egal === false && JEUX_CONCIERGERIE.includes(x.famille) === oui).length;
  const superieurs = amortissementsSuperieurs(j.balance);
  const plus = [...fin.codes, ...codesAff, ...codesPlat, ...[['amortissements-superieurs', superieurs.length], ['tva-inattendue', tvaInattendue(j.ecritures, cfgTaxe.tva)], ['gerants-solde-inattendu', inattendus(false)], ['conciergerie-solde-inattendu', inattendus(true)], ['plateformes-solde-different', soldesDifferents(restes)]].filter(([, n]) => n).map(([code, nombre]) => ({ code, nombre })), ...(ouv.code ? [{ code: ouv.code }] : []), ...(fec || fecFaux ? [] : [{ code: 'fec-absent' }])];
  const code = j.raisons.some((/** @type {any} */ r) => r.code === 'moteur-faux') ? 'moteur-faux' : c.erreur && (fec || fecFaux) ? enErreur(c.erreur) : null;
  const liste = j.controles.a_prouver.length, o = liasse.fr.ok && liasse.l.fin_lmnp ? liasse.l.fin_lmnp.ouverture : null;
  // jambes à prouver déjà dans les écritures (statut, raison) : comptées seulement
  return finir({ journal: { ...j, controles: { ...j.controles, a_prouver: liste } }, controles_immobilisations: superieurs, part_privee: cles_pp ? { ...partPrivee, cles: cles_pp } : partPrivee, fin_annee: fin.resultat && { ...fin.resultat, ...(avecPP ? { familles: [...fin.resultat.familles, famillePP] } : {}), od: fin.od ? fin.od.length : null }, plateformes: { ...plat, od: plat.od.length, restes }, autre_profil: { ...aut, od: aut.od.length, ecrits: aut.ecrits.length }, gerants: { ...ger, od: ger.od.length }, conciergerie: { ...con, od: con.od.length }, tva_commissions: { ...tvaC, od: tvaC.od.length }, lettrage, ouverture: { jeu: ouv.jeu, code: ouv.code, controle: o ? { statut: o.statut ?? null, compteurs: o.compteurs ?? null } : null }, ouverture_banque, raisons: plus },
    c.erreur ? { erreur: c.erreur === 'fec-absent' ? c.erreur : enErreur(c.erreur), detail: c.erreur } : { comparaison: c },
    { ok: !code, ...(code ? { code } : {}), ecritures: j.ecritures.length, a_prouver: liste, raisons: codesPublics([...j.raisons, ...plus]),
      banque: { lignes: j.compteurs.imprimees, ecritures: j.compteurs.ecritures_banque, comptes_controles: comptesControles(j, cfg), comptes: Object.keys(cfg.comptes).length },
      fec: c.erreur ? null : { comptes: c.compteurs.comptes, egaux: c.compteurs.egaux, prouves: c.compteurs.prouves, sans_cause: c.compteurs.sans_cause, raisons: codesPublics(c.raisons) } });

  /** mêmes jeux et même liasse qu'au calcul */
  /** lot ouverture-lmnp-1 : même ouverture lue qu'au calcul (même source, même empreinte), relue juste avant l'écriture */
  async function ouvertureInchangee() {
    const l2 = await lireOuv();
    return (l2.erreur ?? null) === (lue.erreur ?? null) && l2.source === lue.source && (l2.calcul ?? null) === (lue.calcul ?? null);
  }
  /** lot ouverture-source-2 : jeux des relevés de N et N-1, relus seulement s'ils ont servi à juger les ouvertures */
  async function relevesInchanges() {
    if (!clesReleves) return true;
    return canon((await Promise.all([an, an - 1].map((a) => faits.jeuActif('releves', a)))).map((j) => (j ? j.cle : null))) === canon(clesReleves);
  }
  /** lot achats-decembre-carte-1 : veille relue (relevés, pièces et liens de an + 1, dette de carte) seulement si elle a servi */
  async function veilleInchangee() {
    if (!veilleSig) return true;
    return canon((await lireVeille()).sig) === canon(veilleSig);
  }
  async function plateformesInchangees() {
    const [l, ...js] = await Promise.all([depot.etatLire(`base-liasse:${an}`), ...[...JEUX_LUS_PLATEFORMES, ...JEUX_LUS_GERANTS, ...JEUX_CONCIERGERIE, ...ap.ids, ...idsTva].map((id) => faits.jeuActif(id, an))]);
    // jeu des nuits de l'année suivante : changé seulement s'il avait été lu
    if (bkSuivant.cle) { const s = await faits.jeuActif('nuits', an + 1); if (!s || s.cle !== bkSuivant.cle) return false; }
    return canon([l ? l.maj ?? null : null, js.map((j) => (j ? j.cle : null))]) === canon([liasse.l ? liasse.l.maj ?? null : null, [...pf.cles, ...cles_gerants, ...cles_conciergerie, ...ap.cles, ...cles_tva]]);
  }

  /** range les trois clés sous le même identifiant de calcul, puis les relit */
  async function finir(/** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ reponse) {
    // lot journal-fige-lmnp-1 : fiche relue avant toute écriture (validation arrivée pendant le calcul), puis après chacune
    const gel = await etatGelLmnp(faits, an, gel0);
    if (gel.etat === 'erreur') return illisible;
    if (gel.etat === 'ok') { const refus = refusLmnp(an, gel, a, reponse); if (refus) return refus; reponse = { ...reponse, fige: true }; }
    const ecrit = async (/** @type {boolean} */ deja) => {
      const g = await etatGelLmnp(faits, an, gel);
      if (g.etat === 'erreur') return illisible;
      const code = g.etat === 'ok' ? await remettre(g) : null;
      return code ? { ok: false, code, fige: true } : { ...reponse, ...(g.etat === 'ok' ? { fige: true } : {}), deja };
    };
    // lot dette-reglee-2 : dettes au 401 du journal rendu, pour l'exercice suivant ; rangées avec les cases, sous le même « calcul »
    const dettes_fin = a.erreur ? {} : { dettes_fin: dettesDuJournal({ an, ecritures: a.journal.ecritures, dettes: dc && Array.isArray(dc.dettes) ? dc.dettes : null }) };
    const c = a.erreur ? { erreur: a.erreur } : { ...dettes_fin, ...casesDuJournal({ journal: a.journal, regles: REGLES_CASES, cases: cfg.cases_journal || [], attente: cfg.attente,
      dotations: { case: CASE_DOTATIONS, ecartees: a.fin_annee && Array.isArray(a.fin_annee.ecartees) ? a.fin_annee.ecartees.filter((/** @type {any} */ x) => x && x.famille === 'dotations') : null, controles: a.controles_immobilisations,
        famille: a.fin_annee && Array.isArray(a.fin_annee.familles) ? a.fin_annee.familles.find((/** @type {any} */ x) => x && x.famille === 'dotations') ?? null : null } }) }, liasse_maj = liasse.fr.ok && liasse.l ? liasse.l.maj ?? null : null;
    const cles = CLES(an), calcul = sha([sources, a, b, c]), pareils = (/** @type {Map<string, any>} */ m) => cles.every((k) => { const v = m.get(k); return !!v && v.calcul === calcul; });
    if (d.passage) d.passage.calcul = calcul;
    const maj = (d.maintenant || (() => new Date().toISOString()))(), tete = { an, maj, calcul, sources }, cases = { ...tete, liasse_maj, ...c };
    const avant = await lireGroupe(depot, cles), deja = pareils(avant);
    if (deja && avant.get(cles[2]).liasse_maj === liasse_maj) return { ...reponse, deja: true };
    try { await (d.porte || porteEcriture)(); } catch { return { ok: false, code: 'ecriture-refusee' }; }
    if (deja) { try { await depot.etatEcrire(cles[2], cases); } catch { return { ok: false, code: 'ecriture-ratee' }; } return ecrit(true); }
    const tete1 = await lireTete();
    if (canon([tete1.banqueMaj, tete1.liensMaj, tete1.choix, tete1.aPart, tete1.papiersLus]) !== canon([banqueMaj, liensMaj, tete0.choix, tete0.aPart, tete0.papiersLus]) || sha(await lirePieces()) !== pieces_sha || !(await plateformesInchangees()) || !(await ouvertureInchangee()) || !(await relevesInchanges()) || (await lireDettes()).sha !== dettesN1.sha || !(await veilleInchangee())) return { ok: false, code: 'entrees-changees' };
    // écriture en plusieurs requêtes possible : la clé des cases dit d'abord « à recalculer » ; coupée ensuite, aucun ancien montant n'est rendu
    try { await depot.etatEcrire(cles[2], { an, maj, calcul: null }); await ecrireGroupe(depot, [[cles[0], { ...tete, ...a }], [cles[1], { ...tete, ...b }], [cles[2], cases]]); if (!pareils(await lireGroupe(depot, cles))) return { ok: false, code: 'ecriture-ratee' }; } catch { return { ok: false, code: 'ecriture-ratee' }; }
    return ecrit(false);
  }
}
