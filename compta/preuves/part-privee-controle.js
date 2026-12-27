// Lot a7-part-privee-1 (27/12/2026, étape 77, morceau a7) : contrôle de la part privée d'un bien à usage mixte, SANS écriture. Fonction pure.
// Choix lmnp-cle-part-privee (config/decisions-compta.json, BOI-BIC-CHAMP-40-20 § 59) : loueur professionnel = charges communes × clé ;
// « l'amortissement est aussi à répartir, avant toute écriture de charge » : appliqué à la lettre (avis avant code du lot), aucune OD tant
// que la part privée des amortissements n'est pas écrite (code amortissement-non-reparti, toujours posé ici). Base de chaque compte commun
// (liste fermée de config/fin-lmnp.json › part_privee.comptes_communs) = lignes de banque et de carte au champ biens EXACTEMENT [bien]
// (lot A77b1) ; part privée = (den − num) × solde / den de la clé basse, en centimes entiers, arrondie une fois, listée « à prouver ».
// Rendu : une famille de fin d'année { famille: 'part-privee', etat, raisons, total: null, ecrit: 0, ecarte: 0, zeros: 0, non_comptes, detail }.

import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').part_privee;
/** réglages lus par ce contrôle (biens à usage mixte, comptes communs) : leur empreinte entre dans les sources du journal */
export const CONFIG_PART_PRIVEE = { biens: CFG.biens, comptes_communs: CFG.comptes_communs };
export const VERSION_PART_PRIVEE_CONTROLE = 'part-privee-controle-1';
const MARQUE = 'part privée à retirer au 31/12', A_REPARTIR = 'part privée à répartir';
const LIMITES = ['échéances de prêt (journal des prêts)', 'charges constatées d\'avance (486) et charges à payer', 'TVA de la part privée'];
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const marque = (/** @type {any} */ l, /** @type {string} */ m) => typeof l.raison === 'string' && l.raison.split(' ; ').includes(m);
/** marque du journal LMNP : part privée à retirer (bien à quote-part) ou possible (bien non lu, journal-lmnp.js l. 190-191) @param {any} l */
const marquee = (l) => marque(l, MARQUE) || (typeof l.raison === 'string' && l.raison.split(' ; ').some((x) => x.endsWith(': part privée possible')));
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
/** arrondi au centime le plus proche de a / b (b > 0), demi vers le haut en valeur absolue, en entiers @param {number} a @param {number} b */
const division = (a, b) => { const s = a < 0 ? -1 : 1, q = Math.floor((2 * Math.abs(a) + b) / (2 * b)); return s * q; };
/** @returns {any} */
const sansObjet = () => ({ famille: 'part-privee', etat: 'complete', raisons: [], total: null, ecrit: 0, ecarte: 0, zeros: 0, non_comptes: [], detail: { version: VERSION_PART_PRIVEE_CONTROLE, biens: [], lignes: [], compteurs: [], non_couverts: [], limites: [] } });

/** clé lisible : fraction num/den entière, 0 ≤ num ≤ den @param {any} c */
const cleOk = (c) => objet(c) && Number.isSafeInteger(c.num) && Number.isSafeInteger(c.den) && c.den > 0 && c.num >= 0 && c.num <= c.den;

/**
 * @param {{ an: number, ecritures: any[] | null, partPrivee: any, biens?: any, comptesCommuns?: string[], journalCarte: string | null }} e
 *   ecritures : journal LMNP calculé (après lettrage) ; partPrivee : base-liasse › fin_lmnp.part_privee (null = absent) ; biens : config/fin-lmnp.json
 *   › part_privee.biens ; comptesCommuns : part_privee.comptes_communs ; journalCarte : code du journal des achats de carte
 * @returns {any}
 */
export function controlePartPrivee({ an, ecritures, partPrivee, biens = CFG.biens, comptesCommuns = CFG.comptes_communs, journalCarte }) {
  const f = sansObjet();
  if (!Array.isArray(ecritures) || !objet(biens) || !Array.isArray(comptesCommuns)) { f.etat = 'refusee'; f.raisons.push('entree-illisible'); return f; }
  const entrees = Object.entries(biens);
  if (entrees.some(([, b]) => !objet(b) || typeof b.bien_nuits !== 'string' || !b.bien_nuits)) { f.etat = 'refusee'; f.raisons.push('entree-illisible'); return f; }
  if (!entrees.length) return f;
  /** @type {Set<string>} */ const raisons = new Set(['amortissement-non-reparti', 'part-privee-partielle']);
  /** @type {Record<string, number>} */ const compteurs = {};
  /** @type {Set<string>} */ const vues = new Set(); // une ligne comptée une fois par code, même avec plusieurs biens mixtes
  const compter = (/** @type {string} */ code, /** @type {string} */ ou = '') => { raisons.add(code); if (ou && vues.has(`${code}|${ou}`)) return; vues.add(`${code}|${ou}`); compteurs[code] = (compteurs[code] || 0) + 1; };
  /** @type {any[]} */ const lignesOut = [];
  /** @type {Map<string, number>} */ const nonCouverts = new Map();
  let premier = true;
  for (const [cle, b] of entrees) {
    const id = b.bien_nuits, pp = objet(partPrivee) && !partPrivee.erreur && objet(partPrivee[cle]) ? partPrivee[cle] : null;
    const cle1 = pp && pp.an === an && cleOk(pp.cle) ? pp.cle : null;
    if (!cle1) raisons.add('part-privee-cle-absente');
    const st = pp && objet(pp.methode) ? pp.methode.statut : null;
    if (st === 'LMNP') raisons.add('valeur-locative-a-prouver'); else if (st !== 'LMP') raisons.add('part-privee-statut-absent');
    const deCle = pp && Array.isArray(pp.raisons) ? pp.raisons.filter((/** @type {any} */ x) => typeof x === 'string') : [];
    if (deCle.includes('pieces-louees-a-l-annee')) raisons.add('pieces-louees-a-l-annee');
    /** @type {Map<string, { solde: number, reserve: boolean }>} */ const base = new Map();
    for (const [ie, e] of ecritures.entries()) {
      if (!objet(e) || !Array.isArray(e.lignes)) { compter('ecriture-illisible', `${ie}`); continue; }
      if (e.origine === 'ouverture') continue;
      const lue = e.origine === 'banque' || (e.origine === 'od' && e.journal === journalCarte);
      for (const [il, l] of e.lignes.entries()) {
        if (!objet(l)) continue;
        const ou = `${ie}|${il}`;
        if (premier && marque(l, A_REPARTIR)) nonCouverts.set(String(l.compte), (nonCouverts.get(String(l.compte)) || 0) + 1);
        const commun = comptesCommuns.includes(String(l.compte)), aBiens = Array.isArray(l.biens);
        if (!commun) {
          if (!marquee(l)) continue;
          // marquée hors des comptes communs : nature non tranchée si c'est ce bien, bien non lu si on ne sait pas lequel ; autre bien = sa quote-part
          if (aBiens && l.biens.length === 1 && l.biens[0] === id) compter('part-privee-nature-non-tranchee', ou);
          else if (!aBiens || l.biens.length !== 1 || similaire(l.biens[0], id)) compter('part-privee-bien-non-lu', ou);
          continue;
        }
        if (!aBiens) {
          if (lue && e.lignes.some((/** @type {any} */ y) => objet(y) && /^4456/.test(String(y.compte)))) compter('part-privee-tva-non-traitee', ou);
          else if (lue) compter('biens-non-fournis', ou);
          else compter('part-privee-od-non-lue', ou);
          continue;
        }
        if (l.biens.length === 1 && l.biens[0] === id) {
          if (!Number.isSafeInteger(l.debit) || !Number.isSafeInteger(l.credit)) { compter('ecriture-illisible', ou); continue; } // jamais lu comme zéro
          const x = base.get(String(l.compte)) || { solde: 0, reserve: false };
          x.solde += l.debit - l.credit;
          if (l.statut === 'a-prouver') x.reserve = true;
          base.set(String(l.compte), x);
        } else if (l.biens.length !== 1 || similaire(l.biens[0], id)) compter('part-privee-bien-non-lu', ou);
      }
    }
    premier = false;
    for (const [compte, { solde, reserve }] of [...base].sort(([a], [b2]) => parTexte(a, b2))) {
      const part = cle1 && solde > 0 ? division((cle1.den - cle1.num) * solde, cle1.den) : null;
      if (solde <= 0) raisons.add('part-privee-solde-non-positif');
      lignesOut.push({ bien: id, compte, solde, part, statut: 'a-prouver', raisons: [...deCle, ...(reserve ? ['ligne-de-base-a-prouver'] : [])] });
    }
  }
  f.etat = 'incomplete';
  f.raisons = [...raisons].sort(parTexte);
  f.non_comptes = lignesOut.map((l) => ({ cle: `${l.bien} ${l.compte}`, montant: l.part, raison: 'part-privee-a-prouver', incomplet: true }));
  f.detail = { version: VERSION_PART_PRIVEE_CONTROLE, biens: entrees.map(([, b]) => b.bien_nuits), lignes: lignesOut, compteurs: Object.entries(compteurs).sort(([a], [b]) => parTexte(a, b)).map(([code, nombre]) => ({ code, nombre })), non_couverts: [...nonCouverts].sort(([a], [b]) => parTexte(a, b)).map(([compte, nombre]) => ({ compte, nombre })), limites: [...LIMITES] };
  return f;
}

/** identifiant qui ressemble au bien sans lui être égal (casse, espaces, accents) : jamais pris, compté « bien non lu » @param {any} a @param {string} b */
function similaire(a, b) {
  const n = (/** @type {any} */ s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return typeof a === 'string' && a !== b && n(a) === n(b);
}
