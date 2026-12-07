// 06/12 (COL9, banque LMNP) : robots/pointage.mjs rapprochait déjà 2 ou 3 papiers d'un même débit, pas l'inverse :
// 1 papier pour plusieurs débits (facture payée en 3 fois, appel de fonds réglé en 2 prélèvements). Un même papier ne justifie
// jamais plus que son montant ; ce qui dépasse reste « à justifier ». Aucun relevé LMNP réel dans tests/donnees : cas écrits ici,
// sur le modèle des libellés et des noms de justificatifs du pointage (tests/pointage.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';
import { unPapierPlusieursDebits } from '../robots/pointage_plusieurs.mjs';
import { lireEcheancier, papierCouvrant } from '../api/_rapprochement.js';

const d = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'debit' });
const statut = (r, date) => r.find((x) => x.date === date);

test('facture payée en 3 fois : les 3 débits justifiés par la même facture, le 4e reste à justifier', () => {
  const justifs = ['LMNP26/Arles/2026-03-02 - Martin Renov - Facture travaux salle de bain - 900,00 € - Arles.pdf'];
  const ops = [d('bunq Arles', '2026-03-05', 300, 'MARTIN RENOV / FR76 echeance 1'), d('bunq Arles', '2026-04-05', 300, 'MARTIN RENOV / FR76 echeance 2'),
    d('bunq Arles', '2026-05-05', 300, 'MARTIN RENOV / FR76 echeance 3'), d('bunq Arles', '2026-06-05', 300, 'MARTIN RENOV / FR76 echeance 4')];
  const r = pointer(ops, justifs, {});
  for (const j of ['2026-03-05', '2026-04-05', '2026-05-05']) {
    assert.equal(statut(r, j).statut, 'justifié', j);
    assert.equal(statut(r, j).justif, justifs[0]);
    assert.equal(statut(r, j).approx, undefined, 'V5 fin : somme exacte au centime (3 × 300 = 900) = règle exacte, plus « approx »');
    assert.equal(statut(r, j).plusieursDebits.length, 3);
  }
  assert.equal(statut(r, '2026-06-05').statut, 'à justifier', '900 € déjà couverts : le 4e débit de 300 € dépasse la facture');
});

test('appel de fonds réglé en 2 prélèvements de montants différents (somme exacte)', () => {
  const justifs = ['LMNP26/Courbevoie/2026-01-08 - Lumiere Copro - Appel de fonds travaux - 1 250,00 € - Courbevoie.pdf'];
  const ops = [d('Crédit Agricole', '2026-01-15', 700, 'PRLV SEPA LUMIERE COPRO / appel travaux'), d('Crédit Agricole', '2026-02-15', 550, 'PRLV SEPA LUMIERE COPRO / appel travaux')];
  const r = pointer(ops, justifs, {});
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié']);
  assert.deepEqual(r[0].plusieursDebits, r[1].plusieursDebits);
});

test('paiement en plusieurs fois pas encore fini : 2 échéances égales vues sur 3, question sans le nombre de fois lu ; vert s’il est lu', () => {
  const justifs = ['LMNP26/Arles/2026-10-20 - Martin Renov - Facture cuisine - 1 500,00 € - Arles.pdf'];
  const ops = [d('bunq Arles', '2026-11-05', 500, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-12-05', 500, 'MARTIN RENOV / FR76')];
  // relecture du 07/12 (G1) : « 3 fois » n'est que deviné (1 500 = 3 × 500) : question avec le reste dû, la facture en candidat
  const r = pointer(ops, justifs, {});
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier']);
  assert.equal(r[0].candidat, justifs[0]);
  assert.equal(r[0].question, 'paiement en plusieurs fois ? reste dû 500,00 €');
  assert.deepEqual([r[0].paye, r[0].total, r[0].resteDu], [1000, 1500, 500]);
  // le nombre de fois lu dans le TEXTE d'un échéancier (« payable en 3 fois ») : 2/3 justifié, reste dû dit. Relecture F-3 : un
  // papier nommé « Echeancier » (seuls les contrats et échéanciers sont lus, api/_echeanciers.js › papierCouvrant), texte lu
  const ech = ['LMNP26/Arles/2026-10-20 - Martin Renov - Echeancier cuisine - 1 500,00 € - Arles.pdf'];
  assert.ok(papierCouvrant(ech[0].split('/').pop()));
  const lu = pointer(ops, ech, {}, { echeanciers: { [ech[0]]: lireEcheancier('Cuisine payable en 3 fois sans frais') } });
  assert.deepEqual(lu.map((x) => x.statut), ['justifié', 'justifié']);
  assert.equal(lu[0].echeances, '2/3');
  assert.equal(lu[0].approx, undefined);
  assert.deepEqual([lu[0].paye, lu[0].total, lu[0].resteDu], [1000, 1500, 500]);
  assert.equal(lu[1].raison, 'paiement en 3 fois (lu dans le papier) : 1000,00 € payés sur 1500,00 € du papier, reste dû 500,00 €');
  // nombre lu différent de celui deviné (« en 6 fois » de 250 €) : pas d'échéances de 500 €
  assert.deepEqual(pointer(ops, ech, {}, { echeanciers: { [ech[0]]: lireEcheancier('Cuisine payable en 6 fois sans frais') } }).map((x) => x.statut), ['à justifier', 'à justifier']);
  // plus d'échéances que la facture n'en contient : la facture ne couvre que son montant (k = n = 3 : somme exacte)
  const trop = pointer([...ops, d('bunq Arles', '2026-12-06', 500, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-12-07', 500, 'MARTIN RENOV / FR76')], justifs, {});
  assert.equal(trop.filter((x) => x.statut === 'justifié').length, 3);
  assert.equal(trop.filter((x) => x.statut === 'à justifier').length, 1);
});

test('relecture du 07/12 (G1) : n deviné jamais vert : facture de 1 200 € et 2 virements de 100 €, facture annuelle de 600 € et abonnement de 50 €', () => {
  const f1 = 'LMNP26/Arles/2026-03-01 - Martin Renov - Facture - 1 200,00 € - Arles.pdf';
  const r1 = pointer([d('bunq Arles', '2026-03-05', 100, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-04-05', 100, 'MARTIN RENOV / FR76')], [f1], {});
  assert.deepEqual(r1.map((x) => x.statut), ['à justifier', 'à justifier']);
  assert.equal(r1[0].question, 'paiement en plusieurs fois ? reste dû 1000,00 €');
  assert.equal(r1[0].candidat, f1);
  const f2 = 'LMNP26/Arles/2026-01-02 - Martin Renov - Facture annuelle - 600,00 € - Arles.pdf';
  const r2 = pointer([d('bunq Arles', '2026-01-05', 50, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-02-05', 50, 'MARTIN RENOV / FR76')], [f2], {});
  assert.deepEqual(r2.map((x) => x.statut), ['à justifier', 'à justifier']);
  assert.match(r2[1].question, /reste dû 500,00 €/);
});

test('relecture du 07/12 (G1) : une ligne justifiée par ce chemin perd la question et le candidat qu’elle avait', () => {
  const f = 'LMNP26/Arles/2026-03-02 - Martin Renov - Echeancier - 600,00 € - Arles.pdf';
  const autre = 'LMNP26/Arles/2026-02-01 - Martin Renov - Devis - Arles.pdf';
  const lignes = ['2026-03-05', '2026-04-05'].map((date) => ({ compte: 'bunq Arles', date, montant: 300, libelle: 'MARTIN RENOV / FR76', sens: 'debit', cle: `bunq Arles|${date}|300,00`, statut: 'à justifier', question: 'ancienne question', candidat: autre }));
  const r = unPapierPlusieursDebits(lignes, [f], { echeanciers: { [f]: lireEcheancier('Règlement en 2 fois') } });
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié']);
  assert.equal(r[0].question, undefined);
  assert.equal(r[0].candidat, undefined);
});

test('sans doublon : un papier déjà pris pour un débit (montant exact) ne sert pas à d’autres débits', () => {
  const justifs = ['LMNP26/Arles/2026-03-02 - Martin Renov - Facture - 600,00 € - Arles.pdf'];
  const ops = [d('bunq Arles', '2026-03-04', 600, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-03-20', 300, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-04-20', 300, 'MARTIN RENOV / FR76')];
  const r = pointer(ops, justifs, {});
  assert.equal(statut(r, '2026-03-04').statut, 'justifié');
  assert.equal(statut(r, '2026-03-20').statut, 'à justifier', 'la facture de 600 € a déjà justifié 600 €');
  assert.equal(statut(r, '2026-04-20').statut, 'à justifier');
});

test('sans doublon : un papier déjà servi et son double (.pdf et .msg du même papier) ne servent plus', () => {
  const justifs = ['LMNP26/Arles/2026-03-02 - Martin Renov - Facture - 900,00 € - Arles.pdf', 'LMNP26/Arles/2026-03-02 - Martin Renov - Facture - 900,00 € - Arles.msg'];
  const ops = [d('bunq Arles', '2026-03-04', 900, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-03-20', 300, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-04-20', 300, 'MARTIN RENOV / FR76'), d('bunq Arles', '2026-05-20', 300, 'MARTIN RENOV / FR76')];
  const r = pointer(ops, justifs, {});
  assert.equal(statut(r, '2026-03-04').statut, 'justifié');
  for (const j of ['2026-03-20', '2026-04-20', '2026-05-20']) assert.equal(statut(r, j).statut, 'à justifier', `${j} : le .msg est le double de la facture déjà servie`);
});

test('garde-fous : autre fournisseur, autre bien, ou débits trop éloignés = rien rapproché', () => {
  const justifs = ['LMNP26/Arles/2026-03-02 - Martin Renov - Facture - 900,00 € - Arles.pdf'];
  const autreFournisseur = pointer([d('bunq Arles', '2026-03-05', 450, 'DURAND PLOMBERIE'), d('bunq Arles', '2026-03-20', 450, 'DURAND PLOMBERIE')], justifs, {});
  assert.deepEqual(autreFournisseur.map((x) => x.statut), ['à justifier', 'à justifier'], 'le nom de ville (dossier du bien) n’est pas un fournisseur');
  const autreBien = pointer([d('bunq LeHavre', '2026-03-05', 450, 'MARTIN RENOV'), d('bunq LeHavre', '2026-03-20', 450, 'MARTIN RENOV')], justifs, {});
  assert.deepEqual(autreBien.map((x) => x.statut), ['à justifier', 'à justifier'], 'facture d’Arles, débits du compte du Havre');
  const loin = pointer([d('bunq Arles', '2026-03-05', 450, 'MARTIN RENOV'), d('bunq Arles', '2026-09-05', 450, 'MARTIN RENOV')], justifs, {});
  assert.deepEqual(loin.map((x) => x.statut), ['à justifier', 'à justifier'], '6 mois entre les deux débits : somme par hasard');
});

test('les cas déjà connus ne bougent pas : 1 papier = 1 débit, et un avoir ne justifie rien', () => {
  const r = pointer([d('bunq Arles', '2026-03-05', 450, 'MARTIN RENOV'), d('bunq Arles', '2026-03-20', 450, 'MARTIN RENOV')], ['LMNP26/Arles/2026-03-02 - Martin Renov - avoir - 900,00 € - Arles.pdf'], {});
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier']);
});
