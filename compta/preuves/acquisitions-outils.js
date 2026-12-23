// Lot A-5a-2a2e : outils sans règle de preuve sortis de compta/preuves/acquisitions.js (fichiers ≤ 700 lignes) : copie figée des
// entrées (figer, elements, proprietes) et écarts entre un résultat fourni et son recalcul (ecartsAuRecalcul). Aucune raison ici :
// toutes les raisons restent produites par acquisitions.js (liste fermée config ↔ code). Logique identique au lot A-5a-2a2d.
import { types, isDeepStrictEqual } from 'node:util';
import { dateOk } from './ligne-fec.js';

/**
 * Copie figée d'une valeur (relecture 1, FAIBLE) : chaque champ lu UNE fois par son descripteur ; seuls les tableaux et objets
 * simples sont copiés ; Proxy, accesseur (getter), fonction ou autre objet = exception (l'appelant la rend en raison ou en manquement).
 * @param {any} x @param {number} [prof]
 */
export function figer(x, prof = 0) {
  if (typeof x === 'function' || typeof x === 'symbol') throw new Error('valeur non simple');
  if (x === null || typeof x !== 'object') return x;
  if (prof > 32 || types.isProxy(x)) throw new Error('proxy ou profondeur');
  const tab = Array.isArray(x), proto = Object.getPrototypeOf(x);
  if (tab ? proto !== Array.prototype : (proto !== Object.prototype && proto !== null)) throw new Error('objet non simple');
  /** @type {any} */ const c = tab ? [] : {};
  for (const k of Object.keys(x)) {
    const d = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(x, k));
    if (!d || !Object.prototype.hasOwnProperty.call(d, 'value')) throw new Error('accesseur');
    Object.defineProperty(c, k, { value: figer(d.value, prof + 1), enumerable: true, writable: true, configurable: true });
  }
  return c;
}

/** éléments d'un tableau lus une fois par leur descripteur (chaque ligne est lue ensuite par lireLigneFec, qui refuse les siennes) ;
 * Proxy ou accesseur = exception @param {any[]} t */
export const elements = (t) => {
  if (types.isProxy(t)) throw new Error('proxy');
  return Array.from({ length: t.length }, (_, i) => { const d = Object.getOwnPropertyDescriptor(t, i); if (d && !Object.prototype.hasOwnProperty.call(d, 'value')) throw new Error('accesseur'); return d ? d.value : undefined; });
};

/** propriétés propres d'un objet d'entrée lues une fois par leur descripteur ; accesseur = exception (entree-illisible) @param {any} o */
export const proprietes = (o) => { if (o == null || typeof o !== 'object') return {}; /** @type {any} */ const c = {};
  for (const k of Object.keys(o)) { const d = Object.getOwnPropertyDescriptor(o, k); if (!d || !Object.prototype.hasOwnProperty.call(d, 'value')) throw new Error('accesseur'); c[k] = d.value; }
  return c; };

/** écarts entre le résultat fourni et le recalcul, par clé (acquisitions par cle, comptes par compte) @param {any} x @param {any} att */
export function ecartsAuRecalcul(x, att) {
  /** @type {string[]} */ const err = [];
  for (const k of new Set([...Object.keys(x), ...Object.keys(att)])) {
    if (k !== 'acquisitions' && k !== 'comptes' && !isDeepStrictEqual(x[k], att[k])) err.push(`${k} : différent du recalcul`);
  }
  const parCle = (/** @type {any} */ xs, /** @type {any[]} */ as, /** @type {string} */ champ, /** @type {(k: any) => string} */ nom) => {
    if (!Array.isArray(xs)) { err.push(`${champ} : illisible`); return; }
    /** @type {Map<any, any>} */ const m = new Map();
    for (const y of xs) { const k = y && typeof y === 'object' ? y[champ === 'comptes' ? 'compte' : 'cle'] : y; if (m.has(k)) err.push(`${nom(k)} : en double dans le résultat`); else m.set(k, y); }
    const ma = new Map(as.map((y) => [y[champ === 'comptes' ? 'compte' : 'cle'], y]));
    for (const [k, y] of ma) {
      if (!m.has(k)) { err.push(`${nom(k)} : absente du résultat`); continue; }
      const z = m.get(k);
      if (!z || typeof z !== 'object') { err.push(`${nom(k)} : illisible`); continue; }
      const champs = [...new Set([...Object.keys(y), ...Object.keys(z)])].filter((c) => !isDeepStrictEqual(y[c], z[c]));
      if (champs.length) err.push(`${nom(k)} : ${champs.join(', ')} différent(s) du recalcul`);
    }
    for (const k of m.keys()) if (!ma.has(k)) err.push(`${nom(k)} : en trop dans le résultat (absente du recalcul)`);
  };
  parCle(x.acquisitions, att.acquisitions, 'acquisitions', (k) => String(k));
  parCle(x.comptes, att.comptes, 'comptes', (k) => `compte ${k}`);
  if (!err.length && !isDeepStrictEqual(x, att)) err.push('résultat différent du recalcul (ordre)');
  return err;
}

/** lot A23d : ligne sans date dont seul le mois est imprimé (AAAA-MM) : hors fenêtre si aucun jour du mois n'est dans la fenêtre comptée
 * depuis dateRef ; mois ou date illisible = hors fenêtre @param {any} dateRef @param {any} mois @param {{ avant: number, apres: number }} f */
export function moisHorsFenetre(dateRef, mois, f) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(mois ?? ''));
  if (!m || !dateOk(dateRef)) return true;
  const jours = (/** @type {number} */ t) => (t - Date.parse(dateRef)) / 864e5;
  return jours(Date.UTC(+m[1], +m[2], 0)) < -f.avant || jours(Date.UTC(+m[1], +m[2] - 1, 1)) > f.apres;
}
