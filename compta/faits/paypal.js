// Lot PP1 (23/12/2026) : versements Airbnb reçus sur le compte PayPal, reliés à ceux de l'export Airbnb. Fonctions pures.
// Cas : docs/lancements/LOT-PP1.json ; libellés et délai : config/paypal-versements.json ; CSV lu par api/_paypal.js.
//  - vie privée : seules les lignes « versement groupé » du payeur deviennent des faits. Toute autre ligne n'est qu'un nombre : ni nom,
//    date, montant, solde ou numéro de transaction n'en sort ;
//  - un reçu n'est relié qu'au même montant : même jour d'abord, puis 1 à « delai_jours » jours après, un seul candidat de chaque côté ;
//  - ce jeu ne dit rien de la banque : un versement absent de PayPal est « non retrouvé », jamais « payé en banque ».
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { lireCsvPaypal } from '../../api/_paypal.js';
import { cleDoc, cleFait, cleFin, cleJeu } from '../../api/_faits.js';
import { VERSION_AIRBNB } from './airbnb.js';
import { texteDesOctets } from './fec.js';

const req = createRequire(import.meta.url);
export const VERSION_PAYPAL = req('../../config/lecteurs.json').paypal;
export const REGLES_PAYPAL = req('../../config/paypal-versements.json');
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
const plat = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, '\'').toLowerCase().replace(/\s+/g, ' ').trim();
const cents = (/** @type {number | null | undefined} */ x) => (x === null || x === undefined ? null : Math.round(x * 100));
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const dateVraie = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d)) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && plus(d, 0) === d;

/**
 * Le relevé de l'exercice : export CSV dont le nom donne une période qui touche l'exercice ; celui qui en couvre le plus de jours, puis
 * le plus récent ; jamais deux additionnés. nonReconnus = CSV du dossier sans période lisible dans le nom.
 * @param {{ id: string, nom: string, modifie?: string }[]} fichiers @param {number} an @param {any} [r]
 */
export function choisirReleve(fichiers, an, r = REGLES_PAYPAL) {
  const debut = `${an}-01-01`, fin = `${an}-12-31`, re = new RegExp(r.nom_fichier, 'i');
  let nonReconnus = 0;
  /** @type {{ id: string, nom: string, modifie: string | null, du: string, au: string, tire: string | null, couvre: number }[]} */ const bons = [];
  for (const f of fichiers) {
    if (!/\.csv$/i.test(f.nom)) continue;
    const m = re.exec(f.nom);
    if (!m || !dateVraie(m[1]) || !dateVraie(m[2]) || m[1] > m[2]) { nonReconnus++; continue; }
    if (m[2] < debut || m[1] > fin) continue;
    const t = /^\d{4}-\d\d-\d\d/.exec(f.nom);
    bons.push({ id: f.id, nom: f.nom, modifie: f.modifie || null, du: m[1], au: m[2], tire: t && dateVraie(t[0]) ? t[0] : null, couvre: jours(m[1] < debut ? debut : m[1], m[2] > fin ? fin : m[2]) + 1 });
  }
  bons.sort((a, b) => b.couvre - a.couvre || String(b.modifie || '').localeCompare(String(a.modifie || '')) || a.id.localeCompare(b.id));
  return { releve: bons[0] || null, nonReconnus };
}

/**
 * Lit l'export. Rend les faits des versements groupés du payeur, et ce qu'il faut pour juger le relevé, en nombres et dates de l'exercice
 * seulement. Lève une erreur si ce n'est pas un export PayPal.
 * @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f @param {number} an @param {{ du: string, au: string }} periode @param {any} [r]
 */
export function lirePaypal(f, an, periode, r = REGLES_PAYPAL) {
  const texte = texteDesOctets(f.octets), rows = lireCsvPaypal(texte), entete = String(texte).replace(/^\uFEFF/, '').split(/\r?\n/)[0] || '';
  if (!rows || !rows.length || ['État', 'Frais', 'Total', 'Solde', 'Numéro de transaction'].some((n) => !entete.includes(n))) throw new Error('ce n\'est pas un export d\'activité PayPal (colonnes absentes ou aucune ligne)');
  const docSha = sha(f.octets), texteSha = sha(texte), hors = new Set(r.types_hors_loyer.map(plat)), payeur = new RegExp(r.payeur, 'i');
  /** @type {[string, any][]} */ const faits = [];
  const n = { operations: 0, hors_loyer: 0, illisibles: 0, ruptures: 0, hors_periode: 0, entrees_autres: 0, sorties: 0 };
  /** @type {number | null} */ let avant = null;
  rows.forEach((/** @type {any} */ l, /** @type {number} */ i) => {
    const montant = cents(l.montant), frais = cents(l.frais), total = cents(l.total), solde = cents(l.solde), dans = !!l.date && l.date.startsWith(`${an}-`);
    // suite des soldes : toutes les lignes en euros, quel que soit leur état, dans l'ordre du fichier
    if (l.devise === r.devise) { if (solde === null || total === null || (avant !== null && avant + total !== solde)) n.ruptures++; avant = solde; }
    if (l.date && (l.date < periode.du || l.date > periode.au)) n.hors_periode++;
    if (dans || !l.date) n.operations++;
    const versement = !hors.has(plat(l.type)) && payeur.test(l.nom) && plat(l.type) === plat(r.type_versement);
    if (!l.date || montant === null || (!versement && (frais === null || total === null))) { n.illisibles++; return; }
    if (versement) {
      if (!dans) return;
      const ill = [['frais', frais], ['total', total]].filter(([, x]) => x === null).map(([k]) => k).join(',');
      faits.push([cleFait({ type: 'paypal', sha: docSha, page: 1, rang: i + 1, version: VERSION_PAYPAL }), { date: l.date, montant, devise: l.devise, tiers_imprime: l.nom, reference: l.id || null, texte_sha: texteSha,
        champs: { type: l.type, etat: l.etat, heure: l.heure, frais, total, ...(ill ? { illisible: ill } : {}) } }]);
    } else if (dans) {
      if (hors.has(plat(l.type)) || !payeur.test(l.nom)) n.hors_loyer++;
      else if (montant > 0) n.entrees_autres++;
      else n.sorties++;
    }
  });
  const doc = /** @type {[string, any]} */ ([cleDoc(docSha, VERSION_PAYPAL), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: VERSION_PAYPAL, texte_sha: texteSha }]);
  return { doc, faits, nombres: n };
}

/**
 * Pourquoi le relevé lui-même n'est pas entier, sans jamais recopier une ligne (commun aux jeux « paypal » et « paypal-banque »).
 * @param {{ du: string, au: string, tire: string | null }} releve @param {number} an @param {any} n lirePaypal › nombres
 * @returns {{ fait: string | null, raison: string, nombre?: number }[]}
 */
export function raisonsReleve(releve, an, n) {
  const debut = `${an}-01-01`, fin = `${an}-12-31`;
  /** @type {{ fait: string | null, raison: string, nombre?: number }[]} */ const out = [];
  if (releve.du > debut || releve.au < fin) out.push({ fait: null, raison: `relevé partiel : du ${releve.du} au ${releve.au}` });
  if (!releve.tire || releve.tire <= fin) out.push({ fait: null, raison: 'relevé tiré avant la fin de l\'exercice, ou date de tirage absente du nom' });
  for (const [nombre, raison] of [[n.hors_periode, 'période du nom contredite par le contenu'], [n.ruptures, 'la suite des soldes ne tient pas : ligne manquante ou illisible'], [n.illisibles, 'lignes illisibles']]) if (nombre) out.push({ fait: null, raison, nombre });
  return out;
}

/** pourquoi un reçu ne peut pas être relié, ou null @param {any} v @param {any} r @param {boolean} double */
function refusRecu(v, r, double) {
  const c = v.champs;
  return double ? 'transaction en double' : v.devise !== r.devise ? 'devise différente de celle de la configuration' : plat(c.etat) !== plat(r.etat_versement) ? 'versement pas terminé'
    : c.illisible ? 'frais ou total illisible' : v.montant + c.frais !== c.total ? 'montant et frais différents du total' : c.frais !== 0 ? 'frais retenus par PayPal'
      : v.montant <= 0 ? 'sortie Airbnb d\'un type inconnu' : null;
}

/**
 * Jeu « paypal » de l'exercice.
 * @param {number} an @param {{ doc: [string, any], faits: [string, any][], nombres: any }} lu @param {{ id: string, nom: string, modifie: string | null, du: string, au: string, tire: string | null }} releve
 * @param {{ cle: string, valeur: any }} airbnb jeu actif de l'exercice @param {Date} maintenant @param {any} [r]
 */
export function jeuPaypal(an, lu, releve, airbnb, maintenant, r = REGLES_PAYPAL) {
  const debut = `${an}-01-01`, fin = `${an}-12-31`, v = airbnb.valeur, n = lu.nombres;
  if (!v || v.version_code !== VERSION_AIRBNB || !Array.isArray(v.versements) || !Array.isArray(v.a_prouver)) throw new Error('jeu « airbnb » illisible ou d\'une autre version que le lecteur');
  const aProuver = raisonsReleve(releve, an, n);
  const dire = (/** @type {number} */ nombre, /** @type {string} */ raison) => { if (nombre) aProuver.push({ fait: null, raison, nombre }); };
  dire(n.entrees_autres, 'entrée Airbnb d\'un autre type que les versements groupés');
  dire(n.sorties, 'sortie Airbnb d\'un type inconnu');
  // « à prouver » de l'export Airbnb qui touchent les versements eux-mêmes (l'export entier, ou une ligne « Payout »)
  const douteux = v.a_prouver.filter((/** @type {any} */ x) => !x || x.fait === null || /^versement/.test(String(x.raison))).length;
  dire(douteux, 'versements de l\'export Airbnb eux-mêmes à prouver');

  const refs = new Map();
  for (const [, x] of lu.faits) if (x.reference) refs.set(x.reference, (refs.get(x.reference) || 0) + 1);
  /** @type {any[]} */ let recus = [];
  for (const [cle, x] of lu.faits) {
    const non = refusRecu(x, r, refs.get(x.reference) > 1);
    if (non) aProuver.push({ fait: cle, raison: non }); else recus.push({ cle, date: x.date, montant: x.montant });
  }
  let restants = v.versements.filter((/** @type {any} */ x) => Number.isSafeInteger(x.montant) && x.montant > 0 && dateVraie(x.date)).map((/** @type {any} */ x) => ({ cle: x.fait, date: x.date, montant: x.montant }));
  /** @type {any[]} */ const versements = [];
  const relier = (/** @type {any} */ a, /** @type {any} */ p) => versements.push({ fait: a.cle, recu: p.cle, date: p.date, montant: p.montant });
  const PLUSIEURS = 'plusieurs versements possibles';

  // 1. même jour et même montant : autant de reçus que de versements, sinon aucun choix
  /** @type {any[]} */ const suite = [];
  const vus = new Set(), relies = new Set(), bloques = new Set();
  for (const p of recus) {
    const k = `${p.date}|${p.montant}`, meme = (/** @type {any} */ x) => `${x.date}|${x.montant}` === k;
    if (vus.has(k)) continue;
    vus.add(k);
    const ps = recus.filter(meme), as = restants.filter(meme);
    if (!as.length) { suite.push(...ps); continue; }
    if (as.length === ps.length) as.forEach((/** @type {any} */ a, /** @type {number} */ i) => relier(a, ps[i]));
    else for (const x of ps) aProuver.push({ fait: x.cle, raison: PLUSIEURS });
    for (const a of as) (as.length === ps.length ? relies : bloques).add(a);
  }
  restants = restants.filter((/** @type {any} */ x) => !relies.has(x));
  recus = suite;
  // 2. un à « delai_jours » jours après, un seul candidat de chaque côté ; jamais si la liste des versements est elle-même douteuse, ni pour un
  // reçu des premiers jours de l'exercice (un versement de l'exercice précédent, pas vu ici, est possible)
  const pres = (/** @type {any} */ a, /** @type {any} */ p) => { const d = jours(a.date, p.date); return !douteux && !bloques.has(a) && jours(debut, p.date) >= r.delai_jours && a.montant === p.montant && d >= 1 && d <= r.delai_jours; };
  const pris = new Set();
  for (const p of recus) {
    const as = restants.filter((/** @type {any} */ a) => pres(a, p));
    if (as.length === 1 && recus.filter((x) => pres(as[0], x)).length === 1) { relier(as[0], p); pris.add(as[0]); } else {
      aProuver.push({ fait: p.cle, raison: as.length ? PLUSIEURS : jours(debut, p.date) < r.delai_jours ? 'aucun versement Airbnb de l\'exercice : peut payer un versement de l\'exercice précédent' : 'aucun versement Airbnb du même montant à cette date' });
    }
  }
  restants = restants.filter((/** @type {any} */ x) => !pris.has(x));
  for (const a of restants) if (plus(a.date, r.delai_jours) > fin) aProuver.push({ fait: a.cle, raison: 'pas retrouvé sur PayPal : peut être arrivé après la clôture, ou sur un autre compte' });

  versements.sort((a, b) => a.date.localeCompare(b.date) || a.recu.localeCompare(b.recu));
  const contenu = {
    regle: 'versement de l\'export Airbnb relié à un reçu PayPal du même montant : même jour, sinon dans le délai de la configuration avec un seul candidat de chaque côté ; aucune autre ligne du compte n\'est gardée ; non retrouvé = pas sur PayPal, rien de plus',
    version_code: VERSION_PAYPAL, config: r, docs: [{ doc: lu.doc[0], id: releve.id, nom: releve.nom, modifie: releve.modifie }], periode: { du: releve.du, au: releve.au }, jeu_versements: airbnb.cle,
    versements, non_retrouves_paypal: restants.length, hors_loyer: n.hors_loyer, operations: n.operations, a_prouver: aProuver, complet: !aProuver.length
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('paypal', an, contenu), contenu]);
  return { jeu, fin: /** @type {[string, any]} */ ([cleFin('paypal', an, maintenant), { jeu: jeu[0], version_code: VERSION_PAYPAL, lignes: versements.length }]) };
}
