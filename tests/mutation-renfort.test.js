import test from 'node:test';
import assert from 'node:assert/strict';
import { versCentimes, doublonsCharges, provisionsRededuites, retenirMontant, quotePart, quotePartLignes, recetteDeuxBiens } from '../api/_controles.js';

test('versCentimes : 3e décimale 5 arrondit vers le haut, 4 vers le bas', () => {
  assert.equal(versCentimes('0,005'), 1); assert.equal(versCentimes('0,004'), 0); assert.equal(versCentimes('1,235'), 124); assert.equal(versCentimes('-1,235'), -124);
});
test('quotePart : arrondi à la plus proche, reste tracé (pas vers le bas)', () => {
  assert.deepEqual(quotePart(1000, 2794), { part: 279, arrondi: 4000 });      // 279,4 → 279
  assert.deepEqual(quotePart(1001, 5000), { part: 501, arrondi: -5000 });     // 500,5 → 501
  assert.deepEqual(quotePart(10000, 5000), { part: 5000, arrondi: 0 });
});
test('quotePartLignes : somme des parts, global et écart d\'arrondi exacts', () => {
  const r = quotePartLignes([1001, 1001, 1001], 5000);
  assert.equal(r.somme, 1503); assert.equal(r.global, 1502); assert.equal(r.ecartArrondi, 1);
  assert.equal(r.details.length, 3);
});
test('retenirMontant : relevé fait foi, écart signé et tracé', () => {
  assert.deepEqual(retenirMontant({ releve: 100, facture: 99.5 }), { montant: 10000, source: 'releve', ecart: 50, trace: 'relevé retenu : 10000 c, facture 9950 c (écart 50 c)' });
  assert.equal(retenirMontant({ releve: 50, facture: 50 }).trace, 'relevé = facture');
  assert.equal(retenirMontant({ releve: null, facture: 50 }).source, 'facture');
  assert.equal(retenirMontant({ releve: 50, facture: null }).ecart, null);
});
test('provision : somme exacte, somme supérieure, somme inférieure, ligne unique', () => {
  const L = (m, f = 'Fideliance') => ({ Traitement: 'Charge', Fournisseur: f, Bien: 'Arles', Date: '2026-03-01', 'Déductible': m });
  const P = [{ fournisseur: 'Fideliance', montant: 1000 }];
  assert.equal(provisionsRededuites(P, [L(1000)]).length, 1);                 // unique égal
  assert.equal(provisionsRededuites(P, [L(600), L(400)]).length, 1);          // somme = provision
  assert.equal(provisionsRededuites(P, [L(600), L(600)]).length, 0);          // somme > provision : plus d'alerte (audit B6, 04/12)
  assert.equal(provisionsRededuites(P, [L(600), L(300)]).length, 0);          // somme < provision
  assert.equal(provisionsRededuites(P, [L(1000, 'Autre')]).length, 0);        // autre fournisseur
  assert.equal(provisionsRededuites(P, []).length, 0);
  assert.equal(provisionsRededuites(P, [{ ...L(1000), Traitement: 'Capex' }]).length, 0);
  assert.equal(provisionsRededuites(P, [L(600), L(400)])[0].montant, 1000);
});
test('doublons : exactement 5 jours = doublon, 6 jours = non ; montants différents = non', () => {
  const l = (d, m) => ({ Date: d, Bien: 'A', Fournisseur: 'X', 'Montant TTC': m, Remarque: '' });
  assert.equal(doublonsCharges([l('2026-10-01', 10), l('2026-10-06', 10)]).length, 1);
  assert.equal(doublonsCharges([l('2026-10-01', 10), l('2026-10-07', 10)]).length, 0);
  assert.equal(doublonsCharges([l('2026-10-01', 10), l('2026-10-02', 11)]).length, 0);
  assert.equal(doublonsCharges([l('2026-10-01', 10), l('2026-10-02', 10), l('2026-10-03', 10)]).length, 3);
});
test('doublons : deux biens différents, même fournisseur et montant = pas un doublon', () => {
  const l = (b) => ({ Date: '2026-10-01', Bien: b, Fournisseur: 'X', 'Montant TTC': 10, Remarque: '' });
  assert.equal(doublonsCharges([l('A'), l('B')]).length, 0);
});
test('recette sur deux biens : même source, mois, montant, deux biens', () => {
  const r = (b, c = 'Oui') => ({ Source: 'Airbnb', Date: '2026-05-10', Montant: 500, Bien: b, 'Compté': c });
  assert.equal(recetteDeuxBiens([r('A'), r('B')]).length, 1);
  assert.equal(recetteDeuxBiens([r('A'), r('A')]).length, 0);
  assert.equal(recetteDeuxBiens([r('A'), r('B', 'Non')]).length, 0);
});

import { autocontroleChiffres, autocontroleGestion, sommeExacte } from '../api/_autocontrole.js';
test('autocontroleChiffres : ok vrai si zéro anomalie, faux dès qu\'une ligne est illisible', () => {
  const ch = { total: { recettes: 0, charges: 0, avantAmort: 0, amort: 0 }, biens: [], erreurs: [] };
  assert.equal(autocontroleChiffres(ch).ok, true);
  const r = autocontroleChiffres({ ...ch, erreurs: ['ligne 3'] });
  assert.equal(r.ok, false); assert.equal(r.anomalies[0].code, 'ligne_registre_illisible');
});
test('sommeExacte : écart d\'un centime détecté, égalité exacte acceptée', () => {
  assert.equal(sommeExacte([100, 200], 300, 'x'), null);
  assert.ok(sommeExacte([100, 200], 301, 'x'));
});
