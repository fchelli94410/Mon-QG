// Lot FCI-B3-AFF (22/12/2026) : affectation du résultat de N-1 de l'entité FCI = PV des décisions de l'associé unique (modèle
// « decisions » du lecteur du lot C2-AFF2), même règle d'écriture que CHELSY. Réglages seuls (aucun code) : ce test les bloque.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { reglagesPiece } from '../api/_compta_faits_entite.js';

const J = JSON.parse(fs.readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
const F = JSON.parse(fs.readFileSync(new URL('../config/fci.json', import.meta.url), 'utf8'));

test('aff-1 : PV de l\'entité FCI lu au modèle « decisions », dossier juridique, SIREN de la config de l\'entité', () => {
  const g = reglagesPiece('FCI', 2029, 'jur');
  assert.ok(g, 'réglage jur absent');
  assert.equal(g.jur.modele_pv, 'decisions');
  assert.equal(g.jur.siren_entite, String(F.siren));
  assert.match(g.dossier, /\/211 - Juridique$/);
  assert.equal(g.motif.test('2030-01-15 - PV décisions associé unique approbation comptes 2029 - utilisateur.pdf'), true);
  assert.equal(g.motif.test('2030-01-15 - PV AG approbation comptes 2029 - utilisateur.pdf'), false);
});

test('aff-2 : signature du PV vue à l\'image (empreinte, date, source)', () => {
  const s = J.pieces.FCI.jur.signes_pv;
  assert.ok(Array.isArray(s) && s.length >= 1);
  for (const x of s) { assert.match(x.sha256, /^[0-9a-f]{64}$/); assert.match(x.date_vue, /^\d{4}-\d\d-\d\d$/); assert.ok(String(x.source).length > 20); }
});

test('aff-3 : écriture d\'affectation FCI = mêmes comptes que la règle commune (120/129, 110/119, autres réserves 106800)', () => {
  const a = J.entites.FCI.od.affectation, c = J.entites.CHELSY.od.affectation;
  for (const k of ['benefice', 'perte']) assert.equal(a[k], c[k]);
  assert.deepEqual(a.report, c.report);
  assert.deepEqual(a.comptes, [{ libelle: '^autres? reserves?$', compte: '106800' }]);
  assert.ok(/1211-10/.test(a._source));
});
