// D353 (16/12/2026) : un débit décidé vers le LMNP (« lmnp - comptable X », « lmnp Arles - eau ») garde la recherche de son papier :
// papier trouvé par la règle ordinaire (montant au centime, daté, fournisseur cité, aucun doute), seul possible = justifié ; la
// décision reste écrite. Cause : facture du comptable rangée dans « Commun », débit resté « payé sans pièce ». Année fictive 2031.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';

const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const FAC = '116-Comptabilité & Fiscalité LMNP/LMNP31/Commun/2031-04-10 - Fideliance - Facture 00401952 honoraires - 1 032,00 € - Commun.pdf';
const DEB = d('Crédit Agricole', '2031-04-20', 1032, 'Prlv SAS Fideliance Serris / Fichier Prelvt 20.04.2031');
const cle = 'Crédit Agricole|2031-04-20|1032,00';

test('BLOQUANT D353 : décision « lmnp - … » + facture au centime du même fournisseur = justifié, décision gardée', () => {
  const r = pointer([DEB], [FAC], { [cle]: 'lmnp - comptable Fideliance' })[0];
  assert.equal(r.statut, 'justifié'); assert.equal(r.justif, FAC); assert.equal(r.raison, 'lmnp - comptable Fideliance');
});

test('BLOQUANT D353 : décision perso ou hors lmnp, autre montant, autre fournisseur, papier sans date → reste décidé', () => {
  assert.equal(pointer([DEB], [FAC], { [cle]: 'perso' })[0].statut, 'décidé');
  assert.equal(pointer([DEB], [FAC], { [cle]: 'hors lmnp - FCI' })[0].statut, 'décidé');
  const autre = FAC.replace('1 032,00', '1 032,01');
  assert.equal(pointer([DEB], [autre], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
  const autreF = FAC.replace('Fideliance', 'Cabinet Martin');
  assert.equal(pointer([DEB], [autreF], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
  const sansDate = '116-Comptabilité & Fiscalité LMNP/LMNP31/Commun/Fideliance - Facture honoraires - 1 032,00 € - Commun.pdf';
  assert.equal(pointer([DEB], [sansDate], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
});

test('BLOQUANT D353 : deux débits décidés pour un papier, ou deux papiers pour un débit → aucun choisi', () => {
  const D2 = d('Crédit Agricole', '2031-04-22', 1032, 'Prlv SAS Fideliance Serris / Fichier Prelvt 22.04.2031');
  const cle2 = 'Crédit Agricole|2031-04-22|1032,00';
  const out = pointer([DEB, D2], [FAC], { [cle]: 'lmnp - comptable Fideliance', [cle2]: 'lmnp - comptable Fideliance' });
  assert.ok(out.every((x) => x.statut === 'décidé'));
  const FAC2 = FAC.replace('2031-04-10', '2031-04-12').replace('00401952', '00401999');
  assert.equal(pointer([DEB], [FAC, FAC2], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
});

test('BLOQUANT D353 : un débit non décidé garde son papier avant le débit décidé', () => {
  const D2 = d('Crédit Agricole', '2031-04-21', 1032, 'Prlv SAS Fideliance Serris / Fichier Prelvt 21.04.2031');
  const out = pointer([DEB, D2], [FAC], { [cle]: 'lmnp - comptable Fideliance' });
  assert.equal(out.find((x) => x.date === '2031-04-21').justif, FAC);
  assert.equal(out.find((x) => x.date === '2031-04-20').statut, 'décidé');
});
