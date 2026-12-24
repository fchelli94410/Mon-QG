// D315-D316 (15/12/2026) : comptes mixtes sourcés (Crédit Agricole perso, bunq principal), payeurs hors LMNP écrits avec leur source,
// remboursement d'une commande rapproché par son numéro (même débit, même montant au centime).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POINTAGE } from '../api/_config.js';
import { jugerEntreesLMNP } from '../api/_lmnp_entrees.js';
import { configLue, testVraisPointage } from './aide-reglages-prives.js';
import { pointer, ACHAT_ANNULE } from '../robots/pointage.mjs';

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

testVraisPointage('D315 : payeur hors LMNP écrit avec sa source : classé, source dans la raison ; un autre payeur reste une question', () => {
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

testVraisPointage('D315 : rachat d’assurance-vie prouvé par l’avis d’opération rangé : pas une recette LMNP', () => {
  // référence du contrat : lue dans la règle privée (lot 52a)
  const contrat = configLue('pointage.json').entrees.horsLmnp.map((x) => /motif: (\d{26})sogec/.exec(x[0].re)).find(Boolean)[1];
  const a = credit(`VIR RECU 0000000000S / DE: SOGECAP / MOTIF: ${contrat}SOGEC / REF: ${contrat}SOGEC`, 1234.56, 'Société Générale', '2026-07-08'); // inventé
  const b = credit('VIR RECU 1111 / DE: SOGECAP / MOTIF: 99999999999999999999999999SOGEC', 500, 'Société Générale', '2026-07-09');
  const r = jugerEntreesLMNP({ entrees: [a, b], recettes: [], decisions: {} });
  const l = (x) => r.lignes.find((y) => y.cle === x.cle);
  assert.equal(l(a).statut, 'classée');
  assert.match(l(a).lib, /avis d'opération rangé/);
  assert.equal(l(b).statut, 'question', 'autre contrat : question');
});

test('D317 : achat rendu par le marchand au centime : débit sans pièce requise, crédit pas une recette ; sinon rien', () => {
  const d = (compte, date, montant, libelle, sens = 'debit') => ({ compte, date, montant, libelle, sens });
  const ops = [d('bunq principal', '2026-11-27', 48.99, 'IKEA CSC E COMM IKEA CSC E COMM PLAISIR, FR / 2026-11-27 F.S. Chelli'),
    d('bunq principal', '2026-11-28', 48.99, 'IKEA CSC E COMM IKEA CSC E COMM PLAISIR, FR / 2026-11-28 LE BALLU', 'credit'),
    d('Société Générale', '2026-02-07', 453.71, 'CARTE X2204 07/02 ADEO*LEROY MERLI'),
    d('Société Générale', '2026-02-09', 453.71, 'CARTE X2204 REMBT 08/02 ADEO*LEROY MERLI', 'credit'),
    d('bunq principal', '2026-11-28', 95.94, 'IKEA VILLIERS IKEA VILLIERS VILLIERS-SUR-, FR'),
    d('bunq principal', '2026-11-29', 15, 'IKEA VILLIERS IKEA VILLIERS VILLIERS-SUR-, FR / TRANSPORT BUS Refund', 'credit'),
    d('Société Générale', '2026-01-02', 30, 'CARTE X2204 02/01 BRICORAMA COURBE'),
    d('Société Générale', '2026-05-02', 30, 'CARTE X2204 REMBT 01/05 BRICORAMA COURBE', 'credit'),
    d('Société Générale', '2026-06-01', 700, 'VIR EUROPEEN EMIS LOGITEL / POUR: Autre Client'),
    d('Société Générale', '2026-06-10', 700, 'VIR INST RE 123 / DE: Autre Client', 'credit'),
    d('N26', '2026-06-01', 20, 'DECOR DISCOUNT / Mastercard'), d('N26', '2026-06-02', 20, 'DECOR DISCOUNT / Mastercard'),
    d('N26', '2026-06-05', 20, 'DECOR DISCOUNT / Mastercard', 'credit')];
  const r = pointer(ops, []);
  const q = (m, mt) => r.find((x) => x.libelle.includes(m) && x.montant === mt);
  assert.equal(q('IKEA CSC', 48.99).statut, 'sans facture');
  assert.equal(q('IKEA CSC', 48.99).raison, ACHAT_ANNULE);
  assert.ok(POINTAGE.reglesSourcees[ACHAT_ANNULE], 'règle sourcée');
  assert.equal(q('LEROY', 453.71).raison, ACHAT_ANNULE);
  assert.notEqual(q('IKEA VILLIERS', 95.94).raison, ACHAT_ANNULE, 'montant rendu différent : rien');
  assert.notEqual(q('BRICORAMA', 30).raison, ACHAT_ANNULE, 'plus de 60 jours : rien');
  assert.notEqual(q('Autre Client', 700).raison, ACHAT_ANNULE, 'virement : jamais un achat rendu');
  assert.ok(r.filter((x) => x.libelle.includes('DECOR')).every((x) => x.raison !== ACHAT_ANNULE), 'deux débits possibles : rien');
  assert.ok(q('IKEA CSC', 48.99).regleSource, 'source affichée au clic');
  const credits = ops.filter((o) => o.sens === 'credit').map((o) => credit(o.libelle, o.montant, o.compte, o.date));
  const e = jugerEntreesLMNP({ entrees: credits, recettes: [], decisions: {}, debits: r });
  const st = (m) => e.lignes.find((y) => y.libelle.includes(m));
  assert.equal(st('IKEA CSC').statut, 'classée');
  assert.equal(st('REMBT 08/02 ADEO').statut, 'classée');
  assert.equal(st('TRANSPORT BUS').statut, 'question');
});

test('D318 : facture rangée dans les charges communes LMNP = vaut pour le compte d’un bien ; un autre bien, non', () => {
  const d = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'debit' });
  const F = '116-Comptabilité & Fiscalité LMNP/LMNP26/Commun/2026-11-13 - Fideliance - Facture 00406300 forfait novembre - 12,00 € - Commun.pdf';
  const L = '116-Comptabilité & Fiscalité LMNP/LMNP26/Le Havre/2026-11-13 - Fideliance - Facture 00406301 - 12,00 € - Le Havre.pdf';
  const r = pointer([d('Crédit Agricole', '2026-11-20', 12, 'Prlv SAS Fideliance Serris / Lcl Fichier Prelvt 20.11.2026++chellisepa')], [F]);
  assert.equal(r[0].statut, 'justifié');
  assert.equal(r[0].justif, F);
  const r2 = pointer([d('Crédit Agricole', '2026-11-20', 12, 'Prlv SAS Fideliance Serris / Lcl Fichier Prelvt 20.11.2026++chellisepa')], [L]);
  assert.notEqual(r2[0].statut, 'justifié', 'facture d’un bien que ce compte ne paie pas : jamais');
  const O = '116-Comptabilité & Fiscalité LMNP/LMNP26/Commun/2026-11-19 - Orange - Facture box - 12,00 € - Commun.pdf';
  const r3 = pointer([d('Crédit Agricole', '2026-11-20', 12, 'Prlv SAS Fideliance Serris / Lcl Fichier Prelvt 20.11.2026++chellisepa')], [O]);
  assert.notEqual(r3[0].statut, 'justifié', 'papier Commun d’un autre fournisseur : jamais');
});

test('D319 : montant prélevé écrit dans le nom de la pièce qui porte la référence du débit = justifié ; autre montant ou date loin, non', () => {
  const d = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'debit' });
  const A = '116-Comptabilité & Fiscalité LMNP/LMNP26/Arles/2026-08 - Ohm Energie avoir electricite R260989950 - -12,00 EUR - prélevé le 14-09-2026 54,49 EUR - Arles.pdf';
  const lib = 'Ohm Energie Prelevement facture R260989950 du / FR7630004035';
  const r = pointer([d('bunq Courbevoie', '2026-09-17', 54.49, lib)], [A]);
  assert.equal(r[0].statut, 'justifié');
  assert.equal(r[0].justif, A);
  assert.notEqual(pointer([d('bunq Courbevoie', '2026-09-17', 54.5, lib)], [A])[0].statut, 'justifié', 'autre montant : jamais');
  assert.notEqual(pointer([d('bunq Courbevoie', '2026-09-30', 54.49, lib)], [A])[0].statut, 'justifié', 'plus de 7 jours : jamais');
  assert.notEqual(pointer([d('bunq Courbevoie', '2026-09-17', 54.49, 'Ohm Energie Prelevement facture R260989951')], [A])[0].statut, 'justifié', 'autre référence : jamais');
});

test('D319 (relecture) : débit avant la date prélevée, ou 2e débit de la même référence : jamais justifié', () => {
  const d = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'debit' });
  const A = '116-Comptabilité & Fiscalité LMNP/LMNP26/Arles/2026-08 - Ohm Energie avoir electricite R260989950 - -12,00 EUR - prélevé le 14-09-2026 54,49 EUR - Arles.pdf';
  const lib = 'Ohm Energie Prelevement facture R260989950 du / FR7630004035';
  assert.notEqual(pointer([d('bunq Courbevoie', '2026-09-13', 54.49, lib)], [A])[0].statut, 'justifié');
  const r = pointer([d('bunq Courbevoie', '2026-09-15', 54.49, lib), d('bunq Courbevoie', '2026-09-17', 54.49, lib)], [A]);
  assert.equal(r.filter((l) => l.statut === 'justifié').length, 1);
});
