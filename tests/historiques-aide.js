// 07/12 (COL12, 5e relecture) : un historique de versements en TEXTE (PDF) n'est lu que si la somme des versements lus égale au
// centime son total annoncé. Les tests de RAPPROCHEMENT (pas ceux du lecteur) écrivent leurs historiques sans total : avecTotal()
// ajoute « Total : … € », somme des montants « 1 100,00 € » des lignes « Versement » (calculée ici, sans le lecteur).
import { jugerEntreesLMNP as jugerBrut } from '../api/_lmnp_entrees.js';

const CSV = /^[^\n]*(;|,[^\n]*,)/;
/** @param {string|null|undefined} t */
export function avecTotal(t) {
  if (t == null || CSV.test(t) || /total/i.test(t)) return t;
  const c = [...t.replace(/\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}/g, ' ').matchAll(/vers[^\n]*?(?<![\d,.])((?:\d{1,3}(?:[ \u00a0]\d{3})+|\d+),\d\d) ?€/gi)]
    .reduce((s, m) => s + Math.round(Number(m[1].replace(/[ \u00a0]/g, '').replace(',', '.')) * 100), 0);
  return `${t}\nTotal : ${(c / 100).toFixed(2).replace('.', ',')} €`;
}
/** jugerEntreesLMNP avec un total ajouté à chaque historique texte @param {any} o */
export const jugerAvecTotaux = (o) => jugerBrut({ ...o, historiques: Object.fromEntries(Object.entries(o.historiques || {}).map(([k, v]) => [k, avecTotal(v)])) });
/** texte (non CSV, sans total) + total égal à la somme attendue des versements [[date, centimes], …] : le cas reste lu */
export function avecTotalAttendu(t, versements) {
  if (!versements || CSV.test(t) || /total/i.test(t)) return t;
  const c = versements.reduce((s, v) => s + v[1], 0);
  return `${t}\nTotal : ${(c / 100).toFixed(2).replace('.', ',')} €`;
}
