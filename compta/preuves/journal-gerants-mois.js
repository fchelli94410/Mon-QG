// Lot A26j-4 (étape 26, 24/12/2026) : quels mois d'un gérant à récapitulatif sont vraiment payés, et quelles lignes du mois restent à prouver.
// Règle : config/decisions-compta.json › lmnp-gerant-brut. Mois prouvé = compte rendu juste, solde versé au centime par un virement unique
// du récapitulatif (journal-gerants-lots.js), jamais rendu, et solde d'avant soldé. Un seul doute sur les lignes du gérant : aucun mois.
// Gérant sans récapitulatif : rien ici, ses lignes restent « à prouver ». Fonctions pures, centimes.
import { createRequire } from 'node:module';
import { net } from './joindre.js';
import { finDeMois } from './journal-plateformes.js';

const req = createRequire(import.meta.url), P = req('../../config/journal-gerants.json').preuve;
const LOYER_DU_MOIS = new RegExp(P.loyer_du_mois), AUTRE_ANNEE_POSSIBLE = new RegExp(P.autre_annee_possible), AUTRE_PERIODE = new RegExp(P.autre_periode), TAUX = new RegExp(P.taux), MOIS_ANNEE = new RegExp(`\\b(?:${P.mois}) (\\d{4})\\b`), CHIFFRE_OU_MOIS = new RegExp(`\\d|\\b(?:${P.mois})\\b`);

const signe = (/** @type {any} */ l) => (l.sens === 'credit' ? l.montant : -l.montant);
const somme = (/** @type {any[]} */ l) => l.reduce((s, x) => s + signe(x), 0);
/** ligne de banque d'une ligne du classement, sans sa part */
const ligneDe = (/** @type {any} */ u) => String(u.id).replace(/#\d+$/, '');
const cleBanque = (/** @type {any} */ l) => `${l.compte}|${l.releve}|${l.rang}`;
const jours = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(b) - Date.parse(a)) / 864e5;

/** pourquoi aucun mois ne peut être prouvé, ou null
 * @param {{ an: number, jeu: any, soldes: any, resume: any, gerant: any[], douteux: any[], banque: any[], motif: RegExp, fenetre: number }} e */
function refusAnnee(e) {
  const connues = new Set([...e.gerant, ...e.douteux].map(ligneDe)), auNom = e.banque.filter((l) => e.motif.test(String(l.libelle || '')));
  if (e.jeu.a_prouver.length || e.jeu.hors_section !== 0 || e.jeu.sans_sens !== 0 || e.jeu.hors_colonne !== 0) return 'comptes rendus de l\'année à prouver';
  if (e.soldes.mois !== 12) return 'compte rendu d\'un mois absent';
  if (e.resume.refus) return e.resume.refus;
  if ([...e.gerant, ...e.douteux, ...auNom].some((l) => !(l.montant > 0))) return 'argent repris au nom du gérant en banque : virement rendu possible';
  if (auNom.some((l) => !connues.has(cleBanque(l)) && !(String(l.date) > `${e.an}-12-31`))) return 'ligne de banque au nom du gérant à éclaircir';
  // un virement non rapproché, daté dans la fenêtre d'un mois lui-même refusé, ne met en doute que ce mois
  const refuses = e.resume.restes.filter((/** @type {any} */ x) => finDeMois(x.periode)), dedans = (/** @type {any} */ x) => refuses.some((/** @type {any} */ m) => x.date >= `${m.periode}-01` && jours(String(finDeMois(m.periode)), x.date) <= e.fenetre);
  return e.resume.restes.some((/** @type {any} */ x) => x.source && !dedans(x)) ? 'virement du gérant sans récapitulatif rapproché' : null;
}

/**
 * Raison qui empêche de dire le mois payé, ou null s'il l'est.
 * @param {{ an: number, jeu: any, parMois: Map<string, any[]>, soldes: any, resume: any, payes: { periode: string, lot: number, virement: any }[], gerant: any[], douteux: any[], classement: any[], banque: any[], motif: RegExp, delai: number, fenetre: number }} e
 *   soldes : soldesImprimes ; resume et payes : partsAutresLots ; gerant, douteux : lignes de banque du gérant, classées ou non ; delai : jours où un virement rendu est cherché ; fenetre : jours après la fin du mois où son virement est attendu
 * @returns {(periode: string) => string | null}
 */
export function moisPayes(e) {
  const annee = refusAnnee(e), { debuts, fins } = e.soldes, mois = [...e.parMois.keys()].sort(), lues = new Set(e.banque.map(cleBanque)), mvts = [...e.classement, ...e.banque];
  const suit = (/** @type {string | undefined} */ a, /** @type {string | undefined} */ b) => !a || !b || (fins.has(a) && fins.get(a) === debuts.get(b));
  return (periode) => {
    if (annee) return annee;
    const reste = e.resume.restes.find((/** @type {any} */ x) => x.periode === periode), p = e.payes.find((x) => x.periode === periode), i = mois.indexOf(periode);
    if (reste || !p) return reste ? reste.raison : 'mois absent du récapitulatif du gérant';
    if (!(p.lot > 0)) return 'solde gardé ou compensé par le gérant';
    if (e.soldes.inconnues.some((/** @type {any} */ l) => l.periode === periode)) return 'ligne de compte de libellé inconnu dans le mois';
    if (!suit(mois[i - 1], periode) || !suit(periode, mois[i + 1]) || e.resume.chaine.includes(periode)) return 'soldes imprimés qui ne se suivent pas';
    if (debuts.get(periode) + somme(e.soldes.virements.filter((/** @type {any} */ l) => l.periode === periode)) !== 0) return 'solde d\'avant pas entièrement versé';
    if (!lues.has(ligneDe(p.virement))) return 'ligne de banque du virement non lue';
    const rendu = mvts.some((u) => u && u.montant === -p.virement.montant && jours(p.virement.date, u.date) >= 0 && jours(p.virement.date, u.date) <= e.delai);
    return rendu ? 'débit du même montant après le virement : virement rendu possible' : null;
  };
}

/** raison propre au loyer du mois, ou null : un loyer du mois même, rien d'une autre année @param {number} montant @param {any[]} lus lignes « pour mémoire » @param {string} periode */
export function doutesLoyer(montant, lus, periode) {
  const textes = lus.map((l) => net(l.libelle)), dus = textes.map((t) => LOYER_DU_MOIS.exec(t)).filter(Boolean).map((/** @type {any} */ m) => `${m[2]}-${m[1]}`);
  if (montant <= 0) return 'loyer rendu ou annulé : mois d\'origine non lu';
  if (textes.some((t) => AUTRE_ANNEE_POSSIBLE.test(t))) return 'régularisation de charges ou taxe comprise : année non lue';
  return !dus.length || dus.some((m) => m !== periode) || textes.filter((t) => t.startsWith('loyer')).length !== dus.length ? 'loyer d\'un autre mois, ou mois non lu' : null;
}

/** raison propre à une charge du compte rendu, ou null @param {number} montant @param {any} libelle @param {number} an */
export function doutesCharge(montant, libelle, an) {
  if (montant >= 0) return 'charge rendue ou remboursée : origine non lue';
  const t = net(String(libelle || '').replace(TAUX, '')), m = MOIS_ANNEE.exec(t), reste = m ? t.replace(m[0], '') : t;
  return (m && m[1] !== String(an)) || CHIFFRE_OU_MOIS.test(reste) || AUTRE_PERIODE.test(reste) ? 'charge d\'une autre année, ou année non lue' : null;
}
