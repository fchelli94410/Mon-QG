import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { versCentimes, deuxiemeMoteur, doublonsCharges, provisionsRededuites, retenirMontant, quotePart, quotePartLignes } from '../api/_controles.js';
import { testVraisLmnp } from './aide-reglages-prives.js';
import { registreEssai } from './aide-registre.js';
const { calculerChiffres } = await import('../api/_lmnp.js');
const reg = registreEssai();
const obj = (v) => { const [h, ...l] = v; return l.map((r) => Object.fromEntries(h.map((c, i) => [c, r[i]]))); };
const entree = () => ({ charges: obj(reg.Charges), recettes: obj(reg.Recettes), amortissements: obj(reg.Amortissements), reports: obj(reg.Reports), an: 2026 });

test('versCentimes : formats français et anglais, arrondi correct', () => {
  assert.equal(versCentimes('1 234,56'), 123456); assert.equal(versCentimes('1234.5'), 123450); assert.equal(versCentimes(206.4), 20640);
  assert.equal(versCentimes('12 €'), 1200); assert.equal(versCentimes('abc'), null); assert.equal(versCentimes(''), null); assert.equal(versCentimes('-3,10'), -310);
});
test('second moteur = moteur principal sur le registre 2026 réel (écart zéro)', () => {
  const e = entree(); const r = deuxiemeMoteur(e, calculerChiffres(e));
  assert.deepEqual(r.constats, []);
});
test('second moteur : un écart de 1 centime est détecté', () => {
  const e = entree(); const p = calculerChiffres(e); p.total.charges += 1;
  assert.equal(deuxiemeMoteur(e, p).constats[0].code, 'ecart_second_moteur');
});
test('doublon possible détecté, sauf si la remarque l\'écarte déjà', () => {
  const l = [{ Date: '2026-10-05', Bien: 'Arles', Fournisseur: 'Cleerz', 'Montant TTC': '1 084,64', Remarque: '' }, { Date: '2026-10-07', Bien: 'Arles', Fournisseur: 'Cleerz', 'Montant TTC': 1084.64, Remarque: '' }];
  assert.equal(doublonsCharges(l).length, 1);
  l[1].Remarque = 'pas un doublon : 2 paiements';
  assert.equal(doublonsCharges(l).length, 0);
  assert.equal(doublonsCharges([{ ...l[0] }, { ...l[0], Date: '2026-12-30' }]).length, 0);
});
test('provision N-1 déduite à nouveau en N : détectée (cas facture non parvenue 1 128 €)', () => {
  const charges = Array.from({ length: 5 }, (_, i) => ({ Date: `2026-0${i + 1}-15`, Bien: 'Courbevoie', Fournisseur: 'Fideliance', 'Montant TTC': 225.6, 'Déductible': 225.6, Traitement: 'Charge' }));
  const r = provisionsRededuites([{ fournisseur: 'Fideliance', montant: 1128, compte: '408100' }], charges);
  assert.equal(r.length, 1); assert.equal(r[0].code, 'provision_rededuite');
  assert.deepEqual(provisionsRededuites([{ fournisseur: 'Fideliance', montant: 1128 }], [{ Date: '2026-01-01', Bien: 'Arles', Fournisseur: 'EDF', 'Déductible': 1128, Traitement: 'Charge' }]), []);
});
test('le relevé fait foi, l\'écart est tracé', () => {
  const r = retenirMontant({ releve: '1 466,39', facture: '1 466,00' });
  assert.equal(r.montant, 146639); assert.equal(r.source, 'releve'); assert.equal(r.ecart, 39);
  assert.equal(retenirMontant({ releve: null, facture: 10 }).source, 'facture');
});
test('quote-part en centimes avec arrondi tracé (27,94 %)', () => {
  assert.deepEqual(quotePart(110996, 2794), { part: 31012, arrondi: 2824 });
  const r = quotePartLignes([100, 100, 100], 3333);
  assert.equal(r.details.length, 3); assert.equal(typeof r.ecartArrondi, 'number');
});

test('recette sur deux biens : détectée ; écartée si remarque ; registre 2026 propre', async () => {
  const { recetteDeuxBiens, doubleAmortissement } = await import('../api/_controles.js');
  const l = [{ Date: '2025-03', Bien: 'Courbevoie', Source: 'Airbnb', Montant: 25004, 'Compté': 'Oui', Remarque: '' }, { Date: '2025-03', Bien: 'Saint-Maurice', Source: 'Airbnb', Montant: '25 004,00', 'Compté': 'Oui', Remarque: '' }]; // inventé
  assert.equal(recetteDeuxBiens(l).length, 1);
  l[1]['Compté'] = 'Non'; assert.equal(recetteDeuxBiens(l).length, 0);
  assert.deepEqual(recetteDeuxBiens(entree().recettes), []);
  const am = [{ Bien: 'Le Havre', Composant: 'Chauffe-eau', 'Montant 2026': 120 }, { Bien: 'Le Havre', Composant: 'Chauffe-eau', 'Montant 2026': '120,00' }];
  assert.equal(doubleAmortissement(am).length, 1);
  assert.deepEqual(doubleAmortissement(entree().amortissements), []);
});

testVraisLmnp('provision 2025 connue (grand livre) : 1 032 € Fideliance, et détectée si redéduite en 2026', async () => {
  const { PROVISIONS_INITIALES } = await import('../api/_lmnp.js');
  assert.equal(PROVISIONS_INITIALES[2026][0].montant, 1032);
  const charges = Array.from({ length: 5 }, (_, i) => ({ Date: `2026-0${i + 1}-15`, Bien: 'Courbevoie', Fournisseur: 'Fideliance', 'Montant TTC': 206.4, 'Déductible': 206.4, Traitement: 'Charge' }));
  assert.equal(provisionsRededuites(PROVISIONS_INITIALES[2026], charges).length, 1);
});
