// Lot A26j-3 (24/12/2026, étape 26) : paiement prouvé des loyers et commissions Abritel et Booking. Fonctions pures, montants en centimes.
//  - Abritel : les lignes d'un même bien payées le même jour font un seul versement, lignes écartées du journal comprises ; une ligne à prouver
//    dans le jeu, ou une somme reprise sans séjour connu, laisse toutes les lignes à prouver ;
//  - Booking : la facture du mois est prouvée par les récapitulatifs de versements du même bien : séjours partis dans le mois, ventes hors taxe
//    égales au centime, chaque versement payé en entier par un seul crédit de ce bien ; la commission est jugée à part, au centime aussi.
// Limite : une somme reprise par la plateforme et payée un exercice suivant n'est pas vue (documents de l'exercice seulement).
// Cas : docs/lancements/LOT-A26j-3.json.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { lignesVersements, versementsDe } from '../faits/taxe-releves.js';
import { dateLongue } from './pieces.js';
import { dateOk } from './ligne-fec.js';
import { creditsDe, facesPaiements, groupesPaiements, jugePaiements, rejetsDe, reglesCredits } from './versements-banque.js';

const req = createRequire(import.meta.url);
const ABRITEL = req('../../config/intermediaires.json').sources.find((/** @type {any} */ s) => s.id === 'abritel'), BOOKING = req('../../config/taxe-tva.json').taxeSejour.plateformes.booking;
/** part de la configuration qui décide de ces preuves (son empreinte va dans les sources du journal) */
export const CONFIG_VERSEMENTS = [ABRITEL.banque, ABRITEL.nuits, BOOKING];
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
/** crédits qui peuvent payer ce bien ; sans bien lu, le crédit compte mais ne prouve rien @param {any[]} credits @param {any} bien */
const pourBien = (credits, bien) => credits.filter((c) => !c.bien || memeBien(c.bien, bien)).map((c) => ({ ...c, sur: c.sur && !!c.bien }));

/** versements d'Abritel : les lignes d'un même bien payées le même jour ; « de » rend le versement d'une ligne @param {any[]} brutes lignes du jeu */
export function versementsAbritel(brutes) {
  /** @type {any[]} */ const versements = [];
  const par = new Map(brutes.map((l) => {
    let v = versements.find((x) => x.date === l.date && memeBien(x.bien, l.bien));
    if (!v) { v = { cle: `${l.bien}|${l.date}`, bien: l.bien, date: l.date, montant: 0, somme: 0, vide: false, illisible: false }; versements.push(v); }
    if (entier(l.paiement)) { v.montant += l.paiement; v.somme += l.paiement; } else v.illisible = true;
    return [l, v];
  }));
  return { versements, de: (/** @type {any} */ l) => par.get(l) };
}

const INCOMPLET = 'lignes à prouver dans le jeu : somme de chaque versement non sûre';
/** entrées de la règle de paiement pour un versement : versements et crédits de son bien @param {number} an @param {any} v @param {any[]} versements @param {any[]} credits @param {any[]} rejets */
const entreesDuBien = (an, v, versements, credits, rejets) => ({ an, tous: versements.filter((x) => memeBien(x.bien, v.bien)), credits: pourBien(credits, v.bien), rejets, delai: ABRITEL.banque.apresJours, avantNonLus: true });

/**
 * Lot A77lg : versements d'Abritel et leur paiement, pour le lettrage du compte de la plateforme ; même preuve que paiementsAbritel.
 * @param {{ an: number, jeu: { valeur: any }, classement: any[], banque: any[], motif: RegExp }} e
 * @returns {{ raison: string | null, groupes: ReturnType<typeof groupesPaiements> }} raison = pourquoi aucun groupe n'est jugé
 */
export function groupesAbritel({ an, jeu, classement, banque, motif }) {
  if (jeu.valeur.a_prouver.length) return { raison: INCOMPLET, groupes: [] };
  const brutes = jeu.valeur.lignes, credits = creditsDe(classement, reglesCredits('abritel')), rejets = rejetsDe(banque, motif), { versements, de } = versementsAbritel(brutes);
  return { raison: null, groupes: groupesPaiements(versements, (v) => facesPaiements(entreesDuBien(an, v, versements, credits, rejets))(v), (v) => brutes.filter((/** @type {any} */ l) => de(l) === v).map((/** @type {any} */ l) => String(l.fait))) };
}

/**
 * Preuve du paiement de chaque ligne du jeu « abritel ».
 * @param {{ an: number, jeu: { valeur: any }, faits: Map<string, any>, classement: any[], banque: any[], motif: RegExp }} e faits : clé → fait des lignes
 * @returns {(cle: string) => { raison: string | null, doutes: string[] }} raison = pourquoi le paiement n'est pas prouvé ; doutes = raisons propres à la ligne
 */
export function paiementsAbritel({ an, jeu, faits, classement, banque, motif }) {
  const brutes = jeu.valeur.lignes, credits = creditsDe(classement, reglesCredits('abritel')), rejets = rejetsDe(banque, motif);
  const { versements, de } = versementsAbritel(brutes);
  const lignes = brutes.map((/** @type {any} */ l) => {
    const c = (faits.get(l.fait) || {}).champs || {};
    return { cle: l.fait, code: l.reservation, brut: l.brut, frais: l.frais, paiement: l.paiement, statut: c.statut, arrivee: dateLongue(c.arrivee), depart: dateLongue(c.depart), versement: de(l), reprise: !(l.paiement > 0) || l.brut < 0 };
  });
  const payes = lignes.filter((/** @type {any} */ l) => !l.reprise), codes = new Set(payes.map((/** @type {any} */ l) => l.code).filter(Boolean)), reprises = lignes.filter((/** @type {any} */ l) => l.reprise);
  const visees = new Set(reprises.map((/** @type {any} */ l) => l.code));
  // séjour repris fini avant l'exercice : il ne touche aucun loyer de l'exercice
  const perdue = reprises.some((/** @type {any} */ l) => !codes.has(l.code) && !(l.code && dateOk(l.depart) && l.depart <= `${an}-01-01`));
  const incomplet = jeu.valeur.a_prouver.length ? INCOMPLET : null;
  const par = new Map(versements.map((v) => [v, jugePaiements(entreesDuBien(an, v, versements, credits, rejets))]));
  return (cle) => {
    const l = lignes.find((/** @type {any} */ x) => x.cle === cle);
    if (!l) return { raison: 'ligne absente de l\'export lu', doutes: [] };
    const juge = /** @type {(v: any) => string | null} */ (par.get(l.versement)), doutes = [];
    if (ABRITEL.nuits.statuts[l.statut] !== 'ok') doutes.push('nature non lue : réservation annulée payée ou statut inconnu');
    if (!(l.brut > 0) || l.frais < 0 || !(l.depart > l.arrivee)) doutes.push('signe du montant ou dates du séjour inattendus');
    if (lignes.some((/** @type {any} */ x) => x !== l && x.code === l.code && x.brut === l.brut && x.arrivee === l.arrivee)) doutes.push('même réservation et même montant sur deux lignes');
    if (!l.reprise && visees.has(l.code)) doutes.push('somme reprise ensuite par la plateforme sur ce séjour');
    else if (!l.reprise && perdue) doutes.push('somme reprise par la plateforme, séjour visé non lu');
    return { raison: incomplet || juge(l.versement), doutes };
  };
}

const HORS = 'versement qui contient un dépôt de garantie ou un ajustement : à prouver';
/** dépôts et ajustements des pièces d'un bien (compta/faits/export-booking.js) @param {any[]} pieces @returns {{ type: string, versement: string, date: string, net: number }[]} */
export const horsSejours = (pieces) => pieces.flatMap((p) => p.hors || []);
/** récapitulatifs Booking, même forme que les autres plateformes : un versement = un identifiant de paiement
 * @param {any[]} lus @param {any} cfg config/taxe-tva.json › taxeSejour.plateformes.booking @param {any} devise @param {any[]} [hors] sommes d'un versement qui ne sont pas un séjour (horsSejours) */
export function versementsBooking(lus, cfg, devise, hors = []) {
  /** @type {Map<string, any>} */ const par = new Map();
  const lignes = lus.map((x) => {
    const v = par.get(x.versement) || { cle: x.versement, date: x.date, montant: 0, somme: 0, vide: false, illisible: false }; par.set(x.versement, v);
    if (entier(x.net)) { v.montant += x.net; v.somme += x.net; } else v.illisible = true;
    if (v.date !== x.date || !x.versement) v.illisible = true;
    const a = cfg.attendu, doutes = [];
    if (a.type !== x.type || a.statut !== x.statut || a.statut_paiement !== x.statut_paiement || x.devise !== devise) doutes.push('type, statut, paiement ou devise hors de la liste');
    if (x.commission > 0 || x.frais > 0 || !(x.depart > x.arrivee)) doutes.push('signe de la commission ou dates du séjour inattendus');
    if (x.taxe === 0) doutes.push('taxe de séjour imprimée à zéro');
    const non = !entier(x.taxe) || x.taxe > 0 ? 'taxe de séjour absente, illisible ou positive : loyer non calculable' : lus.filter((y) => y.reference === x.reference).length > 1 ? 'même numéro de réservation sur deux lignes de versement' : null;
    return { cle: x.cle, code: x.reference, debut: x.arrivee, fin: x.depart, brut: x.montant + x.taxe, frais: -(x.commission + x.frais), net: x.net, date: x.date, versement: v, doutes, non };
  });
  for (const h of hors) {
    const v = par.get(h.versement) || { cle: h.versement, date: h.date, montant: 0, somme: 0, vide: false, illisible: false }; par.set(h.versement, v);
    v.montant += h.net; v.somme += h.net; v.hors = HORS;
    if (v.date !== h.date) v.illisible = true;
  }
  for (const l of lignes) if (l.versement.hors) l.doutes.push(HORS);
  return { versements: [...par.values()], lignes };
}

/** pourquoi un séjour imprimé ne prouve rien, ou null @param {any} l séjour de versementsBooking @param {Set<any>} autres réservations des autres biens */
export const douteSejour = (l, autres) => [l.non, ...l.doutes, l.code ? null : 'séjour sans numéro de réservation', autres.has(l.code) ? 'même réservation sous deux biens' : null, [l.brut, l.frais, l.net].every(entier) && l.brut - l.frais === l.net ? null : 'net imprimé différent de brut moins commission', l.brut > 0 ? null : 'montant du séjour nul ou négatif'].find(Boolean) || null;
const lisible = (/** @type {any} */ p) => !p.illisible && Array.isArray(p.faits) && p.faits.length > 0;
const ATTENTE = 'facture en attente de décision pour ce mois (doublon, rectificatif ou lecture incomplète)';
const DATES = 'dates d\'un séjour illisibles dans un récapitulatif', SANS_RECAP = 'aucun récapitulatif de versements lu pour ce bien', RECAP_FAUX = 'récapitulatif de versements illisible ou vide', MOIS_VIDE = 'aucun séjour parti dans le mois sur les récapitulatifs', VENTES = 'ventes de la facture différentes de la somme des séjours partis dans le mois', COMMISSIONS = 'commission de la facture différente de celle retenue sur les versements du mois';

/**
 * Preuve du paiement d'une facture Booking du mois.
 * @param {{ an: number, pieces?: any[] | null, devise: any, classement: any[], banque: any[], motif: RegExp }} e pieces : récapitulatifs du jeu « taxe-tva » de tous les biens, avec leurs faits ; null = non lus
 * @returns {(f: { bien: any, periode: string, brut: number, frais: number }) => { raison: string | null, commission: string | null, cheval: boolean }}
 *   raison = pourquoi rien n'est prouvé ; commission = pourquoi la commission et le net ne le sont pas ; cheval = nuits d'un autre exercice
 */
export function paiementsBooking({ an, pieces, devise, classement, banque, motif }) {
  const toutes = (pieces || []).filter((p) => p && p.sorte === 'versements-booking'), rejets = rejetsDe(banque, motif), credits = creditsDe(classement, BOOKING.reglesBanque), debut = `${an}-01-01`;
  return (f) => {
    const non = (/** @type {string} */ raison, cheval = false) => ({ raison, commission: null, cheval });
    const siennes = versementsDe({ pieces: toutes }, f.bien);
    if (!siennes.length) return non(SANS_RECAP);
    if (!siennes.every(lisible)) return non(RECAP_FAUX);
    const lus = lignesVersements(siennes), k = versementsBooking(lus, BOOKING, devise, horsSejours(siennes)), autres = new Set(lignesVersements(toutes.filter((p) => !memeBien(p.bien, f.bien) && Array.isArray(p.faits))).map((/** @type {any} */ x) => x.reference));
    if (k.lignes.some((l) => !dateOk(l.debut) || !dateOk(l.fin))) return non(DATES);
    const mois = k.lignes.filter((l) => l.fin.slice(0, 7) === f.periode), cheval = mois.some((l) => l.debut < debut && l.fin > debut);
    if (!mois.length) return non(MOIS_VIDE);
    const doute = mois.map((l) => douteSejour(l, autres)).find(Boolean);
    if (doute) return non(`séjour du mois : ${doute}`, cheval);
    if (mois.reduce((t, l) => t + l.brut, 0) !== f.brut) return non(VENTES, cheval);
    const juge = jugePaiements({ an, tous: k.versements, credits: pourBien(credits, f.bien), rejets, delai: BOOKING.delaiBanque, avantNonLus: true }), impaye = mois.map((l) => juge(l.versement)).find(Boolean);
    if (impaye) return non(impaye, cheval);
    return { raison: null, commission: mois.reduce((t, l) => t + l.frais, 0) === f.frais ? null : COMMISSIONS, cheval };
  };
}

/**
 * Lot A77lk : lignes de Booking au journal (facture du mois, ou séjour écrit seul) et crédits qui les paient, pour le lettrage du compte de la
 * plateforme. Un groupe = tout ce que les récapitulatifs relient de proche en proche : la facture et ses séjours, le versement et ses séjours,
 * les versements du même montant que rien ne départage. Une seule raison sur un seul élément laisse tout le groupe sans lettre.
 * @param {{ an: number, factures: { doc: string, bien: any, periode: string, ventes: any, commission: any }[], pieces?: any[] | null, devise: any, classement: any[], banque: any[], motif: RegExp, attente?: any[] }} e
 *   attente : documents « à prouver » du jeu de factures ; factures : lignes du jeu de factures ; pieces : récapitulatifs du jeu « taxe-tva » de tous les biens, avec leurs faits ; null = non lus
 * @returns {{ date: string | null, lignes: string[], credits: string[], recus: string[], raison: string | null, sejours: string[] }[]} lignes : document
 *   d'une facture ou fait d'un séjour sans facture ; sejours : faits des séjours compris dans une facture, qui ne doivent pas être écrits aussi à part
 */
export function groupesBooking({ an, factures, pieces, devise, classement, banque, motif, attente = [] }) {
  const toutes = (pieces || []).filter((p) => p && p.sorte === 'versements-booking'), rejets = rejetsDe(banque, motif), credits = creditsDe(classement, BOOKING.reglesBanque);
  /** @type {any[]} */ const biens = [], out = [];
  for (const b of [...toutes.map((p) => p.bien), ...factures.map((f) => f.bien)]) if (!biens.some((x) => memeBien(x, b))) biens.push(b);
  // document lu mais mis en attente (doublon, rectificatif, période illisible) : son bien n'est pas connu, son mois attend pour tous les biens
  const enAttente = (/** @type {string} */ mois) => (attente.some((x) => x && x.doc && (!x.periode || x.periode === mois)) ? ATTENTE : null);
  for (const bien of biens) {
    const siennes = versementsDe({ pieces: toutes }, bien), notes = factures.filter((f) => memeBien(f.bien, bien)), lus = lignesVersements(siennes.filter(lisible)), k = versementsBooking(lus, BOOKING, devise, horsSejours(siennes));
    const ailleurs = lignesVersements(toutes.filter((p) => !memeBien(p.bien, bien) && Array.isArray(p.faits))), autres = new Set(ailleurs.map((/** @type {any} */ x) => x.reference)), partages = new Set(ailleurs.map((/** @type {any} */ x) => x.versement));
    const general = !siennes.length ? SANS_RECAP : !siennes.every(lisible) ? RECAP_FAUX : k.lignes.some((l) => !dateOk(l.debut) || !dateOk(l.fin)) ? DATES : null;
    if (general) { out.push(...notes.map((f) => ({ date: null, lignes: [f.doc], credits: [], recus: [], raison: general, sejours: [] })), ...k.lignes.map((l) => ({ date: null, lignes: [String(l.cle)], credits: [], recus: [], raison: general, sejours: [] }))); continue; }
    const face = facesPaiements({ an, tous: k.versements, credits: pourBien(credits, bien), rejets, delai: BOOKING.delaiBanque, avantNonLus: true });
    const duMois = (/** @type {any} */ f) => k.lignes.filter((l) => l.fin.slice(0, 7) === f.periode), notesDe = (/** @type {any} */ l) => notes.filter((f) => f.periode === l.fin.slice(0, 7));
    const faits = new Set();
    for (const depart of [...notes, ...k.versements]) {
      if (faits.has(depart)) continue;
      /** factures, versements et séjours atteints depuis celui-ci */
      const vus = new Set([depart]);
      for (const x of vus) {
        if (notes.includes(x)) duMois(x).forEach((l) => vus.add(l));
        else if (k.versements.includes(x)) { k.lignes.filter((l) => l.versement === x).forEach((l) => vus.add(l)); face(x).versements.forEach((y) => vus.add(y)); }
        else { vus.add(x.versement); notesDe(x).forEach((f) => vus.add(f)); }
      }
      vus.forEach((x) => faits.add(x));
      const sesNotes = notes.filter((f) => vus.has(f)), ses = k.versements.filter((v) => vus.has(v)), sejours = k.lignes.filter((l) => vus.has(l)), faces = ses.map((v) => face(v));
      const douteNote = (/** @type {any} */ f) => {
        const mois = duMois(f), somme = (/** @type {string} */ c) => mois.reduce((t, l) => t + l[c], 0);
        return notes.some((y) => y !== f && y.periode === f.periode) ? 'deux factures pour le même mois' : !mois.length ? MOIS_VIDE : somme('brut') !== f.ventes ? VENTES : somme('frais') !== f.commission ? COMMISSIONS : null;
      };
      const raison = [...sejours.map((l) => { const d = douteSejour(l, autres); return (d && `séjour : ${d}`) || enAttente(l.fin.slice(0, 7)); }), ...ses.map((v) => (partages.has(v.cle) ? 'même versement sous deux biens' : v.hors || null)), ...sesNotes.map(douteNote), ...faces.map((f) => f.raison)].find(Boolean) || null;
      const seuls = sejours.filter((l) => !notesDe(l).length);
      out.push({ date: ses.map((v) => v.date).filter(dateOk).sort()[0] || null, lignes: [...sesNotes.map((f) => f.doc), ...seuls.map((l) => String(l.cle))], credits: [...new Set(faces.flatMap((f) => f.credits.map((c) => c.id)))], recus: [], raison, sejours: sejours.filter((l) => notesDe(l).length).map((l) => String(l.cle)) });
    }
  }
  return out;
}
