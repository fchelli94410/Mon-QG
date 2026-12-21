// Lot C2-1 : liste commune des cases de la liasse IS (config/liasse-cases.json), relue avant le code des actions 34 et 38.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { LIASSE_CASES, verifierListe, compterCases, idCase } from '../compta/faits/liasse-cases.js';
import { RANGEES_ACTIF, CODES_PASSIF, CODES_RENVOIS, RANGEES_2033C, RANGEES_2033D } from '../compta/preuves/liasse-pages.js';
import { CODES_2033B } from '../compta/preuves/liasse.js';

const req = createRequire(import.meta.url);
const a = (/** @type {string} */ f, /** @type {string} */ c) => LIASSE_CASES.cases.some((x) => x.formulaire === f && x.case === c);

test('C2-1-1 : au moins 259 cases, une seule liste, N = taille de la liste', () => {
  assert.ok(LIASSE_CASES.cases.length >= 259);
  assert.equal(LIASSE_CASES.minimum, 259);
  assert.equal(compterCases({}).total, LIASSE_CASES.cases.length);
  assert.equal(req('../config/liasse-cases.json').cases.length, LIASSE_CASES.cases.length);
});

test('C2-1-2 : la base de la feuille (2033-A, B, C I-II, D I-A) est dans la liste, sauf les numéros d\'article lus par erreur comme cases', () => {
  for (const c of [...RANGEES_ACTIF.flat(), ...CODES_PASSIF, ...CODES_RENVOIS]) assert.ok(a('2033-A', c), `2033-A ${c}`);
  // 239 (art. 239 sexies D) et 302 (art. 302 septies A bis) sont des numéros d'article imprimés sur la 2033-B, pas des cases
  for (const c of CODES_2033B) if (!['239', '302'].includes(c)) assert.ok(a('2033-B', c), `2033-B ${c}`);
  assert.ok(!a('2033-B', '239') && !a('2033-B', '302'));
  for (const c of RANGEES_2033C.flat()) assert.ok(a('2033-C', c), `2033-C ${c}`);
  for (const c of RANGEES_2033D.flat()) assert.ok(a('2033-D', c), `2033-D ${c}`);
});

test('C2-1-3 : cadres ajoutés par la feuille (2033-C III 17, 2033-D II et III, 2033-E, 2065 cadre C)', () => {
  const n = (/** @type {string} */ f, /** @type {string} */ cadre) => LIASSE_CASES.cases.filter((x) => x.formulaire === f && x.cadre.startsWith(cadre)).length;
  assert.equal(n('2033-C', 'III'), 17);
  for (const c of ['982', '983', '984', '860', '870']) assert.ok(a('2033-D', c), `2033-D ${c}`);
  assert.ok(!a('2033-D', '863'), '863 n\'existe pas sur la 2033-D 2026');
  for (const c of ['325', '327', '374', '378', '381']) assert.ok(a('2033-D', c), `2033-D ${c}`);
  assert.ok(n('2033-E', '') >= 26);
  for (const c of ['C1-normal', 'C1-15', 'C1-deficit']) assert.ok(a('2065', c), `2065 ${c}`);
});

test('C2-1-4 : liste fausse refusée (doublon, formulaire inconnu, libellé vide, sous le minimum)', () => {
  const base = { version: 'v', minimum: 1, cases: [{ formulaire: '2033-A', cadre: 'Actif', case: '010', libelle: 'x' }] };
  assert.doesNotThrow(() => verifierListe(base));
  assert.throws(() => verifierListe({ ...base, cases: [...base.cases, ...base.cases] }), /double/);
  assert.throws(() => verifierListe({ ...base, cases: [{ ...base.cases[0], formulaire: '2031' }] }), /formulaire inconnu/);
  assert.throws(() => verifierListe({ ...base, cases: [{ ...base.cases[0], libelle: ' ' }] }), /libelle vide/);
  assert.throws(() => verifierListe({ ...base, minimum: 2 }), /minimum 2/);
});

test('C2-1-5 : compteur « N sur N » : case sans statut = sans raison, statut hors liste refusé', () => {
  const liste = { cases: [{ formulaire: '2033-A', case: '010' }, { formulaire: '2033-A', case: '012' }, { formulaire: '2065', case: 'C1-deficit' }] };
  const r = compterCases({ [idCase('2033-A', '010')]: { statut: 'juste' }, [idCase('2033-A', '012')]: { statut: 'a-prouver', raison: 'pièce absente' }, '2031|1': { statut: 'juste' } }, liste);
  assert.equal(r.affichage, '1 sur 3');
  assert.deepEqual(r.sans_raison, ['2065|C1-deficit']);
  assert.deepEqual(r.hors_liste, ['2031|1']);
  assert.deepEqual(compterCases({ [idCase('2033-A', '012')]: { statut: 'a-prouver', raison: ' ' } }, liste).sans_raison.length, 3);
});
