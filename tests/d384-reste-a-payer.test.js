// D384 (17/12/2026) : « reste à payer » recopié d'un ticket n'est pas un doute sur un paiement en espèces (Monoprix SM 04/09 corrigé par D383).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payeEnEspeces } from '../api/_compta_paiements.js';

const c = (remarque) => ({ remarque, justificatif: '113/3 - Factures/2026-09-04 - Monoprix Charenton - Ticket - 9,49 € - Saint-Maurice.pdf', objet: 'Consommables (ticket Monoprix Charenton)' });

test('D384 : « reste à payer 5,49, espèces » recopié du ticket ne bloque pas « payé en espèces »', () => {
  assert.equal(payeEnEspeces(c('payé en espèces (Franck 16/12 17 h 09), aucun débit attendu ; corrigé : ticket relu : reste à payer 5,49, espèces')), true);
});
test('D384 : « reste » seul reste un doute', () => {
  assert.equal(payeEnEspeces(c('payé en espèces ; reste dû 4 €')), false);
  assert.equal(payeEnEspeces(c('payé en espèces, reste à vérifier')), false);
  assert.equal(payeEnEspeces(c('pas payé en espèces')), false);
  assert.equal(payeEnEspeces(c('payé en espèces 20 €, reste à payer 30 €')), false); // relecture : vrai solde dû
  assert.equal(payeEnEspeces(c('réglé en liquide, il reste à payer le solde')), false);
});
