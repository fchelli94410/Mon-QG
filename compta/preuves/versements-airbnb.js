// Lot A26j-2 (24/12/2026, étape 26) : versements d'un export Airbnb, et preuve de leur paiement. Fonctions pures, montants en centimes.
//  - un versement = une ligne « Payout » et les lignes qui la suivent dans l'export ; il ne prouve rien s'il diffère de leur somme ;
//  - payé en banque : autant de crédits que de versements du même montant dans les mêmes jours, chacun trouvant sa place dans l'ordre des
//    dates (quel que soit l'appariement, tous sont payés) ; tous les versements comptent, ceux des autres profils aussi ;
//  - payé sur PayPal : relié par le jeu « paypal » complet, calculé sur le même export ; trouvé aussi en banque = à prouver ;
//  - une somme reprise par la plateforme laisse à prouver le séjour qu'elle vise : le total juste n'est jamais trop haut.
// Limite : un crédit rejeté est reconnu au nom de la plateforme sur le débit ; un débit sans ce nom n'est pas vu.
// Cas : docs/lancements/LOT-A26j-2.json.
import { createRequire } from 'node:module';
import { PAYOUT } from '../faits/airbnb.js';
import { parPosition } from '../faits/nuits.js';
import { VERSION_PAYPAL } from '../faits/paypal.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const AIRBNB = req('../../config/intermediaires.json').sources.find((/** @type {any} */ s) => s.id === 'airbnb');
/** règles de classement des crédits de la plateforme */
const REGLES = req('../../config/classement.json').regles.filter((/** @type {any} */ r) => r.categorie && r.categorie.source === 'airbnb').map((/** @type {any} */ r) => r.id);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const parDate = (/** @type {any} */ a, /** @type {any} */ b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** lignes et versements d'un export Airbnb : chaque « Payout » est suivi des lignes qu'il contient @param {[string, any][]} faits @param {any} devise */
export function versementsAirbnb(faits, devise) {
  /** @type {any[]} */ const versements = [], lignes = [];
  /** @type {any} */ let cours = null;
  for (const [cle, v] of parPosition(faits)) {
    const c = v.champs;
    if (c.type === PAYOUT) { cours = { cle, date: v.date, montant: c.verse, somme: 0, vide: true, illisible: !!c.illisible || v.devise !== devise }; versements.push(cours); continue; }
    if (cours) { cours.vide = false; if (v.date !== cours.date) cours.illisible = true; if (entier(c.montant_ligne)) cours.somme += c.montant_ligne; else cours.illisible = true; }
    const sejour = AIRBNB.nuits.sejour.includes(c.type), frais = c.frais_service ?? null;
    lignes.push({ cle, code: v.reference, debut: c.debut, fin: c.fin, brut: c.revenus_bruts, frais: frais ?? 0, net: c.montant_ligne, date: v.date, versement: cours, non: null, sejour, reprise: sejour ? c.revenus_bruts < 0 : !(c.montant_ligne > 0),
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

/**
 * Pourquoi un versement n'est pas prouvé payé ; null = payé.
 * @param {any} v @param {{ an: number, tous: any[], credits: any[], rejets: any[], recus: Map<string, any>, voisins: (x: any) => any[], payeurs: (c: any) => any[] }} x
 */
function doutePaiement(v, { an, tous, credits, rejets, recus, voisins, payeurs }) {
  if (!v || !dateOk(v.date) || v.illisible || v.vide || !entier(v.montant)) return 'versement absent, sans date ou illisible dans le document';
  if (v.somme !== v.montant) return 'versement imprimé différent de la somme de ses lignes';
  if (!v.date.startsWith(`${an}-`)) return 'versement hors de l\'exercice : non contrôlé en banque';
  const miens = voisins(v);
  if (recus.has(v.cle)) return recus.get(v.cle) !== v.montant ? 'montant reçu sur PayPal différent du versement' : miens.length ? 'versement trouvé sur PayPal et en banque' : null;
  if (!miens.length) return 'versement introuvable au centime en banque';
  // tous les versements et crédits du même montant qui se touchent, de proche en proche
  const vs = new Set([v]), cs = new Set();
  for (let avant = -1; avant !== vs.size + cs.size;) { avant = vs.size + cs.size; for (const y of [...vs]) for (const c of voisins(y)) cs.add(c); for (const c of [...cs]) for (const y of payeurs(c)) vs.add(y); }
  const pv = [...vs].sort(parDate), pc = [...cs].sort(parDate);
  if (pc.some((c) => rejets.some((r) => r.montant === -c.montant && r.date >= c.date))) return 'crédit peut-être rejeté ensuite par la banque';
  const flou = tous.some((y) => !vs.has(y) && ((y.montant === v.montant && !dateOk(y.date)) || (!entier(y.montant) && (!dateOk(y.date) || pc.some((c) => voisins({ ...y, montant: c.montant }).includes(c))))));
  const juste = pv.length === pc.length && pv.every((y, i) => voisins(y).includes(pc[i])) && !pv.some((y) => recus.has(y.cle)) && pc.every((c) => c.sur);
  return flou || !juste ? 'rapprochement ambigu : plusieurs versements ou crédits du même montant, ou crédit pas classé avec certitude' : null;
}

/**
 * Preuve du paiement de chaque ligne de l'export du profil principal.
 * @param {{ an: number, jeu: { cle: string, valeur: any }, principal?: [string, any][] | null, autres?: [string, any][][] | null, paypal?: any, classement: any[], banque: any[], motif: RegExp }} e
 *   jeu : jeu « airbnb » ; principal : tous les faits de son export ; autres : ceux de l'export de chaque autre profil déclaré, null = non lus ; motif : nom de la plateforme en banque
 * @returns {(cle: string) => { raison: string | null, doutes: string[] }} raison = pourquoi le paiement n'est pas prouvé ; doutes = raisons propres à la ligne
 */
export function paiementsAirbnb({ an, jeu, principal, autres, paypal, classement, banque, motif }) {
  if (!Array.isArray(principal) || !principal.length) return () => ({ raison: 'versements de l\'export non lus', doutes: [] });
  if (!Array.isArray(autres) || autres.some((x) => !Array.isArray(x) || !x.length)) return () => ({ raison: 'versements d\'un autre profil non lus : unicité du crédit non contrôlée', doutes: [] });
  const devise = AIRBNB.devise, delai = AIRBNB.banque.apresJours, p = versementsAirbnb(principal, devise), tous = [...p.versements, ...autres.flatMap((f) => versementsAirbnb(f, devise).versements)];
  const credits = classement.filter((l) => l && REGLES.includes(l.regle) && l.montant > 0 && dateOk(l.date)).map((l) => ({ date: l.date, montant: l.montant, sur: l.statut === 'classee' && l.journal_ok === true && /#0$/.test(String(l.id)) }));
  const rejets = banque.filter((l) => l && l.montant < 0 && motif.test(String(l.libelle || '')));
  const touche = (/** @type {any} */ v, /** @type {any} */ c) => c.montant === v.montant && dateOk(v.date) && c.date >= v.date && c.date <= plusJours(v.date, delai);
  const x = { an, tous, credits, rejets, recus: surPaypal(paypal, jeu), voisins: (/** @type {any} */ v) => credits.filter((c) => touche(v, c)), payeurs: (/** @type {any} */ c) => tous.filter((v) => touche(v, c)) };
  const lignes = new Map(p.lignes.map((l) => [l.cle, l]));
  return (cle) => { const l = lignes.get(cle); return l ? { raison: doutePaiement(l.versement, x), doutes: l.doutes } : { raison: 'ligne absente de l\'export lu', doutes: [] }; };
}
