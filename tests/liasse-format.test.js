// Lot e65-format : chaque case de la liste du millésime de l'exercice est présente avec un statut (action 65).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { listePourExercice, controleFormat } from '../compta/faits/liasse-format.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
const LIASSE_IS = createRequire(import.meta.url)('../config/liasse_is.json');

const journalFictif = { balance: { 512000: { debit: 100000, credit: 40000, solde: 60000, statut: 'juste' }, 101000: { debit: 0, credit: 60000, solde: -60000, statut: 'juste' } }, statuts: [], ecritures: [], controles: { ok: true } };
const produire = (/** @type {number} */ an, /** @type {any} */ journal = null) => casesEntite({ an, cfg: {}, journal, liasse: null, regles: LIASSE_IS, corrections: { lignes: [] } });

test('liste figée : 360 cases, détail par formulaire (sinon le contrôle serait circulaire)', () => {
  const par = /** @type {Record<string, number>} */ ({});
  for (const c of LIASSE_CASES.cases) par[c.formulaire] = (par[c.formulaire] || 0) + 1;
  assert.equal(LIASSE_CASES.cases.length, 360);
  assert.deepEqual(par, { '2033-A': 58, '2033-B': 79, '2033-C': 93, '2033-D': 74, '2033-E': 33, 2065: 23 });
  assert.equal(LIASSE_CASES.millesime, 2026);
});

test('exercice 2025 : la liasse produite par l’appli a chaque case avec un statut', () => {
  for (const journal of [null, journalFictif]) {
    const r = controleFormat(produire(2025, journal), 2025);
    assert.equal(r.erreur, null);
    assert.deepEqual([r.ok, r.total, r.absentes, r.sans_statut, r.hors_liste], [true, 360, [], [], []]);
  }
});

test('exercice 2026 : jamais jugé contre la liste du millésime 2026 (à changer quand la liste 2027 sera écrite)', () => {
  const r = controleFormat(produire(2026), 2026);
  assert.equal(r.ok, false);
  assert.match(String(r.erreur), /millésime 2027 pas encore écrite/);
  assert.match(String(/** @type {any} */ (listePourExercice(2024)).erreur), /^pas de liste pour le millésime 2025/);
});

test('case retirée, statut vide ou inconnu, case en plus : refus nommé', () => {
  const p = produire(2025);
  delete p.cases['2033-E|376'];
  p.cases['2033-A|010'] = { ...p.cases['2033-A|010'], statut: '' };
  p.cases['2065|C1-normal'] = { ...p.cases['2065|C1-normal'], statut: 'probable' };
  p.cases['2033-B|9999'] = { statut: 'juste' };
  const r = controleFormat(p, 2025);
  assert.equal(r.ok, false);
  assert.deepEqual(r.absentes, ['2033-E|376']);
  assert.deepEqual(r.sans_statut.sort(), ['2033-A|010', '2065|C1-normal']);
  assert.deepEqual(r.hors_liste, ['2033-B|9999']);
});

test('un seul défaut suffit à refuser (absente, sans statut, hors liste, chacun seul)', () => {
  const defauts = [(/** @type {any} */ p) => { delete p.cases['2033-C|578']; }, (/** @type {any} */ p) => { p.cases['2033-D|601'] = { ...p.cases['2033-D|601'], statut: undefined }; }, (/** @type {any} */ p) => { p.cases['2065|C9-inconnu'] = { statut: 'juste' }; }];
  for (const d of defauts) { const p = produire(2025); d(p); assert.equal(controleFormat(p, 2025).ok, false); }
});

test('liste passée en paramètre revérifiée : vide, double, sans cases = erreur', () => {
  const base = { ...LIASSE_CASES };
  for (const l of [{ ...base, cases: [] }, { ...base, cases: [...base.cases, base.cases[0]] }, { version: 'x', minimum: 1, millesime: 2026 }]) assert.match(String(controleFormat(produire(2025), 2025, l).erreur), /liste des cases invalide/);
});

test('pannes : exercice illisible, liasse illisible, liste sans millésime', () => {
  assert.match(String(controleFormat(produire(2025), /** @type {any} */ ('2025')).erreur), /exercice illisible/);
  for (const x of [null, {}, { cases: [] }]) assert.match(String(controleFormat(x, 2025).erreur), /liasse produite illisible/);
  const { millesime: _m, ...sans } = LIASSE_CASES;
  assert.match(String(controleFormat(produire(2025), 2025, sans).erreur), /sans millésime|invalide/);
});
