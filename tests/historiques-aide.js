// 07/12 (COL12, 5e et 6e relectures) : un historique de versements en TEXTE (PDF) n'est lu que si la somme des versements lus égale
// au centime son total annoncé, et un montant à milliers par espace (« 1 100,00 ») y est toujours ambigu. Les tests de
// RAPPROCHEMENT (pas ceux du lecteur) écrivent leurs historiques librement : avecTotal() écrit leurs milliers par point
// (« 1.100,00 ») et ajoute « Total : … € », somme des montants « … € » des lignes « Versement » (calculée ici, sans le lecteur).
import { jugerEntreesLMNP as jugerBrut } from '../api/_lmnp_entrees.js';

const CSV = /^[^\n]*(;|,[^\n]*,)/;
/** centimes → « 1.740,50 » (milliers par point, seule forme à milliers lue en PDF) @param {number} c */
export const enTexte = (c) => {
  const [e, d] = (c / 100).toFixed(2).split('.');
  return `${e.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`;
};
/** @param {string} t */
const milliersPoint = (t) => t.replace(/(?<![\d,./:-])(\d{1,3})((?:[ \u00a0\u202f]\d{3})+),(\d\d)(?!\d)/g, (_, a, b, d) => `${a}${b.replace(/[ \u00a0\u202f]/g, '.')},${d}`);
/** @param {string|null|undefined} t */
export function avecTotal(t) {
  if (t == null || CSV.test(t)) return t;
  const u = milliersPoint(t);
  if (/total/i.test(u)) return u;
  const c = [...u.replace(/\d{1,4}[/-]\d{1,2}[/-]\d{2,4}/g, ' ').matchAll(/vers[^\n]*?(?<![\d,.])((?:\d{1,3}(?:\.\d{3})+|\d+),\d\d) ?€/gi)]
    .reduce((s, m) => s + Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * 100), 0);
  return `${u}\nTotal : ${enTexte(c)} €`;
}
/** jugerEntreesLMNP avec un total ajouté à chaque historique texte @param {any} o */
export const jugerAvecTotaux = (o) => jugerBrut({ ...o, historiques: Object.fromEntries(Object.entries(o.historiques || {}).map(([k, v]) => [k, avecTotal(v)])) });
/** texte (non CSV, sans total) + total égal à la somme attendue des versements [[date, centimes], …] : le cas reste lu */
export function avecTotalAttendu(t, versements) {
  if (!versements || CSV.test(t) || /total/i.test(t)) return t;
  const c = versements.reduce((s, v) => s + v[1], 0);
  return `${t}\nTotal : ${enTexte(c)} €`;
}
