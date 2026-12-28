// Journal inventé qui satisfait toutes les exigences d'une forme de config/forme-journaux.json : sert aux essais de la liste et du jugement.
import { LISTE } from '../compta/preuves/forme-journaux.js';

export const copie = (/** @type {any} */ x) => structuredClone(x);
/** pose une valeur à un champ de la liste : « [] » = premier élément, « * » = clé inventée */
export function poser(/** @type {any} */ v, /** @type {string} */ champ, /** @type {any} */ x) {
  const s = champ.replace(/\[\]/g, '.[]').split('.').slice(1).map((k) => (k === '[]' ? 0 : k === '*' ? '999' : k));
  let o = v; s.forEach((k, i) => { if (i === s.length - 1) o[k] = x; else { if (o[k] === undefined || o[k] === null || typeof o[k] !== 'object') o[k] = s[i + 1] === 0 ? [] : {}; o = o[k]; } });
}
const bon = (/** @type {any} */ r, /** @type {any} */ attendu) => (Object.hasOwn(r, 'egale') ? r.egale : r.plein ? 'x' : r.vide || r.liste ? [] : r.entier ? 3 : r.booleen ? true : r.comme ? 5 : r.attendu ? /** @type {any} */ (attendu)[r.attendu] : r.nombre ? [{}] : r.a_trancher ? null : Object.keys(r.valeurs).find((k) => r.valeurs[k] === 'N'));
/** journal inventé qui satisfait toutes les exigences d'une forme */
export function juste(/** @type {string} */ nom, /** @type {any} */ attendu) {
  const f = LISTE.journaux[nom], v = {}, es = Object.entries(f.exigences).filter(([, r]) => !r.absent && !r.facultatif).sort(([a], [b]) => b.split(/\.|\[/).length - a.split(/\.|\[/).length);
  for (const [c, r] of es) if (r.comme) poser(v, r.comme, 5);
  const etat = (/** @type {string} */ c) => { try { return c.replace(/\[\]/g, '.[]').split('.').slice(1).reduce((/** @type {any} */ o, k) => o[k === '[]' ? 0 : k === '*' ? '999' : k], v); } catch { return undefined; } };
  for (const [c, r] of es) if (etat(c) === undefined) poser(v, c, bon(r, attendu) === 'null' ? null : bon(r, attendu));
  // lot achats-decembre-carte-1 : un journal LMNP juste dit ses limites non bloquantes (hors comptes suivis, achats de carte lus)
  if (nom === 'lmnp') /** @type {any} */ (v).journal.raisons = LIMITES_LMNP.map((code) => ({ code }));
  return v;
}
export const LIMITES_LMNP = ['operations-hors-comptes-suivis-a-prouver', 'achats-de-decembre-carte-lus'];
/** lot hors-suivis-a-prouver-1 : retire du jugement d'un journal LMNP la limite « opérations hors comptes suivis » (toujours en attente,
 *  sans montant mesuré ; essayée seule dans tests/hors-suivis-a-prouver-1.test.js) et refait validable / prêt sans elle, pour juger le reste */
export function sansLimite(/** @type {any} */ r) {
  // lot achats-decembre-carte-1 : la partie « factures de décembre non payées » (lot B à venir ; raison posée d'office, ou son absence dite)
  // est jugée dans tests/achats-decembre-carte-1.test.js et retirée ici, pour juger le reste
  const FNP = ['factures-de-decembre-non-payees-non-lues', 'factures de décembre non payées non dites'];
  if (r && Array.isArray(r.raisons) && r.raisons.some((/** @type {any} */ x) => FNP.includes(x.vu))) {
    const raisons = r.raisons.filter((/** @type {any} */ x) => !FNP.includes(x.vu)), n = r.en_attente ? r.en_attente.nombre : 0;
    r = { ...r, raisons, validable: !raisons.length && !n, pret: !raisons.length && n > 0 };
  }
  const LIM = 'opérations sur des comptes non suivis : non vues, à prouver', a = r && r.en_attente;
  if (!a || !a.par_raison.some((/** @type {any} */ x) => x.vu === LIM)) return r;
  const lim = a.par_raison.filter((/** @type {any} */ x) => x.vu === LIM);
  if (lim.length !== 1 || lim[0].nombre !== 1 || lim[0].montant !== 0 || lim[0].mesure !== false) throw new Error('limite hors comptes suivis mal rendue');
  const par_raison = a.par_raison.filter((/** @type {any} */ x) => x.vu !== LIM), nombre = a.nombre - 1;
  return { ...r, validable: !r.raisons.length && !nombre, en_attente: { nombre, montant: a.montant, par_raison, ...(a.lignes ? { lignes: a.lignes } : {}) }, pret: !r.raisons.length && nombre > 0 };
}
