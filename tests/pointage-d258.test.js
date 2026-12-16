// D258 (16/12/2026, point 50) : avis de taxe foncière rangé dans le dossier du bien (« 4 - Impôts »), nommé par son année seule, montant
// lu dans sa fiche : justifie le prélèvement DGFiP de la même année au centime ; une décision « lmnp <bien> » n'empêche plus de relier
// le papier. Année fictive 2031 (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';

const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const AVIS = '112-Courbevoie/4 - Impôts/2031 - Courbevoie Taxe fonciere 2031.pdf';
const DGFIP = 'PRLV SEPA DIRECTION GENERALE DES FINANCES PUBLIQUES / TF 2031';

test('BLOQUANT D258 : avis TF de l\'année, montant lu au centime, débit DGFiP de la même année = justifié', () => {
  const r = pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [AVIS], {}, { montantsLus: { [AVIS]: 488 } })[0];
  assert.equal(r.statut, 'justifié');
  assert.equal(r.justif, AVIS);
});

test('BLOQUANT D258 : autre année, autre montant, tiers non DGFiP ou papier qui n\'est pas un avis → jamais justifié', () => {
  assert.notEqual(pointer([d('Crédit Agricole', '2032-10-15', 488, DGFIP)], [AVIS], {}, { montantsLus: { [AVIS]: 488 } })[0].statut, 'justifié');
  assert.notEqual(pointer([d('Crédit Agricole', '2031-10-15', 488.01, DGFIP)], [AVIS], {}, { montantsLus: { [AVIS]: 488 } })[0].statut, 'justifié');
  assert.notEqual(pointer([d('Crédit Agricole', '2031-10-15', 488, 'PRLV SEPA SOCIETE INCONNUE')], [AVIS], {}, { montantsLus: { [AVIS]: 488 } })[0].statut, 'justifié');
  const autre = '112-Courbevoie/4 - Impôts/2031 - Courbevoie Courrier 2031.pdf';
  assert.notEqual(pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [autre], {}, { montantsLus: { [autre]: 488 } })[0].statut, 'justifié');
  const deuxAns = '112-Courbevoie/4 - Impôts/2031 - Courbevoie Taxe fonciere 2030.pdf';
  assert.notEqual(pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [deuxAns], {}, { montantsLus: { [deuxAns]: 488 } })[0].statut, 'justifié');
});

test('BLOQUANT D258 : décision « lmnp <bien> » + papier trouvé sans doute = justifié ; autre décision ou sans papier = décidé', () => {
  const cle = 'Crédit Agricole|2031-10-15|488,00';
  const a = pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [AVIS], { [cle]: 'lmnp courbevoie' }, { montantsLus: { [AVIS]: 488 } })[0];
  assert.equal(a.statut, 'justifié'); assert.equal(a.justif, AVIS); assert.equal(a.raison, 'lmnp courbevoie');
  const b = pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [AVIS], { [cle]: 'perso (dit par la personne)' }, { montantsLus: { [AVIS]: 488 } })[0];
  assert.equal(b.statut, 'décidé');
  const c = pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [], { [cle]: 'lmnp courbevoie' }, {})[0];
  assert.equal(c.statut, 'décidé');
});

test('BLOQUANT D258 relecture : deux avis du même montant, décision d\'un autre bien, avis hors dossier d\'un bien → jamais justifié', () => {
  const ARL = '115-Arles - André Benoît/4 - Impôts/2031 - Arles Taxe fonciere 2031.pdf';
  const r = pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [AVIS, ARL], {}, { montantsLus: { [AVIS]: 488, [ARL]: 488 } })[0];
  assert.notEqual(r.statut, 'justifié');
  const cle = 'Crédit Agricole|2031-10-15|488,00';
  assert.equal(pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [AVIS], { [cle]: 'lmnp arles' }, { montantsLus: { [AVIS]: 488 } })[0].statut, 'décidé');
  const perso = 'Perso/Impots/2031 - Courbevoie Taxe fonciere 2031.pdf';
  assert.notEqual(pointer([d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [perso], {}, { montantsLus: { [perso]: 488 } })[0].statut, 'justifié');
});

test('BLOQUANT D258 relecture : le débit décidé ne prend pas l\'avis d\'un débit non décidé', () => {
  const cle = 'Crédit Agricole|2031-10-14|488,00';
  const out = pointer([d('Crédit Agricole', '2031-10-14', 488, DGFIP), d('Crédit Agricole', '2031-10-15', 488, DGFIP)], [AVIS], { [cle]: 'lmnp courbevoie' }, { montantsLus: { [AVIS]: 488 } });
  assert.equal(out.find((x) => x.date === '2031-10-14').statut, 'décidé');
  assert.equal(out.find((x) => x.date === '2031-10-15').justif, AVIS);
});
