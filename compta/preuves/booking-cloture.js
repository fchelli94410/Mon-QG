// Lot restes-plateformes-1 (28/12/2026, étape 77) : Booking à la clôture. Fonctions pures, montants en centimes.
//  - lireBooking : versements imprimés sur les récapitulatifs, pour la somme due (somme-due-plateformes.js) ; lus seulement si chaque facture du
//    mois égale au centime les ventes de ses séjours ; tout doute = une raison, jamais zéro par défaut ;
//  - aucunSejourACheval : vrai seulement si les relevés mensuels de l'année suivante (par mois de départ, tous biens) prouvent qu'aucun séjour
//    ne passe la clôture ; un départ du 1er janvier n'a aucune nuit dans l'année suivante : il se lit sur ces relevés, pas sur les nuits.
// Limite : un séjour plus long que tous ceux lus, parti après les relevés lus, n'est pas vu. Règle : lmnp-somme-due-plateforme.
// Cas : docs/lancements/LOT-restes-plateformes-1.json.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { ecartJours, moisBesoin } from '../../api/_lmnp_nuits.js';
import { etatMois } from '../faits/booking-mois.js';
import { versionsMemesMontants } from '../faits/factures.js';
import { VERSION_NUITS } from '../faits/nuits.js';
import { lignesVersements, versementsDe } from '../faits/taxe-releves.js';
import { VERSION_TAXE_TVA } from '../faits/taxe-tva.js';
import { dateOk } from './ligne-fec.js';
import { douteSejour, horsSejours, versementsBooking } from './versements-abritel-booking.js';

const req = createRequire(import.meta.url);
const INTER = req('../../config/intermediaires.json'), SOURCES = INTER.sources, STATUTS = INTER.piecesNuits.statuts, DEVISE = SOURCES.find((/** @type {any} */ s) => s.id === 'abritel').devise, BOOKING = req('../../config/taxe-tva.json').taxeSejour.plateformes.booking;
const ID = 'booking-saint-maurice', SOURCE = SOURCES.find((/** @type {any} */ s) => s.id === ID);
/** établissements dont une facture au mois peut contenir un séjour de l'année d'avant */
export const ETABLISSEMENTS = Object.freeze(Object.keys((SOURCE && SOURCE.proprietes) || {}));
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const somme = (/** @type {any[]} */ l, /** @type {(x: any) => number} */ f) => l.reduce((t, x) => t + f(x), 0);

/**
 * Versements Booking de tous les biens du compte.
 * @param {{ cle: string, valeur: any }} jeu jeu des factures @param {{ an: number, taxeTva: any, versementsBooking: any[] | null }} e
 * @returns {any} { raison } ou { tous, apres, commission, … } : apres = nets des séjours de l'exercice versés après la clôture ;
 *   commission = net des factures moins net imprimé de leurs séjours, null si une facture s'en écarte de plus d'un centime par séjour
 */
export function lireBooking(jeu, e) {
  const { an } = e, debut = `${an}-01-01`, fin = `${an}-12-31`, v = jeu.valeur, taxe = e.taxeTva && e.taxeTva.valeur;
  if (!versionsMemesMontants('booking').includes(v.version_code)) return { raison: 'factures lues par une autre version du lecteur' };
  if (v.a_prouver.some((/** @type {any} */ x) => !x || x.doc || x.periode)) return { raison: 'facture à prouver dans le jeu' };
  if (!taxe || taxe.version_code !== VERSION_TAXE_TVA || ((taxe.cles_jeux || {})[ID] ?? null) !== jeu.cle) return { raison: 'récapitulatifs de versements absents, ou lus avec d\'autres factures : jeu « taxe-tva » à refaire' };
  if (!Array.isArray(e.versementsBooking)) return { raison: 'récapitulatifs de versements non lus' };
  const toutes = e.versementsBooking.filter((p) => p && p.sorte === 'versements-booking');
  /** @type {any[]} */ const biens = [], tous = [], notes = v.lignes.map((/** @type {any} */ l) => ({ bien: l.bien, periode: l.periode, ventes: (l.montants || {}).ventes, commission: (l.montants || {}).commission }));
  for (const b of [...toutes.map((p) => p.bien), ...notes.map((/** @type {any} */ f) => f.bien)]) if (!biens.some((x) => memeBien(x, b))) biens.push(b);
  let commission = 0, sejours = 0, arrondi = true;
  for (const bien of biens) {
    const siennes = versementsDe({ pieces: toutes }, bien), duBien = notes.filter((/** @type {any} */ f) => memeBien(f.bien, bien));
    if (!siennes.length || !siennes.every((p) => !p.illisible && Array.isArray(p.faits) && p.faits.length)) return { raison: 'récapitulatif de versements absent, illisible ou vide pour un bien' };
    const k = versementsBooking(lignesVersements(siennes), BOOKING, DEVISE, horsSejours(siennes));
    if (k.lignes.some((l) => !dateOk(l.debut) || !dateOk(l.fin) || !dateOk(l.date))) return { raison: 'dates d\'un séjour illisibles dans un récapitulatif' };
    const ailleurs = lignesVersements(toutes.filter((p) => !memeBien(p.bien, bien) && Array.isArray(p.faits))), refs = new Set(ailleurs.map((/** @type {any} */ x) => x.reference)), partages = new Set(ailleurs.map((/** @type {any} */ x) => x.versement));
    const doute = k.lignes.map((l) => douteSejour(l, refs)).find(Boolean);
    if (doute) return { raison: `séjour d'un récapitulatif : ${doute}` };
    if (k.versements.some((x) => x.hors)) return { raison: 'versement qui contient un dépôt de garantie ou un ajustement' };
    if (k.versements.some((x) => partages.has(x.cle))) return { raison: 'même versement sous deux biens' };
    for (const f of duBien) {
      const mois = k.lignes.filter((l) => l.fin.slice(0, 7) === f.periode);
      if (duBien.filter((/** @type {any} */ y) => y.periode === f.periode).length > 1) return { raison: 'deux factures pour le même mois' };
      if (!entier(f.ventes) || !entier(f.commission)) return { raison: 'montant d\'une facture illisible' };
      if (!mois.length || somme(mois, (l) => l.brut) !== f.ventes) return { raison: 'ventes d\'une facture différentes des séjours partis dans son mois' };
      const ecart = f.ventes - f.commission - somme(mois, (l) => l.net);
      if (Math.abs(ecart) > mois.length) arrondi = false;
      if (ecart) { commission += ecart; sejours += mois.length; }
    }
    for (const x of k.versements) {
      const ses = k.lignes.filter((l) => l.versement === x), exercice = dateOk(x.date) && x.date.startsWith(`${an}-`);
      if (exercice && ses.some((l) => l.fin > fin || l.fin <= debut)) return { raison: 'versement de l\'exercice pour un séjour fini avant, ou parti après la clôture' };
      tous.push({ ...x, cle: `${bien}|${x.cle}`, bien, ses });
    }
  }
  if (!tous.some((x) => dateOk(x.date) && x.date.startsWith(`${an}-`))) return { raison: 'aucun versement de l\'exercice lu' };
  const apres = tous.filter((x) => x.date > fin).map((x) => ({ date: x.date, montant: somme(x.ses.filter((/** @type {any} */ l) => l.fin <= fin && l.fin > debut), (l) => l.net) })).filter((x) => x.montant);
  return { tous, apres, delai: BOOKING.delaiBanque, commission: arrondi ? { montant: commission, sejours } : null, reserves: v.a_prouver.length ? ['completude'] : [], avantNonLus: true, recus: new Map(), trou: null, sansPaypal: true };
}

/** mois de l'année suivante dont le relevé peut porter un séjour de décembre @param {number} an @param {number} plusLong */
const moisApres = (an, plusLong) => moisBesoin(an, 12, plusLong).filter((p) => p > `${an}-12`);

/**
 * Aucun séjour Booking ne passe la clôture : prouvé par les relevés mensuels de l'année suivante ?
 * @param {{ an: number, nuits: any, suivant: any, releves: any[] | null }} e nuits, suivant : jeux « nuits » de l'exercice et de l'année suivante ;
 *   releves : relevés mensuels du jeu suivant (entrees.releves_mois), avec leurs faits ; null = non lus
 * @param {string[]} [etablissements] établissements facturés au mois
 * @returns {boolean}
 */
export function aucunSejourACheval({ an, nuits, suivant, releves }, etablissements = [...ETABLISSEMENTS]) {
  try {
    const fin = `${an}-12-31`, apres = `${an + 1}-`;
    if (!etablissements.length || !nuits || nuits.version_code !== VERSION_NUITS || !suivant || suivant.version_code !== VERSION_NUITS || !Array.isArray(releves) || !releves.length || releves.some((p) => !p.mois)) return false;
    // jeu listé par mois touchés : tous les séjours Booking lus, pour le plus long
    const lus = [nuits, suivant].flatMap((j) => j.biens.flatMap((/** @type {any} */ b) => b.mois.flatMap((/** @type {any} */ m) => m.reservations))).filter((/** @type {any} */ x) => x.plateforme === 'booking');
    const e = etatMois(an + 1, releves.filter((p) => p.mois.startsWith(apres)), STATUTS), plusLong = Math.max(e.plusLong, ...lus.map((/** @type {any} */ x) => ecartJours(x.arrivee, x.depart)));
    if (!Number.isFinite(plusLong) || !moisApres(an, plusLong).every((p) => e.mois[p] && e.mois[p].etat === 'ok' && etablissements.every((x) => e.mois[p].etablissements.includes(x)))) return false;
    return !e.lignes.some(([, l]) => STATUTS[l.champs.statut] !== 'annulee' && l.champs.arrivee <= fin && l.champs.depart > fin);
  } catch { return false; }
}
