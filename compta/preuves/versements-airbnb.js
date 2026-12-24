// Lot A26j-2 (24/12/2026, étape 26) : versements d'un export Airbnb, et preuve de leur paiement. Fonctions pures, montants en centimes.
//  - un versement = une ligne « Payout » et les lignes qui la suivent dans l'export ; il ne prouve rien s'il diffère de leur somme ;
//  - payé en banque ou sur PayPal (jeu « paypal » complet, calculé sur le même export) : une seule règle, versements-banque.js ;
//  - reçus PayPal rendus un par un pour leur écriture (lot A77pp) ;
//  - une somme reprise par la plateforme laisse à prouver le séjour qu'elle vise : le total juste n'est jamais trop haut.
// Cas : docs/lancements/LOT-A26j-2.json et LOT-A26j-3.json et LOT-A77pp.json.
import { createRequire } from 'node:module';
import { PAYOUT } from '../faits/airbnb.js';
import { parPosition } from '../faits/nuits.js';
import { VERSION_PAYPAL } from '../faits/paypal.js';
import { creditsDe, facesPaiements, groupesPaiements, jugePaiements, plusJours, rejetsDe, reglesCredits } from './versements-banque.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const AIRBNB = req('../../config/intermediaires.json').sources.find((/** @type {any} */ s) => s.id === 'airbnb');
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);

/** lignes et versements d'un export Airbnb : chaque « Payout » est suivi des lignes qu'il contient @param {[string, any][]} faits @param {any} devise */
export function versementsAirbnb(faits, devise) {
  /** @type {any[]} */ const versements = [], lignes = [];
  /** @type {any} */ let cours = null;
  for (const [cle, v] of parPosition(faits)) {
    const c = v.champs;
    if (c.type === PAYOUT) { cours = { cle, date: v.date, montant: c.verse, somme: 0, vide: true, illisible: !!c.illisible || v.devise !== devise }; versements.push(cours); continue; }
    if (cours) { cours.vide = false; if (v.date !== cours.date) cours.illisible = true; if (entier(c.montant_ligne)) cours.somme += c.montant_ligne; else cours.illisible = true; }
    const sejour = AIRBNB.nuits.sejour.includes(c.type), frais = c.frais_service ?? null;
    lignes.push({ cle, code: v.reference, debut: c.debut, fin: c.fin, brut: c.revenus_bruts, frais: frais ?? 0, net: c.montant_ligne, date: v.date, versement: cours, non: null, sejour, reprise: sejour ? c.revenus_bruts < 0 || c.montant_ligne < 0 : !(c.montant_ligne > 0),
      doutes: [...(sejour && Object.hasOwn(AIRBNB.nuits.statuts, String(c.statut)) ? [] : ['nature non lue : résolution ou réservation annulée payée']), ...(sejour && (frais < 0 || !(c.revenus_bruts > 0) || !(c.fin > c.debut)) ? ['signe de la commission ou dates du séjour inattendus'] : [])] });
  }
  // un long séjour a plusieurs versements ; même numéro et même montant = peut-être la même ligne deux fois
  for (const l of lignes) if (lignes.some((x) => x !== l && x.code === l.code && x.brut === l.brut && x.debut === l.debut)) l.doutes.push('même réservation et même montant sur deux lignes');
  // somme reprise, de n'importe quel exercice : elle touche le séjour de son numéro ; sans séjour connu, elle peut toucher chacun
  const loyers = lignes.filter((l) => l.sejour && !l.reprise), codes = new Set(loyers.map((l) => l.code).filter(Boolean)), reprises = lignes.filter((l) => l.reprise);
  const visees = new Set(reprises.map((l) => l.code)), perdue = reprises.some((l) => !codes.has(l.code));
  for (const l of loyers) if (perdue || visees.has(l.code)) l.doutes.push(visees.has(l.code) ? 'somme reprise ensuite par la plateforme sur ce séjour' : 'somme reprise par la plateforme, séjour visé non lu');
  return { versements, lignes };
}

/** versements reliés sur PayPal (clé → montant) ; rien si le jeu n'est pas complet ou pas calculé sur ce même export @param {any} paypal @param {any} jeu */
function surPaypal(paypal, jeu) {
  const v = paypal && paypal.valeur;
  if (!v || v.version_code !== VERSION_PAYPAL || v.complet !== true || v.jeu_versements !== jeu.cle || !Array.isArray(v.versements)) return new Map();
  return new Map(v.versements.filter((/** @type {any} */ x) => x && x.fait).map((/** @type {any} */ x) => [String(x.fait), x.montant]));
}

/** tous les versements qui peuvent réclamer un crédit : profil principal et autres profils ; raison = pourquoi ils ne sont pas tous lus
 * @param {[string, any][] | null | undefined} principal @param {[string, any][][] | null | undefined} autres @returns {{ raison?: string, p?: any, tous?: any[], lignes?: any[] }} */
function versementsLus(principal, autres) {
  if (!Array.isArray(principal) || !principal.length) return { raison: 'versements de l\'export non lus' };
  if (!Array.isArray(autres) || autres.some((x) => !Array.isArray(x) || !x.length)) return { raison: 'versements d\'un autre profil non lus : unicité du crédit non contrôlée' };
  const lus = [principal, ...autres].map((f) => versementsAirbnb(f, AIRBNB.devise));
  return { p: lus[0], tous: lus.flatMap((x) => x.versements), lignes: lus.flatMap((x) => x.lignes) };
}

/**
 * Preuve du paiement de chaque ligne de l'export du profil principal.
 * @param {{ an: number, jeu: { cle: string, valeur: any }, principal?: [string, any][] | null, autres?: [string, any][][] | null, paypal?: any, classement: any[], banque: any[], motif: RegExp }} e
 *   jeu : jeu « airbnb » ; principal : tous les faits de son export ; autres : ceux de l'export de chaque autre profil déclaré, null = non lus ; motif : nom de la plateforme en banque
 * @returns {(cle: string) => { raison: string | null, doutes: string[] }} raison = pourquoi le paiement n'est pas prouvé ; doutes = raisons propres à la ligne
 */
export function paiementsAirbnb({ an, jeu, principal, autres, paypal, classement, banque, motif }) {
  const { raison, p, tous } = versementsLus(principal, autres);
  if (!tous) return () => ({ raison: String(raison), doutes: [] });
  const juge = jugePaiements({ an, tous, credits: creditsDe(classement, reglesCredits('airbnb')), rejets: rejetsDe(banque, motif), delai: AIRBNB.banque.apresJours, recus: surPaypal(paypal, jeu) });
  const lignes = new Map(p.lignes.map((/** @type {any} */ l) => [l.cle, l]));
  return (cle) => { const l = lignes.get(cle); return l ? { raison: juge(l.versement), doutes: l.doutes } : { raison: 'ligne absente de l\'export lu', doutes: [] }; };
}

/**
 * Lot A77lg : versements de tous les profils et leur paiement, pour le lettrage du compte de la plateforme ; même preuve que paiementsAirbnb.
 * @param {Parameters<typeof paiementsAirbnb>[0]} e
 * @returns {{ raison: string | null, groupes: ReturnType<typeof groupesPaiements> }} raison = pourquoi aucun groupe n'est jugé
 */
export function groupesAirbnb({ an, jeu, principal, autres, paypal, classement, banque, motif }) {
  const { raison, tous, lignes } = versementsLus(principal, autres);
  if (!tous || !lignes) return { raison: String(raison), groupes: [] };
  const recus = surPaypal(paypal, jeu), parFait = new Map((recus.size ? paypal.valeur.versements : []).map((/** @type {any} */ x) => [String(x && x.fait), x && x.recu ? String(x.recu) : '?']));
  const face = facesPaiements({ an, tous, credits: creditsDe(classement, reglesCredits('airbnb')), rejets: rejetsDe(banque, motif), delai: AIRBNB.banque.apresJours, recus });
  return { raison: null, groupes: groupesPaiements(tous, face, (v) => lignes.filter((l) => l.versement === v).map((l) => String(l.cle)), (v) => (recus.has(v.cle) ? parFait.get(String(v.cle)) || '?' : null)) };
}

/**
 * Lot A77pp : versements reçus sur PayPal, un par un, à mettre en face du compte de la plateforme (journal-plateformes.js).
 * Un versement trouvé aussi en banque n'est jamais rendu dans « recus » : le crédit de banque solde déjà ce compte.
 * @param {{ an: number, jeu: { cle: string, valeur: any }, principal?: [string, any][] | null, autres?: [string, any][][] | null, paypal?: any, classement: any[], banque: any[], motif: RegExp }} e
 * @returns {{ refus: string | null, aProuver: number, recus: { recu: string, date: string, montant: number, raison: string | null }[], ecartes: { source: string, montant: number | null, raison: string }[] } | null}
 *   null : pas de relevé PayPal ; refus : aucun reçu utilisable ; raison : null = relié et contrôlé, sinon pourquoi il reste « à prouver » ; aProuver : lignes à prouver du relevé
 */
export function recusPaypal({ an, jeu, principal, autres, paypal, classement, banque, motif }) {
  if (paypal === null || paypal === undefined) return null;
  const v = paypal.valeur, vide = (/** @type {string} */ refus) => ({ refus, aProuver: 0, recus: [], ecartes: [] });
  if (!v || typeof v !== 'object' || !Array.isArray(v.versements) || !Array.isArray(v.a_prouver)) return vide('relevé PayPal illisible');
  if (v.version_code !== VERSION_PAYPAL) return vide('relevé PayPal lu par une autre version du lecteur');
  if (v.jeu_versements !== jeu.cle) return vide('relevé PayPal relié à un autre export de la plateforme');
  const { raison, p, tous } = versementsLus(principal, autres);
  if (!tous) return vide(`relevé PayPal : ${raison}`);
  const liens = v.versements.filter((/** @type {any} */ x) => x && x.fait && x.recu), n = (/** @type {string} */ k, /** @type {any} */ x) => liens.filter((/** @type {any} */ y) => String(y[k]) === String(x[k])).length;
  const delai = AIRBNB.banque.apresJours, credits = creditsDe(classement, reglesCredits('airbnb')), parCle = new Map(p.versements.map((/** @type {any} */ x) => [String(x.cle), x]));
  // les reçus sont donnés au juge même si le relevé est incomplet : ils restent alors « à prouver »
  const juge = jugePaiements({ an, tous, credits, rejets: rejetsDe(banque, motif), delai, recus: new Map(liens.map((/** @type {any} */ x) => [String(x.fait), x.montant])) });
  /** @type {any[]} */ const recus = [], ecartes = [];
  for (const x of v.versements) {
    const lien = x && x.fait && x.recu, y = lien ? parCle.get(String(x.fait)) : null;
    const non = !lien ? 'reçu PayPal sans référence' : n('fait', x) > 1 || n('recu', x) > 1 ? 'reçu PayPal ou versement en double dans le jeu' : !y ? 'versement absent de l\'export lu' : !dateOk(y.date) || !entier(y.montant) || y.montant <= 0 ? 'versement sans date ou sans montant : banque non contrôlée'
      : x.montant !== y.montant ? 'montant reçu sur PayPal différent du versement' : !dateOk(x.date) || !x.date.startsWith(`${an}-`) ? 'reçu PayPal sans date ou d\'un autre exercice' : x.date < y.date || x.date > plusJours(y.date, delai) ? 'reçu PayPal hors du délai du versement'
        : credits.some((c) => c.montant === y.montant && c.date >= y.date && c.date <= plusJours(y.date, delai)) ? 'versement trouvé sur PayPal et en banque : même argent, ou autre versement du même montant' : null;
    if (non) { ecartes.push({ source: String((x && (x.recu || x.fait)) || '?'), montant: x && entier(x.montant) ? x.montant : null, raison: non }); continue; }
    const doute = [juge(y), v.complet === true ? null : 'relevé PayPal incomplet'].filter(Boolean).join(' ; ');
    recus.push({ recu: String(x.recu), date: x.date, montant: x.montant, raison: doute || null });
  }
  return { refus: null, aProuver: v.a_prouver.length, recus, ecartes };
}
