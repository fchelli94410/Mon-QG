// Lot ouverture-lue-1 (étape 66a, 24/12/2026) : lecteur unique d'une ouverture rangée en base, pour le journal de l'exercice N.
//  - écrite par api/_compta_ouverture_lmnp.js (location meublée) et api/_compta_ouverture_entite.js (sociétés) ; rien n'est écrit ici ;
//  - avant la première année réglée : { source: 'fec' }, la base n'est pas lue ; à partir d'elle, la clé est la seule source ;
//  - un doute = { erreur } sans aucune ligne ; jamais une exception, une ouverture partielle ni un retour au FEC ;
//  - lignes au format de journal.js › construireJournal, toujours « a-prouver » : reprises du cabinet, jamais corrigées ici (PCG art. 112-2).
// Limites : une clé changée avec son empreinte refaite passe ; un grand livre changé depuis ne se voit pas (le robot refait la clé) ;
// « egal-depose » = égal à l'euro par case, les centimes viennent du FEC du cabinet. Branché pour les sociétés (lot ouverture-societes-1) ; location meublée = 66b.
// Cas : docs/lancements/LOT-ouverture-lue-1.json.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
export const REGLAGES = { premiereAnnee: req('../../config/ouverture-lue.json').premiere_annee, tiers: req('../../config/ouverture-entites.json').tiers, journaux: req('../../config/journal-entites.json').entites };

export const LMNP = 'LMNP';
export const ARRETS_LECTURE = Object.freeze(['annee-illisible', 'reglage-illisible', 'societe-inconnue', 'lecture-ratee', 'ouverture-absente', 'ouverture-illisible', 'ouverture-retouchee', 'ouverture-autre-annee',
  'ouverture-autre-societe', 'ouverture-en-erreur', 'ouverture-ecart', 'ouverture-desequilibree']);

/** clé de l'ouverture au 1er janvier de l'exercice an @param {string} entite @param {number} an */
export const cleOuverture = (entite, an) => (entite === LMNP ? `base-ouverture:${an}` : `base-ouverture-${entite.toLowerCase()}:${an}`);

const objet = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (objet(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

/** empreinte des programmes d'écriture (non exportée là-bas ; égalité tenue par un test) ; celle de la location meublée n'inclut ni l'année ni la société @param {any} v */
export function empreinteOuverture(v) {
  const contenu = [v.sources ?? null, v.erreur ?? null, v.ouverture ?? null];
  return createHash('sha256').update(canon(v.entite === undefined ? contenu : [v.an ?? null, v.exercice_clos ?? null, v.entite, ...contenu])).digest('hex');
}

/** raison posée sur chaque ligne, par programme et statut ; statut absent d'ici = illisible @type {Record<string, Record<string, (an: number, codes: string) => string>>} */
const RAISONS = {
  suivante: {
    'egal-depose': (an) => `repris du bilan déposé de ${an}`,
    'a-prouver': (an, codes) => `repris des écritures ${an} du cabinet, bilan à prouver (${codes})`
  },
  entite: {
    'repris-egal': (an) => `repris du grand livre ${an} du cabinet, égal à sa plaquette ; dépôt du bilan non prouvé`,
    'repris-incomplet': (an, codes) => `repris du grand livre ${an} du cabinet, comparaison à la plaquette incomplète (${codes})`,
    'non-controle': (an) => `repris du grand livre ${an} du cabinet, aucune comparaison à une plaquette`
  }
};

/** ligne de bilan au 1er janvier, au débit ou au crédit, en centimes @param {any} l @param {string} jour */
const ligneLisible = (l, jour) => objet(l) && typeof l.compte === 'string' && /^[1-5]\d{5,}$/.test(l.compte) && l.date === jour && (l.tiers === null || (typeof l.tiers === 'string' && l.tiers !== ''))
  && Number.isSafeInteger(l.debit) && Number.isSafeInteger(l.credit) && l.debit >= 0 && l.credit >= 0 && (l.debit > 0) !== (l.credit > 0);

const tableLisible = (/** @type {any} */ t) => objet(t) && Object.values(t).every((c) => typeof c === 'string' && /^[1-5]\d{5,}$/.test(c));

/** @param {any} v valeur de la clé @param {number} an @param {string} entite @param {Record<string, string>} reprise */
function controler(v, an, entite, reprise) {
  if (v === null || v === undefined) return { erreur: 'ouverture-absente' };
  if (!objet(v) || (typeof v.erreur === 'string' && v.erreur !== '') === objet(v.ouverture)) return { erreur: 'ouverture-illisible' };
  if (v.calcul !== empreinteOuverture(v)) return { erreur: 'ouverture-retouchee' };
  const o = v.ouverture, clos = an - 1, jour = `${an}-01-01`;
  if (v.an !== an || v.exercice_clos !== clos || (o && (o.exercice_clos !== clos || o.date !== jour))) return { erreur: 'ouverture-autre-annee' };
  const programme = entite === LMNP ? 'suivante' : 'entite';
  if (v.entite !== (entite === LMNP ? undefined : entite) || (o && !String(o.version).startsWith(`ouverture-${programme}-`))) return { erreur: 'ouverture-autre-societe' };
  if (!o) return { erreur: 'ouverture-en-erreur', cause: v.erreur };
  if (o.statut === 'ecart') return { erreur: 'ouverture-ecart' };
  const raisons = RAISONS[programme], ls = o.lignes;
  if (typeof o.statut !== 'string' || !Object.hasOwn(raisons, o.statut) || !Array.isArray(o.raisons) || !Array.isArray(o.dits)) return { erreur: 'ouverture-illisible' };
  if (!Array.isArray(ls) || !ls.length || !objet(o.compteurs) || o.compteurs.lignes !== ls.length || !ls.every((l) => ligneLisible(l, jour))) return { erreur: 'ouverture-illisible' };
  const total = (/** @type {'debit' | 'credit'} */ k) => ls.reduce((/** @type {number} */ s, /** @type {any} */ l) => s + l[k], 0), debit = total('debit');
  if (debit !== total('credit') || o.total_debit !== debit || o.total_credit !== debit) return { erreur: 'ouverture-desequilibree' };
  const raison = raisons[o.statut](clos, o.raisons.join(', ') || 'sans précision');
  return { source: 'cle', cle: cleOuverture(entite, an), calcul: v.calcul, ...(programme === 'entite' ? { gl: v.sources && typeof v.sources.gl === 'string' ? v.sources.gl : null } : {}), statut: o.statut, raisons: [...o.raisons], dits: [...o.dits],
    lignes: ls.map((/** @type {any} */ l) => ({ compte: Object.hasOwn(reprise, l.compte) ? reprise[l.compte] : l.compte, aux: l.tiers, auxLib: null, debit: l.debit, credit: l.credit, statut: 'a-prouver', raison,
      ...(l.resultat_exercice === true ? { resultat_exercice: true } : {}) })) };
}

/**
 * Ouverture au 1er janvier de l'exercice an : { source: 'fec' } | { source: 'cle', cle, calcul, statut, raisons, dits, lignes } | { erreur, cause? }.
 * @param {{ an: number, entite: string, lire: (cle: string) => Promise<any>, reglages?: { premiereAnnee: any, tiers: any, journaux: any } }} e
 *   lire : lecture d'une clé, null si absente, lève si la base ne répond pas (depot.etatLire) ; reglages : remplacés par les tests seulement
 * @returns {Promise<any>}
 */
export async function lireOuverture({ an, entite, lire, reglages = REGLAGES }) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { erreur: 'annee-illisible' };
  const { premiereAnnee, tiers, journaux } = reglages, societe = entite !== LMNP;
  if (!Number.isInteger(premiereAnnee)) return { erreur: 'reglage-illisible' };
  if (societe && !(typeof entite === 'string' && Object.hasOwn(tiers, entite))) return { erreur: 'societe-inconnue' };
  if (an < premiereAnnee) return { source: 'fec' };
  // société sans table « reprise » = ses comptes sont déjà ceux de l'appli ; réglages du journal absents ou table illisible = arrêt
  const cfg = societe ? journaux[entite] : {}, reprise = objet(cfg) && cfg.reprise === undefined ? {} : objet(cfg) ? cfg.reprise : null;
  if (!tableLisible(reprise)) return { erreur: 'reglage-illisible' };
  let v;
  try { v = await lire(cleOuverture(entite, an)); } catch { return { erreur: 'lecture-ratee' }; }
  return controler(v, an, entite, reprise);
}
