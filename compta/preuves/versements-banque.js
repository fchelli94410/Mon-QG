// Lot A26j-3 (24/12/2026, étape 26) : un versement de plateforme est-il payé ? Une seule règle pour Airbnb, Abritel et Booking (sortie de
// versements-airbnb.js, lot A26j-2). Fonctions pures, montants en centimes.
//  - payé en banque : autant de crédits que de versements du même montant dans les mêmes jours, chacun trouvant sa place dans l'ordre des
//    dates (quel que soit l'appariement, tous sont payés) ; tous les versements comptent, ceux des autres profils aussi ;
//  - payé sur PayPal : relié par le jeu « paypal » ; trouvé aussi en banque, ou jumeau d'un versement que rien ne paie = à prouver.
// Limites : un crédit rejeté est reconnu au nom de la plateforme sur le débit ; un débit sans ce nom, ou passé après la clôture, n'est pas vu.
import { createRequire } from 'node:module';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const REGLES = req('../../config/classement.json').regles;
/** règles de classement des crédits d'une plateforme @param {string} source id de config/intermediaires.json */
export const reglesCredits = (source) => REGLES.filter((/** @type {any} */ r) => r.categorie && r.categorie.source === source).map((/** @type {any} */ r) => String(r.id));
/** aucun crédit classé à la plateforme ne porte ce montant dans le délai */
export const INTROUVABLE = 'versement introuvable au centime en banque';
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
export const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const parDate = (/** @type {any} */ a, /** @type {any} */ b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** crédits de la plateforme ; sur = classé avec certitude, ligne entière @param {any[]} classement @param {string[]} regles */
export const creditsDe = (classement, regles) => classement.filter((l) => l && regles.includes(l.regle) && l.montant > 0 && dateOk(l.date))
  .map((l) => ({ id: String(l.id), date: l.date, montant: l.montant, bien: l.bien || null, sur: l.statut === 'classee' && l.journal_ok === true && /#0$/.test(String(l.id)) }));

/** débits au nom de la plateforme : crédit peut-être rejeté @param {any[] | null | undefined} banque @param {RegExp} motif */
export const rejetsDe = (banque, motif) => (banque || []).filter((l) => l && l.montant < 0 && motif.test(String(l.libelle || '')));

/**
 * Juge des versements : rend, pour un versement de la liste, pourquoi son paiement n'est pas prouvé ; null = payé.
 * @param {{ an: number, tous: any[], credits: any[], rejets: any[], delai: number, recus?: Map<string, any>, avantNonLus?: boolean }} e
 *   tous : tous les versements qui peuvent réclamer ces crédits, { cle, date, montant, somme, vide, illisible } ; delai : jours entre le versement et le crédit ;
 *   recus : versements reçus sur PayPal (clé → montant) ; avantNonLus : les versements de l'exercice d'avant ne sont pas dans « tous »
 * @returns {(v: any) => string | null}
 */
export function jugePaiements(e) { const face = facesPaiements(e); return (v) => face(v).raison; }

/**
 * Lot A77lg : même règle, avec ce qui se fait face : les versements que rien ne départage et les crédits qui les paient, tous ensemble.
 * @param {Parameters<typeof jugePaiements>[0]} e
 * @returns {(v: any) => { raison: string | null, versements: any[], credits: any[] }} credits vides pour un reçu PayPal ; raison non nulle : versements = le seul demandé
 */
export function facesPaiements({ an, tous, credits, rejets, delai, recus = new Map(), avantNonLus = false }) {
  const touche = (/** @type {any} */ v, /** @type {any} */ c) => c.montant === v.montant && dateOk(v.date) && c.date >= v.date && c.date <= plusJours(v.date, delai);
  const voisins = (/** @type {any} */ v) => credits.filter((c) => touche(v, c)), payeurs = (/** @type {any} */ c) => tous.filter((v) => touche(v, c));
  const proche = (/** @type {any} */ a, /** @type {any} */ b) => !dateOk(a.date) || (a.date <= plusJours(b.date, delai) && b.date <= plusJours(a.date, delai));
  const finAvant = plusJours(`${an - 1}-12-31`, delai);
  return (v) => {
    const non = (/** @type {string} */ raison, /** @type {any[]} */ credits = []) => ({ raison, versements: [v], credits });
    if (!v || !dateOk(v.date) || v.illisible || v.vide || !entier(v.montant)) return non('versement absent, sans date ou illisible dans le document');
    if (v.somme !== v.montant) return non('versement imprimé différent de la somme de ses lignes');
    if (!v.date.startsWith(`${an}-`)) return non('versement hors de l\'exercice : non contrôlé en banque');
    const miens = voisins(v);
    if (recus.has(v.cle)) {
      if (recus.get(v.cle) !== v.montant) return non('montant reçu sur PayPal différent du versement');
      if (miens.length) return non('versement trouvé sur PayPal et en banque', miens);
      // le reçu peut payer un autre versement du même montant que rien d'autre ne paie
      return tous.some((y) => y !== v && !recus.has(y.cle) && y.montant === v.montant && proche(y, v) && !voisins(y).length) ? non('reçu PayPal ambigu : un autre versement du même montant n\'a aucun paiement') : { raison: null, versements: [v], credits: [] };
    }
    if (!miens.length) return non(INTROUVABLE);
    // tous les versements et crédits du même montant qui se touchent, de proche en proche
    const vs = new Set([v]), cs = new Set();
    for (let avant = -1; avant !== vs.size + cs.size;) { avant = vs.size + cs.size; for (const y of [...vs]) for (const c of voisins(y)) cs.add(c); for (const c of [...cs]) for (const y of payeurs(c)) vs.add(y); }
    const pv = [...vs].sort(parDate), pc = [...cs].sort(parDate);
    if (pc.some((c) => rejets.some((r) => r.montant === -c.montant && r.date >= c.date))) return non('crédit peut-être rejeté ensuite par la banque', pc);
    if (avantNonLus && pc.some((c) => c.date <= finAvant)) return non('crédit de début d\'année : il peut payer un versement de l\'exercice d\'avant, non lu', pc);
    const flou = tous.some((y) => !vs.has(y) && ((y.montant === v.montant && !dateOk(y.date)) || (!entier(y.montant) && (!dateOk(y.date) || pc.some((c) => touche({ ...y, montant: c.montant }, c))))));
    const juste = pv.length === pc.length && pv.every((y, i) => touche(y, pc[i])) && !pv.some((y) => recus.has(y.cle)) && pc.every((c) => c.sur);
    return flou || !juste ? non('rapprochement ambigu : plusieurs versements ou crédits du même montant, ou crédit pas classé avec certitude', pc) : { raison: null, versements: pv, credits: pc };
  };
}

/**
 * Lot A77lg : groupes de versements et de leur paiement. Un groupe est payé si chacun de ses versements l'est ; sinon chaque versement est rendu
 * seul avec sa raison. Aucun appariement choisi entre versements du même montant.
 * @param {any[]} tous @param {(v: any) => { raison: string | null, versements: any[], credits: any[] }} faceDe @param {(v: any) => string[]} lignesDe clés des lignes d'un versement
 * @param {(v: any) => string | null} [recuDe] reçu PayPal d'un versement
 * @returns {{ date: string | null, lignes: string[], credits: string[], recus: string[], raison: string | null }[]}
 */
export function groupesPaiements(tous, faceDe, lignesDe, recuDe = () => null) {
  const faits = new Set(), out = [];
  for (const v of tous) {
    if (faits.has(v)) continue;
    const f = faceDe(v), raison = f.versements.map((y) => faceDe(y).raison).find(Boolean) || null, vs = raison ? [v] : f.versements;
    for (const y of vs) faits.add(y);
    out.push({ date: vs.map((y) => y.date).filter(dateOk).sort()[0] || null, lignes: vs.flatMap(lignesDe), credits: f.credits.map((c) => c.id), recus: vs.map(recuDe).filter((x) => x !== null), raison });
  }
  return out;
}
