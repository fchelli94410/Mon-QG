// Lot A77g1 (action 77, morceau g1, 24/12/2026) : extourne au 1er janvier des charges à payer (408) de l'exercice précédent.
// Règle comptable : config/decisions-compta.json › lmnp-extourne-charges-a-payer (et lmnp-dette-facture-cloture : les rattachements
// de fin d'année, 408 compris, sont repris en sens inverse au 1er janvier suivant). Cas : docs/lancements/LOT-A77g1.json.
// Source : les faits du FEC de N-1 du cabinet, déjà lus pour les à-nouveaux (api/_compta_journal_lmnp.js › aNouveaux), une seule
// lecture. Seules les écritures datées du dernier jour de N-1, hors journaux d'ouverture, qui créditent un compte de la catégorie
// « 408 » de config/fin-lmnp.json › regularisation.comptes et dont toutes les autres lignes sont en classe 6, sont extournées ; par
// compte et auxiliaire, la somme des crédits doit égaler le solde d'ouverture au centime, sinon rien n'est écrit pour ce compte (jamais
// une extourne partielle ni déduite). Toute ligne illisible du FEC de N-1 = aucune extourne. Écritures « à prouver » ; le règlement
// de la facture en N n'est jamais vérifié ici. Fonction pure, montants en centimes.
import { createRequire } from 'node:module';
import { lireLigneFec, codeJournal } from './ligne-fec.js';

const req = createRequire(import.meta.url);
/** @type {any} */ const REG = req('../../config/fin-lmnp.json').regularisation;
export const VERSION_EXTOURNES_OUVERTURE = 'extournes-ouverture-1';
export const PREFIXE_EXTOURNE = 'extourne-ouverture-';
export const RAISON_EXTOURNE = 'extourne au 1er janvier de la charge à payer de l\'exercice précédent, lue dans le FEC du cabinet : à prouver par la facture reçue dans l\'exercice';
export const REGLEMENT = 'règlement non vérifié';
/** causes d'un compte 408 d'ouverture non extourné (liste fermée) */
export const CAUSES_EXTOURNE = Object.freeze(['extourne-illisible', 'extourne-incomplete', 'extourne-contrepartie-non-prevue', 'fec-precedent-absent', 'journaux-ouverture-absents']);
/** catégorie extournée par ce lot : la seule « 408 » (1648, 1688, 418, 486 hors lot) */
const CAT = REG.comptes['408'];
export const CONFIG_EXTOURNES = [CAT, REG.journal_od];

const parTexte = (/** @type {any} */ a, /** @type {any} */ b) => (a < b ? -1 : a > b ? 1 : 0);
/** compte de la catégorie extournée (préfixes lus dans config/fin-lmnp.json) */
export const est408 = (/** @type {string} */ c) => CAT.extourne === true && CAT.sens === 'credit' && CAT.prefixes.some((/** @type {string} */ p) => String(c).startsWith(p));
const cleDe = (/** @type {any} */ l) => `${l.compte}|${l.aux_num || ''}`;
const position = (/** @type {any} */ k) => { const m = /:o(\d+)(?::|$)/.exec(String(k)); return m ? Number(m[1]) : null; };

/**
 * Extournes au 1/1/N des charges à payer de N-1, ou rien avec la cause par compte.
 * @param {{ an: number, faits: [string, any][] | null, ouvertures: any[] | null, journauxOuverture: string[] | null }} e
 *   faits : [clé, fait] du FEC de N-1 (jeu « fec » de N-1) ; ouvertures : à-nouveaux tirés de ce FEC (aNouveauxDuFec) ;
 *   journauxOuverture : config/liasse_is.json › journauxOuverture
 * @returns {{ version: string, od: any[], comptes: { compte: string, aux: string | null, ouverture: number, extourne: number, cause: string | null, reglement: string | null }[] }}
 */
export function extournesOuverture(e) {
  const { an } = e || /** @type {any} */ ({});
  if (!Number.isInteger(an)) throw new Error('exercice illisible');
  // comptes 408 ouverts (crédit) par compte et auxiliaire
  /** @type {Map<string, { compte: string, aux: string | null, ouverture: number }>} */ const ouverts = new Map();
  for (const o of Array.isArray(e.ouvertures) ? e.ouvertures : []) {
    if (!o || !est408(String(o.compte))) continue;
    const k = `${o.compte}|${o.aux || ''}`, x = ouverts.get(k) || { compte: String(o.compte), aux: o.aux || null, ouverture: 0 };
    x.ouverture += (o.credit || 0) - (o.debit || 0); ouverts.set(k, x);
  }
  for (const [k, x] of ouverts) if (x.ouverture === 0) ouverts.delete(k);
  const rendu = (/** @type {Map<string, string | null>} */ causes, /** @type {Map<string, number>} */ sommes, /** @type {any[]} */ od) => ({
    version: VERSION_EXTOURNES_OUVERTURE, od,
    comptes: [...ouverts].sort((a, b) => parTexte(a[0], b[0])).map(([k, x]) => ({ ...x, extourne: causes.get(k) ? 0 : sommes.get(k) || 0, cause: causes.get(k) || null, reglement: causes.get(k) ? null : REGLEMENT }))
  });
  const tous = (/** @type {string} */ cause) => rendu(new Map([...ouverts.keys()].map((k) => [k, cause])), new Map(), []);
  if (!ouverts.size) return rendu(new Map(), new Map(), []);
  if (!Array.isArray(e.faits) || !e.faits.length) return tous('fec-precedent-absent');
  const ouv = new Set((Array.isArray(e.journauxOuverture) ? e.journauxOuverture : []).map(codeJournal).filter(Boolean));
  if (!ouv.size) return tous('journaux-ouverture-absents');
  /** @type {any[]} */ const lignes = [];
  for (const f of e.faits) {
    const p = Array.isArray(f) ? position(f[0]) : null, { ligne, raisons } = lireLigneFec(Array.isArray(f) ? f[1] : null);
    if (!ligne || raisons.length || p === null) return tous('extourne-illisible'); // toute ligne illisible ou non datée : aucune extourne
    lignes.push({ ...ligne, position: p });
  }
  const fin = `${an - 1}-12-31`;
  /** @type {Map<string, any[]>} */ const ecritures = new Map();
  /** @type {Map<string, string>} */ const causes = new Map();
  const marquer = (/** @type {string} */ k, /** @type {string} */ c) => { if (ouverts.has(k) && !causes.get(k)) causes.set(k, c); };
  for (const l of lignes.filter((y) => y.date === fin && !ouv.has(y.journal))) {
    const num = l.champs && typeof l.champs === 'object' ? l.champs.ecriture_num : null;
    if (typeof num !== 'string' || !num.trim()) { if (est408(l.compte)) marquer(cleDe(l), 'extourne-illisible'); continue; } // non regroupable
    const k = `${l.journal}|${num.trim()}|${l.date}`; ecritures.set(k, [...(ecritures.get(k) || []), l]);
  }
  // écritures candidates : au moins une ligne 408 ; un débit du 408 au 31/12 (annulation, correction) = compte incomplet
  /** @type {{ cle: string, lignes: any[], comptes: string[] }[]} */ const cands = [];
  for (const [cle, ls] of [...ecritures].sort((a, b) => parTexte(a[0], b[0]))) {
    const l408 = ls.filter((y) => est408(y.compte)); if (!l408.length) continue;
    const comptes = [...new Set(l408.map(cleDe))];
    const debitees = l408.filter((y) => y.debit !== 0 || y.credit <= 0);
    for (const y of debitees) marquer(cleDe(y), 'extourne-incomplete');
    if (ls.some((y) => !est408(y.compte) && !/^6/.test(y.compte))) { for (const c of comptes) marquer(c, 'extourne-contrepartie-non-prevue'); continue; }
    if (ls.reduce((s, y) => s + y.debit - y.credit, 0) !== 0) { for (const c of comptes) marquer(c, 'extourne-illisible'); continue; }
    if (debitees.length) { for (const c of comptes) marquer(c, 'extourne-incomplete'); continue; }
    cands.push({ cle, lignes: [...ls].sort((a, b) => a.position - b.position), comptes });
  }
  // jusqu'à stabilité : une écriture n'est gardée que si tous ses comptes 408 sont ouverts (sinon refusée), sans cause, et soldés au centime
  /** @type {Map<string, number>} */ let sommes = new Map();
  let gardees = cands;
  for (;;) {
    sommes = new Map();
    for (const c of gardees) for (const y of c.lignes) if (est408(y.compte)) sommes.set(cleDe(y), (sommes.get(cleDe(y)) || 0) + y.credit - y.debit);
    for (const [k, x] of ouverts) if (!causes.get(k) && (sommes.get(k) || 0) !== x.ouverture) causes.set(k, 'extourne-incomplete');
    const reste = gardees.filter((c) => c.comptes.every((k) => ouverts.has(k) && !causes.get(k)));
    if (reste.length === gardees.length) break;
    for (const c of gardees.filter((y) => !reste.includes(y))) for (const k of c.comptes) marquer(k, 'extourne-incomplete');
    gardees = reste;
  }
  const od = gardees.map((c) => {
    const [journal, num] = c.cle.split('|'), lib = String(c.lignes.find((y) => typeof y.libelle_imprime === 'string' && y.libelle_imprime.trim())?.libelle_imprime || '').trim();
    return { journal: REG.journal_od, date: `${an}-01-01`, source: `${PREFIXE_EXTOURNE}${an - 1}-${journal}-${num}`, lib: `Extourne : ${lib || `écriture ${journal} ${num} du ${fin}`}`,
      lignes: c.lignes.map((y) => ({ compte: y.compte, ...(y.aux_num ? { aux: y.aux_num } : {}), debit: y.credit, credit: y.debit, statut: 'a-prouver', raison: RAISON_EXTOURNE })) };
  }).sort((a, b) => parTexte(a.source, b.source));
  return rendu(causes, sommes, od);
}
