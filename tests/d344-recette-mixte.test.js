// D344 (16/12/2026) : recette mixte. Un seul crédit paie à la fois une recette LMNP et une part hors LMNP (ex. indemnité
// d'assurance d'une résidence mixte : quote-part LMNP comptée, reste perso). Le registre la note en deux lignes de l'onglet
// Recettes, même date, même bien, même source : une « Compté : Oui », l'autre « Compté : Non ». Le crédit est classé quand la
// somme des deux lignes = le crédit au centime ; jamais une seule ligne, jamais deux groupes possibles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerEntreesLMNP } from '../api/_lmnp_entrees.js';

const e = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'credit' });
const R = (Date, Bien, Source, Objet, Montant, Compte) => ({ Date, Bien, Source, Objet, Montant, 'Compté': Compte });
const lmnp = R('2031-05-22', 'Saint-Maurice', 'Assureur Test', 'Indemnité sinistre (part LMNP 60 %)', '300', 'Oui');
const perso = R('2031-05-22', 'Saint-Maurice', 'Assureur Test', 'Indemnité sinistre (part perso 40 %)', '200', 'Non');
const ligne = (r, date, montant) => r.lignes.find((l) => l.date === date && l.montant === montant);

test('D344 : crédit = part LMNP + part hors LMNP (même date, bien, source) : classé, les deux lignes citées', () => {
  const r = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR ASSUREUR TEST SINISTRE')], recettes: [lmnp, perso], auj: '2031-06-01' });
  const l = ligne(r, '2031-05-22', 500);
  assert.equal(l.statut, 'classée');
  assert.equal(l.sorte, 'recette mixte');
  assert.match(l.lib, /300,00 €.*200,00 €/);
});

test('D344 : somme différente au centime : question', () => {
  const r = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500.01, 'VIR ASSUREUR TEST SINISTRE')], recettes: [lmnp, perso], auj: '2031-06-01' });
  assert.equal(ligne(r, '2031-05-22', 500.01).statut, 'question');
});

test('D344 : deux lignes comptées (aucune part hors LMNP) ne forment pas une recette mixte', () => {
  const r = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR ASSUREUR TEST SINISTRE')], recettes: [lmnp, { ...perso, 'Compté': 'Oui' }], auj: '2031-06-01' });
  assert.equal(ligne(r, '2031-05-22', 500).statut, 'question');
});

test('D344 : sources ou biens différents : pas de groupe', () => {
  const r1 = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR X')], recettes: [lmnp, { ...perso, Source: 'Autre' }], auj: '2031-06-01' });
  assert.equal(ligne(r1, '2031-05-22', 500).statut, 'question');
  const r2 = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR X')], recettes: [lmnp, { ...perso, Bien: 'Arles' }], auj: '2031-06-01' });
  assert.equal(ligne(r2, '2031-05-22', 500).statut, 'question');
});

test('D344 : date hors de ±3 jours : question ; groupe servi une seule fois', () => {
  const r = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-30', 500, 'VIR X')], recettes: [lmnp, perso], auj: '2031-06-01' });
  assert.equal(ligne(r, '2031-05-30', 500).statut, 'question');
  const r2 = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR X'), e('Banque Test', '2031-05-23', 500, 'VIR X')], recettes: [lmnp, perso], auj: '2031-06-01' });
  assert.equal(r2.lignes.filter((l) => l.statut === 'classée').length, 0, 'deux crédits possibles pour un groupe : question pour les deux (relecture D344)');
});

test('D344 : la part LMNP seule (même montant que la ligne Oui) reste reconnue par la règle 1', () => {
  const r = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 300, 'VIR X')], recettes: [lmnp, perso], auj: '2031-06-01' });
  assert.equal(ligne(r, '2031-05-22', 300).statut, 'classée');
  assert.notEqual(ligne(r, '2031-05-22', 300).sorte, 'recette mixte');
});

test('D344 relecture : plateforme, date sans jour : jamais de recette mixte', () => {
  const pf = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR X')], recettes: [{ ...lmnp, Source: 'Booking' }, { ...perso, Source: 'Booking' }], auj: '2031-06-01' });
  assert.notEqual(ligne(pf, '2031-05-22', 500).sorte, 'recette mixte');
  const sj = jugerEntreesLMNP({ entrees: [e('Banque Test', '2031-05-22', 500, 'VIR X')], recettes: [{ ...lmnp, Date: '05/2031' }, { ...perso, Date: '05/2031' }], auj: '2031-06-01' });
  assert.equal(ligne(sj, '2031-05-22', 500).statut, 'question');
});
