// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro ») : journal en partie double d'une
// entité pour l'exercice (compta/faits/journal-entite.js) rangé en jeu « journal-<e> », sur demande du robot « Journal de banque »
// (POST /api/compta?op=journalentite&entite=E&an=AAAA, compta/preuves/pieces-entite.mjs). Lit la base seulement (jeux de
// classement, relevés, ouverture rangée ou FEC de N-1, grand livre et DAT, relevé annuel contrôlé du compte rémunéré (lot C2-2c5), fiches des pièces de l'entité, lignes de banque du 1er trimestre de N+1) ;
// aucun document relu. Réponse en comptes seulement (journal public du robot) : aucun montant ni nom.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat, cleJeu, cleFin } from './_faits.js';
import { rest, comptesDe } from './_compta_journal.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { grandsLivresEnDoute } from '../compta/faits/pieces-entite.js';
import { raisonInventaireEcarte } from './_compta_faits_inventaire.js';
import { QUOI_CCA } from '../compta/faits/cca-ouverture.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe, VERSION_JOURNAL } from '../compta/faits/journal.js';
import { annuelsControles, annuelDuJeu, achatsDuJeu, ventesDuJeu, portefeuilleControle, entreesDe } from './_compta_faits_documents.js';
import { empreinteTva } from '../compta/faits/fnp-tva.js';
import { achatsJournal as achatsJournalDe } from './_compta_achats_journal.js'; // lot FCI-78-achats-1
import { depotSupabase } from './_pieces.js';
import { lireOuverture, REGLAGES } from '../compta/preuves/ouverture-lue.js';
import { aJuger, jourDuPassage } from '../compta/preuves/annee-en-cours.js';
import { etatGel, remettreValide, jugerReecriture } from '../compta/preuves/journal-fige.js';
import { controleAnouveaux, controleAnouveauxActif } from '../compta/preuves/ouverture-entite.js';
import { demandeTiers, LIMITE_TIERS } from '../compta/faits/notaire-tiers.js'; // lot chelsy-notaire-tiers-2
import { LIMITES_DON } from '../compta/faits/don-fait.js'; // lot chelsy-don-fait
import { CLE_CONTROLE_SOCIETE, traceDe } from '../compta/preuves/controle-complet.js'; // lot valider-societe-1
import { empreinteReglagesSociete } from '../compta/preuves/reglages-societe.js';
import { porteEcriture } from './_porte.js';
import { sciAJuger } from '../compta/faits/compte-sci.js'; // lot chelsy-sci-compte-2 (refus du 27/12, FAIBLE 4)
import { tvaPourJournal } from '../compta/faits/od-ca3.js'; // lot FCI-78-ca3od-2
import { chiffresSociete } from './_config.js'; // lot FCI-78-ca3od-2 : premier exercice tenu par Mon QG (jeu TVA sans objet)

const req = createRequire(import.meta.url);
/** @type {{ pieces?: Record<string, { racine: string }> }} */
const JOURNAL = req('../config/journal-entites.json'), ANNEES = req('../config/annees-jugees.json');
const CLASSEMENT = req('../config/classement-entites.json'), REGLES_LIASSE = req('../config/liasse_is.json');


/**
 * Écritures du jeu « journal-<e> », liste fermée de champs. Lot FCI-71a (étape 71) : date de pièce lue (pieceDate) gardée seulement si
 * l'écriture la porte, jamais « pieceDate: null » ajouté (contenu et clé des jeux sans date de pièce inchangés). Lot FCI-71j : pieceManque
 * ({ cas, papier }) gardé de même, seulement s'il est rempli. Fonction pure.
 * @param {any[]} ecritures écritures numérotées du journal (compta/faits/journal.js)
 */
export function ecrituresRangees(ecritures) {
  return ecritures.map((x) => ({ journal: x.journal, num: x.num, date: x.date, piece: x.piece, lib: x.lib, source: x.source, origine: x.origine, ...(x.pieceDate ? { pieceDate: x.pieceDate } : {}), ...(x.pieceManque ? { pieceManque: x.pieceManque } : {}),
    lignes: x.lignes.map((/** @type {any} */ y) => ({ compte: y.compte, aux: y.aux, debit: y.debit, credit: y.credit, statut: y.statut, raison: y.raison, lettrage: y.lettrage || null, preuve: y.preuve || null })) }));
}

/**
 * Lignes de banque d'un ou plusieurs comptes (table compta_lignes), version du lecteur de relevés en vigueur, de du à au compris ; une panne
 * de la base remonte. Lot chelsy-notaire-tiers-2 : même requête pour les paiements de N+1 et pour la banque du tiers (montants exacts, et
 * relevé, page, rang de chaque ligne pour sa preuve).
 * @param {(c: string) => Promise<any>} base @param {{ comptes: string[], du: string, au: string, montants?: number[], preuve?: boolean, limite?: number }} q
 */
async function lignesBanque(base, { comptes, du, au, montants, preuve = false, limite = 1000 }) {
  const v = encodeURIComponent(VERSION_LECTEUR);
  const r = (await base(`compta_lignes?version_lecteur=eq.${v}&compte=in.(${comptes.join(',')})${montants ? `&montant=in.(${montants.join(',')})` : ''}&date_op=gte.${du}&date_op=lte.${au}&select=id,compte,date_op,montant,libelle${preuve ? ',releve,page,rang' : ''}&order=id&limit=${limite}`)) || [];
  return r.map((/** @type {any} */ l) => ({ id: String(l.id), compte: l.compte, date: l.date_op, montant: Number(l.montant), libelle: l.libelle, ...(preuve ? { releve: l.releve, page: l.page, rang: l.rang } : {}) }));
}

/**
 * Lot chelsy-don-fait : faits « recu-don » de l'exercice lus par DÉBUT de clé (borné à od.don.max_faits), date de modification de chaque
 * fichier à sa lecture (piece_lue:<empreinte>, champ fichiers seul, clé exacte) et relevés de la version du lecteur en vigueur des comptes de
 * l'entité de l'exercice au 31/03 de N+1 (couverture). undefined sans don réglé ; faits absents : aucune autre lecture. Une panne remonte.
 * @param {(c: string) => Promise<any>} base @param {any} cfg @param {string} e entité en minuscules @param {number} an @param {string[]} comptes
 */
async function donsLus(base, cfg, e, an, comptes) {
  const D = cfg.od && cfg.od.don;
  if (!D) return undefined;
  const max = Number.isInteger(D.max_faits) && D.max_faits > 0 ? D.max_faits : 1;
  const faits = ((await base(`qg_etat?select=cle,valeur&cle=like.${encodeURIComponent(`enregistre:${e}:${an}:recu-don:`)}*&order=cle&limit=${max}`)) || []).filter((/** @type {any} */ x) => x && typeof x.cle === 'string');
  if (!faits.length) return { faits: [] };
  const emps = [...new Set(faits.map((/** @type {any} */ x) => String(x.cle).split(':').pop()).filter((/** @type {string} */ h) => /^[0-9a-f]{64}$/.test(h)))];
  /** @type {Record<string, any>} */ const pieces = {};
  for (const h of emps) {
    const r = (await base(`qg_etat?select=cle,fichiers:valeur->fichiers&cle=eq.${encodeURIComponent(`piece_lue:${h}`)}`)) || [];
    pieces[h] = r[0] && r[0].fichiers && typeof r[0].fichiers === 'object' ? r[0].fichiers : null;
  }
  const releves = comptes.length ? (await base(`compta_releves?version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}&compte=in.(${comptes.join(',')})&du=lte.${an + 1}-03-31&au=gte.${an}-01-01&select=compte,du,au&order=au&limit=${LIMITES_DON.releves}`)) || [] : [];
  return { faits, plafond: faits.length >= max, pieces, releves };
}

/** clé du fait du don rangée dans les sources du journal @param {any[]} statuts */
const donLu = (statuts) => { const s = (statuts || []).find((/** @type {any} */ x) => x && x.quoi === 'don' && typeof x.fait === 'string'); return s ? s.fait : null; };

/**
 * Lot chelsy-sci-compte-2 : FEC du cabinet des exercices od.sci.premier_fec à N-2 (jeux « fec-<e> » actifs, faits du document), pour
 * l'historique des comptes courants des SCI ; N-1 est déjà lu. Lus seulement si utile (sciAJuger : règle « pro » applicable, pas
 * d'ouverture rangée, une SCI aux parts lues) et seulement jusqu'au premier exercice manquant (arret : les plus anciens ne servent pas, la
 * chaîne des à-nouveaux y est rompue). Lecture coupée (plus de od.sci.max_fec exercices, ou nombre de faits lus différent de valeur.lignes
 * du jeu, lignes illisibles comprises) : coupe = raison ; coupeN1 = la coupe touche le FEC N-1 (à-nouveaux de N douteux : aucun
 * classement). undefined sans réglage (od.sci.regle_compte) ; jeu absent : exercice manquant (jamais une panne) ; une panne de la base remonte.
 * @param {any} faits @param {any} cfg @param {string} e @param {number} an @param {any} fe jeu FEC N-1 @param {any[]} fecN1 faits lus de N-1
 * @param {{ sci?: any, ouverture?: boolean, choix?: any[] }} [o] jeu sci de l'exercice, ouverture rangée reçue, règles (tests)
 */
export async function fecHistorique(faits, cfg, e, an, fe, fecN1, o = {}) {
  const S = cfg.od && cfg.od.sci;
  if (!S || typeof S.regle_compte !== 'string' || !S.regle_compte) return undefined;
  /** @type {Record<string, any[]>} */ const lus = {};
  /** @type {string[]} */ const cles = fe ? [fe.cle] : [];
  if (!sciAJuger({ an, cfg, sci: o.sci || null, ouverture: !!o.ouverture, ...(o.choix ? { choix: o.choix } : {}) })) return { lus, cles, coupe: null };
  const premier = Number.isInteger(S.premier_fec) ? S.premier_fec : an - 1, max = Number.isInteger(S.max_fec) && S.max_fec > 0 ? S.max_fec : 1;
  if (an - premier > max) return { lus, cles, coupe: `max_fec dépassé (${an - premier} exercices de FEC pour ${max})` };
  if (!fe || !fe.valeur || !fe.valeur.doc) return { lus, cles, coupe: null }; // FEC N-1 absent : le classement dit « solde de départ non lu »
  if (!Number.isInteger(fe.valeur.lignes) || fecN1.length !== fe.valeur.lignes) return { lus, cles, coupe: `FEC ${an - 1} : ${fecN1.length} faits lus pour ${fe.valeur.lignes} lignes du jeu`, coupeN1: true };
  for (let k = an - 2; k >= premier; k--) {
    const j = await faits.jeuActif(`fec-${e}`, k).catch(jeuPerdu);
    if (!j || !j.valeur || !j.valeur.doc) return { lus, cles, coupe: null, arret: k };
    const fs = (await faits.faitsDuDoc('fec', j.valeur.doc, { max: LIGNES_FEC_MAX })).map(([, v]) => v);
    if (!Number.isInteger(j.valeur.lignes) || fs.length !== j.valeur.lignes) return { lus, cles: [...cles, j.cle], coupe: `FEC ${k} : ${fs.length} faits lus pour ${j.valeur.lignes} lignes du jeu` };
    lus[String(k)] = fs; cles.push(j.cle);
  }
  return { lus, cles, coupe: null };
}
const LIGNES_FEC_MAX = 50000; // même plafond que api/_compta_base.js › lignesFec

/** marque de fin sans son jeu = jeu absent ; une panne de base reste une panne @param {any} x */
const jeuPerdu = (x) => { if (/: jeu .* introuvable$/.test(String(x && x.message))) return null; throw x; };

/**
 * @param {number} an @param {string} entite
 * @param {{ faits?: ReturnType<typeof creerFaits>, base?: (c: string) => Promise<any>, maintenant?: Date, lireCle?: (cle: string) => Promise<any>, premiereAnnee?: any, provisoire?: boolean, controle?: (an: number, E: string, jeux: { releves: any, classement: any }) => Promise<any>, calcul?: typeof journalEntite, range?: (cle: string) => void }} [d]
 *   lireCle : lecture d'une clé de qg_etat, null si absente ; premiereAnnee : premier exercice ouvert par la clé (tests) ;
 *   provisoire : voir demanderJournalProvisoire ; controle : passage « depuis la base », refus rendu tel quel, jours des relevés dans la réponse seulement
 */
export async function rangerJournalEntite(an, entite, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const E = String(entite || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,19}$/.test(E)) return { ok: false, erreur: 'entité illisible' };
  const cfg = journalDe(E);
  if (!cfg) return { ok: false, erreur: 'entité sans configuration du journal' };
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  // lot journal-fige-1 (e2) : un journal validé est figé ; fiche lue dès le début, avant l'ouverture et le calcul (jamais en provisoire)
  const gel = d.provisoire ? null : await gelEntite(faits, E, an, d.maintenant || new Date());
  if (gel && gel.reponse) return { ...gel.reponse, ms: Date.now() - t0 };
  // lot ouverture-societes-1 : dès la première année réglée, l'ouverture rangée en base est la seule source des à-nouveaux ; un doute = rien n'est rangé
  const lue = await lireOuverture({ an, entite: E, lire: d.lireCle || ((c) => depotSupabase().etatLire(c)), reglages: d.premiereAnnee === undefined ? REGLAGES : { ...REGLAGES, premiereAnnee: d.premiereAnnee } });
  if (lue.erreur) return { ok: false, ...(d.provisoire ? { code: lue.erreur } : {}), erreur: `ouverture : ${lue.erreur}` };
  const ouverture = lue.source === 'cle' ? lue : null;
  if (d.provisoire && !ouverture) return { ok: false, code: 'avant-premiere-annee', erreur: 'journal provisoire : ouverture prise au FEC avant la première année réglée' };
  const base = d.base || rest;
  const e = E.toLowerCase();
  const [cl, rl, fe, gl, dat, fac, not, sci, inv, jur, cc] = await Promise.all([faits.jeuActif(`classement-${e}`, an), d.controle ? faits.jeuActif(`releves-${e}`, an).catch(jeuPerdu) : faits.jeuActif(`releves-${e}`, an), faits.jeuActif(`fec-${e}`, an - 1), faits.jeuActif(`gl-${e}`, an), faits.jeuActif(`dat-${e}`, an), faits.jeuActif(`fac-${e}`, an), faits.jeuActif(`not-${e}`, an), faits.jeuActif(`sci-${e}`, an), faits.jeuActif(`inventaire-${e}`, an), faits.jeuActif(`jur-${e}`, an), cfg.od && cfg.od.sci && cfg.od.sci.cc ? faits.jeuActif(`cc-${e}`, an) : null]); // lot C2-AFF : + jur ; lot chelsy-cc-sci-3 : + cc (relevé du compte courant chez une SCI), lu seulement si od.sci.cc est réglé
  // lot VR-1 : plusieurs grands livres différents = comme s'il n'y en avait aucun, et l'inventaire tiré d'un grand livre n'est pas repris
  const doute = grandsLivresEnDoute(gl && gl.valeur), glSur = doute ? null : gl;
  const ecarte = inv && !doute ? raisonInventaireEcarte(inv.valeur, gl && gl.valeur) : null, invSur = doute || ecarte ? null : inv; // lot VR-1d
  const vu = d.controle ? await d.controle(an, E, { releves: rl, classement: cl }) : null; // lot provisoire-depuis-base-2 : sur les jeux lus ici, avant tout calcul
  if (vu && !vu.ok) return vu;
  const fec = fe && fe.valeur && fe.valeur.doc ? (await faits.faitsDuDoc('fec', fe.valeur.doc)).map(([, v]) => v) : [];
  const fecHisto = await fecHistorique(faits, cfg, e, an, fe, fec, { sci: sci && sci.valeur, ouverture: !!ouverture }); // lot chelsy-sci-compte-2
  const cite = ouverture ? await glCite(an, e, cfg, ouverture, faits) : null; // lots detail-408-ouverture-1 et cca-ouverture-1
  // lignes de banque du 1er trimestre de N+1 (paiements d'après le 31/12) des comptes de l'entité, version du lecteur en vigueur
  const comptes = comptesDe(E).map((c) => c.id);
  const suivants = comptes.length ? await lignesBanque(base, { comptes, du: `${an + 1}-01-01`, au: `${an + 1}-03-31`, limite: LIMITES_DON.suivants }) : [];
  // lot chelsy-notaire-tiers-2 : lignes de la banque du tiers qui a versé au notaire pour le compte de l'entité (même requête, version du
  // lecteur en vigueur, comptes de config, montants exacts, fenêtre de dates) et relevés jugés qui couvrent la fenêtre ; aucune requête si
  // le réglage, l'attestation ou le payeur ne le permettent (lignes null) ; réglage absent : paramètre absent (ancien comportement)
  const N = cfg.od && cfg.od.notaire, dem = N && N.banque_tiers !== undefined ? demandeTiers({ N, not: not && not.valeur, jur: jur && jur.valeur, an }) : null;
  const tiers = !N || N.banque_tiers === undefined ? undefined : !dem ? { lignes: null } : {
    lignes: await lignesBanque(base, { comptes: dem.comptes, du: dem.du, au: dem.au, montants: dem.montants, preuve: true, limite: LIMITE_TIERS }),
    releves: (await base(`compta_releves?version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}&compte=in.(${dem.comptes.join(',')})&du=lte.${dem.au}&au=gte.${dem.du}&select=compte,du,au&order=au&limit=${LIMITE_TIERS}`)) || [],
    limite: LIMITE_TIERS };
  // fiches des pièces de l'entité (lues une fois, rangées dans qg_pieces) : sous la racine de l'entité en config
  const racine = JOURNAL.pieces && JOURNAL.pieces[E] ? JOURNAL.pieces[E].racine : null;
  const fiches = racine ? ((await base(`qg_pieces?dossier=like.${encodeURIComponent(racine)}*&select=id,type_doc,fournisseur,periode,date_piece,montant_centimes,source,modifie&limit=${LIMITES_DON.fiches}`)) || []) : [];
  const dons = await donsLus(base, cfg, e, an, comptes); // lot chelsy-don-fait
  // lot C2-2c5 : relevé annuel contrôlé du compte rémunéré (entrée de documents config › od.interets_suivants.annuel), faits déjà rangés
  const idAnnuel = cfg.od && cfg.od.interets_suivants && cfg.od.interets_suivants.annuel;
  // lot FCI-164-controle-1 : tableaux des prêts (réglage emprunts) rendus par le même appel, faits déjà rangés, aucune relecture ; une panne remonte
  const reglEmprunts = Array.isArray(cfg.emprunts) && cfg.emprunts.length > 0;
  const annuels = idAnnuel || reglEmprunts ? await annuelsControles(an, E, faits) : [];
  const ann = idAnnuel ? annuels.find((x) => x.id === idAnnuel) || null : null;
  const emprunts = reglEmprunts ? empruntsLus(E, annuels) : null;
  const it = ann && ann.lecture && ann.lecture.interets;
  const epargne = ann ? { doc: ann.doc, icne: it && Number.isInteger(it.icne) ? it.icne : null, icneAu: it ? it.icneAu : null } : null;
  const ventes = cfg.ventes ? await ventesDuJeu(an, E, faits) : null; // lot FCI-B3-78a-3a
  const clotureTitres = await clotureTitresDe(base, faits, cfg, E, an); // lot FCI-34-portefeuille-1
  // lot fnp-tva-1 : factures reçues, lues seulement s'il y a un 408 d'ouverture à solder
  const T = cfg.fnp_tva, achats = T && ouverture && ouverture.lignes.some((/** @type {any} */ l) => l.compte.startsWith('408')) ? await achatsDuJeu(an, E, T.entree, (no) => !no || T.fournisseur_tva_sha256.includes(empreinteTva(no)), faits) : null;
  const achatsJournal = cfg.achats ? await achatsJournalDe(an, E, faits) : null; // lot FCI-78-achats-1 : factures d'achat lues (journal AC)
  // lot FCI-78-ca3od-2 : jeu TVA de l'exercice (lu une fois, jamais recalculé), seulement avec le réglage od.ca3
  const tva = cfg.od && cfg.od.ca3 ? await tvaDuJournal({ faits, entite: E, an, classement: cl ? cl.cle : null, premierExercice: Number((chiffresSociete(e) || /** @type {any} */ ({})).fec?.premierExercice) || null }) : null;
  // lot FCI-B3-33-1c : type de contrat lu sur chaque document d'assureur contrôlé de l'exercice (faits rangés, aucune relecture)
  const assureurs = await assureursDe(an, E, cfg, faits);
  const ecrituresGl = await ecrituresGlDe(cfg, glSur && glSur.valeur, faits); // lot FCI-B3-33-1d-2
  // lot FCI-78-br-releve-1 : relevés lus du compte de banque sans relevé lu (op relevescabinet), lus seulement en mode « releve »
  const rc = cfg.banque_cabinet && cfg.banque_cabinet.mode === 'releve' ? await faits.jeuActif(`releves-cabinet-${e}`, an) : null;
  // lot chelsy-qp-ag : faits « pv-sci » des PV listés en config (od.sci.liste[].pv[N-1]), lus par clé EXACTE (jamais un balayage)
  const clesPv = cfg.od && cfg.od.sci && cfg.od.sci.rattachement ? (cfg.od.sci.liste || []).flatMap((/** @type {any} */ s) => (s.pv && Array.isArray(s.pv[String(an - 1)]) ? s.pv[String(an - 1)] : []).map((/** @type {any} */ p) => p && p.sha256)).filter((/** @type {any} */ h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)).map((/** @type {string} */ h) => `enregistre:${e}:${an - 1}:pv-sci:${h}`) : [];
  const pvSci = clesPv.length ? [...(await faits.lire(clesPv))].map(([cle, valeur]) => ({ cle, valeur })) : [];
  // lot reprise-n1-2 : sans ouverture rangée, chaque solde de départ est jugé contre la plaquette N-1 et son texte rangés en base ; absents = à prouver
  const lN1 = ouverture ? null : await faits.jeuActif(`liasse-${e}`, an - 1);
  const repriseN1 = ouverture ? undefined : { liasse: lN1 && lN1.valeur, plaquette: await textePlaquette(lN1 && lN1.valeur, faits), libelles: Object.fromEntries(Object.entries((fe && fe.valeur && fe.valeur.totaux) || {}).map(([k, t]) => [k, t && t.lib])) };
  const r = (d.calcul || journalEntite)({ an, cfg, entite: E, pvSci, maintenant: d.maintenant || new Date(), classement: cl && cl.valeur, fec, releves: rl && rl.valeur, suivants, fiches, dat: dat && dat.valeur, epargne, gl: glSur && glSur.valeur, fac: fac && fac.valeur, not: not && not.valeur, sci: sci && sci.valeur, ...(cc ? { cc: cc.valeur } : {}), inventaire: invSur && invSur.valeur, ventes, ...(clotureTitres ? { clotureTitres } : {}), jur: jur && jur.valeur, ...(tiers !== undefined ? { tiers } : {}), ...(dons ? { dons } : {}), ...(fecHisto ? { fecHisto } : {}), assureurs, ecrituresGl, ...(rc ? { relevesCabinet: rc.valeur } : {}), ouverture, gl408: cite ? cite.e408 : undefined, gl486: cite ? cite.e486 : undefined, glOuverture: cite ? cite.toutes : undefined, achats, ...(achatsJournal ? { achatsJournal } : {}), ...(tva ? { tva } : {}), ...(repriseN1 ? { repriseN1 } : {}), ...(emprunts ? { emprunts } : {}) }); // lot FCI-B3-78a-2a-1 ; emprunts : lot FCI-164-controle-1
  // lot VR-1d : le calcul dit « absent » ; un inventaire rangé mais écarté dit sa vraie raison, dans le même point
  if (ecarte) r.statuts = r.statuts.map((/** @type {any} */ s) => (s.quoi === 'écritures d\'inventaire' ? { ...s, raison: ecarte } : s));
  const j = r.journal, c = r.comparaison;
  // lot chelsy-an-controle-1 : à-nouveaux tirés du FEC N-1 (jamais l'ouverture rangée, déjà jugée par ouvertureEntite), écrits donc renommés
  const controleOuverture = d.provisoire || ouverture || !controleAnouveauxActif(E, JOURNAL, CLASSEMENT) ? null : controleAnouveaux({ ecritures: j.ecritures, liasse: lN1 ? lN1.valeur : null, source: lN1 ? lN1.cle : null, reglesLiasse: REGLES_LIASSE });
  if (d.provisoire && !ouvertureEcrite(j, ouverture.lignes)) return { ok: false, code: 'a-nouveaux-differents', refusees: j.controles.refusees.length, erreur: 'écriture d’à-nouveaux différente de l’ouverture lue' };
  const contenu = {
    regle: `journal en partie double de l'entité : lignes de banque du jeu de classement (une écriture chacune), à-nouveaux = ${ouverture ? 'ouverture rangée en base' : 'clôture du FEC de N-1'}, OD de fin d'exercice sur valeurs lues, comparaison au grand livre du cabinet (à comparer, jamais juge)`,
    version_code: VERSION_JOURNAL, entite: E, ...(d.provisoire ? { provisoire: true } : {}),
    sources: { classement: cl ? cl.cle : null, ...(clotureTitres && clotureTitres.portefeuille.jeu ? { portefeuille: clotureTitres.portefeuille.jeu } : {}), releves: rl ? rl.cle : null, fec: fe ? fe.cle : null, ...(repriseN1 ? { liasse_n1: lN1 ? lN1.cle : null } : {}), ...(ouverture ? { ouverture: { cle: ouverture.cle, calcul: ouverture.calcul, statut: ouverture.statut, raisons: ouverture.raisons, dits: ouverture.dits } } : {}), gl: gl ? gl.cle : null, ...(rc ? { releves_cabinet: rc.cle } : {}), ...(cite ? { gl_ouverture: cite.cle } : {}), ...(achats && achats.cle ? { achats: achats.cle } : {}), ...(cfg.achats ? { achats_journal: achatsJournal && achatsJournal.cle ? achatsJournal.cle : null } : {}), ...(tva ? { tva: tva.cle || null } : {}), dat: dat ? dat.cle : null, ...(ann ? { epargne: ann.jeu } : {}), fac: fac ? fac.cle : null, not: not ? not.cle : null, sci: sci ? sci.cle : null, ...(cc ? { cc: cc.cle } : {}), inventaire: invSur ? invSur.cle : null, jur: jur ? jur.cle : null, pv_sci: pvSci.map((x) => x.cle), fiches: fiches.length, ...(donLu(r.statuts) ? { don: donLu(r.statuts) } : {}), ...(fecHisto ? { fec_historique: fecHisto.cles } : {}), suivants: suivants.length, ...(tiers && tiers.lignes ? { tiers: tiers.lignes.length } : {}) },
    ecritures: ecrituresRangees(j.ecritures),
    preuves_lignes: true, // lot e48-calc : preuve de chaque ligne gardée (preuve pièce + banque de chaque case, compta/preuves/preuve-case.js) ; absent = ancien rangement
    balance: j.balance, auxiliaires: j.auxiliaires, controles: j.controles, statuts: doute ? [...r.statuts, { quoi: 'grand livre du cabinet', statut: 'a-prouver', raison: doute, comptes: [] }] : r.statuts, comparaison: d.provisoire ? null : c,
    ...(controleOuverture ? { controle_ouverture: controleOuverture } : {}),
    ...(Array.isArray(j.lignes_sans_releve) ? { lignes_sans_releve: j.lignes_sans_releve } : {}), // lot FCI-78-br-releve-1 : lignes du compte de banque sans relevé lu, listées à part
    ...(Array.isArray(r.comptes_sci) ? { comptes_sci: r.comptes_sci } : {}) // lot chelsy-sci-compte-2 : compte courant de chaque SCI (choisi ou du cabinet)
  };
  const mot = d.provisoire ? `journal-provisoire-${e}` : `journal-${e}`; // provisoire : jeu à part, aucun lecteur du journal ne le trouve
  const jeu = /** @type {[string, any]} */ ([cleJeu(mot, an, contenu), contenu]);
  if (d.provisoire) {
    const actif = await faits.jeuActif(mot, an);
    const deja = !!actif && actif.cle === jeu[0];
    const ecrites = deja ? 0 : (await faits.ajouter([jeu, [cleFin(mot, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_JOURNAL, ecritures: j.ecritures.length }]])).ecrites;
    return { deja, ecrites, ...reponseProvisoire(j, cfg, !!(cl && cl.valeur), r.statuts), ...(vu ? { releves: vu.releves } : {}), ms: Date.now() - t0 };
  }
  // lot journal-fige-1 : fiche relue juste avant l'écriture (une validation a pu arriver pendant le calcul)
  const gel2 = await gelEntite(faits, E, an, d.maintenant || new Date(), jeu, cfg);
  if (gel2 && gel2.reponse) return { ...gel2.reponse, ms: Date.now() - t0 };
  const actif = await faits.jeuActif(mot, an);
  const deja = !!actif && actif.cle === jeu[0];
  const ecrites = deja ? 0 : (await faits.ajouter([jeu, [cleFin(mot, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_JOURNAL, ecritures: j.ecritures.length }]])).ecrites;
  // relue après l'écriture : une fiche apparue entre-temps sur un autre jeu remet le jeu validé actif
  const gel3 = await gelEntite(faits, E, an, d.maintenant || new Date(), jeu, cfg, true);
  if (gel3 && gel3.reponse) return { ...gel3.reponse, ms: Date.now() - t0 };
  if (d.range) d.range(jeu[0]); // lot valider-societe-1 : clé du jeu rangé par CE passage, pour sa trace
  return { ...reponseJournal(contenu, cfg), deja, ecrites, ms: Date.now() - t0 };
}

/**
 * Lot FCI-164-controle-1 : entrée du contrôle du restant dû (compta/preuves/restant-du-entite.js › controleEmprunts) : prêts du classement de
 * l'entité (config/classement-entites.json › prets, ids seulement) et chaque entrée rendue par annuelsControles avec la couverture de son
 * entrée de documents (le contrôle n'admet qu'un tableau à couverture contrat). Fonction pure.
 * @param {string} E entité @param {any[]} annuels sortie d'annuelsControles
 * @returns {{ prets: string[], tableaux: { id: string, couverture: string | null, jeu: string | null, doc: string | null, lecture: any }[] }}
 */
export function empruntsLus(E, annuels) {
  const ent = CLASSEMENT.entites && CLASSEMENT.entites[E], couv = new Map(entreesDe(E).map((/** @type {any} */ x) => [x.id, x.couverture]));
  return { prets: (ent && Array.isArray(ent.prets) ? ent.prets : []).map((/** @type {any} */ p) => String(p.id)),
    tableaux: (annuels || []).map((/** @type {any} */ x) => ({ id: x.id, couverture: couv.get(x.id) || null, jeu: x.jeu || null, doc: x.doc || null, lecture: x.lecture || null })) };
}

/**
 * Lot FCI-34-portefeuille-1 : données du contrôle de clôture des titres (compta/faits/journal-entite.js › clotureTitres), seulement avec le
 * réglage od.inventaire.titres.cloture : relevé de portefeuille de l'exercice (faits rangés, portefeuilleControle, aucune relecture du PDF),
 * historique des titres de N et de N+1 (annuelDuJeu, jeu de l'exercice N, faits rangés), lignes du compte espèces titres (date d'opération) et relevés
 * chargés de ce compte du 01/01/N+1 au 31/12/N + delai_jours (version du lecteur en vigueur). undefined sans réglage ; une panne remonte.
 * @param {(c: string) => Promise<any>} base @param {any} faits @param {any} cfg @param {string} E @param {number} an
 */
async function clotureTitresDe(base, faits, cfg, E, an) {
  const T = cfg.od && cfg.od.inventaire && cfg.od.inventaire.titres, C = T && T.cloture;
  if (!C) return undefined;
  const portefeuille = await portefeuilleControle(an, E, String(C.entree), faits);
  // historique de N+1 : document de l'année N+1 du jeu de l'exercice N (aucun jeu d'un autre exercice lu)
  const histo = async (/** @type {number} */ a) => { const x = await annuelDuJeu(an, E, String(C.historique), faits, a); return x ? { lu: true, luLe: x.lecture.luLe, operations: x.lecture.operations.map((/** @type {any} */ o) => ({ cle: o.cle, date: o.date, type: o.type })) } : { lu: false, operations: [] }; };
  const n = C.delai_jours, ok = Number.isInteger(n) && n >= 0 && n <= 366;
  const du = `${an + 1}-01-01`, au = ok ? new Date(Date.parse(`${an}-12-31T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10) : du;
  const banque = ok && n > 0 ? {
    lignes: await lignesBanque(base, { comptes: [String(T.banque)], du, au }),
    releves: (await base(`compta_releves?version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}&compte=eq.${encodeURIComponent(String(T.banque))}&du=lte.${au}&au=gte.${du}&select=du,au&order=au&limit=1000`)) || []
  } : { lignes: [], releves: [] };
  return { portefeuille, historique: await histo(an), suivant: await histo(an + 1), banque };
}

/**
 * Lot reprise-n1-2 : texte rangé de la seule plaquette N-1 lue (texte-piece:<empreinte>) ; null = jeu ou texte absent, ou plusieurs documents.
 * Exporté (lot plaquette-n1-texte-1) pour le test de bout en bout : texte rangé par rangerPiecesEntite, relu ici.
 * @param {any} liasse jeu de la plaquette N-1 @param {any} faits
 */
export async function textePlaquette(liasse, faits) {
  const m = liasse && Array.isArray(liasse.docs) && liasse.docs.length === 1 ? /^doc:([0-9a-f]{64}):/.exec(String(liasse.docs[0])) : null;
  if (!m) return null;
  const cle = `texte-piece:${m[1]}`, v = (await faits.lire([cle])).get(cle);
  return v ? { sha: m[1], texte: v.texte, complet: v.complet, tronque: v.tronque } : null;
}

/**
 * Réponse du robot pour un journal rangé (comptes seulement, aucun montant ni nom), tirée du contenu du jeu.
 * @param {any} k contenu du jeu « journal-<e> » @param {any} cfg
 */
export function reponseJournal(k, cfg) {
  const j = k, c = k.comparaison;
  return {
    ok: true, ecritures: j.ecritures.length, lignesBanque: j.controles.lignes_banque.ecritures, lignesAttendues: j.controles.lignes_banque.attendu,
    equilibre: j.controles.equilibre, soldes: j.controles.soldes_banque.length, soldesEgaux: j.controles.soldes_banque.filter((/** @type {any} */ s) => s.egal).length,
    ...(j.controles.ventes ? { ventes: j.controles.ventes } : {}),
    ...(j.controles.arretes ? { arretes: { total: j.controles.arretes.total, controles: j.controles.arretes.controles, egaux: j.controles.arretes.egaux, nonControles: j.controles.arretes.non_controles.length } } : {}),
    refusees: j.controles.refusees.length, aProuver: j.controles.a_prouver.length, ...(Number.isInteger(j.controles.repris) ? { repris: j.controles.repris } : {}), comptes: c.lignes.length, egaux: c.egaux, ecarts: c.ecarts, sansCause: c.sansCause,
    // chaque compte de banque suivi a son solde prouvé (aucun relevé = contrôle vide, jamais vert)
    // lot FCI-B3-78a-1a : mode « a-comparer » (entité dont l'action 33 n'est pas faite) : écarts sans cause et virement interne non soldé
    // (ses jambes sont « à prouver ») comptés mais non bloquants ; le reste des contrôles reste bloquant
    controlesOk: controlesOk(j.controles, c, cfg),
    // lot chelsy-an-controle-1 : nombres seuls (journal public du robot) ; jamais bloquant ici (copie du cabinet, pas une panne)
    ...(k.controle_ouverture ? { controleOuverture: { lue: k.controle_ouverture.lue, statut: k.controle_ouverture.statut, ...['egales', 'zero', 'ecarts', 'nonLues', 'nonComparees'].reduce((o, n) => ({ ...o, [n]: k.controle_ouverture.compteurs[n] || 0 }), {}), sansCase: k.controle_ouverture.comptes_sans_case.length } } : {})
  };
}

/**
 * Lot journal-fige-1 : gel d'un journal validé. Sans fiche : null (rangement inchangé). Fiche illisible, jeu validé absent ou modifié :
 * réponse en erreur, rien d'écrit. Jeu actif autre que le validé : remis actif (ajout seul), réponse en erreur. Avec un nouveau calcul :
 * même jeu ou mêmes écritures = rien d'écrit, accepté ; sinon réécriture refusée (ok, contrôles faux, nombres du journal validé).
 * @param {any} faits @param {string} E @param {number} an @param {Date} maintenant @param {[string, any]} [jeu] nouveau calcul
 * @param {any} [cfg] @param {boolean} [apres] relecture après l'écriture
 * @returns {Promise<{ reponse: any } | null>}
 */
async function gelEntite(faits, E, an, maintenant, jeu, cfg, apres = false) {
  const g = await etatGel(faits, E, an);
  if (g.etat === 'absente') return null;
  if (g.etat === 'erreur') return { reponse: { ok: false, fige: true, erreur: g.erreur } };
  if (apres && jeu && g.fiche.cle === jeu[0]) return null;
  const remis = await remettreValide(faits, E, an, g, maintenant);
  if (remis === 'futur') return { reponse: { ok: false, fige: true, erreur: 'dernière fin du journal dans le futur' } };
  if (remis === 'ecrit') return { reponse: { ok: false, fige: true, erreur: 'journal validé remis en place' } };
  if (!jeu || apres) return null;
  const r = jugerReecriture(an, g, jeu[0], jeu[1]);
  // lot chelsy-an-controle-1 : journal figé = contrôle des à-nouveaux du jeu validé seulement ; un nouveau contrôle n'est pas rangé, donc jamais rendu
  if (!r.refuse) {
    const vu = r.identique ? g.valide : { ...jeu[1], controle_ouverture: g.valide && g.valide.controle_ouverture };
    const nonRefait = !r.identique && !!jeu[1].controle_ouverture;
    return { reponse: { ...reponseJournal(vu, cfg), ...(nonRefait ? { controleNonRefait: true } : {}), deja: true, fige: true, ecrites: 0 } };
  }
  return { reponse: { ...reponseJournal(g.valide, cfg), controlesOk: false, deja: false, fige: true, refuse: true, reecriture: r.nombres, ecrites: 0 } };
}

/**
 * Lot detail-408-ouverture-1 : écritures du 408 du grand livre de N-1 cité par l'ouverture rangée (jeu lu par sa clé exacte, jamais le plus
 * récent), refus de lecture compris. null = pas lu : société sans réglage de 408, aucun 408 à l'ouverture, clé absente ou d'un autre exercice.
 * Lot cca-ouverture-1 : même lecture pour un 486 réglé. e408 : écritures du 408 ; e486 : toutes les lignes, la pièce entière d'un 486 est
 * nécessaire ; absents sans objet ; null = jeu ou document absent, ou ligne d'un autre texte : aucun détail plutôt qu'une liste partielle.
 * @param {number} an @param {string} e @param {any} cfg @param {any} ouverture @param {any} faits
 * Lot fnp-tva-1 : toutes : mêmes lignes pour un 408 à solder avec sa TVA.
 * @returns {Promise<{ cle: string, e408?: any[] | null, e486?: any[] | null, toutes?: any[] | null } | null>}
 */
async function glCite(an, e, cfg, ouverture, faits) {
  const cle = ouverture.gl, od = cfg.od || {}, a = (/** @type {(c: string) => boolean} */ f) => ouverture.lignes.some((/** @type {any} */ l) => f(l.compte));
  const v408 = !!od.fnp && a((c) => c.startsWith('408')), v486 = a((c) => c.startsWith('486') && (od.cca || []).includes(c));
  const vTva = !!cfg.fnp_tva && a((c) => c.startsWith('408'));
  if (!(v408 || v486 || vTva) || !new RegExp(`^jeu:gl-${e}:${an - 1}:[0-9a-f]{64}$`).test(String(cle))) return null;
  const rend = (/** @type {any[] | null} */ q, /** @type {any[] | null} */ t) => ({ cle, ...(v408 ? { e408: q } : {}), ...(v486 ? { e486: t } : {}), ...(vTva ? { toutes: t } : {}) });
  const jeu = (await faits.lire([cle])).get(cle), docs = jeu && Array.isArray(jeu.docs) && jeu.docs.length ? jeu.docs : null;
  if (!docs || grandsLivresEnDoute(jeu)) return rend(null, null); // lot robot-dit-ouverture-1 : plusieurs grands livres, aucun ne fait foi
  const lus = await faits.lire(docs), reprise = cfg.reprise || {}, /** @type {any[]} */ lignes = [];
  for (const doc of docs) {
    const dv = lus.get(doc);
    if (!dv) return rend(null, null);
    for (const [, v] of await faits.faitsDuDoc('gl', doc)) {
      const c = v.champs;
      if (c && c.etiquette === 'ecriture') lignes.push({ autre: v.texte_sha !== dv.texte_sha, l: { compte: String(v.reference || ''), date: v.date || null, debit: c.debit, credit: c.credit, libelle: v.libelle_imprime || null, piece: c.piece || null, journal: c.journal || null, refus: !!c.refus } });
    }
  }
  const garder = (/** @type {any[]} */ t) => (t.some((x) => x.autre) ? null : t.map((x) => x.l));
  // refus sans compte lu : peut-être un 408
  return rend(garder(lignes.filter(({ l }) => !l.compte || l.compte.startsWith('408') || String(reprise[l.compte] || '').startsWith('408'))), garder(lignes));
}

/** l'unique écriture d'à-nouveaux est l'ouverture lue, ligne par ligne @param {any} j @param {any[]} lignes */
export function ouvertureEcrite(j, lignes) {
  const an = j.ecritures.filter((/** @type {any} */ x) => x.origine === 'ouverture'), dit = (/** @type {any[]} */ l) => JSON.stringify(l.map((y) => [y.compte, y.aux || null, y.debit, y.credit]));
  return an.length === 1 && dit(an[0].lignes) === dit(lignes);
}

/** @param {any} j journal construit @param {any} cfg @param {boolean} classees lignes de banque classées : sinon ni solde ni arrêté n'est jugé
 * @param {any[]} [statuts] statuts du calcul : un par compte 486 d'ouverture non repris (lot robot-dit-ouverture-1) ; absents = nombre pas rendu */
export function reponseProvisoire(j, cfg, classees, statuts) {
  const k = j.controles, de = (/** @type {(x: any) => boolean} */ f) => j.ecritures.filter(f).length, extourne = (/** @type {any} */ x) => String(x.source).startsWith('extourne-');
  const base = k.equilibre && k.refusees.length === 0 && k.lignes_banque.attendu === k.lignes_banque.ecritures;
  return { ok: true, provisoire: true, classees, ecritures: j.ecritures.length, extournes: de(extourne), papiers: de((x) => x.origine !== 'ouverture' && x.origine !== 'banque' && !extourne(x)),
    lignesBanque: k.lignes_banque.ecritures, lignesAttendues: k.lignes_banque.attendu, equilibre: k.equilibre, refusees: k.refusees.length, aProuver: k.a_prouver.length,
    ...(statuts ? { ouverts486: statuts.filter((x) => x.quoi === QUOI_CCA).length } : {}),
    ...(classees ? { soldes: k.soldes_banque.length, soldesEgaux: k.soldes_banque.filter((/** @type {any} */ s) => s.egal).length, comptesSuivis: Object.keys(cfg.comptes || {}).length,
      arretesFaux: k.arretes ? k.arretes.ecarts.length : 0, virementsSoldes: k.virement_interne_solde === 0 } : {}),
    // mêmes contrôles que le journal définitif, sauf la comparaison au grand livre (pas encore reçu)
    controlesOk: base && (!classees || controlesOk(k, { absent: false, sansCause: 0 }, cfg)) };
}

/** Exercice à juger au vrai jour (jamais le jour simulé d'un essai). @param {number} an @param {{ jour?: string, annees?: any }} d */
const juge = (an, d) => aJuger(an, d.jour || jourDuPassage(), d.annees || ANNEES);

/**
 * op=journalentite : journal définitif, refusé tant que l'exercice n'est pas à juger (lot journal-provisoire-1 : un robot lancé avec un jour
 * simulé rangerait sinon un vrai journal d'un exercice en cours).
 * @param {number} an @param {string} entite @param {any} [d]
 */
export async function demanderJournal(an, entite, d = {}) {
  if (Number.isInteger(an) && !juge(an, d)) return { ok: false, code: 'exercice-pas-a-juger', erreur: 'exercice pas encore à juger : journal provisoire seulement' };
  return tracer(an, entite, d);
}

/**
 * Lot valider-societe-1 : passage complet = trace du calcul (compta/preuves/controle-complet.js), à l'heure du début ; annulée avant le
 * calcul, bonne seulement après une réponse « ok » non figée. Une année validée, ou une fiche de validation non lue : trace ni annulée ni
 * écrite. Aucune faute de trace ne change le résultat du journal : « verifie » dit seulement si elle est gardée.
 * @param {number} an @param {string} entite @param {any} d depot, porte, reglages, horloge : remplacés par les tests
 */
async function tracer(an, entite, d) {
  const E = String(entite || '').toUpperCase(), le = (d.horloge || (() => new Date()))().toISOString(), faits = d.faits || creerFaits(stockageQgEtat());
  let libre = false; try { libre = !!journalDe(E) && Number.isInteger(an) && (await etatGel(faits, E, an)).etat === 'absente'; } catch { /* le calcul le dira */ }
  if (!libre) return rangerJournalEntite(an, entite, { ...d, faits });
  const ecrire = async (/** @type {string | null} */ calcul) => {
    try { const reglages = (d.reglages || empreinteReglagesSociete)(E), depot = d.depot || depotSupabase(); await (d.porte || porteEcriture)(); await depot.etatEcrire(CLE_CONTROLE_SOCIETE(E, an), { ...traceDe(an, calcul, le), reglages }); return true; } catch { return false; }
  };
  /** @type {string | null} */ let cle = null;
  const annulee = await ecrire(null);
  try {
    const r = await rangerJournalEntite(an, entite, { ...d, faits, range: (/** @type {string} */ c) => { cle = c; } });
    if (r.ok === true && !r.fige && cle) return { ...r, verifie: await ecrire(cle) };
    if (!annulee && !r.fige) await ecrire(null);
    return r.fige ? r : { ...r, verifie: false };
  } catch (x) { if (!annulee) await ecrire(null); throw x; }
}

/**
 * op=journalprovisoire (lot journal-provisoire-1, étape 66c) : exercice commencé et pas encore à juger ; même calcul, parti de l'ouverture rangée
 * en base, rangé à part (« journal-provisoire-<e> »). Opération à part : une appli plus ancienne la refuse, un paramètre serait ignoré.
 * @param {number} an @param {string} entite @param {any} [d]
 */
export async function demanderJournalProvisoire(an, entite, d = {}) {
  const jour = d.jour || jourDuPassage();
  if (!Number.isInteger(an) || an < 2000) return { ok: false, code: 'annee-illisible', erreur: 'année illisible' };
  if (juge(an, d)) return { ok: false, code: 'exercice-a-juger', erreur: 'exercice à juger : journal définitif seulement' };
  if (an > Number(jour.slice(0, 4))) return { ok: false, code: 'exercice-pas-commence', erreur: 'exercice pas encore commencé' };
  const r = await rangerJournalEntite(an, entite, { ...d, provisoire: true });
  // ouverture absente : normal tant que l'exercice d'avant n'est pas à juger, une panne ensuite
  return r.code === 'ouverture-absente' ? { ...r, attendue: juge(an - 1, d) } : r;
}

/**
 * Lot FCI-B3-78a-1a : contrôles bloquants du journal d'une entité (robot rouge s'ils sont faux).
 * @param {any} k contrôles du journal @param {any} c comparaison au grand livre @param {any} cfg
 */
export function controlesOk(k, c, cfg) {
  const soldes = k.soldes_banque.length === Object.keys(cfg.comptes || {}).length;
  // lot FCI-B3-78a-2c : un arrêté de relevé faux est bloquant, aussi en « a-comparer » (contrôle absent sans l'option)
  if (k.arretes && k.arretes.ecarts.length) return false;
  if (cfg.comparaison !== 'a-comparer') return k.ok && !c.absent && c.sansCause === 0 && soldes;
  return k.equilibre && k.lignes_banque.attendu === k.lignes_banque.ecritures && k.soldes_banque.every((/** @type {any} */ s) => s.egal) && k.refusees.length === 0 && !c.absent && soldes;
}

/**
 * Lot FCI-B3-33-1c : type de contrat imprimé de chaque document d'assureur contrôlé de l'exercice (doc → « retraite » | « prevoyance »),
 * seulement si une règle compte_libelle de l'entité a l'option natures ; sinon null (journal inchangé).
 * @param {number} an @param {string} E @param {any} cfg @param {any} faits
 * @returns {Promise<Record<string, string> | null>}
 */
export async function assureursDe(an, E, cfg, faits) {
  const regles = Array.isArray(cfg && cfg.compte_libelle) ? cfg.compte_libelle : [cfg && cfg.compte_libelle];
  if (!regles.some((/** @type {any} */ t) => t && t.natures)) return null;
  /** @type {Record<string, string>} */ const out = {};
  for (const x of await annuelsControles(an, E, faits)) for (const d of /** @type {any[]} */ (x.docs || [])) if (d && d.doc && d.lecture && typeof d.lecture.nature === 'string') out[d.doc] = d.lecture.nature;
  return out;
}

/**
 * Lot FCI-B3-33-1d-2 : écritures du grand livre du cabinet lues (faits « ecriture » de chaque document du jeu, texte en vigueur, refus
 * exclus), seulement si l'option ouverture.an_solde_nul ou banque_cabinet (lot FCI-B3-34-8) est réglée ; sinon null (aucune lecture, journal inchangé).
 * Lot FCI-32-od-3 : option { tous: true } = lecture sans la condition de config (TVA du cabinet) ; { piece: true } = champ piece
 * (champs.piece du fait) en plus. Sans option, sortie inchangée.
 * @param {any} cfg @param {any} glJeu @param {any} faits @param {{ tous?: boolean, piece?: boolean }} [opt]
 * @returns {Promise<{ compte: string, journal: string | null, date: string | null, debit: number, credit: number, piece?: string | null }[] | null>}
 */
export async function ecrituresGlDe(cfg, glJeu, faits, opt = {}) {
  if (!opt.tous && (!cfg || !((cfg.ouverture && cfg.ouverture.an_solde_nul === true) || cfg.banque_cabinet))) return null; // + lot FCI-B3-34-8
  if (!glJeu || !Array.isArray(glJeu.docs)) return null;
  /** @type {{ compte: string, journal: string | null, date: string | null, debit: number, credit: number, piece?: string | null }[]} */ const out = [];
  const docs = await faits.lire(glJeu.docs);
  for (const doc of glJeu.docs) {
    const dv = docs.get(doc);
    if (!dv) return null; // document du jeu introuvable : aucune écriture plutôt qu'une liste partielle
    for (const [, v] of await faits.faitsDuDoc('gl', doc)) {
      if (v.texte_sha !== dv.texte_sha || !v.champs || v.champs.etiquette !== 'ecriture' || v.champs.refus) continue;
      out.push({ compte: String(v.reference), journal: v.champs.journal || null, date: v.date || null, debit: Number(v.champs.debit) || 0, credit: Number(v.champs.credit) || 0, ...(opt.piece ? { piece: v.champs.piece ? String(v.champs.piece) : null } : {}) });
    }
  }
  return out;
}

/**
 * lot FCI-78-ca3od-2 : état du jeu TVA « tva-<entité> » pour le journal (compta/faits/od-ca3.js › tvaPourJournal) ; exercice tenu par Mon QG :
 * « sans-objet » ; panne de la base (saturée, muette) : « illisible », jamais une OD
 * @param {{ faits: { jeuActif: (nom: string, an: number) => Promise<any> }, entite: string, an: number, classement: string | null, premierExercice: number | null }} p
 */
export async function tvaDuJournal({ faits, entite, an, classement, premierExercice }) {
  if (Number.isInteger(premierExercice) && an >= /** @type {number} */ (premierExercice)) return { etat: 'sans-objet', raison: 'exercice tenu par Mon QG : TVA calculée par api/_compta_tva_ventes.js' };
  let jeu;
  try { jeu = await faits.jeuActif(`tva-${String(entite).toLowerCase()}`, an); } catch { return { etat: 'illisible', raison: 'lecture du jeu TVA en erreur (base muette ou saturée)' }; }
  return tvaPourJournal(jeu, classement);
}
