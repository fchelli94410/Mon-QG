// 20/11 : audit des calculs — chaque défaut trouvé est bloqué par un test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testVraisLmnp, testVraisPerso, testVraisSocietes } from './aide-reglages-prives.js';
const { BASE, fusion, valeur } = await import('../api/_commun.js');
const { etatPerso, estimerAnnee: perso26 } = await import('../api/_perso.js');
const { estimerAnnee: chelsy26, etatChelsy } = await import('../api/_chelsy.js');
const { etatFci, estimerAnnee: fci26 } = await import('../api/_fci.js');
const { projeter, dotationAchat } = await import('../api/_lmnp.js');

testVraisPerso('perso 2025 : les gains affichés ne dépassent pas l’impôt payé', () => {
  const a = etatPerso().anClos;
  assert.ok(a.points.reduce((s, p) => s + (p.gain || 0), 0) <= a.avis.impot);
});
test('perso : la note du gérant ne présente plus une addition fausse', () => {
  assert.doesNotMatch(etatPerso().anEstime.noteGerant, /cotisations = 27/);
});
testVraisPerso('perso 2026 sans salaire : revenu de gérant ≈ 1 500 € après PER, PER pas déduit deux fois', () => {
  // 04/12 (audit M4) : le revenu affiché est AVANT PER (même sens que le formulaire « Calculer ») : 1 500 € + le PER
  const a = etatPerso().anEstime, e = a.sansSalaire;
  assert.equal(a.revenuGerantSansSalaire, 1500);
  assert.equal(e.revenuGerant, 1500 + a.per);
  assert.ok(e.revenuImposable > 9000);
});
test('perso : déduction de 10 % avec son minimum légal', () => {
  const d = { connus: [{ montant: 4787, abattement: true }], per: 0, pinel: 0 };
  assert.equal(perso26(0, d).revenuImposable, 4787 - 509);
});
test('perso : prélèvements sociaux de 17,2 % sur les loyers fonciers', () => {
  const d = { connus: [{ montant: 5000, abattement: false }], per: 0, pinel: 0 };
  const e = perso26(0, d);
  assert.equal(e.prelevementsSociaux, 860);
  assert.equal(e.totalAPayer, e.impotFinal + 860);
});
test('Chelsy : la réduction mécénat reportée efface l’impôt 2026', () => {
  assert.equal(chelsy26(BASE, { loyerToutLAnnee: false }).impot, 0);
});
testVraisSocietes('Chelsy et FCI : un chiffre de la base commune modifié fait passer le point en rouge', () => {
  assert.equal(etatChelsy(fusion(BASE, { 'flux.loyer_bureau_sm_chelsy.annees.2025': 3000 })).anClos.points.at(-1).ok, false);
  const f = etatFci(fusion(BASE, { 'flux.loyer_bureau_sm_fci.annees.2025': 9000 })).anClos;
  assert.equal(f.points.at(-1).ok, false);
  assert.equal(f.communOk, false);
  assert.equal(etatFci().anClos.points.at(-1).ok, true);
});
test('FCI : la perte 2026 s’ajoute aux pertes à reporter', () => {
  const e = fci26();
  assert.equal(e.deficitsFin, e.deficitsReportes - e.resultat);
});
test('LMNP : taux d’impôt absent → 30 % par défaut, pas 0 %', () => {
  const ch = { an: 2026, biens: [{ nom: 'X', moisCouverts: 12, recettes: 1000000, recurrentes: 0 }], total: { recettes: 1000000, charges: 0, amort: 0 }, fiscal: { reportsDebut: { deficits: 0, ard: 0 } } };
  assert.equal(projeter(ch, { tmi: null }).impot.ir, projeter(ch, { tmi: 30 }).impot.ir);
});
test('LMNP : une durée « 0 an » ne donne pas une dotation infinie', () => {
  assert.ok(Number.isFinite(dotationAchat(100000, '2026-03-01', '0 ans', 2026).dotation));
});
testVraisLmnp('base commune : nombre saisi en texte lu correctement, négatif ignoré', () => {
  assert.equal(valeur(fusion(BASE, { 'flux.per_ag2r.annees.2026': '3 690,00' }), 'per_ag2r', 2026), 3690);
  assert.equal(valeur(fusion(BASE, { 'flux.per_ag2r.annees.2026': -5 }), 'per_ag2r', 2026), 3688.3);
  assert.equal(valeur(BASE, 'per_ag2r', 2026), 2 * 599.15 + 2490);
});
