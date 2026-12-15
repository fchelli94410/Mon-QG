// D247 : chaque loyer du registre relié au crédit lu qui l'a encaissé (versement d'un gérant = loyers − retenues).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rapprocherLoyers } from '../api/_compta_paiements.js';

const re = /plateformex|gerant y/;
const L = (id, bien, date, source, montant) => ({ id, bien, date, source, objet: 'loyer', montant });
const Cr = (date, euros, libelle = 'VIR RECU') => ({ date, montant: euros, sens: 'credit', libelle });

test('D247 : loyer payé direct = crédit du même montant ; sans crédit = pas relié ; un débit ne compte jamais', () => {
  const r = rapprocherLoyers({ an: 2031, retenu: re, loyers: [L('a', 'B1', '2031-03-05', 'Locataire', 85000), L('b', 'B1', '2031-04-05', 'Locataire', 85000)],
    credits: [Cr('2031-03-07', 850), { date: '2031-04-06', montant: 850, sens: 'debit', libelle: 'X' }] });
  assert.equal(r.get('a').comment, 'credit');
  assert.equal(r.has('b'), false);
});

test('D247 : réservation d’une plateforme = loyer − sa commission (même bien, 5 jours) = versement', () => {
  const r = rapprocherLoyers({ an: 2031, retenu: re, loyers: [L('a', 'B1', '2031-05-10', 'PlateformeX', 50000)],
    retenues: [{ bien: 'B1', date: '2031-05-10', fournisseur: 'PlateformeX', montant: 7500 }], credits: [Cr('2031-05-12', 425)] });
  assert.equal(r.get('a').comment, 'net');
});

test('D247 : relevé de gérance = loyers du mois de plusieurs biens − retenues = un seul versement ; chaque crédit sert une fois', () => {
  const r = rapprocherLoyers({ an: 2031, retenu: re, loyers: [L('a', 'B1', '2031-06', 'Gerant Y', 60000), L('b', 'B2', '2031-06', 'Gerant Y', 10000), L('c', 'B1', '2031-07', 'Gerant Y', 60000)],
    retenues: [{ bien: 'B1', date: '2031-06', fournisseur: 'Gerant Y', montant: 5000 }], credits: [Cr('2031-07-03', 650)] });
  assert.equal(r.get('a').comment, 'groupe');
  assert.equal(r.get('b').comment, 'groupe');
  assert.equal(r.has('c'), false, 'juillet sans versement lu');
});

test('D247 : plateforme qui verse par réservation : brut du mois − commissions du mois = somme des versements nommés du mois', () => {
  const r = rapprocherLoyers({ an: 2031, retenu: re, loyers: [L('a', 'B1', '2031-03', 'PlateformeX', 100000)],
    retenues: [{ bien: 'B1', date: '2031-03', fournisseur: 'PlateformeX', montant: 15000 }],
    credits: [Cr('2031-03-04', 300, 'PLATEFORMEX PAYOUT'), Cr('2031-03-20', 550, 'PLATEFORMEX PAYOUT'), Cr('2031-03-21', 550, 'AUTRE')] });
  assert.equal(r.get('a').comment, 'groupe');
  assert.equal(r.get('a').credits.length, 2);
});
