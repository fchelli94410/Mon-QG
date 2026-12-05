// Sociétés et perso lus par leur contenu (COL2 et COL4, lot 1, 05/12/2026) : la fiche sûre d'un papier mal nommé le range dans
// FCI, Chelsy et perso comme dans le LMNP ; la réponse de Franck retenue par fournisseur vaut aussi ; sans fiches, rien ne change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCIETES, etatDepuisFichiers } from '../api/_gestion.js';

const B = '02 - Activités Professionnelles/21.FCI/215 - Banque';
const AUJ = '2026-12-05';
const fic = [{ id: 'scan1abcd', nom: 'Scan_0042.pdf', lien: 'x', dossier: B }];
const mars = (e) => e.groupes.find((g) => g.id === 'banque').docs.find((d) => d.id === 'releve').cases.find((c) => c.periode === '2026-03');

test('sans fiche : un papier mal nommé reste « manque » (comportement d’avant inchangé)', () => {
  const e = etatDepuisFichiers(SOCIETES.fci, new Map([[B, { fichiers: fic }]]), 2026, AUJ, {});
  assert.equal(mars(e).etat, 'manque');
  const e2 = etatDepuisFichiers(SOCIETES.fci, new Map([[B, { fichiers: fic }]]), 2026, AUJ, {}, [], [], undefined, null);
  assert.deepEqual(e2, e);
});

test('fiche sûre (CP3) : le relevé mal nommé remplit mars dans FCI', () => {
  const fiches = new Map([['scan1abcd', { type_doc: 'releve', periode: '2026-03', confiance: 0.95, bien: 'fci:banque', fournisseur: 'Crédit Agricole' }]]);
  const e = etatDepuisFichiers(SOCIETES.fci, new Map([[B, { fichiers: fic }]]), 2026, AUJ, {}, [], [], undefined, fiches);
  assert.equal(mars(e).etat, 'ok');
});

test('fiche d’un autre groupe ou peu sûre : jamais « ok »', () => {
  const autre = new Map([['scan1abcd', { type_doc: 'releve', periode: '2026-03', confiance: 0.95, bien: 'chelsy:banque' }]]);
  assert.equal(mars(etatDepuisFichiers(SOCIETES.fci, new Map([[B, { fichiers: fic }]]), 2026, AUJ, {}, [], [], undefined, autre)).etat, 'manque');
  const douteuse = new Map([['scan1abcd', { type_doc: 'releve', periode: '2026-03', confiance: 0.5, bien: 'fci:banque' }]]);
  assert.equal(mars(etatDepuisFichiers(SOCIETES.fci, new Map([[B, { fichiers: fic }]]), 2026, AUJ, {}, [], [], undefined, douteuse)).etat, 'manque');
});

test('réponse retenue par fournisseur (COL4) : fiche sans type sûr mais fournisseur connu et période lue → rangé', () => {
  const fiches = new Map([['scan1abcd', { type_doc: null, periode: '2026-03', confiance: 0.3, fournisseur: 'CRÉDIT AGRICOLE SA' }]]);
  const e = etatDepuisFichiers(SOCIETES.fci, new Map([[B, { fichiers: fic }]]), 2026, AUJ, { 'four|banque|credit agricole': 'releve' }, [], [], undefined, fiches);
  assert.equal(mars(e).etat, 'ok');
});
