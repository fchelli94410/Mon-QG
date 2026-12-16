// D374 (16/12/2026, Franck : « facture en dollars??? ») : (1) un signe seul ($, £, ฿) à côté d'un nombre sans centimes n'est pas
// un montant (code postal « $ 91100 » lu par l'OCR) ; (2) la devise écrite dans le nom du fichier passe avant celle du contrôle.
// Noms, montants et fournisseurs fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { lireDevise } = await import('../api/_facture_controle.js');
const { jugerDebitsSociete } = await import('../api/_banque_societe.js');

test('BLOQUANT D374 : « $ 91100 Ville » (OCR d\'une adresse) n\'est pas un montant en dollars ; « $12.80 » et « 45 USD » le sont', () => {
  assert.equal(lireDevise('Relevé de factures en EURO\n$ 91100 Uneville\nFactures prélevées 86,00\nTOTAL 86,00').devise, null);
  assert.deepEqual([lireDevise('Total $12.80\nAmount paid $12.80').devise, lireDevise('Amount paid $12.80').montant], ['USD', 12.8]);
  assert.equal(lireDevise('Total 45 USD').devise, 'USD');
  assert.equal(lireDevise('Total 4214 THB').devise, 'THB');
});

test('BLOQUANT D374 : devise du nom du fichier (THB) plus forte que le contrôle (USD) ; nom muet = contrôle gardé', () => {
  const fichiers = [{ id: 'a1', nom: '2031-05-25 - Boutique X - 4214 THB - SOC.pdf' }, { id: 'b2', nom: '2031-05-26 - Outil Y - SOC.pdf' }];
  const controles = [{ id: 'a1', devise: 'USD', montant_devise: 20172, societe: 'soc' }, { id: 'b2', devise: 'USD', montant_devise: 12.8, societe: 'soc' }];
  const r = jugerDebitsSociete({ operations: [], fichiers, controles, an: 2031 });
  const de = (/** @type {RegExp} */ re) => (r.facturesDevise || []).find((x) => re.test(x.fichier));
  assert.deepEqual([de(/Boutique X/).devise, de(/Boutique X/).montant], ['THB', 4214]);
  assert.equal(de(/Outil Y/).devise, 'USD');
});

test('BLOQUANT D374 : règles de la configuration : chèque du don (dette fin d\'année) en 401, prélèvement du cabinet comptable en 622600', async () => {
  const { classerOperations } = await import('../api/_releves.js');
  const { readFileSync } = await import('node:fs');
  const cfg = (/** @type {string} */ n) => JSON.parse(readFileSync(new URL(`../config/${n}.json`, import.meta.url), 'utf8')).releves.regles;
  const op = (/** @type {string} */ libelle) => [{ date: '2026-01-12', libelle, montant: 100, sens: 'debit' }];
  assert.equal(classerOperations(op('Chèque 3728878'), cfg('chelsy'), { banque: '512000' }).operations[0].debit, '401');
  assert.equal(classerOperations(op('Chèque 3728879'), cfg('chelsy'), { banque: '512000' }).aClasser.length, 1);
  assert.equal(classerOperations(op('Prlv SAS Fideliance Serris / Lcl Fichier Prelvt'), cfg('fci'), { banque: '512001' }).operations[0].debit, '622600');
});
