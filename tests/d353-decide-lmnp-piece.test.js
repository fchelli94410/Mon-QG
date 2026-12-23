// D353 (16/12/2026) : un débit décidé vers le LMNP (« lmnp - comptable X », « lmnp Arles - eau ») garde la recherche de son papier :
// papier trouvé par la règle ordinaire (montant au centime, daté, fournisseur cité, aucun doute), seul possible = justifié ; la
// décision reste écrite. Cause : facture du comptable rangée dans « Commun », débit resté « payé sans pièce ». Année fictive 2031.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';

const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const FAC = '116-Comptabilité & Fiscalité LMNP/LMNP31/Commun/2031-04-10 - Fideliance - Facture 00401952 honoraires - 1 128,00 € - Commun.pdf'; // inventé
const DEB = d('Crédit Agricole', '2031-04-20', 1128, 'Prlv SAS Fideliance Serris / Fichier Prelvt 20.04.2031');
const cle = 'Crédit Agricole|2031-04-20|1128,00'; // inventé

test('BLOQUANT D353 : décision « lmnp - … » + facture au centime du même fournisseur = justifié, décision gardée', () => {
  const r = pointer([DEB], [FAC], { [cle]: 'lmnp - comptable Fideliance' })[0];
  assert.equal(r.statut, 'justifié'); assert.equal(r.justif, FAC); assert.equal(r.raison, 'lmnp - comptable Fideliance');
});

test('BLOQUANT D353 : décision perso ou hors lmnp, autre montant, autre fournisseur, papier sans date → reste décidé', () => {
  assert.equal(pointer([DEB], [FAC], { [cle]: 'perso' })[0].statut, 'décidé');
  assert.equal(pointer([DEB], [FAC], { [cle]: 'hors lmnp - FCI' })[0].statut, 'décidé');
  const autre = FAC.replace('1 128,00', '1 128,01'); // inventé
  assert.equal(pointer([DEB], [autre], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
  const autreF = FAC.replace('Fideliance', 'Cabinet Martin');
  assert.equal(pointer([DEB], [autreF], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
  const sansDate = '116-Comptabilité & Fiscalité LMNP/LMNP31/Commun/Fideliance - Facture honoraires - 1 128,00 € - Commun.pdf'; // inventé
  assert.equal(pointer([DEB], [sansDate], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
});

test('BLOQUANT D353 : deux débits décidés pour un papier, ou deux papiers pour un débit → aucun choisi', () => {
  const D2 = d('Crédit Agricole', '2031-04-22', 1128, 'Prlv SAS Fideliance Serris / Fichier Prelvt 22.04.2031');
  const cle2 = 'Crédit Agricole|2031-04-22|1128,00'; // inventé
  const out = pointer([DEB, D2], [FAC], { [cle]: 'lmnp - comptable Fideliance', [cle2]: 'lmnp - comptable Fideliance' });
  assert.ok(out.every((x) => x.statut === 'décidé'));
  const FAC2 = FAC.replace('2031-04-10', '2031-04-12').replace('00401952', '00401999');
  assert.equal(pointer([DEB], [FAC, FAC2], { [cle]: 'lmnp - comptable Fideliance' })[0].statut, 'décidé');
});

test('BLOQUANT D353 : un débit non décidé garde son papier avant le débit décidé', () => {
  const D2 = d('Crédit Agricole', '2031-04-21', 1128, 'Prlv SAS Fideliance Serris / Fichier Prelvt 21.04.2031');
  const out = pointer([DEB, D2], [FAC], { [cle]: 'lmnp - comptable Fideliance' });
  assert.equal(out.find((x) => x.date === '2031-04-21').justif, FAC);
  assert.equal(out.find((x) => x.date === '2031-04-20').statut, 'décidé');
});

test('BLOQUANT D353 relecture : décision « lmnp <bien> » : papier rangé dans un AUTRE bien → reste décidé ; dans ce bien → justifié', () => {
  const D = d('Crédit Agricole', '2031-03-10', 51.04, 'PRLV SEPA EDF CLIENTS PARTICULIERS');
  const k = 'Crédit Agricole|2031-03-10|51,04';
  const cbv = '102-Courbevoie/3 - Factures/2031-03-02 - EDF - Facture - 51,04 € - Courbevoie.pdf';
  const arl = '115-Arles - André Benoît/3 - Factures/2031-03-02 - EDF - Facture - 51,04 € - Arles.pdf';
  assert.equal(pointer([D], [cbv], { [k]: 'lmnp Arles' })[0].statut, 'décidé');
  const r = pointer([D], [arl], { [k]: 'lmnp Arles' })[0];
  assert.equal(r.statut, 'justifié'); assert.equal(r.justif, arl);
  assert.equal(pointer([D], [cbv, arl], { [k]: 'lmnp Arles - eau' })[0].justif, arl);
  assert.equal(pointer([D], [cbv], { [k]: 'lmnp Arles - eau' })[0].statut, 'décidé');
  assert.equal(pointer([D], [cbv], { [k]: 'lmnp - eau Arles' })[0].statut, 'décidé');
});

test('BLOQUANT D353 relecture : « lmnp hors activité », « lmnp non », « lmnp ? » ne cherchent pas de pièce', () => {
  for (const dec of ['lmnp hors activité', 'lmnp non', 'lmnp ?', 'LMNP - pas sûr ?', 'lmnp : non', 'lmnp: hors activité', 'lmnp à vérifier', 'lmnp perso']) assert.equal(pointer([DEB], [FAC], { [cle]: dec })[0].statut, 'décidé', dec);
});

test('BLOQUANT D353 relecture : papier réservé par la référence d\'un autre débit, ou déjà candidat d\'un virement non décidé → jamais pris', () => {
  const ref = '116-Comptabilité & Fiscalité LMNP/LMNP31/Commun/2031-04-10 - Fideliance - Facture R123456789 - 1 128,00 € - Commun.pdf'; // inventé
  const B = d('Crédit Agricole', '2031-04-25', 1128, 'Prlv Fideliance Facture R123456789');
  const out = pointer([DEB, B], [ref], { [cle]: 'lmnp - comptable Fideliance' });
  assert.equal(out.find((x) => x.date === '2031-04-20').statut, 'décidé');
});

test('BLOQUANT D353 relecture : le double .msg d\'une facture déjà prise par un débit non décidé n\'est jamais repris', () => {
  const msg = FAC.replace('.pdf', '.msg');
  const D2 = d('Crédit Agricole', '2031-04-21', 1128, 'Prlv SAS Fideliance Serris / Fichier Prelvt 21.04.2031');
  const out = pointer([DEB, D2], [FAC, msg], { [cle]: 'lmnp - comptable Fideliance' });
  assert.equal(out.find((x) => x.date === '2031-04-20').statut, 'décidé');
});

test('BLOQUANT D353 relecture : le bien se lit dans les dossiers, jamais dans le nom du fichier', () => {
  const D = d('Crédit Agricole', '2031-03-10', 51.04, 'PRLV SEPA EDF CLIENTS PARTICULIERS');
  const k = 'Crédit Agricole|2031-03-10|51,04';
  const piege = '102-Courbevoie/3 - Factures/2031-03-02 - EDF - Facture - 51,04 € - Arles.pdf';
  assert.equal(pointer([D], [piege], { [k]: 'lmnp Arles' })[0].statut, 'décidé');
});
