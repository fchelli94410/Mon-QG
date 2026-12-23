// Lot e65-tva : liste des cases de l'imprimé 3310-CA3-SD de 2026 (config/ca3-cases.json), lue une fois dans l'imprimé officiel
// (00 - Claude/imprimes-officiels) et figée ici : nombre par cadre, identifiants et codes. La conformité case par case à
// l'imprimé est prouvée par la relecture du lot (texte de l'imprimé hors dépôt), pas par ce test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const F = 'config/ca3-cases.json';
const L = JSON.parse(readFileSync(new URL(`../${F}`, import.meta.url), 'utf8'));
const COLONNES = ['montant', 'base', 'taxe', 'coche', 'taux', 'credit-constate', 'dont-petrole', 'dont-import', 'dont-autres'];

test('CA3-1 : millésime, imprimé, version, source et exclusions écrits', () => {
  assert.equal(L.millesime, 2026); assert.equal(L.imprime, '3310-CA3-SD'); assert.equal(L.version, 'ca3-cases-2026-v1');
  assert.ok(typeof L.source === 'string' && L.source.includes('imprimes-officiels'), `${F} : source`);
  assert.ok(Array.isArray(L.exclus) && L.exclus.some((x) => x.includes('9005')) && L.exclus.some((x) => x.includes('SIRET')), `${F} : exclusions`);
  assert.ok(!/\d{5,}/.test(JSON.stringify(L)), `${F} : suite de 5 chiffres (numéro CERFA ou montant ?)`);
});

test('CA3-2 : 136 cases, compte par cadre figé', () => {
  /** @type {Record<string, number>} */ const n = {};
  for (const c of L.cases) n[c.cadre] = (n[c.cadre] || 0) + 1;
  assert.deepEqual(n, { entete: 3, A: 25, 'B-brute': 51, 'B-deductible': 12, 'B-solde': 2, accise: 32, 'B-montant': 11 });
  assert.equal(L.cases.length, 136);
  assert.equal(L.cases.filter((/** @type {any} */ c) => c.colonne === 'credit-constate').length, 8);
  assert.equal(L.cases.filter((/** @type {any} */ c) => c.code === null).length, 19); // 15 et 21 « dont » (5), 16, 22A, 23, crédits constatés (8), X4, Y4, Z4
});

test('CA3-3 : chaque case nommée ; identifiants uniques ; codes à 4 chiffres uniques sauf le couple base/taxe d\'une ligne', () => {
  const ids = new Set();
  /** @type {Map<string, any[]>} */ const parCode = new Map();
  for (const c of L.cases) {
    const id = `${c.ligne}|${c.colonne}`;
    assert.ok(typeof c.ligne === 'string' && c.ligne && typeof c.libelle === 'string' && c.libelle, `${F} : case ${id} sans ligne ou libellé`);
    assert.ok(COLONNES.includes(c.colonne), `${F} : case ${id} : colonne inconnue`);
    assert.ok(!ids.has(id), `${F} : case ${id} en double`); ids.add(id);
    if (c.code === null) continue;
    assert.match(c.code, /^\d{4}$/, `${F} : case ${id} : code de 4 chiffres attendu`);
    parCode.set(c.code, [...(parCode.get(c.code) || []), c]);
  }
  for (const [code, cs] of parCode) {
    if (cs.length === 1) continue;
    const couple = cs.length === 2 && cs[0].ligne === cs[1].ligne && cs[0].cadre === 'B-brute' && [cs[0].colonne, cs[1].colonne].sort().join() === 'base,taxe';
    assert.ok(couple, `${F} : code ${code} partagé hors du couple base/taxe d'une ligne de TVA brute`);
  }
  assert.equal(L.cases.filter((/** @type {any} */ c) => c.cadre === 'B-brute' && c.colonne === 'base').length, 22);
});
