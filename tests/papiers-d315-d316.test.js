// D315-D316 (15/12/2026) : comptes mixtes sourcés (Crédit Agricole perso, bunq principal), payeurs hors LMNP écrits avec leur source,
// remboursement d'une commande rapproché par son numéro (même débit, même montant au centime).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POINTAGE } from '../api/_config.js';
import { jugerEntreesLMNP } from '../api/_lmnp_entrees.js';
import { pointer } from '../robots/pointage.mjs';

const credit = (libelle, montant, compte, date) => ({ cle: `banque|${compte}|${date}|${montant.toFixed(2)}|c`, compte, date, montant, libelle, sens: 'credit' });
const debit = (libelle, montant, compte, date, statut, raison) => ({ compte, date, montant, libelle, statut, raison, sens: 'debit' });
const PERSO = 'perso par défaut (compte mixte, aucune facture rangée)';

test('D315 : bunq principal est un compte mixte ; le Crédit Agricole (prêts et loyers de 3 biens) ne l’est pas', () => {
  assert.ok(POINTAGE.comptesMixtes.test('bunq principal'));
  for (const c of ['Crédit Agricole', 'bunq Courbevoie', 'bunq Arles', 'BRED', 'LCL', 'Crédit Agricole FCI', 'bunq principal 2']) assert.ok(!POINTAGE.comptesMixtes.test(c), c);
});

test('D315 : débit sans piste LMNP d’un compte mixte = perso par défaut ; avec piste LMNP (Ohm, Orange) = reste à justifier', () => {
  const d = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'debit' });
  const r = pointer([d('bunq principal', '2026-11-07', 100.97, 'Auchan Auchan Villeneuve d\', FR'), d('bunq principal', '2026-02-19', 47.91, 'Prlv Ohm Energie / 1er Prelevement'),
    d('Crédit Agricole', '2026-01-05', 1.25, 'Prlv Floa / 4424247511')], []);
  const q = (m) => r.find((x) => x.libelle.includes(m));
  assert.equal(q('Auchan').statut, 'sans facture');
  assert.equal(q('Auchan').raison, POINTAGE.sansFactureMixte);
  assert.equal(q('Ohm').statut, 'à justifier', 'piste LMNP (Ohm) : jamais perso par défaut');
  assert.equal(q('Floa').statut, 'à justifier', 'compte d’un bien : jamais perso par défaut');
});

test('D315 : payeur hors LMNP écrit avec sa source : classé, source dans la raison ; un autre payeur reste une question', () => {
  const a = credit('Virement Vir Inst de Mme B Conceicao Ou M', 70, 'Crédit Agricole', '2026-03-03');
  const b = credit('Virement Vir Inst de Mme X Durand', 70, 'Crédit Agricole', '2026-03-04');
  const r = jugerEntreesLMNP({ entrees: [a, b], recettes: [], decisions: {} });
  const l = (x) => r.lignes.find((y) => y.cle === x.cle);
  assert.equal(l(a).statut, 'classée');
  assert.equal(l(a).sorte, 'hors LMNP');
  assert.match(l(a).lib, /décision de Franck du 16\/11\/2026/);
  assert.equal(l(b).statut, 'question');
  for (const [re, raison] of POINTAGE.entrees.horsLmnp) { assert.ok(re instanceof RegExp); assert.match(raison, /\d\d\/\d\d\/\d{4}/, 'chaque payeur hors LMNP cite une date de décision'); }
});

test('D316 : remboursement d’une commande = même n°, même compte, même montant au centime, débit perso ; sinon question', () => {
  const ca = 'Crédit Agricole';
  const debits = [debit('Prlv Amazon Payments Europe S C A Ama / 407-2227237-1398762 Amzn Mktp Fr', 37.3, ca, '2026-10-15', 'sans facture', PERSO),
    debit('Prlv Amazon Payments Europe / 407-1111111-2222222 Amzn', 20, ca, '2026-10-15', 'à justifier'),
    debit('Prlv Amazon Payments Europe / 407-3333333-4444444 Amzn', 50, ca, '2026-10-15', 'sans facture', PERSO)];
  const a = credit('Virement Amazon Payments Europe S C A / 4VOIMAMGWV8ZXB1S407-2227237-1398762 Amzn Mktp Fr 4V', 37.3, ca, '2026-10-27');
  const b = credit('Virement Amazon Payments Europe / 407-1111111-2222222 Amzn', 20, ca, '2026-10-27');
  const c = credit('Virement Amazon Payments Europe / 407-3333333-4444444 Amzn', 10, ca, '2026-10-27');
  const e = credit('Virement Amazon Payments Europe / 407-2227237-1398762 Amzn', 37.3, 'Société Générale', '2026-10-27');
  const r = jugerEntreesLMNP({ entrees: [a, b, c, e], recettes: [], decisions: {}, debits });
  const l = (x) => r.lignes.find((y) => y.cle === x.cle);
  assert.equal(l(a).statut, 'classée');
  assert.equal(l(a).sorte, 'remboursement');
  assert.match(l(a).lib, /407-2227237-1398762/);
  assert.equal(l(b).statut, 'question', 'débit de la commande pas perso : jamais classé seul');
  assert.equal(l(c).statut, 'question', 'remboursement partiel : pas au centime, question');
  assert.equal(l(e).statut, 'question', 'débit sur un autre compte : question');
});
