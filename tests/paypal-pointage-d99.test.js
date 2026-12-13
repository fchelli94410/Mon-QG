// D99 (13/12/2026, demande de Franck « oui » 17 h 41 + coordinateur 17 h 54) : un prélèvement PayPal ne cite jamais le marchand.
// La facture du marchand (montant au centime, datée dans les 10 jours du paiement, rangée dans un bien payé par ce compte) le
// justifie si elle est la SEULE possible ; deux papiers possibles = question, jamais un choix au hasard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';

const op = (date, montant, libelle = 'Prlv Paypal Europe S.a.r.l. et Cie S. / 1047627745605/PAYPAL44X2224WJTYHA') => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });

test('D99 : prélèvement PayPal + facture du marchand seule possible = justifié', () => {
  const p = 'LMNP26/Arles/2026-04-02 - Boulanger - 2 TV 40 pouces - 337,32 € - Arles.pdf';
  const r = pointer([op('2026-04-07', 337.32)], [p], {})[0];
  assert.equal(r.statut, 'justifié');
  assert.equal(r.justif, p);
});

test('D99 : deux factures possibles du même montant = question avec un candidat, jamais justifié', () => {
  const r = pointer([op('2026-04-07', 50)], ['LMNP26/Arles/2026-04-02 - Boulanger - Lampe - 50,00 € - Arles.pdf', 'LMNP26/Arles/2026-04-03 - Darty - Bouilloire - 50,00 € - Arles.pdf'], {})[0];
  assert.equal(r.statut, 'à justifier');
  assert.match(r.question, /PayPal/);
  assert.ok(r.candidat);
});

test('D99 : facture hors des 10 jours du paiement = pas reliée', () => {
  const r = pointer([op('2026-04-30', 337.32)], ['LMNP26/Arles/2026-04-02 - Boulanger - 2 TV - 337,32 € - Arles.pdf'], {})[0];
  assert.equal(r.statut, 'à justifier');
  assert.equal(r.candidat || null, null);
});

test('D99 : un débit qui n’est pas PayPal garde la règle stricte (papier d’un autre fournisseur refusé)', () => {
  const r = pointer([op('2026-04-07', 337.32, 'CARTE DARTY ARLES')], ['LMNP26/Arles/2026-04-02 - Boulanger - 2 TV - 337,32 € - Arles.pdf'], {})[0];
  assert.notEqual(r.statut, 'justifié');
});

const B = 'LMNP26/Arles/2026-04-02 - Boulanger - Lampe - 50,00 € - Arles.pdf';
test('D99 relecture : deux prélèvements PayPal pour une seule facture = questions, aucun justifié', () => {
  const r = pointer([op('2026-04-07', 50), op('2026-04-08', 50)], [B], {});
  assert.ok(r.every((x) => x.statut !== 'justifié'));
});
test('D99 relecture : facture disputée par un débit carte au libellé neutre et un PayPal = pas justifiée par le PayPal', () => {
  const r = pointer([op('2026-04-03', 50, 'CARTE X4521 03/04'), op('2026-04-07', 50)], [B], {});
  assert.notEqual(r.find((x) => /paypal/i.test(x.libelle)).statut, 'justifié');
});
test('D99 relecture : contrat, relevé, échéancier, papier sans marchand connu, papier daté du mois seul = jamais justifié', () => {
  for (const p of ['LMNP26/Arles/2026-04-02 - Boulanger - Contrat - 50,00 € - Arles.pdf', 'LMNP26/Arles/2026-04-02 - Lampe chevet - 50,00 € - Arles.pdf', 'LMNP26/Arles/2026-04 - Boulanger - Lampe - 50,00 € - Arles.pdf']) {
    assert.notEqual(pointer([op('2026-04-07', 50)], [p], {})[0].statut, 'justifié', p);
  }
});
test('D99 relecture : « PAYPAL *MARCHAND » (marchand dans le libellé) garde la règle stricte', () => {
  const r = pointer([op('2026-04-07', 50, 'PAYPAL *LEBONCOIN 4029357733')], ['LMNP26/Arles/2026-04-02 - Amazon - Lampe - 50,00 € - Arles.pdf'], {})[0];
  assert.notEqual(r.statut, 'justifié');
});

test('D99 2e relecture : deux montants dans le nom, bon de commande, libellé PayPal qui cite une enseigne = jamais justifié', () => {
  for (const p of ['LMNP26/Arles/2026-04-02 - Boulanger - TV - 337,32 € - dont livraison 50,00 € - Arles.pdf', 'LMNP26/Arles/2026-04-02 - Boulanger - Confirmation de commande - 50,00 € - Arles.pdf']) {
    assert.notEqual(pointer([op('2026-04-07', 50)], [p], {})[0].statut, 'justifié', p);
  }
  assert.notEqual(pointer([op('2026-04-07', 50, 'PRLV PAYPAL EUROPE /AMAZON')], [B], {})[0].statut, 'justifié');
});
