// Lot 52b-code (étape 52) : recherche des valeurs privées de l'utilisateur dans un texte. Les valeurs viennent des réglages privés
// (tests/donnees/reglages-*.json, chiffrés) et des empreintes de noms ; aucune n'est écrite ici, aucune n'est rendue : seulement le genre.
// NON VU : montant rond, sous 100 € ou absent des réglages ; numéro coupé en morceaux (« \d*1234 ») ; nom dont l'empreinte manque.
import { createHash } from 'node:crypto';

/** @typedef {{ mails: Set<string>, numeros: Set<string>, adresses: Set<string>, montants: Set<number>, personnes: Set<string>, lui: string[] }} Valeurs montants en centimes */
export const plat = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const MAIL = /[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g;
const NUMERO = /(?<![\d.,])\d(?:[ .\u00a0\u202f]?\d){8,}(?!\d)/g;
const RUE = /(?<!\d)\d{1,3}(?: ?(?:bis|ter))?,? (?:rue|avenue|av\.?|boulevard|bd|chemin|impasse|place|allee|quai|cours) [a-z' -]{4,40}/g;
const MONTANT = /(?<![\d.,])(\d{1,3}(?:[ .,_\u00a0\u202f]\d{3})+|\d+)[.,](\d\d)(?![\d%]|[.,]\d)/g;
const ENTIER = /(?<![\w.,-])(?:\d{5,8}|\d{1,3}(?:_\d{3})+)(?![\w-]|[.,]\d)/g; // centimes
const chiffres = (/** @type {string} */ s) => s.replace(/\D/g, '');
/** SIREN valide (clé de Luhn) : numéro public d'une entreprise. @param {string} n */
export const siren = (n) => n.length === 9 && [...n].reduce((s, c, i) => { const v = Number(c) * (i % 2 ? 2 : 1); return s + (v > 9 ? v - 9 : v); }, 0) % 10 === 0;
const cts = (/** @type {RegExpMatchArray} */ m) => Number(chiffres(m[1]) + m[2]);

/** Toutes les feuilles d'un réglage, textes et nombres. @param {any} o @returns {(string | number)[]} */
const feuilles = (o) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [...(Array.isArray(o) ? [] : [k]), ...feuilles(v)]) : typeof o === 'string' || typeof o === 'number' ? [o] : []);

/** Valeurs à chercher. Texte illisible : message fixe, jamais un extrait. @param {string[]} reglages textes JSON @param {string[]} personnes empreintes @param {string[]} lui son prénom et son nom @returns {Valeurs} */
export function valeursPrivees(reglages, personnes, lui) {
  const v = { mails: new Set(), numeros: new Set(), adresses: new Set(), montants: new Set(), personnes: new Set(personnes), lui: lui.map(plat) };
  for (const [i, texte] of reglages.entries()) {
    let r;
    try { r = JSON.parse(texte).valeurs; } catch { throw new Error(`réglage privé n° ${i + 1} : fichier illisible`); }
    const f = feuilles(r);
    if (!f.length) throw new Error(`réglage privé n° ${i + 1} : aucune valeur`);
    for (const x of f) {
      if (typeof x === 'number') { const c = Math.round(Math.abs(x) * 100); if (c % 100 && c >= 10000) v.montants.add(c); continue; }
      const t = plat(x);
      for (const m of t.replace(/\\/g, '').match(MAIL) || []) v.mails.add(m);
      for (const m of t.match(NUMERO) || []) { const n = chiffres(m); if (!siren(n) && !/^20\d{6,}$/.test(n)) v.numeros.add(n); }
      for (const m of t.match(RUE) || []) v.adresses.add(m.replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 28));
      for (const m of x.matchAll(MONTANT)) { const c = cts(m); if (c % 100 && c >= 10000) v.montants.add(c); }
    }
  }
  return v;
}

const VUS = new Map();
const empreinte = (/** @type {string} */ s) => { if (!VUS.has(s)) VUS.set(s, createHash('sha256').update(s).digest('hex').slice(0, 16)); return VUS.get(s); };

/** Genres de valeurs privées vus dans une ligne. @param {string} ligne @param {Valeurs} v @returns {string[]} */
export function genres(ligne, v) {
  const t = plat(ligne), g = new Set();
  for (const m of t.includes('@') ? t.replace(/\\/g, '').match(MAIL) || [] : []) if (v.mails.has(m)) g.add('adresse mail');
  for (const m of t.match(NUMERO) || []) { const n = chiffres(m); for (const x of v.numeros) if (n.includes(x)) g.add('numéro'); }
  if (v.adresses.size && /\d/.test(t)) { const a = t.replace(/[^a-z0-9]+/g, ' '); for (const x of v.adresses) if (a.includes(x)) g.add('adresse postale'); }
  for (const m of ligne.matchAll(MONTANT)) if (v.montants.has(cts(m))) g.add('montant');
  for (const m of ligne.match(ENTIER) || []) if (v.montants.has(Number(chiffres(m)))) g.add('montant');
  const mots = t.match(/[a-z]+/g) || [];
  for (let i = 0; i < mots.length; i++) for (let n = 1; n <= 3 && i + n <= mots.length; n++) { const m = mots.slice(i, i + n).join(' '); if (v.personnes.has(empreinte(m)) && !v.lui.includes(m)) g.add('nom'); }
  return [...g].sort();
}
