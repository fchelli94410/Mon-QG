// Lot A77h (action 77, 23/12/2026) : loyers bruts et commissions des plateformes dans le journal LMNP, contre leur compte 467.
// Règle : config/decisions-compta.json › lmnp-loyers-bruts-commissions. Une écriture recopie le brut et les frais d'une ligne d'un jeu de
// faits (airbnb, abritel, booking) ; seul le net du 467 est calculé (brut − frais). Fonctions pures, montants en centimes.
//  - date = celle de la source (tenue du journal) ; un séjour commencé avant le 1er janvier est partagé par nuits (lmnp-sejours-a-cheval,
//    partage-nuits.js, lot sejours-principal-1), Airbnb et Abritel ; sans partage possible, ou à cheval sur la clôture : en entier, réserve ;
//  - double compte avec le 418 (sejours-a-recevoir.js) : jeux de même origine exigés, le séjour déjà au 418 n'est pas repris ;
//  - une ligne est prouvée si son versement entier est payé (versements-airbnb.js, versements-abritel-booking.js), si la taxe de séjour du bien
//    est reversée par la plateforme (jeu « taxe-tva ») et si aucune autre raison ne reste ; facture Booking : loyer et commission jugés à part ;
//  - un versement reçu sur PayPal solde le 467 contre le compte de l'exploitant, un par un (lmnp-plateforme-recu-exploitant, lot A77pp) ;
//  - rien n'est deviné : une ligne non écrite est dans « ecartees » avec sa raison ; un séjour connu sans écriture dans « produit_manquant ».
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { VERSION_AIRBNB } from '../faits/airbnb.js';
import { VERSION_ABRITEL } from '../faits/abritel.js';
import { versionsMemesMontants } from '../faits/factures.js';
import { dateLongue } from './pieces.js';
import { dateOk } from './ligne-fec.js';
import { dateDansPeriode, dateLue } from './piece-ecriture.js';
import { plusJours } from './versements-banque.js';
import { VERSION_TAXE_TVA } from '../faits/taxe-tva.js';
import { PART_AVANT, PART_PAYEE_AVANT, partAvant } from './partage-nuits.js';
import { paiementsAirbnb, recusPaypal, versementsAirbnb } from './versements-airbnb.js';
import { CONFIG_VERSEMENTS, paiementsAbritel, paiementsBooking } from './versements-abritel-booking.js';

const req = createRequire(import.meta.url);
const SOURCES = req('../../config/intermediaires.json').sources, REGLES = req('../../config/classement.json').regles, PLAN = req('../../config/plan-comptable-lmnp.json'), REG = req('../../config/fin-lmnp.json').regularisation;
export const DEVISE = SOURCES.find((/** @type {any} */ s) => s.id === 'abritel').devise;
export const VERSION_PLATEFORMES = 'journal-plateformes-14'; // lot dates-papiers-2 : date imprimée de la pièce (14) ; lot restes-plateformes-1 : phrase du séjour Booking à cheval levée si prouvée (13) ; lot conciergerie-annuelle-1 : facture annuelle de conciergerie calculée, sortie de la liste (12) ; lot listes-fixes-1 : liste des sujets non calculés réduite (11)
// lot A77n : écritures au journal des intermédiaires (code et libellé lus à un seul endroit)
const PG = req('../../config/journal-entites.json').lmnp.journal_intermediaires;
// lot listes-fixes-1 : TVA des commissions dite par tva_commissions (tva-commissions-incompletes) ; séjour versé avant la clôture et fini après
// dit par la famille produits-constates-avance ; restent les deux sujets que rien ne calcule ni ne dit ailleurs
export const NON_CALCULEES = ['partage par nuits : ni pour une facture Booking du mois (séjour commencé avant la clôture et compris dans la facture du mois suivant)'];
const reglesDe = (/** @type {string} */ id) => REGLES.filter((/** @type {any} */ r) => r.categorie && r.categorie.source === id);
/** jeux lus par le branchement, et la part de la configuration qui décide des écritures (son empreinte va dans les sources du journal) */
export const JEUX_PLATEFORMES = Object.freeze(['airbnb', 'abritel', 'booking-saint-maurice']);
/** @type {any} */ const COMMISSION = PLAN.charges.regles.find((/** @type {any} */ x) => x.categorie === 'Commissions');

export const CONFIG_PLATEFORMES = [SOURCES.filter((/** @type {any} */ s) => JEUX_PLATEFORMES.includes(s.id)), JEUX_PLATEFORMES.map((id) => reglesDe(id).map((/** @type {any} */ r) => r.libelle)), PLAN.recettes, COMMISSION, CONFIG_VERSEMENTS, PG.code, PG.lib];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
/** date de l'opération Airbnb, sauf si elle ne suit pas le séjour (au plus un mois après l'arrivée ; vu : 1 à 12 jours) : export au jour et au mois inversés @param {any} x fait */
export const dateAirbnb = (x) => (x && x.champs && dateOk(x.champs.debut) && dateOk(x.date) && x.date >= x.champs.debut && x.date <= plusJours(x.champs.debut, 31) ? x.date : null);
export const finDeMois = (/** @type {any} */ p) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(p)) ? new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5)), 0)).toISOString().slice(0, 10) : null);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** les trois plateformes : plateforme du jeu « nuits », versions du lecteur aux mêmes montants, lignes ramenées à une même forme */
const PLATEFORMES = [
  { id: 'airbnb', pf: 'airbnb', versions: () => [VERSION_AIRBNB], ligne: (/** @type {any} */ l) => ({ cle: l.fait, date: l.date, bien: l.bien, code: l.reservation, brut: l.brut, frais: l.frais, type: l.type }) },
  { id: 'abritel', pf: 'abritel', versions: () => [VERSION_ABRITEL], ligne: (/** @type {any} */ l) => ({ cle: l.fait, date: l.date, bien: l.bien, code: l.reservation, brut: l.brut, frais: l.frais, paiement: l.paiement }) },
  { id: 'booking-saint-maurice', pf: 'booking', facture: true, versions: () => versionsMemesMontants('booking'), ligne: (/** @type {any} */ l) => ({ cle: l.doc, date: finDeMois(l.periode), periode: l.periode, emise: dateDansPeriode(l.date, l.periode, 12) ? l.date : null, bien: l.bien, code: null, brut: objet(l.montants) ? l.montants.ventes : null, frais: objet(l.montants) ? l.montants.commission : null }) }
];

/** séjours distincts du jeu « nuits » (listés dans chaque mois qu'ils touchent) @param {any} v */
function sejoursConnus(v) {
  /** @type {Map<string, any>} */ const par = new Map();
  for (const b of v.biens) for (const m of b.mois) for (const s of m.reservations) {
    const k = `${s.plateforme}|${s.code}`, deja = par.get(k); // lignes qui se contredisent (jeu « nuits »), même numéro sur deux biens ou deux dates : douteux
    if (!deja) par.set(k, { plateforme: s.plateforme, code: s.code, arrivee: s.arrivee, depart: s.depart, bien: b.bien, douteux: !!s.douteux });
    else if (s.douteux || deja.bien !== b.bien || deja.arrivee !== s.arrivee || deja.depart !== s.depart) deja.douteux = true;
  }
  return [...par.values()];
}

/** compte de loyer du bien : un seul bien connu, un seul compte @param {any} bien @param {any[]} biens */
export function compteLoyer(bien, biens) {
  const b = biens.filter((x) => x && memeBien(x.id, bien)); // nom court d'abord : c'est lui que le plan comptable porte
  const comptes = b.length === 1 ? [...new Set([b[0].nomCourt, b[0].nom].filter((x) => x && Object.hasOwn(PLAN.recettes, String(x))).map((x) => String(PLAN.recettes[x].compte)))] : [];
  return comptes.length === 1 ? comptes[0] : null;
}

/** motif du libellé de banque de la plateforme : rapprochement et règles de classement (config) @param {string} id */
export const motifDe = (id) => { const s = SOURCES.find((/** @type {any} */ x) => x.id === id); return new RegExp([s.banque.libelle, ...reglesDe(id).map((/** @type {any} */ r) => r.libelle)].join('|'), 'i'); };

/** la taxe de séjour de ce bien est reversée par la plateforme : jugé une seule fois, par le jeu « taxe-tva » calculé sur ce même export
 * et ce même jeu ne dit pas la taxe lue, ou peut-être comprise, dans le brut de la ligne (facture : d'un séjour du bien)
 * @param {any} taxe jeu actif @param {any} jeu jeu de la plateforme @param {any} p @param {any} l ligne */
function taxeParPlateforme(taxe, jeu, p, l) {
  const v = taxe && taxe.valeur;
  if (!objet(v) || v.version_code !== VERSION_TAXE_TVA || !Array.isArray(v.taxe_sejour) || !Array.isArray(v.a_prouver_706) || !Array.isArray(v.taxe_dans_706) || (v.cles_jeux || {})[p.id] !== jeu.cle) return false;
  const couple = v.taxe_sejour.filter((/** @type {any} */ x) => x && x.plateforme === p.pf && memeBien(x.bien, l.bien));
  if (couple.length !== 1 || couple[0].statut !== 'plateforme') return false;
  const siens = (/** @type {any[]} */ xs) => xs.filter((x) => x && (!x.plateforme || x.plateforme === p.pf) && (!x.bien || memeBien(x.bien, l.bien)));
  // le jeu juge le séjour entier mais ne nomme qu'un de ses paiements : la réserve touche chaque ligne de ce séjour ; sans fait connu ici, la
  // raison commence par le numéro du séjour visé, sinon elle vise le bien entier
  const vise = (/** @type {any} */ x) => { if (p.facture) return true; const y = x.fait && jeu.valeur.lignes.map(p.ligne).find((/** @type {any} */ z) => z.cle === x.fait); if (y) return y.cle === l.cle || (!!y.code && y.code === l.code); const n = /^(\S+) : /.exec(String(x.raison || '')); return !n || n[1] === String(l.code); };
  return !siens(v.taxe_dans_706).length && !siens(v.a_prouver_706).some(vise);
}

/** pourquoi la famille entière ne peut pas être écrite sans risque de double compte, ou null @param {any} p @param {any} e @param {any} jeu */
function refusFamille(p, e, jeu) {
  const motif = motifDe(p.id), v = jeu.valeur;
  if (!Object.hasOwn(e.comptes || {}, p.id)) return 'compte intermédiaire absent de la configuration';
  const libelles = new Map((e.banque || []).map((/** @type {any} */ l) => [`${l.compte}|${l.releve}|${l.rang}`, String(l.libelle || '')]));
  if (!Array.isArray(e.classement) || !Array.isArray(e.banque)) return 'classement de la banque non fourni';
  if (e.classement.some((/** @type {any} */ u) => u && /^70/.test(String(u.pcg)) && motif.test(libelles.get(String(u.id).replace(/#\d+$/, '')) || ''))) return 'versement de la plateforme déjà classé en recette : loyer compté deux fois';
  if (p.facture) {
    if (!Array.isArray(e.piecesDebits)) return 'pièces reliées non lues : commission peut-être déjà en charge';
    if (!Array.isArray(v.docs)) return 'documents du jeu absents';
    const ids = new Set(v.docs.map((/** @type {any} */ d) => String(d && d.id)));
    // vendeur non lu : la pièce peut être une facture de la plateforme
    if (e.piecesDebits.some((/** @type {any} */ x) => (!x.vendeur || motif.test(String(x.vendeur))) && !ids.has(String(x.cle).split('#')[0]))) return 'pièce de la plateforme reliée à un débit sans être une facture du jeu : commission peut-être déjà en charge';
    return null;
  }
  const n = e.nuits && e.nuits.valeur, entrees = (n && n.entrees) || {}, r = e.sejoursARecevoir;
  if (!e.liasseFraiche || !Array.isArray(e.od)) return 'liasse périmée ou écritures de fin d\'année absentes : double compte avec le 418 possible';
  if (!objet(r) || r.erreur || r.an !== e.an || !Array.isArray(r.sejours)) return 'séjours à recevoir absents : double compte avec le 418 possible';
  const meme = p.id === 'airbnb' ? entrees.airbnb === jeu.cle : Array.isArray(entrees.abritel) && entrees.abritel.includes(jeu.cle);
  return meme ? null : 'jeu « nuits » calculé sur un autre export : double compte avec le 418 possible';
}

/** Lot A77rb : régularisation payée dans l'exercice pour un séjour fini avant l'exercice précédent (règle lmnp-regularisation-sejour-ancien) ; les
 * séjours de l'exercice précédent restent écartés. Seulement une source dont la ligne porte la date du paiement. */
const REGUL_ANCIENNE = 'régularisation d\'un séjour ancien, motif non lu', SOURCES_AU_PAIEMENT = ['abritel'];
/** pourquoi une régularisation ne peut pas être écrite d'après les à-nouveaux ; null = rien à l'ouverture chez les tiers @param {any} ouvertures */
const ouvertureDouteuse = (ouvertures) => (!Array.isArray(ouvertures) ? 'à-nouveaux non lus'
  : ouvertures.some((/** @type {any} */ o) => !o || (/^(411|418|419|467|468)/.test(String(o.compte)) && (o.debit || 0) !== (o.credit || 0))) ? 'créance ou dette ouverte dans les à-nouveaux' : null);

const AUTRE_VERSEMENT = 'séjour partagé par nuits : autre versement d\'un exercice précédent non lu';
/** part des nuits d'avant d'une ligne de séjour sans doute propre ; null = pas de partage. Les dates de la ligne et du jeu « nuits » sont les mêmes ;
 * Airbnb : ligne relue dans tout l'export, avec ses doutes, même si le paiement n'est pas jugé ; Abritel : lignes du jeu, celles de l'exercice
 * @param {any} p @param {any} l @param {any} connu @param {any[]} lignes @param {any} champs @param {any[]} principal @param {number} an */
function partDuPrincipal(p, l, connu, lignes, champs, principal, an) {
  const tous = p.id === 'airbnb' ? principal : lignes.map((x) => (x === l ? { ...x, debut: dateLongue(champs.arrivee), fin: dateLongue(champs.depart), net: x.brut - (x.frais || 0), doutes: [] } : x)), x = tous.find((y) => y.cle === l.cle);
  if (!x || x.debut !== connu.arrivee || x.fin !== connu.depart || x.fin > `${an + 1}-01-01`) return null;
  const a = partAvant(x, tous, p.pf, `${an}-01-01`);
  return a && a.brut < l.brut ? { a, raison: x.versement && x.versement.date < `${an}-01-01` ? PART_PAYEE_AVANT : PART_AVANT } : null; // part de l'exercice nulle : rien à écrire, en entier
}

/** @param {any} p @param {any} e @param {any[]} connus */
function famille(p, e, connus) {
  const { an } = e, fin = `${an}-12-31`, debut = `${an}-01-01`, lendemain = `${an + 1}-01-01`, jeu = (e.jeux || {})[p.id];
  /** @type {any} */ const f = { famille: p.id, etat: 'complete', raisons: [], lignes: 0, brut: 0, ecrites: 0, brut_ecrit: 0, ecartees: 0, brut_ecarte: 0, brut_a_cheval: 0, nuits_avant: [], prouvees: 0, brut_prouve: 0, produit_manquant: [], biens: [] };
  /** @type {any[]} */ const od = [], ecartees = [];
  const fermer = (/** @type {string} */ etat, /** @type {string} */ raison) => ({ f: { ...f, etat, raisons: [raison] }, od: [], ecartees: [] });
  const incomplet = (/** @type {string} */ r) => { f.etat = 'incomplete'; if (!f.raisons.includes(r)) f.raisons.push(r); };
  if (jeu === null || jeu === undefined) return fermer('absente', 'jeu de faits absent');
  const v = jeu.valeur;
  if (!objet(v) || !Array.isArray(v.lignes) || !v.lignes.every(objet) || !Array.isArray(v.a_prouver)) return fermer('refusee', 'jeu de faits illisible');
  if (!p.versions().includes(v.version_code)) return fermer('refusee', 'jeu de faits d\'une autre version que le lecteur');
  const refus = refusFamille(p, e, jeu);
  if (refus) return fermer('refusee', refus);

  const lignes = v.lignes.map(p.ligne), vus = new Map(), biens = Array.isArray(e.biensConnus) ? e.biensConnus : [], idDe = (/** @type {any} */ x) => String((biens.find((b) => b && memeBien(b.id, x)) || { id: x }).id);
  f.biens = [...new Set([...v.lignes, ...connus.filter((s) => s.plateforme === p.pf)].map((x) => idDe(x.bien)))].sort(); // une seule écriture par bien
  const faits = e.faits instanceof Map ? e.faits : new Map();
  for (const l of lignes) vus.set(l.cle, (vus.get(l.cle) || 0) + 1);
  const recevoir = p.facture ? [] : e.sejoursARecevoir.sejours.filter((/** @type {any} */ s) => s.plateforme === p.pf), sources418 = new Set((e.od || []).map((/** @type {any} */ o) => String(o.source)));
  const au418 = (/** @type {any} */ code) => sources418.has(`regul-418-recevoir-${an}-${p.pf}-${code}`);
  const nuits = SOURCES.find((/** @type {any} */ s) => s.id === p.id).nuits, estSejour = (/** @type {any} */ l) => p.id !== 'airbnb' || nuits.sejour.includes(l.type);
  const docs = p.facture ? v.docs : [], debits = new Set((e.piecesDebits || []).map((/** @type {any} */ x) => String(x.cle).split('#')[0]));
  /** @type {any[]} */ const ecrits = [];
  const commun = { an, jeu, classement: e.classement, banque: e.banque, motif: motifDe(p.id) };
  const paiements = p.id === 'airbnb' ? paiementsAirbnb({ ...commun, principal: e.airbnbPrincipal, autres: e.airbnbAutres, paypal: e.paypal }) : p.id === 'abritel' ? paiementsAbritel({ ...commun, faits }) : null;
  const principal = p.id === 'airbnb' && Array.isArray(e.airbnbPrincipal) ? versementsAirbnb(e.airbnbPrincipal, SOURCES.find((/** @type {any} */ s) => s.id === p.id).devise).lignes : [];
  const facture = p.facture ? paiementsBooking({ ...commun, pieces: e.versementsBooking, devise: DEVISE }) : null, taxeReversee = (/** @type {any} */ l) => taxeParPlateforme(e.taxeTva, jeu, p, l);

  for (const l of lignes) {
    f.lignes += 1; if (entier(l.brut)) f.brut += l.brut;
    const champs = p.facture ? {} : (faits.get(l.cle) || {}).champs, compte = compteLoyer(l.bien, biens), ids = docs.filter((/** @type {any} */ d) => d && d.doc === l.cle);
    const s418 = recevoir.find((/** @type {any} */ s) => s.fait === l.cle), meme = estSejour(l) && recevoir.some((/** @type {any} */ s) => s.code === l.code), connu = p.facture ? null : connus.find((s) => s.plateforme === p.pf && s.code === l.code);
    // dates du séjour : jeu « nuits », sinon le fait
    const dates = p.facture ? null : connu || (champs ? (p.id === 'airbnb' ? { arrivee: champs.debut, depart: champs.fin } : { arrivee: dateLongue(champs.arrivee), depart: dateLongue(champs.depart) }) : null), arrivee = dates && dates.arrivee, depart = dates && dates.depart;
    const frais = l.frais === null || l.frais === undefined ? null : l.frais;
    const ancien = SOURCES_AU_PAIEMENT.includes(p.id) && dateOk(arrivee) && dateOk(depart) && arrivee < depart && depart <= `${an - 1}-01-01` && !(connu && connu.douteux), ferme = ancien ? ouvertureDouteuse(e.ouvertures) : null;
    const non = !l.cle || vus.get(l.cle) > 1 ? 'fait absent ou en double dans le jeu' : !entier(l.brut) || (frais !== null && !entier(frais)) ? 'montant illisible' : frais === null && estSejour(l) ? 'frais absents : jamais zéro'
      : !dateOk(l.date) || !String(l.date).startsWith(`${an}-`) ? 'date illisible ou hors de l\'exercice' : !compte ? 'bien sans compte de loyer unique' : !l.brut && !frais ? 'brut et frais nuls : rien à écrire'
        : p.facture && ids.length !== 1 ? 'document de la facture absent ou en double : double compte non exclu' : p.facture && debits.has(String(ids[0].id)) ? 'facture reliée à un débit de banque : double compte non exclu'
          : s418 ? (au418(l.code) ? 'séjour déjà au 418' : 'séjour au 418 dont l\'écriture est non écrite') : meme ? 'même réservation qu\'un séjour du 418, autre ligne' : !p.facture && !champs ? 'fait introuvable en base'
            : p.id === 'abritel' && l.brut - (frais || 0) !== l.paiement ? 'brut moins frais différent du paiement' : p.id === 'airbnb' && entier(champs.montant_ligne) && champs.montant_ligne !== l.brut - (frais || 0) ? 'montant de la ligne différent de brut moins frais'
              : ferme ? `${REGUL_ANCIENNE} : ${ferme}` : depart && depart <= debut && !ancien ? 'séjour entièrement de l\'exercice précédent' : arrivee && arrivee > fin ? 'séjour entièrement de l\'exercice suivant' : null;
    if (non) { f.ecartees += 1; if (entier(l.brut)) f.brut_ecarte += l.brut; ecartees.push({ famille: p.id, source: String(l.cle || '?'), montant: entier(l.brut) ? l.brut : null, raison: non }); if (!/^(séjour déjà au 418|brut et frais nuls)/.test(non)) incomplet('lignes écartées : voir la liste'); continue; }

    const paiement = paiements ? paiements(l.cle) : /** @type {any} */ (facture)(l), taxeLue = taxeReversee(l);
    /** @type {string[]} */ const reserves = paiement.raison ? [`relevé de la plateforme, versement à rapprocher de la banque : ${paiement.raison}`] : [];
    const doute = (/** @type {string} */ r) => { reserves.push(r); incomplet(r); };
    /** @type {any} */ let avant = null;
    if (p.facture) {
      if (paiement.raison) reserves.push('somme retenue par la plateforme non prouvée égale à la commission');
      if (paiement.raison || !taxeLue) reserves.push('taxe non lue sur la facture');
      if (paiement.cheval || connus.some((s) => s.plateforme === p.pf && memeBien(s.bien, l.bien) && s.arrivee < debut && s.depart > debut && s.depart.slice(0, 7) === l.periode)) { doute('nuits d\'un autre exercice comprises'); f.brut_a_cheval += l.brut; }
    } else {
      const cheval = !ancien && ((arrivee && arrivee < debut) || (depart && depart > lendemain)), propres = [...paiement.doutes]; // doutes propres à la ligne, hors dates
      if (champs.taxe_illisible || (!taxeLue && (p.id === 'abritel' || String(champs.colonnes_taxe || '').split(',').some((k) => k && champs[k])))) propres.push('taxe de séjour peut-être comprise dans le brut');
      if (p.id === 'airbnb' && !entier(champs.montant_ligne)) propres.push('net calculé, montant de la ligne non imprimé');
      if (p.id === 'airbnb' && !estSejour(l) && l.brut > 0) propres.push('nature non lue : loyer ou indemnité');
      if (ancien) doute(REGUL_ANCIENNE);
      else if (!connu) doute('séjour annulé ou dates du séjour non lues dans le jeu « nuits »');
      else if (connu.douteux) doute('dates du séjour contradictoires dans le jeu « nuits »');
      else if (cheval && !propres.length) avant = partDuPrincipal(p, l, connu, lignes, champs, principal, an);
      if (cheval && !avant) { doute('nuits d\'un autre exercice comprises'); f.brut_a_cheval += l.brut; }
      if (avant && p.id === 'abritel') doute(AUTRE_VERSEMENT);
      propres.forEach(doute);
    }
    // séjour partagé : la part d'avant sort du loyer et de la commission ; le compte de la plateforme reste à prouver
    if (avant) { f.nuits_avant.push(avant.a); incomplet(avant.raison); }
    const brut = l.brut - (avant ? avant.a.brut : 0), net = l.brut - (frais || 0) - (avant ? avant.a.net : 0);
    // loyer prouvé, commission non : seuls la commission et le net du compte intermédiaire restent à prouver
    const ecart = !reserves.length && paiement.commission ? paiement.commission : null, statutDe = (/** @type {string[]} */ r) => ({ statut: r.length ? 'a-prouver' : 'reliee', raison: r.join(' ; ') || null });
    const loyer = statutDe(reserves), reste = ecart ? statutDe([ecart]) : loyer, duCompte = avant ? statutDe([...reserves, avant.raison]) : reste, jambe = (/** @type {string} */ c, /** @type {number} */ m, x = reste) => ({ compte: c, debit: Math.max(m, 0), credit: Math.max(-m, 0), ...x });
    od.push({ journal: PG.code, journalLib: PG.lib, date: l.date, ...dateLue(p.facture ? l.emise : p.id === 'airbnb' ? dateAirbnb(faits.get(l.cle)) : (faits.get(l.cle) || {}).date), piece: String(l.code || l.cle), source: `plateforme|${an}|${l.cle}`, lib: `Loyer et commission ${p.pf}${p.facture ? ` ${l.periode}` : ''}`, statut: duCompte.statut,
      lignes: [jambe(e.comptes[p.id], net, duCompte), jambe(String(COMMISSION.compte), brut - net), jambe(/** @type {string} */ (compte), -brut, loyer)].filter((y) => y.debit || y.credit) });
    f.ecrites += 1; f.brut_ecrit += brut; if (!reserves.length) { f.brut_prouve += brut; if (!ecart && !avant) f.prouvees += 1; } if (estSejour(l) && (p.facture || l.brut > 0)) ecrits.push(l);
  }

  if (p.id === 'airbnb') recusDansJournal();

  /** reçus PayPal, isolés des loyers : une erreur ici n'efface aucun loyer */
  function recusDansJournal() {
    let r;
    try { r = recusPaypal({ ...commun, principal: e.airbnbPrincipal, autres: e.airbnbAutres, paypal: e.paypal }); } catch { r = { refus: 'relevé PayPal illisible', aProuver: 0, recus: [], ecartes: [] }; }
    if (!r) return;
    if (!r.refus && r.recus.length && !/^\d+$/.test(String(e.exploitant || ''))) r = { ...r, refus: 'reçus PayPal : compte de l\'exploitant absent de la configuration', recus: [] };
    if (r.refus) incomplet(r.refus);
    if (r.aProuver) incomplet(`lignes ou complétude à prouver dans le relevé PayPal : ${r.aProuver}`);
    if (r.ecartes.length) incomplet('reçus PayPal écartés : voir la liste');
    for (const x of r.ecartes) ecartees.push({ famille: p.id, ...x });
    for (const x of r.recus) {
      const s = { statut: x.raison ? 'a-prouver' : 'reliee', raison: x.raison };
      od.push({ journal: PG.code, journalLib: PG.lib, date: x.date, ...dateLue(x.date), piece: x.recu, source: `plateforme-paypal|${an}|${x.recu}`, lib: `Versement ${p.pf} reçu sur PayPal, compte de l'exploitant`, statut: s.statut,
        lignes: [{ compte: String(e.exploitant), debit: x.montant, credit: 0, ...s }, { compte: e.comptes[p.id], debit: 0, credit: x.montant, ...s }] });
    }
    f.paypal = { recus: r.recus.length, montant: r.recus.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.montant, 0), relies: r.recus.filter((/** @type {any} */ x) => !x.raison).length, ecartes: r.ecartes.length, a_prouver: r.aProuver };
  }

  // séjours connus ayant des nuits dans l'exercice et portés par aucune écriture
  for (const s of connus) {
    if (s.plateforme !== p.pf || (e.ecritsAilleurs || []).includes(`${s.plateforme}|${s.code}`) || (!s.douteux && (s.arrivee > fin || s.depart <= debut))) continue;
    if (p.facture ? ecrits.some((l) => l.periode === s.depart.slice(0, 7) && memeBien(l.bien, s.bien)) : ecrits.some((l) => l.code === s.code) || au418(s.code)) continue;
    f.produit_manquant.push(s);
  }
  if (f.produit_manquant.length) incomplet(`séjours connus sans loyer écrit (produit de l'exercice manquant) : ${f.produit_manquant.length}`);
  if (v.a_prouver.length) incomplet(`lignes ou complétude à prouver dans le jeu : ${v.a_prouver.length}`);
  // causes du 418 : celles de la plateforme, ou de toutes (ni plateforme ni bien) ; une cause d'un bien seul vise une autre source
  const causes = p.facture ? [] : e.sejoursARecevoir.causes;
  if (!Array.isArray(causes)) incomplet('causes des séjours à recevoir non lues');
  else { const n = causes.filter((/** @type {any} */ c) => c && c.incomplet && (c.plateforme ? c.plateforme === p.pf : !c.bien)).length; if (n) incomplet(`séjours ou versements d'après la clôture non calculés ou non prouvés complets au 418 (causes dans les séjours à recevoir) : ${n}`); }
  if (p.facture) incomplet('factures au mois : séjours non détaillés, séjour parti le 1er janvier non vu');
  if (!Array.isArray(e.ouvertures)) incomplet('à-nouveaux absents : un produit déjà compté l\'an dernier est possible');
  else if (e.ouvertures.some((/** @type {any} */ o) => o && /^(411|418|467)/.test(String(o.compte)) && (o.debit || 0) !== (o.credit || 0))) incomplet('créance ouverte dans les à-nouveaux : un produit déjà compté l\'an dernier est possible');
  return { f, od, ecartees };
}

/**
 * Écritures de loyers et commissions des plateformes ; jamais une exception ({ od: [], erreur }).
 * @param {{ an: number, comptes: Record<string, string>, exploitant?: string, biensConnus: any[] | null, jeux: Record<string, { cle: string, valeur: any } | null>, nuits: { cle: string, valeur: any } | null, faits: Map<string, any>,
 *   liasseFraiche: boolean, sejoursARecevoir: any, od: any[] | null, classement: any[], banque: any[], piecesDebits: { cle: string, vendeur: any }[] | null, ouvertures: any[] | null, ecritsAilleurs?: string[],
 *   airbnbPrincipal?: [string, any][] | null, airbnbAutres?: [string, any][][] | null, paypal?: { cle: string, valeur: any } | null, taxeTva?: { cle: string, valeur: any } | null, versementsBooking?: any[] | null, sansBookingACheval?: boolean }} e
 *   comptes : config/journal-entites.json › lmnp.intermediaires ; exploitant : lmnp.exploitant (108) ; faits : clé → fait des lignes airbnb et abritel ; sejoursARecevoir : fin_lmnp.sejours_a_recevoir ; od : écritures de
 *   fin d'année gardées ; classement, banque : jeu « classement » et lignes de banque ; piecesDebits : pièces reliées à un débit de l'exercice (null = non lues) ; ouvertures : à-nouveaux ;
 *   ecritsAilleurs : séjours « plateforme|numéro » écrits par journal-autre-profil.js ;
 *   airbnbPrincipal : tous les faits de l'export du jeu « airbnb » ; airbnbAutres : ceux de l'export de chaque autre profil déclaré (null = non lus) ; paypal, taxeTva : jeux actifs ;
 *   sansBookingACheval : aucun séjour Booking ne passe la clôture, prouvé (booking-cloture.js) ;
 *   versementsBooking : récapitulatifs de versements Booking du jeu « taxe-tva », tous biens, avec leurs faits
 * @returns {{ version: string, od: any[], familles: any[], ecartees: any[], non_calculees: string[], erreur?: string }}
 */
export function ecrituresPlateformes(e) {
  try {
    const n = e.nuits && e.nuits.valeur, connus = n && Array.isArray(n.biens) ? sejoursConnus(n) : [], r = PLATEFORMES.map((p) => famille(p, e, connus));
    return { version: VERSION_PLATEFORMES, od: r.flatMap((x) => x.od).sort((a, b) => parTexte(a.source, b.source)), familles: r.map((x) => x.f), ecartees: r.flatMap((x) => x.ecartees), non_calculees: e.sansBookingACheval === true ? [] : NON_CALCULEES };
  } catch (x) { return { version: VERSION_PLATEFORMES, od: [], familles: [], ecartees: [], non_calculees: NON_CALCULEES, erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}

/** causes possibles d'un reste au compte d'une plateforme : dites, jamais choisies */
const CAUSES = ['versement reçu sur un compte de banque non suivi', 'bien sans jeu de faits pour cette plateforme', 'règlement de l\'exercice précédent ou de l\'exercice suivant', 'ligne écartée ou séjour manquant'];

/** reste de chaque compte intermédiaire, jamais passé en charge ni en produit, jamais compensé avec un autre
 * @param {Record<string, string>} comptes @param {Record<string, any>} balance journal › balance @param {any[]} familles */
export function restesIntermediaires(comptes, balance, familles) {
  return Object.entries(comptes || {}).map(([famille, compte]) => {
    const solde = Object.hasOwn(balance || {}, compte) ? balance[compte].solde : 0, f = familles.find((x) => x.famille === famille), biens = f ? f.biens.length : null;
    // gérant (lot A77j) ou conciergerie (lot A77L) : à côté du solde du 467, celui que le gérant imprime et celui qu'on attend, ou null s'il n'est pas calculable
    if (f && (f.gerant || f.conciergerie)) return { famille, compte, solde, biens, causes: solde || (f.attendu !== null && f.attendu !== solde) ? f.causes : [], attendu: f.attendu, egal: f.attendu === null ? null : f.attendu === solde, imprime: f.soldes ? f.soldes.fin : null };
    const causes = !solde ? [] : !f ? ['relevés de cet intermédiaire pas encore écrits dans le journal'] : f.etat === 'refusee' || f.etat === 'absente' ? ['loyers et commissions de la plateforme non écrits'] : [...CAUSES, ...(biens && biens > 1 ? [`un même compte sert à ${biens} biens`] : [])];
    return { famille, compte, solde, biens, causes };
  });
}
