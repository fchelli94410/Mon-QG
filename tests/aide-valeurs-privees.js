// Lot 52b-code (étape 52) : recherche des valeurs privées de l'utilisateur dans un texte. Les valeurs viennent des réglages privés
// (tests/donnees/reglages-*.json, chiffrés) et des empreintes de noms ; aucune n'est écrite ici, aucune n'est rendue : seulement le genre.
// NON VU : montant sous 100 €, entier rond (multiple de 50) ou sous 1 000 €, entier de quatre chiffres écrit nu (« 4321 ») ou à
// l'anglaise sans « € » (« 4,321 »), entier écrit dans une phrase d'un réglage sans « € », montant absent des réglages ou
// déjà dans un réglage public ; numéro coupé en morceaux (« \d*1234 ») ; nom dont l'empreinte manque ; image, PDF et texte UTF-16 (octet nul).
import { createHash } from 'node:crypto';

/** @typedef {{ mails: Set<string>, numeros: Set<string>, adresses: Set<string>, montants: Set<number>, personnes: Set<string>, lui: string[] }} Valeurs montants en centimes */
export const plat = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const MAIL = /[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g;
const NUMERO = /(?<![\d.,])\d(?:[ .\u00a0\u202f-]{0,2}\d){8,}(?!\d)/g;
const RUE = /(?<!\d)\d{1,3}(?: ?(?:bis|ter))?,? (?:rue|avenue|av\.?|boulevard|bd|chemin|impasse|place|allee|quai|cours) [a-z' -]{4,40}/g;
const ECRIT = /\d[\d.,_ \u00a0\u202f]*\d|\d/g; // suite de chiffres et de séparateurs : un nombre, ou plusieurs (« [1,4321.98] ») // inventé
const chiffres = (/** @type {string} */ s) => s.replace(/\D/g, '');
/** SIREN valide (clé de Luhn) : numéro public d'une entreprise. @param {string} n */
export const siren = (n) => n.length === 9 && [...n].reduce((s, c, i) => { const v = Number(c) * (i % 2 ? 2 : 1); return s + (v > 9 ? v - 9 : v); }, 0) % 10 === 0;
/** Numéro comparable : un téléphone « +33 6… » ou « 06… » perd son début. @param {string} n */
const numero = (n) => (/^(?:0|33)\d{9}$/.test(n) ? n.slice(-9) : n);
/** Entier assez particulier pour être cherché : ni rond, ni année, ni numéro d'imprimé (2031, 2042…). @param {number} euros */
const parlant = (euros) => euros >= 1000 && euros % 50 !== 0 && !(euros >= 1900 && euros <= 2100);
const cherchable = (/** @type {number} */ c) => c >= 10000 && (c % 100 !== 0 || parlant(c / 100));

/** Montants écrits dans un texte, en centimes : à la française, à l'anglaise, à une ou deux décimales, en liste, en centimes entiers ; un entier d'euros
 * de quatre chiffres seulement avec un espace de milliers, un point de milliers ou « € ». @param {string} texte @returns {Set<number>} */
export function montantsEcrits(texte) {
  const out = new Set();
  const entier = (/** @type {string} */ e, /** @type {string} */ apres, /** @type {string} */ avant) => {
    const n = Number(chiffres(e)), separe = /[^\d,]/.test(e); // « {3,160} » n'est pas un montant
    if (/[\w-]$/.test(avant) && !/(?:^|\W)-$/.test(avant)) return; // « a4321 », « 2026-4321 »
    if (/^[a-z_%-]/i.test(apres) && !/^k?€/.test(apres) && !separe) return;
    if (separe || /^[ \u00a0\u202f]?(?:€|eur)/i.test(apres) || n >= 10000) out.add(n * 100);
    if (n >= 10000) out.add(n); // centimes entiers
  };
  const un = (/** @type {string} */ x, /** @type {string} */ apres, /** @type {string} */ avant) => {
    const d = /^(\d{1,3}(?:[ .,_\u00a0\u202f]\d{3})+|\d+)[.,](\d{1,2})$/.exec(x);
    if (d) { if (!/^%/.test(apres)) out.add(Number(chiffres(d[1]) + d[2].padEnd(2, '0'))); } else if (/^(?:\d{1,3}(?:[ .,_\u00a0\u202f]\d{3})+|\d+)$/.test(x)) entier(x, apres, avant);
  };
  for (const m of texte.matchAll(ECRIT)) {
    const i = m.index, x = m[0], bouts = [[x, 0]];
    for (const sep of [/[, ]+/g, / +/g]) { let k = 0; for (const b of x.split(sep)) { const o = x.indexOf(b, k); if (b && b !== x) bouts.push([b, o]); k = o + b.length; } }
    for (const [b, o] of /** @type {[string, number][]} */ (bouts)) un(b, texte.slice(i + o + b.length, i + o + b.length + 4), texte.slice(Math.max(0, i + o - 2), i + o));
    const q = x.split(' '); // « le 12 4 321,98 » : le nombre commence à n'importe quel espace // inventé
    for (let k = 1; k < q.length; k++) un(q.slice(k).join(' '), texte.slice(i + x.length, i + x.length + 4), ' ');
    for (let k = 1; k < q.length; k++) un(q.slice(0, k).join(' '), ' ', texte.slice(Math.max(0, i - 2), i)); // « 4 321,98 87,65 » // inventé
  }
  return out;
}

/** Montants d'un texte de réglage : seulement ce qui est écrit comme un montant (décimales, ou « € »). @param {string} t */
const montantsLus = (t) => [...t.matchAll(/(?<![\d.,])(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+)(?:[.,](\d\d)(?![\d%]|[.,]\d)|(?=[ \u00a0\u202f]?€))/g)].map((m) => Number(chiffres(m[1]) + (m[2] || '00')));

/** Toutes les feuilles d'un réglage, textes et nombres. @param {any} o @returns {(string | number)[]} */
const feuilles = (o) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [...(Array.isArray(o) ? [] : [k]), ...feuilles(v)]) : typeof o === 'string' || typeof o === 'number' ? [o] : []);

/** Valeurs à chercher. Texte illisible : message fixe, jamais un extrait. @param {string[]} reglages textes JSON @param {string[]} personnes empreintes @param {string[]} lui son prénom et son nom @param {string[]} [publics] réglages publics : seuils de la loi, déjà visibles @returns {Valeurs} */
export function valeursPrivees(reglages, personnes, lui, publics = []) {
  const v = { mails: new Set(), numeros: new Set(), adresses: new Set(), montants: new Set(), personnes: new Set(personnes), lui: lui.map(plat) };
  for (const [i, texte] of reglages.entries()) {
    let r;
    try { r = JSON.parse(texte).valeurs; } catch { throw new Error(`réglage privé n° ${i + 1} : fichier illisible`); }
    const f = feuilles(r);
    if (!f.length) throw new Error(`réglage privé n° ${i + 1} : aucune valeur`);
    for (const x of f) {
      if (typeof x === 'number') { const c = Math.round(Math.abs(x) * 100); if (cherchable(c)) v.montants.add(c); continue; }
      const t = plat(x);
      for (const m of t.replace(/\\/g, '').match(MAIL) || []) v.mails.add(m);
      for (const m of t.match(NUMERO) || []) { const n = chiffres(m); if (!siren(n) && !/^20\d{6,}$/.test(n)) v.numeros.add(numero(n)); }
      for (const m of t.match(RUE) || []) v.adresses.add(m.replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 28));
      for (const c of montantsLus(x)) if (cherchable(c)) v.montants.add(c);
    }
  }
  for (const p of publics) for (const c of montantsEcrits(p)) v.montants.delete(c);
  return v;
}

const VUS = new Map();
const empreinte = (/** @type {string} */ s) => { if (!VUS.has(s)) VUS.set(s, createHash('sha256').update(s).digest('hex').slice(0, 16)); return VUS.get(s); };

/** Genres de valeurs privées vus dans une ligne. @param {string} ligne @param {Valeurs} v @param {boolean} [dit] ligne qui se dit inventée @returns {string[]} */
export function genres(ligne, v, dit = /inventée?s?(?![\p{L}])/iu.test(ligne)) {
  const t = plat(ligne), g = new Set();
  if (t.includes('@')) { const a = t.replace(/\\/g, ''); for (const m of v.mails) if (a.includes(m)) g.add('adresse mail'); }
  for (const m of t.match(NUMERO) || []) { const n = chiffres(m); for (const x of v.numeros) if (n.includes(x)) g.add('numéro'); }
  if (v.adresses.size && /\d/.test(t)) { const a = t.replace(/[^a-z0-9]+/g, ' '); for (const x of v.adresses) if (a.includes(x)) g.add('adresse postale'); }
  // Un entier d'euros tombe parfois par hasard sur un vrai (environ une fois sur trente) : permis si la ligne se dit inventée ; jamais à centimes.
  if (/\d{3}/.test(ligne)) for (const c of montantsEcrits(ligne)) if (v.montants.has(c) && !(c % 100 === 0 && dit)) g.add(c % 100 ? 'montant' : 'montant entier');
  const mots = t.match(/[a-z]+/g) || [];
  for (let i = 0; i < mots.length; i++) for (let n = 1; n <= 3 && i + n <= mots.length; n++) { const m = mots.slice(i, i + n).join(' '); if (v.personnes.has(empreinte(m)) && !v.lui.includes(m)) g.add('nom'); }
  return [...g].sort();
}
