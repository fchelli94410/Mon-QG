// D347 (16/12/2026, point 50) : copie d'un avis de taxe foncière rangée dans un sous-dossier « Doublons » du dossier du bien : ce n'est
// pas un 2e avis (le rangement dit lui-même que c'est un doublon). Avant, les 2 avis au même montant faisaient « doute » et la taxe
// foncière du Havre restait sans pièce. Une vraie 2e copie hors « Doublons » garde le doute. Année fictive 2031 (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
import { pointer } from '../robots/pointage.mjs';

const DGFIP = 'DIRECTION GENERALE DES FINANCES PUBLIQUES ECH123 IMPOT TF';
const o = { compte: 'bunq Courbevoie', date: '2031-10-26', montant: 734, sens: 'debit', libelle: DGFIP };
const cle = 'bunq Courbevoie|2031-10-26|734,00';
const LH = '111-Le Havre - Raspail/4 - Impôts/2031 - Taxe foncière - Le Havre.pdf';
const COPIE = '111-Le Havre - Raspail/4 - Impôts/Doublons/2031 - LH Taxe fonciere 2031.pdf';
const AUTRE = '111-Le Havre - Raspail/4 - Impôts/2031 - Taxe foncière (2e exemplaire) - Le Havre.pdf';

test('BLOQUANT D347 : avis + sa copie dans « Doublons » = l\'avis est la pièce', () => {
  const r = pointer([o], [LH, COPIE], { [cle]: 'lmnp Le Havre' }, { montantsLus: { [LH]: 734, [COPIE]: 734 } })[0];
  assert.equal(r.statut, 'justifié'); assert.equal(r.justif, LH);
});

test('BLOQUANT D347 : deux avis au même montant hors « Doublons » = doute, rien relié', () => {
  const r = pointer([o], [LH, AUTRE], { [cle]: 'lmnp Le Havre' }, { montantsLus: { [LH]: 734, [AUTRE]: 734 } })[0];
  assert.equal(r.statut, 'décidé');
});

test('BLOQUANT D347 : la copie seule (« Doublons ») ne justifie jamais', () => {
  const r = pointer([o], [COPIE], { [cle]: 'lmnp Le Havre' }, { montantsLus: { [COPIE]: 734 } })[0];
  assert.equal(r.statut, 'décidé');
});

test('BLOQUANT D347 (relecture) : débit non décidé du compte du bien, avis + copie « Doublons » = justifié par l\'avis', () => {
  const lh = { ...o, compte: 'bunq LeHavre' };
  const r = pointer([lh], [LH, COPIE], {}, { montantsLus: { [LH]: 734, [COPIE]: 734 } })[0];
  assert.notEqual(r.justif, COPIE);
  assert.ok(!/plusieurs avis/.test(JSON.stringify(r)), JSON.stringify(r));
});
