// Lot A77j (action 77, 23/12/2026) : comptes rendus des gérants (loyers, honoraires, dépenses) dans le journal LMNP, contre leur compte 467.
// Règle : config/decisions-compta.json › lmnp-gerant-brut. Libellés : config/journal-gerants.json (liste fermée). Fonctions pures, centimes.
//  - lignes d'un jeu « gerant » recopiées, jamais recalculées ; montant signé = crédit − débit du compte rendu (+ : dû au propriétaire) ;
//  - le loyer n'est écrit que si sa nature est lue : lignes « détail » placées avant leur total, ou lignes « pour mémoire » du mois, au centime ;
//  - nature non lue, travaux, double compte non exclu : rien d'écrit, ligne listée dans « ecartees » avec sa raison ; avec le compte d'attente
//    du réglage (lot d6-gerant-havre-1) : écrite contre lui, à prouver, listée dans « attente » ;
//  - dépense sans nature dans son libellé : écrite seulement par un lien rangé, achat au bilan ou facture reliée (lot A26j-11, journal-gerants-pieces.js) ;
//  - gérant à récapitulatif : lignes d'un mois payé en banque au centime « reliée » (lot A26j-4, journal-gerants-mois.js) ;
//  - gérant sans récapitulatif : virements imprimés reliés à la banque, honoraires des mois soldés « reliée » (lot A77lh, journal-gerants-solde.js) ;
//  - chaque ligne de recette ou de dépense finit dans une seule case : écrite, partagée, compensée, déjà au 467 ou écartée.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { VERSION_GERANT } from '../faits/gerant.js';
import { CONFIG_CAUSES, DOCUMENT_INCONNU, causesDe } from './causes.js';
import { partsAutresLots } from './journal-gerants-lots.js';
import { RESERVE_REFACTURE, depensesReliees, refacturations } from './journal-gerants-pieces.js';
import { doutesCharge, doutesLoyer, moisPayes } from './journal-gerants-mois.js';
import { dernierMoisSolde, honorairesJustes, tvaJuste, virementsRelies } from './journal-gerants-solde.js';
import { RESERVE_OUVERTURE, ouvertureGerant, ouvertureRegleeAvant } from './journal-gerants-ouverture.js';
import { compteLoyer, finDeMois, motifDe } from './journal-plateformes.js';
import { net } from './joindre.js';
import { dateOk } from './ligne-fec.js';
import { dateDuPapier, empreintesDocs, nomDuBien, pieceDite, placeDuFait } from './piece-ecriture.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/journal-gerants.json'), SOURCES = req('../../config/intermediaires.json').sources, REGLES = req('../../config/classement.json').regles;
// lot A77n : écritures au journal des intermédiaires (code et libellé lus à un seul endroit)
const PG = req('../../config/journal-entites.json').lmnp.journal_intermediaires;
// lot d6-gerant-havre-1 : compte d'attente, une seule source (le réglage) ; l'appelant le passe pour l'activer
const ATTENTE = req('../../config/journal-entites.json').lmnp.attente;
export const VERSION_JOURNAL_GERANTS = 'journal-gerants-16'; // lot dates-papiers-2 : date imprimée du papier (16) ; lot soldes-tiers-1 : fait « ouverture_reglee_avant » (15) ; lot intermediaires-papier-1 : fait « ouverture_reprise » ; lot d6-ouverture-havre-2 : pièce de l'ouverture au niveau du document ; lot d6-ouverture-havre-1 : ouverture du 467 au 1er janvier ; lot d6-gerant-havre-1 : lignes de nature non lue au compte d'attente
export const JEUX_GERANTS = Object.freeze(Object.keys(CFG.gerants));
/** jeux à lire : comptes rendus, puis récapitulatifs des virements (lot A77k) */
export const JEUX_LUS_GERANTS = Object.freeze([...JEUX_GERANTS, ...JEUX_GERANTS.flatMap((id) => (CFG.gerants[id].recapitulatif ? [CFG.gerants[id].recapitulatif.jeu] : []))]);
/** règles de classement d'un virement du gérant : leurs lignes de banque sont à son 467 */
const reglesDe = (/** @type {string} */ id) => new Set(REGLES.filter((/** @type {any} */ r) => r.categorie && r.categorie.source === id).map((/** @type {any} */ r) => r.id));
/** part de la configuration qui décide des écritures (son empreinte va dans les sources du journal) */
export const CONFIG_GERANTS = [CFG, SOURCES.filter((/** @type {any} */ s) => JEUX_LUS_GERANTS.includes(s.id)), JEUX_GERANTS.map((id) => [...reglesDe(id)]), CONFIG_CAUSES, ATTENTE, PG.code, PG.lib];
/** documents dont le texte gardé donne la page et la ligne @param {any[]} jeux */
export const empreintesGerants = (jeux) => empreintesDocs(jeux);

const re = (/** @type {string} */ x) => new RegExp(x);
const LOYER = re(CFG.loyer), LOYER_EXCLUS = re(CFG.loyer_exclus), TOTAL = re(CFG.total), TVA = re(CFG.tva), TRAVAUX = re(CFG.travaux), TAXE = re(CFG.taxe_payee), ACOMPTE = re(CFG.acompte_proprietaire);
const COMPTE = Object.fromEntries(Object.entries(CFG.compte).map(([k, v]) => [k, re(/** @type {string} */ (v))]));
const NATURES = CFG.natures.map((/** @type {any} */ n) => ({ ...n, motif: n.motif && re(n.motif), exclus: n.exclus && re(n.exclus) }));
const IGNORES = new Set([...CFG.appel.syndics, ...CFG.appel.mots]);

const VIR = 'compte rendu du gérant, virement à rapprocher de la banque', EN_ATTENTE = 'lignes au compte d\'attente : nature à lire sur la pièce';
const LOYER_ECRIT = 'loyer', REFACTURE = 'charge refacturée au locataire', TVA_ECRITE = 'TVA sur honoraires', GESTION = 'gestion';
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const somme = (/** @type {any[]} */ l, /** @type {(x: any) => number} */ f) => l.reduce((s, x) => s + f(x), 0);
const signe = (/** @type {any} */ l) => (l.sens === 'credit' ? l.montant : -l.montant);
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
/** libellé comparable, sans la date imprimée en tête */
const libelle = (/** @type {any} */ l) => net(l.libelle).replace(/^\d\d \d\d \d{4} /, '');
const jourDe = (/** @type {any} */ l) => (dateOk(l.date) ? l.date : finDeMois(l.periode));

/** année écrite dans un libellé, ou null @param {string} t */
const anneeDe = (t) => (/\b(20\d\d)\b/.exec(t) || [])[1] || null;

/** nature d'une dépense, ou null ; un appel de fonds n'est courant que si aucun mot ne reste @param {string} t */
function natureDe(t) {
  if (TRAVAUX.test(t)) return null; // travaux et honoraires qui s'y rattachent : jamais une charge courante
  return NATURES.find((/** @type {any} */ n) => (n.appel
    ? ` ${t} `.includes(` ${CFG.appel.expression} `) && ` ${t} `.replace(` ${CFG.appel.expression} `, ' ').split(' ').every((m) => !m || /^\d+$/.test(m) || IGNORES.has(m))
    : n.motif.test(t) && !(n.exclus && n.exclus.test(t)))) || null;
}

/** TVA des honoraires écrits juste avant : même montant de base ou même libellé imprimé, et moins que les honoraires
 * @param {string} t @param {number} montant @param {{ nature: any, montant: number, libelle: string } | null} avant */
function tvaDe(t, montant, avant) {
  const m = TVA.exec(t);
  if (!m || !avant || !avant.nature.tva || montant >= avant.montant || TRAVAUX.test(t)) return null;
  const base = /^[\d ]+$/.test(m[1]) ? Number(m[1].replace(/ /g, '')) === avant.montant : natureDe(m[1]) === avant.nature && avant.libelle.startsWith(m[1]);
  return base ? avant.nature : null;
}

/** seul élément qui convient, ou null */
const seul = (/** @type {any[]} */ l) => (l.length === 1 ? l[0] : null);

/** lignes de banque utiles : celles du gérant (467) et les charges possibles @param {string} id @param {any} e */
function banqueDe(id, e) {
  const regles = reglesDe(id), liees = new Set(e.lignesAvecPiece), us = e.classement.filter((/** @type {any} */ u) => u && entier(u.montant) && dateOk(u.date) && u.date.startsWith(`${e.an}-`));
  // compte et bien d'un débit : ceux du classement, sinon ceux de sa règle (le compte d'une ligne reliée à une pièce est choisi plus tard)
  const parRegle = new Map(REGLES.map((/** @type {any} */ r) => [r.id, { ...r.categorie, ...((r.categorie || {}).lmnp || {}) }]));
  // dette d'avant réglée dans l'année (lot dette-reglee-2) : ni un appel ni une taxe de l'exercice, mais une charge déjà comptée
  const debits = us.filter((/** @type {any} */ u) => u.montant < 0 && !u.dette).map((/** @type {any} */ u) => ({ compte: String(u.pcg || (parRegle.get(u.regle) || {}).compte || ''), bien: u.bien || (parRegle.get(u.regle) || {}).bien || null }));
  const lus = us.map((/** @type {any} */ u) => ({ montant: u.montant, date: u.date, compte: String(u.pcg || (parRegle.get(u.regle) || {}).compte || ''), bien: u.bien || (parRegle.get(u.regle) || {}).bien || null }));
  return { debits, lus, gerant: us.filter((/** @type {any} */ u) => u.type === 'intermediaire' && u.statut === 'classee' && regles.has(u.regle)), douteux: us.filter((/** @type {any} */ u) => u.statut !== 'classee' && regles.has(u.regle)), charges: us.filter((/** @type {any} */ u) => u.montant < 0 && (/^6/.test(String(u.pcg)) || liees.has(String(u.id)))) };
}

/** écritures de fin d'année lues en entier : sans elles, une charge déjà en dette serait écrite deux fois (lot GER-1 ; même arrêt que journal-conciergerie.js)
 * @param {any} od */
const finLue = (od) => Array.isArray(od) && od.every((o) => objet(o) && Array.isArray(o.lignes) && o.lignes.every((/** @type {any} */ y) => objet(y) && !!y.compte && entier(y.debit) && entier(y.credit)));

/** pourquoi la famille entière ne peut pas être écrite, ou null @param {string} id @param {any} e */
function refus(id, e) {
  if (!Object.hasOwn(e.comptes || {}, id)) return 'compte intermédiaire absent de la configuration';
  if (!Array.isArray(e.classement) || !Array.isArray(e.banque)) return 'classement de la banque non fourni';
  if (!Array.isArray(e.lignesAvecPiece)) return 'pièces reliées non lues : dépense peut-être déjà en charge';
  if (!finLue(e.od)) return 'écritures de fin d\'année non lues (liasse absente, périmée ou en erreur) : double compte possible';
  const motif = motifDe(id), libelles = new Map(e.banque.map((/** @type {any} */ l) => [`${l.compte}|${l.releve}|${l.rang}`, String(l.libelle || '')]));
  return e.classement.some((/** @type {any} */ u) => u && /^70/.test(String(u.pcg)) && motif.test(libelles.get(String(u.id).replace(/#\d+$/, '')) || '')) ? 'virement du gérant déjà classé en recette : loyer compté deux fois' : null;
}

/** soldes imprimés : chaque mois, début + recettes et dépenses + virements = fin ; chaque début = la fin du mois d'avant
 * @param {Map<string, any[]>} parMois @param {number} an */
function soldesImprimes(parMois, an) {
  const mois = [...parMois.keys()].sort(parTexte), virements = [], ecarts = [], inconnues = [], debuts = new Map(), fins = new Map();
  let debut = null, fin = null, suivi = mois.length === 12 && mois.every((m, i) => m === `${an}-${String(i + 1).padStart(2, '0')}`);
  for (const m of mois) {
    const ls = /** @type {any[]} */ (parMois.get(m)).filter((l) => l.controlee && (l.sens === 'credit' || l.sens === 'debit') && entier(l.montant));
    const ouvre = ls.filter((l) => l.classe === 'report' || (l.classe === 'compte' && COMPTE.ouverture.test(libelle(l)))), soldes = ls.filter((l) => l.classe === 'solde');
    const vs = ls.filter((l) => l.classe === 'compte' && COMPTE.virement.test(libelle(l)));
    inconnues.push(...ls.filter((l) => l.classe === 'compte' && !Object.values(COMPTE).some((x) => x.test(libelle(l)))));
    virements.push(...vs);
    if (ouvre.length !== 1 || !soldes.length) { suivi = false; ecarts.push({ periode: m, ecart: null }); continue; }
    const d = signe(ouvre[0]), f = signe(soldes[soldes.length - 1]), ecart = d + somme([...ls.filter((l) => l.classe === 'recette' || l.classe === 'depense'), ...vs], signe) - f;
    debuts.set(m, d);
    if (ecart) ecarts.push({ periode: m, ecart });
    if (fin !== null && fin !== d) { suivi = false; ecarts.push({ periode: m, ecart: d - fin }); }
    if (debut === null) debut = d;
    fin = f;
    if (!ecart && soldes.length === 1) fins.set(m, f);
  }
  return { debut, fin, mois: mois.length, suivi: suivi && !ecarts.length && !inconnues.length, ecarts, virements, inconnues, debuts, fins };
}

/** nombre de virements imprimés sans leur ligne de banque, et de lignes de banque sans virement imprimé @param {any[]} imprimes @param {any[]} banque */
function rapprocher(imprimes, banque) {
  const libres = [...banque];
  let absents = 0;
  for (const v of imprimes) {
    const i = libres.findIndex((u) => u.montant === -signe(v) && jours(u.date, jourDe(v)) <= CFG.delai_virement_jours);
    if (i < 0) absents += 1; else libres.splice(i, 1);
  }
  return { absents_de_la_banque: absents, non_imprimes: libres.length };
}

/** statut des écritures d'un gérant à récapitulatif : reliées si le mois est payé et si rien ne reste à lire sur la ligne ; montants inchangés
 * @param {{ o: any, l: any, m: number, quoi: string, reserves: (string | undefined)[] }[]} aStatuer dans l'ordre du compte rendu @param {(p: string) => string | null} mois @param {Map<string, any[]>} parMois @param {number} an @param {boolean} partPrivee */
function statuer(aStatuer, mois, parMois, an, partPrivee) {
  const loyers = new Map(aStatuer.filter((x) => x.quoi === LOYER_ECRIT).map((x) => [x.l.periode, doutesLoyer(x.m, (parMois.get(x.l.periode) || []).filter((l) => l.sens === 'memoire'), x.l.periode)]));
  /** @type {string | null} */ let honoraires = null; // la TVA suit le doute de ses honoraires
  for (const x of aStatuer) {
    const p = x.l.periode, impaye = mois(p), loyer = loyers.has(p) ? loyers.get(p) : 'loyer du mois non écrit';
    /** @type {string | null | undefined} */ let doute = loyer;
    if (x.quoi !== LOYER_ECRIT) {
      const propre = x.quoi === TVA_ECRITE ? honoraires || (x.m >= 0 ? doutesCharge(x.m, '', an) : null) : doutesCharge(x.m, x.reserves.some(Boolean) ? '' : x.l.libelle, an); // une réserve propre dit déjà pourquoi
      if (x.quoi !== TVA_ECRITE) honoraires = propre;
      doute = propre || (loyer && `charge d'un mois au loyer non prouvé (${loyer})`);
    }
    const reste = x.quoi !== LOYER_ECRIT || impaye || doute ? x.reserves : []; // loyer prouvé : provisions et charges refacturées comprises, écrites au 706 par la règle
    const raisons = [impaye && `compte rendu du gérant, mois non prouvé payé : ${impaye}`, doute, ...reste, partPrivee ? 'part privée à répartir' : '', x.o.piece_ref ? '' : DOCUMENT_INCONNU].filter(Boolean), raison = raisons.join(' ; ') || null, statut = raison ? 'a-prouver' : 'reliee';
    x.o.statut = statut; for (const j of x.o.lignes) { Object.assign(j, { statut, raison }); if (raison) j.causes = causesDe(raisons, x.l.fait); else delete j.causes; }
  }
}

/** gérant sans récapitulatif, soldes suivis sur douze mois : lignes de banque reliées à leur virement imprimé ; honoraires de gestion et TVA des mois soldés passés « reliée », montants inchangés
 * @param {{ aStatuer: { o: any, l: any, m: number, quoi: string, reserves: (string | undefined)[] }[], jeu: any, parMois: Map<string, any[]>, soldes: any, bq: any, e: any, id: string, partPrivee: boolean, documente: (l: any) => boolean }} x
 * @returns {{ payes: { ligne: string, compte: string, part: null }[], relies: { imprime: any, ligne: any }[] }} */
function compteCourant({ aStatuer, jeu, parMois, soldes, bq, e, id, partPrivee, documente }) {
  const motif = motifDe(id), connues = new Set(bq.gerant.map((/** @type {any} */ u) => String(u.id).replace(/#\d+$/, '')));
  const auNom = e.banque.filter((/** @type {any} */ l) => l && motif.test(String(l.libelle || ''))), suivantes = auNom.filter((/** @type {any} */ l) => String(l.date) > `${e.an}-12-31`);
  const inconnue = auNom.some((/** @type {any} */ l) => !suivantes.includes(l) && !connues.has(`${l.compte}|${l.releve}|${l.rang}`));
  if (jeu.a_prouver.length || jeu.hors_section !== 0 || jeu.sans_sens !== 0 || jeu.hors_colonne !== 0 || bq.douteux.length || inconnue) return { payes: [], relies: [] };
  const lignes = [...parMois.values()].flat(), imprimes = [...soldes.virements, ...lignes.filter((l) => l.classe === 'depense' && l.sens === 'credit' && ACOMPTE.test(libelle(l)))];
  const relies = virementsRelies({ imprimes, gerant: bq.gerant, suivantes, classement: e.classement, banque: e.banque, documente }), dernier = dernierMoisSolde({ debuts: soldes.debuts, imprimes, gerant: bq.gerant, relies });
  /** @type {any[]} */ const justes = []; // statuts changés à la fin seulement : une erreur ne laisse rien à moitié
  aStatuer.forEach((x, i) => {
    const p = x.l.periode, ls = parMois.get(p) || [], tva = aStatuer[i + 1];
    if (x.quoi !== GESTION || !dernier || p > dernier || partPrivee || ls.filter((l) => l.classe === 'depense' && (natureDe(libelle(l)) || {}).id === GESTION).length !== 1) return;
    if (!honorairesJustes(x.l, somme(ls.filter((l) => l.classe === 'recette' && l.controlee), signe))) return;
    for (const y of [x, tva]) {
      if (!y || (y === tva && (y.quoi !== TVA_ECRITE || y.l.periode !== p || !tvaJuste(y.l, x.l.montant))) || y.reserves.some(Boolean) || !y.o.piece_ref) return;
      justes.push(y.o);
    }
  });
  for (const o of justes) { o.statut = 'reliee'; for (const j of o.lignes) { Object.assign(j, { statut: 'reliee', raison: null }); delete j.causes; } }
  return { payes: relies.map((r) => ({ ligne: String(r.ligne.id), compte: e.comptes[id], part: null })), relies };
}

/** @param {string} id @param {any} e */
function famille(id, e) {
  const { an } = e, g = CFG.gerants[id], source = SOURCES.find((/** @type {any} */ s) => s.id === id), jeu = (e.jeux || {})[id];
  /** @type {any} */ const f = { famille: id, gerant: true, etat: 'complete', raisons: [], lignes: 0, net: 0, ecrites: 0, partagees: 0, compensees: 0, deja_au_467: 0, ecartees: 0, en_attente: 0, net_ecrit: 0, net_deja: 0, net_ecarte: 0, net_attente: 0,
    lectures: 0, soldes: null, attendu: null, ouverture_reprise: false, ouverture_reglee_avant: false, causes: [], biens: [String((source && source.faits.bien) || id)] };
  /** @type {any[]} */ const od = [], ecartees = [], aStatuer = [];
  const fermer = (/** @type {string} */ etat, /** @type {string} */ raison) => ({ f: { ...f, etat, raisons: [raison], causes: ['comptes rendus du gérant non écrits'] }, od: [], ecartees: [], attente: [] });
  const incomplet = (/** @type {string} */ r) => { f.etat = 'incomplete'; if (!f.raisons.includes(r)) f.raisons.push(r); };
  if (jeu === null || jeu === undefined) return fermer('absente', 'jeu de faits absent');
  const v = jeu.valeur;
  if (!objet(v) || !Array.isArray(v.lignes) || !v.lignes.every(objet) || !Array.isArray(v.a_prouver)) return fermer('refusee', 'jeu de faits illisible');
  if (v.version_code !== VERSION_GERANT) return fermer('refusee', 'jeu de faits d\'une autre version que le lecteur');
  const non = refus(id, e);
  if (non) return fermer('refusee', non);

  const biens = Array.isArray(e.biensConnus) ? e.biensConnus : [], bien = f.biens[0], compte = compteLoyer(bien, biens), bq = banqueDe(id, e), vus = new Map();
  f.biens = [String((biens.find((/** @type {any} */ b) => b && memeBien(b.id, bien)) || { id: bien }).id)];
  for (const l of v.lignes) vus.set(l.fait, (vus.get(l.fait) || 0) + 1);
  const memeOuNonLu = (/** @type {any} */ b) => !b || memeBien(b, bien);
  const fins = /** @type {any[]} */ (e.od).flatMap((o) => o.lignes).filter((/** @type {any} */ y) => /^6[0-5]/.test(String(y.compte)) && y.debit > 0).map((/** @type {any} */ y) => y.debit);
  const copro = bq.debits.some((/** @type {any} */ u) => /^614/.test(u.compte) && memeOuNonLu(u.bien));
  const partPrivee = !(source && source.lotCopro) && (!Array.isArray(e.biensQuotePart) || e.biensQuotePart.some((/** @type {any} */ b) => memeBien(b, bien)));
  const cle = (/** @type {any} */ l) => (typeof l.fait === 'string' && l.fait && vus.get(l.fait) === 1);

  const lister = (/** @type {any} */ l, /** @type {string} */ raison, m = entier(l.montant) ? (l.sens === 'debit' ? -l.montant : l.montant) : null) => { f.net_ecarte += m || 0; ecartees.push({ famille: id, source: String(l.fait || '?'), periode: l.periode ?? null, montant: m, raison, causes: causesDe([raison], l.fait) }); return ecartees[ecartees.length - 1]; };
  const ecarter = (/** @type {any} */ l, /** @type {string} */ raison) => { f.ecartees += 1; lister(l, raison); };
  // lot d6-gerant-havre-1 : lignes contrôlées de nature non lue, choisies à l'endroit de l'appel (jamais par leur texte seul)
  /** @type {{ e: any, l: any, laisse?: boolean }[]} */ const candidats = [];
  const ecarterA = (/** @type {any} */ l, /** @type {string} */ raison) => { ecarter(l, raison); candidats.push({ e: ecartees[ecartees.length - 1], l }); };
  /** @type {any[]} */ const attente = [];
  const ecrire = (/** @type {any} */ l, /** @type {string} */ contre, /** @type {number} */ m, /** @type {string} */ quoi, /** @type {(string | undefined)[]} */ reserves) => {
    const ref = placeDuFait(l.fait, l.montant, v.docs, e.textes), raisons = [VIR, ...reserves, partPrivee ? 'part privée à répartir' : '', ref ? '' : DOCUMENT_INCONNU].filter(Boolean);
    const x = { statut: 'a-prouver', raison: raisons.join(' ; ') };
    const jambe = (/** @type {string} */ c, /** @type {number} */ s) => ({ compte: c, debit: Math.max(s, 0), credit: Math.max(-s, 0), ...x, causes: causesDe(raisons, l.fait) });
    od.push({ journal: PG.code, journalLib: PG.lib, date: finDeMois(l.periode), piece: pieceDite(ref, 'Compte rendu du gérant', l.periode, nomDuBien(biens, f.biens[0])), ...dateDuPapier(ref, v.docs, e.textes, l.periode), piece_ref: ref, source: `gerant|${an}|${l.fait}`, lib: `Compte rendu du gérant ${l.periode} : ${quoi}`, statut: 'a-prouver', lignes: [jambe(e.comptes[id], m), jambe(contre, -m)] });
    f.net_ecrit += m; aStatuer.push({ o: od[od.length - 1], l, m, quoi, reserves });
  };

  /** @type {Map<string, any[]>} */ const parMois = new Map();
  for (const l of v.lignes) {
    if (l.sens === 'detail' || l.sens === 'memoire') f.lectures += 1;
    if (!finDeMois(l.periode) || !l.periode.startsWith(`${an}-`)) { if (l.sens !== 'detail' && l.sens !== 'memoire') { const lu = entier(l.montant) && (l.sens === 'credit' || l.sens === 'debit'); f.lignes += 1; f.net += lu ? signe(l) : 0; ecarter(lu ? l : { ...l, montant: null }, 'période illisible ou hors de l\'exercice'); } continue; }
    parMois.set(l.periode, [...(parMois.get(l.periode) || []), l]);
  }
  /** @type {Set<any>} */ const pris = new Set();

  /** total de loyer dont la nature est lue sur « lus » @param {any} l @param {any[]} lus @param {boolean} partage */
  const loyer = (l, lus, partage) => {
    const m = signe(l), bons = lus.filter((d) => LOYER.test(libelle(d)));
    if (!compte) return ecarterA(l, 'bien sans compte de loyer unique');
    if (!lus.length || !lus.every((d) => entier(d.montant) && cle(d)) || somme(lus, (d) => d.montant) !== m) return ecarterA(l, 'nature du loyer non lue : aucun détail, ou somme des détails différente du total');
    if (bons.length !== lus.length && (!partage || !bons.length)) return ecarterA(l, 'nature d\'un détail non lue : dépôt de garantie, indemnité ou frais refacturés possibles');
    const s = somme(bons, (d) => d.montant);
    if (bons.length === lus.length) f.ecrites += 1; else { f.partagees += 1; for (const d of lus) if (!bons.includes(d)) laisses.push({ d, e: lister({ ...d, sens: 'credit' }, 'détail d\'un total écrit en partie, nature non lue : dépôt de garantie, indemnité ou frais refacturés possibles') }); }
    if (s) ecrire(l, compte, s, LOYER_ECRIT, ['provisions et charges refacturées comprises']);
  };

  // lot A26j-11 : lignes écrites par un lien (achat au bilan, facture reliée) ; double compte cherché contre tout débit de banque et toute écriture de fin d'année au 2 ou au 6
  /** @type {{ d: any, e: any }[]} */ const laisses = [];
  /** @type {{ montant: number, jour: string }[]} */ const chargesReliees = [];
  const finsLarges = new Set(/** @type {any[]} */ (e.od).flatMap((o) => o.lignes).filter((/** @type {any} */ y) => /^(2|6[0-5])/.test(String(y.compte)) && y.debit > 0).map((/** @type {any} */ y) => y.debit));
  const reliees = depensesReliees({ an, id, cle: jeu.cle, bien, lignes: v.lignes, liens: e.liens, pieces: e.pieces, acquisitions: e.acquisitions, jourDe, libelle,
    ecartee: (l) => !finDeMois(l.periode) || !l.periode.startsWith(`${an}-`) || TRAVAUX.test(libelle(l)) || !!natureDe(libelle(l)),
    double: (montant, l) => finsLarges.has(montant) || bq.lus.some((/** @type {any} */ u) => u.montant === -montant && memeOuNonLu(u.bien) && jours(u.date, jourDe(l)) <= CFG.delai_banque_jours) });

  for (const [periode, ls] of [...parMois].sort(([a], [b]) => parTexte(a, b))) {
    /** @type {any[]} */ let details = [];
    /** @type {any} */ let avant = null; // { nature, montant } écrits par la ligne d'avant : la TVA d'honoraires suit
    const memoire = ls.filter((l) => l.sens === 'memoire'), taxes = ls.filter((l) => l.classe === 'depense' && TAXE.test(libelle(l))), taxesOk = taxes.length > 1 && taxes.every((l) => l.controlee && cle(l) && entier(l.montant)) && somme(taxes, signe) === 0 && new Set(taxes.map((l) => anneeDe(libelle(l)))).size === 1;
    const estEncaisse = (/** @type {any} */ l) => l.classe === 'recette' && (l.sens === 'credit' || l.sens === 'debit') && !natureDe(libelle(l)), encaisses = ls.filter(estEncaisse);
    for (const l of ls) {
      if (l.sens === 'memoire') continue;
      if (l.sens === 'detail') { details.push(l); continue; }
      if (l.classe === 'compte' || l.classe === 'report' || l.classe === 'solde') { // jamais écrites : la banque et les soldes les portent
        if (l.sens !== 'credit' && l.sens !== 'debit') incomplet('ligne de compte sans sens lu'); else if (!l.controlee) incomplet('compte rendu non contrôlé par ses soldes imprimés');
        continue;
      }
      f.lignes += 1; const precedente = avant; avant = null;
      const lus = details; if (l.classe === 'recette') details = [];
      const raison = l.classe !== 'recette' && l.classe !== 'depense' ? 'section inconnue' : l.sens !== 'credit' && l.sens !== 'debit' ? 'sens non lu' : !entier(l.montant) || !l.montant ? 'montant illisible ou nul'
        : !cle(l) ? 'fait absent ou en double dans le jeu' : !l.controlee ? 'ligne non contrôlée par un solde imprimé' : null;
      if (entier(l.montant) && (l.sens === 'credit' || l.sens === 'debit')) f.net += signe(l);
      if (raison) { ecarter(l.sens === 'credit' || l.sens === 'debit' ? l : { ...l, montant: null }, raison); continue; }
      const t = libelle(l), m = signe(l), n = natureDe(t);
      if (estEncaisse(l)) {
        if (g.loyer === 'detail') { if (TOTAL.test(t)) loyer(l, lus, true); else ecarterA(l, 'recette de nature non lue'); }
        else if (encaisses.length !== 1) ecarterA(l, 'plusieurs encaissements pour une même liste « pour mémoire » : nature non lue ligne par ligne');
        else if (!t.startsWith(`${periode.slice(5)} ${periode.slice(0, 4)}`)) ecarterA(l, 'mois du loyer différent du mois du compte rendu, ou non lu');
        else if (LOYER_EXCLUS.test(t)) ecarterA(l, 'recette de nature non lue');
        else loyer(l, memoire, false);
        continue;
      }
      if (taxes.includes(l)) {
        if (!taxesOk) { ecarterA(l, 'taxe payée par le propriétaire : débits et crédits du mois, ou années, différents'); continue; }
        f.compensees += 1; const a = anneeDe(t);
        if (a !== String(an)) incomplet('taxe d\'une autre année, ou d\'année non lue, payée par le propriétaire : rien d\'écrit ici');
        else if (!bq.debits.some((/** @type {any} */ u) => /^6351/.test(u.compte) && memeBien(u.bien, bien))) incomplet('taxe foncière de l\'exercice payée par le propriétaire : à retrouver en banque');
        continue;
      }
      if (l.sens === 'credit' && ACOMPTE.test(t)) {
        const u = seul(bq.gerant.filter((/** @type {any} */ x) => x.montant === -m && jours(x.date, jourDe(l)) <= CFG.delai_banque_jours));
        if (u && !pris.has(u)) { pris.add(u); f.deja_au_467 += 1; f.net_deja += m; } else ecarter(l, 'acompte du propriétaire sans son débit de banque unique au compte du gérant');
        continue;
      }
      const tva = n ? null : tvaDe(t, Math.abs(m), precedente), nature = n || tva;
      const lien = n ? null : reliees.get(String(l.fait));
      if (lien && !lien.raison) { f.ecrites += 1; if (lien.charge) chargesReliees.push({ montant: -m, jour: jourDe(l) }); ecrire(l, lien.compte, m, lien.quoi, [lien.reserve]); continue; }
      if (!nature || lien) { (lien ? ecarter : ecarterA)(l, lien ? lien.raison : TRAVAUX.test(t) ? 'travaux : charge ou immobilisation, part courante possible' : TVA.test(t) ? 'TVA sans honoraires écrits juste avant' : 'nature à lire sur la facture'); continue; }
      const double = bq.charges.some((/** @type {any} */ u) => Math.abs(u.montant) === Math.abs(m) && memeOuNonLu(u.bien) && jours(u.date, jourDe(l)) <= CFG.delai_banque_jours) || fins.includes(Math.abs(m));
      if (double) { ecarterA(l, 'charge du même montant en banque ou en fin d\'année : double compte non exclu'); continue; }
      f.ecrites += 1; if (n) avant = { nature: n, montant: Math.abs(m), libelle: t };
      ecrire(l, nature.compte, m, tva ? TVA_ECRITE : nature.id, [nature.reserve, nature.appel && copro ? 'appels peut-être payés aussi en banque' : '']);
    }
    if (details.length) incomplet('détails sans total imprimé');
  }

  // refacturation d'une charge écrite plus haut : produit à part, son détail quitte la liste (lot A26j-11)
  const refacture = compte ? refacturations({ lignes: v.lignes, details: laisses.map((x) => x.d), charges: chargesReliees, bien, ouvertures: e.ouvertures, comptesBanque: bq.lus.filter((/** @type {any} */ u) => memeOuNonLu(u.bien)).map((/** @type {any} */ u) => u.compte), libelle, finDe: finDeMois }) : new Set();
  for (const x of laisses) if (refacture.has(x.d)) { ecartees.splice(ecartees.indexOf(x.e), 1); f.net_ecarte -= x.d.montant; ecrire({ ...x.d, sens: 'credit' }, /** @type {string} */ (compte), x.d.montant, REFACTURE, [RESERVE_REFACTURE]); }

  // lot d6-gerant-havre-1 : au compte d'attente contre le 467, à prouver, jamais en charge ni en produit ; après la refacturation ; hors aStatuer
  const att = e.attente === undefined || e.attente === null ? null : typeof e.attente === 'string' && e.attente === ATTENTE && /^\d{3,}$/.test(ATTENTE) && ATTENTE !== e.comptes[id] ? ATTENTE : false;
  if (att === false) incomplet('compte d\'attente différent du réglage : lignes seulement listées');
  if (att) for (const c of [...candidats, ...laisses.filter((x) => !refacture.has(x.d)).map((x) => ({ e: x.e, l: { ...x.d, sens: 'credit' }, laisse: true }))]) {
    const m = c.e.montant, i = ecartees.indexOf(c.e);
    if (!entier(m) || !m || i < 0) continue;
    ecartees.splice(i, 1); attente.push(c.e); f.net_ecarte -= m; f.net_attente += m; if (!c.laisse) { f.ecartees -= 1; f.en_attente += 1; }
    const l = c.l, ref = placeDuFait(l.fait, l.montant, v.docs, e.textes), raisons = [c.e.raison, VIR, ref ? '' : DOCUMENT_INCONNU].filter(Boolean), x = { statut: 'a-prouver', raison: raisons.join(' ; ') };
    const jambe = (/** @type {string} */ k, /** @type {number} */ s) => ({ compte: k, debit: Math.max(s, 0), credit: Math.max(-s, 0), ...x, causes: causesDe(raisons, l.fait) });
    const jour = finDeMois(l.periode), lib = `Compte rendu du gérant ${l.periode} : en attente de la pièce`;
    od.push({ journal: PG.code, journalLib: PG.lib, date: jour, piece: pieceDite(ref, 'Compte rendu du gérant', l.periode, nomDuBien(biens, f.biens[0])), ...dateDuPapier(ref, v.docs, e.textes, l.periode), piece_ref: ref, source: `gerant|${an}|${l.fait}`,
      lib, statut: 'a-prouver', attente_gerant: id, lignes: [jambe(e.comptes[id], m), jambe(att, -m)] });
  }
  if (attente.length) { incomplet(EN_ATTENTE); f.causes.push('lignes du compte rendu au compte d\'attente, nature à lire sur la pièce'); }

  const s = soldesImprimes(parMois, an), ouverte = (/** @type {any} */ o, /** @type {RegExp} */ r) => o && r.test(String(o.compte)) && (o.debit || 0) !== (o.credit || 0);
  for (const l of s.inconnues) ecartees.push({ famille: id, source: String(l.fait || '?'), periode: l.periode, montant: signe(l), raison: 'ligne de compte de libellé inconnu : à lire, jamais écrite', causes: causesDe(['ligne de compte de libellé inconnu : à lire, jamais écrite'], l.fait) });
  if (s.inconnues.length) incomplet(`lignes de compte de libellé inconnu : ${s.inconnues.length}`);
  f.soldes = { debut: s.debut, fin: s.fin, mois: s.mois, controle: !s.mois ? 'non-controle' : s.ecarts.length ? 'ecart' : 'egal', ecarts: s.ecarts };
  if (s.mois !== 12) incomplet(`mois sans compte rendu : ${12 - s.mois}`);
  if (s.ecarts.length) incomplet(`soldes imprimés qui ne se suivent pas : ${s.ecarts.length}`);
  // lot intermediaires-papier-1 (règle lmnp-gerant-solde-papier) : ouverture reprise au 467, au sens strict : à-nouveaux lus du compte à débit
  // différent du crédit, écriture d'ouverture du gérant passée, ou début imprimé à 0 ; jamais vrai quand les à-nouveaux ne sont pas lus
  const anouveauxNonNuls = Array.isArray(e.ouvertures) && e.ouvertures.some((/** @type {any} */ o) => o && String(o.compte) === e.comptes[id] && (o.debit || 0) !== (o.credit || 0));
  f.ouverture_reprise = s.debut === 0 || anouveauxNonNuls;
  if (g.autres_lots !== false) {
    // part des autres lots (lot A77k) : écrite mois par mois ; solde attendu seulement si les 12 mois sont rapprochés et si le lot n'a rien d'ouvert au 1er janvier
    const p = g.recapitulatif ? partsAutresLots({ an, id, recapitulatif: g.recapitulatif, jeu: (e.jeux || {})[g.recapitulatif.jeu] || null, compte: e.comptes[id], exploitant: String(e.exploitant || ''), journal: PG.code, journalLib: PG.lib, virements: bq.gerant.filter((/** @type {any} */ u) => !pris.has(u)), douteux: bq.douteux, fins: s.fins, imprimes: s.virements, bien: nomDuBien(biens, f.biens[0]), textes: e.textes }) : null;
    if (p) {
      od.push(...p.od); f.autres_lots = p.resume;
      const paye = moisPayes({ an, jeu: v, parMois, soldes: s, resume: p.resume, payes: p.payes, gerant: bq.gerant, douteux: bq.douteux, classement: e.classement, banque: e.banque, motif: motifDe(id), delai: CFG.delai_banque_jours, fenetre: g.recapitulatif.delai_jours });
      statuer(aStatuer, paye, parMois, an, partPrivee);
      // lot A77vg : virements des mois payés, page et ligne du récapitulatif connues ; dits « reliés » plus tard, sur le journal (virements-gerants.js)
      f.virements_payes = p.payes.filter((x) => x.ref && x.ref.page && x.ref.ligne && !paye(x.periode)).map((x) => ({ ligne: String(x.virement.id), compte: e.comptes[id], part: x.part }));
    }
    const janvier = s.virements.filter((l) => l.periode === `${an}-01` && anneeDe(libelle(l)) === String(an - 1)), solde = !s.debut || somme(janvier, signe) === -s.debut;
    const repris = !Array.isArray(e.ouvertures) || e.ouvertures.some((/** @type {any} */ o) => o && String(o.compte) === e.comptes[id] && (o.debit || 0) !== (o.credit || 0));
    if (!p || !p.complet) f.causes.push('part des lots hors location meublée dans les virements du gérant, à sortir vers le compte de l\'exploitant');
    else if (!s.suivi) f.causes.push('soldes imprimés non suivis sur les 12 mois : solde attendu non calculé');
    else if (!solde) f.causes.push('ouverture à reprendre des à-nouveaux : solde du 1er janvier non réglé l\'année d\'avant');
    else if (repris) f.causes.push('ouverture du compte du gérant à vérifier : à-nouveaux absents, ou solde repris alors qu\'il a été réglé l\'année d\'avant');
    else {
      f.attendu = f.net - f.net_ecarte - f.net_deja - somme(bq.gerant, (u) => u.montant) + p.montant;
      f.ouverture_reglee_avant = ouvertureRegleeAvant({ an, debut: s.debut, virements: s.virements, payes: p.payes, banque: e.banque, classement: e.classement, motif: motifDe(id), delai: Math.max(CFG.delai_virement_jours, g.recapitulatif.delai_jours) });
    }
    if (p && !p.complet) incomplet('virements du gérant et récapitulatifs non tous rapprochés');
  }
  else if (!s.suivi) f.causes.push('soldes imprimés non suivis sur les 12 mois : solde attendu non calculé');
  else {
    // attendu au 467 : solde imprimé de fin − solde du début (sauf déjà repris par les à-nouveaux) − lignes listées, corrigé des décalages avec la banque
    const anouveaux = (e.ouvertures || []).some((/** @type {any} */ o) => o && String(o.compte) === e.comptes[id]);
    /** @type {{ imprime: any, ligne: any }[]} */ let relies = [];
    try { const c = compteCourant({ aStatuer, jeu: v, parMois, soldes: s, bq, e, id, partPrivee, documente: (l) => cle(l) && !!placeDuFait(l.fait, l.montant, v.docs, e.textes) }); f.virements_payes = c.payes; relies = c.relies; } catch { f.virements_payes = []; }
    // lot d6-ouverture-havre-1 : solde précédent de janvier ouvert au 467 contre le compte de l'exploitant, seulement s'il est prouvé (lmnp-gerant-ouverture-passage)
    const ouv = !anouveaux && s.debut ? ouvertureGerant({ an, id, compte: e.comptes[id], exploitant: e.exploitant, janvier: parMois.get(`${an}-01`) || [], debuts: s.debuts, ouvertures: Array.isArray(e.ouvertures) ? e.ouvertures : null, relies,
      estOuverture: (l) => l.classe === 'report' || (l.classe === 'compte' && COMPTE.ouverture.test(libelle(l))), place: (l) => (cle(l) ? placeDuFait(l.fait, l.montant, v.docs, e.textes) : null),
      dater: (ref) => dateDuPapier(ref, v.docs, e.textes, `${an}-01`), piece: (ref) => pieceDite(ref, 'Compte rendu du gérant', `${an}-01`, nomDuBien(biens, f.biens[0])), journal: PG.code, journalLib: PG.lib }) : null;
    if (ouv && ouv.od) od.push(ouv.od);
    const repris = anouveaux || !!(ouv && ouv.od); // ouverture reprise : par les à-nouveaux, ou par l'écriture d'ouverture
    if (ouv && ouv.od) f.ouverture_reprise = true; // lot intermediaires-papier-1 : l'attendu garde son test d'à-nouveaux (une ligne suffit), le fait rangé est strict
    f.attendu = /** @type {number} */ (s.fin) - (repris ? 0 : /** @type {number} */ (s.debut)) - f.net_ecarte - somme(s.virements, signe) - somme(bq.gerant, (u) => u.montant) - f.net_deja;
    f.virements = rapprocher(s.virements, bq.gerant.filter((/** @type {any} */ u) => !pris.has(u)));
    if (f.virements.absents_de_la_banque || f.virements.non_imprimes) incomplet(`virements imprimés et lus en banque différents : ${f.virements.absents_de_la_banque + f.virements.non_imprimes}`);
    if (!repris && s.debut) f.causes.push('ouverture à reprendre des à-nouveaux');
    if (ouv && ouv.raison) f.causes.push(`ouverture du compte du gérant non passée : ${ouv.raison}`);
    if (ouv && ouv.od) f.causes.push(RESERVE_OUVERTURE);
  }
  if (ecartees.length) { incomplet('lignes écartées : voir la liste'); f.causes.push('lignes du compte rendu listées, non écrites'); }
  if (copro) incomplet('copropriété : appels peut-être payés aussi en banque');
  if (v.a_prouver.length) incomplet(`lignes ou complétude à prouver dans le jeu : ${v.a_prouver.length}`);
  for (const [k, quoi] of [['hors_section', 'hors section'], ['sans_sens', 'sans sens'], ['hors_colonne', 'hors colonne']]) if (v[k] !== 0) incomplet(`montants ${quoi} dans le jeu : ${entier(v[k]) ? v[k] : 'non lu'}`);
  if (!Array.isArray(e.ouvertures)) incomplet('à-nouveaux absents : un produit ou une charge déjà comptés l\'an dernier sont possibles');
  else if (e.ouvertures.some((/** @type {any} */ o) => ouverte(o, /^(401|408|411|467)/))) incomplet('créance ou dette ouverte dans les à-nouveaux : un produit ou une charge déjà comptés l\'an dernier sont possibles');
  incomplet('loyers d\'un autre exercice possibles ; impayés (411) et avances (487) au 31/12 non constatés ; charges payées pour une autre période (408, 486) et factures non encore payées par le gérant non constatées');
  f.causes.push('règlement de l\'exercice précédent ou de l\'exercice suivant');
  return { f, od, ecartees, attente };
}

/**
 * Écritures des comptes rendus des gérants ; jamais une exception ({ od: [], erreur }).
 * @param {{ an: number, comptes: Record<string, string>, biensConnus: any[] | null, biensQuotePart: string[] | null, jeux: Record<string, { cle: string, valeur: any } | null>, od: any[] | null, classement: any[], banque: any[],
 *   lignesAvecPiece: string[] | null, ouvertures: any[] | null, exploitant?: string, textes?: Record<string, any> | null, liens?: any, pieces?: any, acquisitions?: any, attente?: any }} e
 *   comptes : config/journal-entites.json › lmnp.intermediaires ; exploitant : son compte 108 ; od : écritures de fin d'année gardées (null = non lues : gérants refusés, lot GER-1) ; lignesAvecPiece : lignes de banque reliées à une pièce (null = non lues) ;
 *   liens, pieces, acquisitions : liens rangés, pièces reliées à un gérant, achats de l'exercice de la liasse (lot A26j-11 ; absents = rien d'écrit par un lien) ;
 *   textes : texte gardé de chaque compte rendu, par empreinte du PDF (absent = page et ligne non dites)
 *   attente : compte d'attente du réglage (lot d6-gerant-havre-1) ; absent = lignes de nature non lue seulement listées ; autre valeur = listées, dit
 * @returns {{ version: string, od: any[], familles: any[], ecartees: any[], attente: any[], erreur?: string }}
 */
export function ecrituresGerants(e) {
  try {
    const r = JEUX_GERANTS.map((id) => famille(id, e));
    return { version: VERSION_JOURNAL_GERANTS, od: r.flatMap((x) => x.od).sort((a, b) => parTexte(a.source, b.source)), familles: r.map((x) => x.f), ecartees: r.flatMap((x) => x.ecartees), attente: r.flatMap((x) => x.attente) };
  } catch (x) { return { version: VERSION_JOURNAL_GERANTS, od: [], familles: [], ecartees: [], attente: [], erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}
