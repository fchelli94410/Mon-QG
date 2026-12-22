// Lot A27b (22/12/2026) : case 195, part du bien en fraction exacte (quote-part.js) et attestation jamais prise pour un tableau.
// Tableaux et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dettesPlusUnAn } from '../compta/preuves/prets-plus-un-an.js';
import { partCentimes } from '../compta/preuves/quote-part.js';

const n = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' ');
/** tableau LCL mensuel du 13/10/2030 au 13/02/2032, 100,00 amortis par mois ; restant au 13/12/2031 = départ − 1 500,00 @param {number} crd0 */
const tableau = (crd0) => Array.from({ length: 17 }, (_, m) => `ECH 13/${String((9 + m) % 12 + 1).padStart(2, '0')}/${2030 + Math.floor((9 + m) / 12)}   ${[10000, 1000, 0, 0, 11000, crd0 - 10000 * (m + 1), 0, crd0 - 10000 * (m + 1)].map(n).join('     ')}`).join('\n');
const T = { pret: 'a', lecteur: 'lcl', fichier: 'f' }, lu = (/** @type {number} */ crd0) => ({ a: { texte: tableau(crd0), fichier: 'f', sha256: 's' } });
const D = (/** @type {any} */ part, /** @type {any} */ plus = {}, crd0 = 5000000) => dettesPlusUnAn({ an: 2030, prets: [{ id: 'a', comptes: ['164001'] }], tableaux: [{ ...T, ...(part === undefined ? {} : { quotePart: 'q' }), ...plus }], lus: lu(crd0), quotesParts: { q: part }, soldes: { 164001: 1 } });

test('27b : part en fraction : restant dû × num / den au centime, par la fonction unique', () => {
  const r = D({ num: 2, den: 7 });
  assert.deepEqual([r.prets[0].montant, r.prets[0].statut, r.total, r.total_lu], [1385714, 'prouvee', 1385714, 1385714]); // 4 850 000 × 2/7 = 1 385 714,29
  assert.equal(r.prets[0].montant, partCentimes(4850000, { num: 2, den: 7 }));
});

test('27b : demi-centime exact : arrondi vers le haut, comme la case 156', () => {
  assert.equal(D({ num: 1, den: 2 }, {}, 5000001).total, 2425001); // 4 850 001 / 2 = 2 425 000,5
});

test('27b : sans quote-part et ancien taux décimal : inchangés', () => {
  assert.equal(D(undefined).total, 4850000);
  assert.equal(D({ taux: 0.3333 }).total, Math.round(4850000 * 0.3333));
});

test('27b : part vide ou refusée : à prouver, montant vide, aucun total', () => {
  for (const q of [undefined, { taux: null }, { num: 2, den: 4 }, { num: 9, den: 7 }, { num: 0, den: 7 }]) {
    const r = dettesPlusUnAn({ an: 2030, prets: [{ id: 'a' }], tableaux: [{ ...T, quotePart: 'q' }], lus: lu(5000000), quotesParts: q ? { q } : {}, soldes: {} });
    assert.deepEqual([r.prets[0].statut, r.prets[0].montant, r.total, r.total_lu], ['a-prouver', null, null, 0], JSON.stringify(q));
  }
});

test('27b : fraction prouvée, écart sans pièce : montant montré, à prouver, total vide, total lu provisoire', () => {
  const r = D({ num: 2, den: 7 }, { raison_ecart: 'arrondi du cabinet' });
  assert.deepEqual([r.prets[0].montant, r.prets[0].statut, r.total, r.total_lu], [1385714, 'a-prouver', null, 1385714]);
});

test('27b : attestation déclarée avant le tableau : le tableau est lu ; attestation seule : à prouver', () => {
  const att = { pret: 'att', pretDe: 'a', lecteur: 'attestation-interets', fichier: 'g' };
  const e = { an: 2030, prets: [{ id: 'a' }], lus: { ...lu(5000000), att: { texte: 'attestation', fichier: 'g' } }, quotesParts: {}, soldes: {} };
  assert.equal(dettesPlusUnAn({ ...e, tableaux: [att, T] }).total, 4850000);
  assert.equal(dettesPlusUnAn({ ...e, tableaux: [att] }).prets[0].statut, 'a-prouver');
});
