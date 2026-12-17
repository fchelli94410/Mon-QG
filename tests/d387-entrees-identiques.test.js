// D387 (17/12/2026) : entrées identiques le même jour sur le même compte (N26 7 × 1,39 € AMZNBusiness, LCL 4 × 8 €…) = de vrais
// mouvements distincts du relevé (D361), gardés un par un ; la réponse donnée pour la 1re couvre les suivantes au libellé identique,
// jamais une entrée au libellé différent, jamais en fusionnant les mouvements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerEntrees, cleEntree, cleLibelle } from '../api/_banque_entrees.js';

const op = (libelle, montant = 1.39) => ({ compte: 'N26', date: '2026-02-17', libelle, montant, sens: 'credit' });

test('D387 : la réponse de la 1re entrée identique couvre chaque occurrence réelle, gardée une à une', () => {
  const ops = Array.from({ length: 7 }, () => op('AMZNBusiness / Mastercard • Divers'));
  const k1 = cleEntree(ops[0], 1);
  const r = jugerEntrees({ memeReponse: true, operations: ops, decisions: { [k1]: 'perso : remboursement Amazon', [cleLibelle(k1)]: 'AMZNBusiness / Mastercard • Divers' } });
  const l = r.lignes;
  assert.equal(l.length, 7, 'aucun mouvement fusionné');
  assert.equal(new Set(l.map((x) => x.cle)).size, 7);
  assert.ok(l.every((x) => x.statut === 'décidée'), 'les 7 sont décidées');
  assert.match(l[3].raison, /perso : remboursement Amazon/);
  assert.equal(r.questions.length, 0);
});

test('D387 : libellé différent le même jour et même montant = encore une question ; sans réponse à la 1re = question', () => {
  const a = op('AMZNBusiness / Mastercard • Divers'), b = op('AMAZON EU SARL / Mastercard');
  const k1 = cleEntree(a, 1);
  const r = jugerEntrees({ memeReponse: true, operations: [a, b], decisions: { [k1]: 'perso', [cleLibelle(k1)]: a.libelle } });
  assert.equal(r.questions.length, 1);
  assert.equal(jugerEntrees({ operations: [a, op(a.libelle)], decisions: {} }).questions.length, 2);
  // la 1re a une réponse au libellé non gardé : la suivante n'en hérite pas
  assert.equal(jugerEntrees({ memeReponse: true, operations: [a, op(a.libelle)], decisions: { [k1]: 'perso' } }).questions.length, 2);
});

test('D387 : les sociétés gardent G1 (sans l’option, chaque entrée identique tranchée une par une)', () => {
  const a = op('Virement Sarl Xyz', 300), k1 = cleEntree(a, 1);
  assert.equal(jugerEntrees({ operations: [a, op(a.libelle, 300)], decisions: { [k1]: 'acompte', [cleLibelle(k1)]: a.libelle } }).questions.length, 1);
});
