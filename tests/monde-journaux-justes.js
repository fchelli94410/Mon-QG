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
  return v;
}
