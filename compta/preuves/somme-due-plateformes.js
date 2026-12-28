// Lot A77se (24/12/2026, étape 77) : somme due au 31/12 par une plateforme qui paie séjour par séjour (Airbnb, Abritel), à côté du solde de
// son compte 467. Règle : config/decisions-compta.json › lmnp-somme-due-plateforme. Fonctions pures, montants en centimes.
//  - elle se lit sur les versements imprimés, jamais sur le solde du journal ; elle ne change aucune écriture ;
//  - versement reçu : payé en banque au 31/12 ou relié à un reçu PayPal, par la règle de versements-banque.js ; versement en attente : rien ne
//    le paie au 31/12 et son délai de banque dépasse la clôture ; tout le reste est « non expliqué » ;
//  - un seul versement non expliqué, un document ou une banque incomplets : somme inconnue (null), jamais zéro par défaut ;
//  - Booking (facture mensuelle) : versements imprimés de ses récapitulatifs (booking-cloture.js), lot restes-plateformes-1 ;
//  - écart : dit « expliqué » (ecart_causes) seulement si des causes lues ailleurs le refont au centime ; il reste au compte, à prouver.
// Limites : un versement d'un exercice d'avant jamais arrivé n'est vu que dans l'écart ; Abritel reste inconnue tant qu'un de ses exports,
// même celui de l'an d'avant, est daté d'avant la clôture. Cas : docs/lancements/LOT-A77se.json.
import { createRequire } from 'node:module';
import { VERSION_ABRITEL } from '../faits/abritel.js';
import { VERSION_AIRBNB } from '../faits/airbnb.js';
import { VERSION_PAYPAL } from '../faits/paypal.js';
import { lireBooking } from './booking-cloture.js';
import { JEUX_PLATEFORMES, motifDe } from './journal-plateformes.js';
import { PART_PAYEE_AVANT } from './partage-nuits.js';
import { memeBien } from '../../api/_meme_bien.js';
import { dateOk } from './ligne-fec.js';
import { versementsAbritel } from './versements-abritel-booking.js';
import { versementsAirbnb } from './versements-airbnb.js';
import { INTROUVABLE, creditsDe, jugePaiements, plusJours, reglesCredits, rejetsDe } from './versements-banque.js';

const req = createRequire(import.meta.url);
const SOURCES = req('../../config/intermediaires.json').sources;
const sourceDe = (/** @type {string} */ id) => SOURCES.find((/** @type {any} */ s) => s.id === id);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const parDate = (/** @type {any} */ a, /** @type {any} */ b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.montant - b.montant);
/** réserves du journal qui empêchent de dire qu'un versement est arrivé ou non */
export const BANQUE_INCOMPLETE = ['aucune-ligne-de-banque', 'classement-non-fourni', 'banque-non-controlee', 'releve-manquant-ou-en-double', 'lignes-illisibles', 'lignes-en-double', 'classement-en-double'];
/** seule raison du relevé PayPal qui n'est pas un trou : le versement y a été cherché et n'y est pas (compta/faits/paypal.js) */
const PAS_RETROUVE = /^pas retrouvé sur PayPal/;
const LIMITES = 'séjour versé après le 31/12 : compté au 418, pas ici ; versement d\'un exercice d\'avant jamais arrivé : visible seulement dans l\'écart';

/** somme inconnue, avec ses raisons @param {string[]} raisons */
const inconnue = (raisons) => ({ du: null, ecart: null, du_statut: 'inconnue', du_raisons: raisons, du_attente: [], du_dit: 'somme due inconnue', du_codes: [], ecart_causes: null });
/** codes des réserves d'une somme due « à prouver », même ordre que les phrases ; les quatre premiers sont des papiers manquants */
export const CODES_PAPIER = Object.freeze(['tirage-non-imprime', 'completude', 'credits-sans-bien', 'credits-sans-versement']);
const PHRASES = { 'tirage-non-imprime': 'date de tirage de l\'export non imprimée', completude: 'factures de la plateforme : liste des mois attendus non lue' };
/** causes d'un écart entre le solde et la somme due */
export const CAUSES_ECART = Object.freeze(['nuits-avant', 'commission-facture', 'credits-sans-versement']);

/** reçus PayPal reliés, un par un ; trou = pourquoi un versement absent du relevé peut quand même y être arrivé
 * @param {any} paypal @param {any} jeu jeu « airbnb » @param {number} an @returns {{ recus: Map<string, number>, trou: string | null }} */
function lirePaypal(paypal, jeu, an) {
  const vide = (/** @type {string | null} */ trou) => ({ recus: new Map(), trou });
  if (paypal === null || paypal === undefined) return vide(null);
  const v = paypal.valeur;
  if (!v || !Array.isArray(v.versements) || !Array.isArray(v.a_prouver)) return vide('relevé PayPal illisible');
  if (v.version_code !== VERSION_PAYPAL) return vide('relevé PayPal lu par une autre version du lecteur');
  if (v.jeu_versements !== jeu.cle) return vide('relevé PayPal relié à un autre export de la plateforme');
  const recus = new Map(), pris = new Set();
  for (const x of v.versements) {
    if (!x || !x.fait || !x.recu || recus.has(String(x.fait)) || pris.has(x.recu) || !dateOk(x.date) || !x.date.startsWith(`${an}-`)) return vide('reçu PayPal sans référence, sans date de l\'exercice ou en double');
    recus.set(String(x.fait), x.montant); pris.add(x.recu);
  }
  const trous = v.a_prouver.filter((/** @type {any} */ x) => !x || !PAS_RETROUVE.test(String(x.raison)));
  return { recus, trou: trous.length || (v.complet !== true && !v.a_prouver.length) ? 'relevé PayPal incomplet' : null };
}

/** versements d'Airbnb, profil principal et autres profils ; raison = pourquoi ils ne sont pas tous lus @param {any} jeu @param {any} e */
function lireAirbnb(jeu, e) {
  const v = jeu.valeur, { an, airbnbPrincipal: principal, airbnbAutres: autres } = e;
  if (v.version_code !== VERSION_AIRBNB) return { raison: 'export lu par une autre version du lecteur' };
  if (v.a_prouver.some((/** @type {any} */ x) => !x || !x.fait || /^versement/.test(String(x.raison)))) return { raison: 'export incomplet ou versements à prouver dans l\'export' };
  if (!Array.isArray(principal) || !principal.length) return { raison: 'versements de l\'export non lus' };
  if (!Array.isArray(autres) || autres.some((x) => !Array.isArray(x) || !x.length)) return { raison: 'export d\'un autre profil absent, illisible ou tiré trop tôt' };
  const lus = [principal, ...autres].map((f) => versementsAirbnb(f, sourceDe('airbnb').devise));
  if (lus.some((p) => !p.versements.some((x) => dateOk(x.date) && x.date.startsWith(`${an}-`)))) return { raison: 'aucun versement de l\'exercice lu' };
  if (lus.some((p) => p.lignes.some((l) => !l.versement))) return { raison: 'ligne de l\'export sans versement en face' };
  return { tous: lus.flatMap((p) => p.versements), reserves: [], avantNonLus: false, ...lirePaypal(e.paypal, jeu, an), sansPaypal: !e.paypal };
}

/** versements d'Abritel : les lignes d'un bien payées le même jour @param {any} jeu @param {any} e */
function lireAbritel(jeu, e) {
  const v = jeu.valeur, dates = (Array.isArray(v.docs) ? v.docs : []).map((/** @type {any} */ d) => String((d && d.modifie) || '').slice(0, 10));
  if (v.version_code !== VERSION_ABRITEL) return { raison: 'export lu par une autre version du lecteur' };
  if (v.a_prouver.length) return { raison: 'lignes à prouver dans l\'export' };
  // le jeu réunit l'export de l'exercice et celui d'avant, sans dire lequel est lequel : chacun doit être d'après la clôture
  if (!dates.length || dates.some((/** @type {string} */ d) => !dateOk(d) || d <= `${e.an}-12-31`)) return { raison: 'export enregistré avant la fin de l\'exercice, ou sans date' };
  if (v.docs_sans_fait) return { raison: 'export sans aucune ligne lue' };
  const { versements } = versementsAbritel(v.lignes);
  if (!versements.some((x) => dateOk(x.date) && x.date.startsWith(`${e.an}-`))) return { raison: 'aucun versement de l\'exercice lu' };
  return { tous: versements, reserves: ['tirage-non-imprime'], avantNonLus: true, recus: new Map(), trou: null, sansPaypal: true };
}

/** crédits de la plateforme en banque qu'aucun versement reçu n'explique : chaque versement prend le premier crédit de son montant
 * @param {any[]} credits @param {any[]} preneurs @param {number} delai */
function sansVersement(credits, preneurs, delai) {
  const libres = new Set([...credits].sort(parDate));
  for (const v of [...preneurs].sort(parDate)) { const c = [...libres].find((x) => x.montant === v.montant && x.date >= v.date && x.date <= plusJours(v.date, delai)); if (c) libres.delete(c); }
  return [...libres];
}

/** part nette des nuits d'avant laissée au compte par le partage par nuits, plateformes et autres profils ; null = pas sûre @param {string} id @param {any[]} familles */
export function nuitsAvant(id, familles) {
  const siennes = familles.filter((f) => f && String(f.famille).split('-')[0] === id.split('-')[0]), nuits = siennes.flatMap((f) => f.nuits_avant || []);
  if (nuits.length && siennes.some((f) => (f.raisons || []).some((/** @type {any} */ r) => r === PART_PAYEE_AVANT || /versement hors de l'exercice/.test(String(r))))) return null;
  return nuits.every((x) => entier(x.net)) ? { montant: -nuits.reduce((t, x) => t + x.net, 0), nombre: nuits.length } : null;
}
/** causes de l'écart, chacune lue ailleurs que dans l'écart ; null si elles ne le refont pas au centime, même nul (deux erreurs contraires s'annulent)
 * @param {string} id @param {any} e @param {number} ecart @param {{ montant: number, sejours: number } | null | undefined} commission @param {any[]} orphelins */
function causesDe(id, e, ecart, commission, orphelins) {
  const nuits = nuitsAvant(id, e.familles || []);
  if (!nuits || commission === null) return null;
  const causes = [{ cause: 'nuits-avant', ...nuits }, { cause: 'commission-facture', montant: commission ? commission.montant : 0, nombre: commission ? commission.sejours : 0 }, { cause: 'credits-sans-versement', montant: -orphelins.reduce((t, c) => t + c.montant, 0), nombre: orphelins.length }].filter((x) => x.montant);
  return causes.reduce((t, x) => t + x.montant, 0) === ecart ? causes : null;
}

/** @param {string} id @param {any} e @param {number} solde */
function sommeDue(id, e, solde) {
  const { an, classement, banque } = e, debut = `${an}-01-01`, fin = `${an}-12-31`, source = sourceDe(id), jeu = (e.jeux || {})[id];
  if (!jeu) return inconnue(['aucun document lu']);
  if (!jeu.valeur || !Array.isArray(jeu.valeur.lignes) || !Array.isArray(jeu.valeur.a_prouver)) return inconnue(['export illisible']);
  if (!e.journal || !Array.isArray(e.journal.raisons) || !Array.isArray(classement) || !Array.isArray(banque) || e.journal.raisons.some((/** @type {any} */ r) => BANQUE_INCOMPLETE.includes(r.code))) return inconnue(['banque de l\'exercice incomplète ou non contrôlée']);
  /** @type {any} */ const lu = id === 'airbnb' ? lireAirbnb(jeu, e) : id === 'abritel' ? lireAbritel(jeu, e) : lireBooking(jeu, e);
  if (lu.raison) return inconnue([lu.raison]);

  // un crédit d'après la clôture ne rend pas le versement reçu au 31/12
  const delai = lu.delai || source.banque.apresJours, motif = motifDe(id), regles = reglesCredits(id), avant = banque.filter((l) => l && l.montant > 0 && dateOk(l.date) && l.date >= debut && l.date <= fin);
  const credits = creditsDe(classement, regles).filter((c) => c.date <= fin), rejets = rejetsDe(banque, motif);
  // versement d'un bien (Abritel) : un crédit d'un autre bien ne le paie pas ; un crédit sans bien du même montant est réclamé par les versements de tous les biens
  const juge = (/** @type {any} */ v) => jugePaiements({ an, tous: !v.bien || credits.some((c) => !c.bien && c.montant === v.montant) ? lu.tous : lu.tous.filter((/** @type {any} */ y) => memeBien(y.bien, v.bien)), credits: credits.filter((c) => !v.bien || !c.bien || memeBien(c.bien, v.bien)), rejets, delai, recus: lu.recus, avantNonLus: lu.avantNonLus })(v);
  const siens = lu.tous.filter((/** @type {any} */ v) => !dateOk(v.date) || v.date.startsWith(`${an}-`)), juges = siens.map((/** @type {any} */ v) => ({ v, non: juge(v) }));
  const ids = new Set(classement.filter((u) => u && regles.includes(u.regle)).map((u) => String(u.id).replace(/#\d+$/, '')));
  const preneurs = [...juges.filter((/** @type {any} */ x) => !x.non && !lu.recus.has(x.v.cle)).map((/** @type {any} */ x) => x.v), ...lu.tous.filter((/** @type {any} */ v) => dateOk(v.date) && v.date < debut)];
  const libres = sansVersement(avant.filter((l) => motif.test(String(l.libelle || '')) || ids.has(`${l.compte}|${l.releve}|${l.rang}`)), preneurs, delai);

  /** @type {any[]} */ const attente = [...(lu.apres || [])];
  /** @type {Map<string, number>} */ const nonExpliques = new Map();
  for (const { v, non } of juges) {
    const entre = (/** @type {any} */ l) => l.date >= v.date && l.date <= plusJours(v.date, delai);
    const raison = !v.illisible && entier(v.montant) && v.montant <= 0 ? 'versement négatif ou nul : somme retenue par la plateforme' : non !== INTROUVABLE ? non
      : lu.trou ? `versement introuvable en banque, et ${lu.trou}` : plusJours(v.date, delai) <= fin ? 'versement introuvable, son délai de banque fini avant la clôture'
        : avant.some((l) => l.montant === v.montant && entre(l)) ? 'versement de fin d\'année : un crédit du même montant existe en banque, peut-être mal classé'
          : libres.some(entre) ? 'versement de fin d\'année : un crédit de la plateforme d\'un autre montant existe en banque, sans versement en face' : null;
    if (raison) nonExpliques.set(raison, (nonExpliques.get(raison) || 0) + 1); else if (non) attente.push({ date: v.date, montant: v.montant });
  }
  if (nonExpliques.size) return inconnue([...nonExpliques].map(([r, n]) => `${r} (${n})`).sort());
  // crédit des premiers jours : il peut payer un versement de l'exercice d'avant
  const orphelins = libres.filter((c) => c.date > plusJours(`${an - 1}-12-31`, delai)), du = attente.reduce((t, x) => t + x.montant, 0);
  const sansBien = siens.some((/** @type {any} */ v) => v.bien) && credits.some((c) => !c.bien);
  const codes = [...lu.reserves, ...(sansBien ? ['credits-sans-bien'] : []), ...(orphelins.length ? ['credits-sans-versement'] : []), ...(attente.length ? ['versement-en-attente', ...(lu.sansPaypal ? ['paypal-non-lu'] : [])] : [])];
  const raisons = [...lu.reserves.map((/** @type {keyof typeof PHRASES} */ c) => PHRASES[c]), ...(sansBien ? ['crédits de la plateforme sans bien lu : rapprochés au montant et à la date seulement'] : []), ...(orphelins.length ? [`crédits de la plateforme en banque sans versement en face (${orphelins.length})`] : []), ...(attente.length ? ['versement en attente : réception en janvier non lue', ...(lu.sansPaypal ? ['aucun relevé PayPal lu pour cette plateforme : le versement a pu y arriver'] : [])] : [])];
  return { du, ecart: solde - du, du_statut: raisons.length ? 'a-prouver' : 'lue', du_raisons: raisons, du_attente: attente.sort(parDate), du_dit: `${attente.length ? `versements imprimés et pas arrivés au 31/12 : ${attente.length}` : 'aucun versement imprimé en attente'} ; ${LIMITES}`, du_codes: codes, ecart_causes: causesDe(id, e, solde - du, lu.commission, orphelins) };
}

/**
 * Ajoute à chaque plateforme la somme qu'elle doit au 31/12 et l'écart avec le solde de son compte ; les autres intermédiaires ne changent pas.
 * @param {any[]} restes journal-plateformes.js › restesIntermediaires @param {{ an: number, journal: any, jeux: Record<string, { cle: string, valeur: any } | null>, airbnbPrincipal: [string, any][] | null, airbnbAutres: [string, any][][] | null, paypal: any, classement: any[], banque: any[], taxeTva?: any, versementsBooking?: any[] | null, familles?: any[] }} e
 *   journal : résultat de journalLmnp ; les autres champs : mêmes entrées que journal-plateformes.js › ecrituresPlateformes ;
 *   familles : celles des journaux des plateformes et des autres profils (nuits d'avant)
 * @returns {any[]} champs ajoutés : du (centimes, null = inconnue), ecart (solde − du, null = inconnu), du_statut (lue, a-prouver, inconnue), du_raisons, du_attente, du_dit,
 *   du_codes (réserves, liste fermée), ecart_causes (causes qui refont l'écart au centime, [] sans écart ni cause, null = non expliqué, même si l'écart est nul)
 */
export function avecSommesDues(restes, e) {
  return restes.map((r) => {
    if (!JEUX_PLATEFORMES.includes(r.famille)) return r;
    try { return { ...r, ...sommeDue(r.famille, e, r.solde) }; } catch { return { ...r, ...inconnue(['calcul impossible']) }; }
  });
}
/** plateformes dont le solde du compte diffère de la somme due lue, ou l'égale par compensation, sans causes qui refont l'écart @param {any[]} restes */
export const soldesDifferents = (restes) => restes.filter((r) => JEUX_PLATEFORMES.includes(r.famille) && entier(r.ecart) && (r.ecart !== 0 ? !(r.ecart_causes || []).length : r.ecart_causes === null)).length;
