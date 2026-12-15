// D247 : chaque loyer du registre relié au crédit lu qui l'a encaissé (versement d'un gérant = loyers − retenues).
// Relecture (2e agent, 4 GRAVE) : jamais le montant seul (payeur nommé dans le libellé, ou crédit unique sur le compte du bien) ;
// compte d'un autre bien refusé ; retenue prouvée seulement si déduite d'un versement relié.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rapprocherLoyers } from '../api/_compta_paiements.js';

const re = /plateformex|gerantyy/;
const biensDe = (c) => ({ 'CPT-B1': ['B1'], 'CPT-B2': ['B2'] })[c] || null; // « COMMUN » : compte non attitré
const L = (id, bien, date, source, montant) => ({ id, bien, date, source, objet: 'loyer', montant });
const Cr = (date, euros, libelle = 'VIR RECU', compte = 'CPT-B1') => ({ date, montant: euros, sens: 'credit', libelle, compte });
const T = (o) => rapprocherLoyers({ an: 2031, retenu: re, biensDe, ...o });

test('D247 : loyer direct = crédit unique sur le compte du bien ; sans crédit = pas relié ; un débit ne compte jamais', () => {
  const r = T({ loyers: [L('a', 'B1', '2031-03-05', 'Locataire', 85000), L('b', 'B1', '2031-04-05', 'Locataire', 85000)],
    credits: [Cr('2031-03-07', 850), { date: '2031-04-06', montant: 850, sens: 'debit', libelle: 'X', compte: 'CPT-B1' }] });
  assert.equal(r.get('a').comment, 'credit');
  assert.equal(r.has('b'), false);
});

test('BLOQUANT D247 : jamais le montant seul (compte commun, compte d’un autre bien, payeur absent du libellé, deux candidats)', () => {
  assert.equal(T({ loyers: [L('a', 'B1', '2031-03-05', 'Locataire', 65000)], credits: [Cr('2031-03-06', 650, 'REMBT PERSO', 'COMMUN')] }).size, 0, 'compte commun');
  assert.equal(T({ loyers: [L('a', 'B1', '2031-03-05', 'Locataire', 65000)], credits: [Cr('2031-03-06', 650, 'VIR', 'CPT-B2')] }).size, 0, 'autre bien');
  assert.equal(T({ loyers: [L('a', 'B1', '2031-03-05', 'Locataire', 65000)], credits: [Cr('2031-03-06', 650), Cr('2031-03-09', 650)] }).size, 0, 'deux candidats');
  assert.equal(T({ loyers: [L('a', 'B1', '2031-03-05', 'PlateformeX', 65000)], credits: [Cr('2031-03-06', 650, 'AUTRE', 'COMMUN')] }).size, 0, 'payeur absent');
  assert.equal(T({ loyers: [L('a', 'B1', '2031-03-05', 'PlateformeX', 65000)], credits: [Cr('2031-03-06', 650, 'PLATEFORMEX PAYOUT', 'COMMUN')] }).size, 1, 'payeur nommé, compte commun');
});

test('D247 : réservation = loyer − sa commission (même bien, 5 jours) = versement nommé ; la retenue est prouvée', () => {
  const r = T({ loyers: [L('a', 'B1', '2031-05-10', 'PlateformeX', 50000)],
    retenues: [{ id: 'r1', bien: 'B1', date: '2031-05-10', fournisseur: 'PlateformeX', montant: 7500 }], credits: [Cr('2031-05-12', 425, 'PLATEFORMEX')] });
  assert.equal(r.get('a').comment, 'net');
  assert.deepEqual([...r.retenuesPrises], ['r1']);
});

test('BLOQUANT D247 : versement net absent = loyer et retenue non prouvés ; versé brut = retenue non prouvée', () => {
  const ret = [{ id: 'r1', bien: 'B1', date: '2031-05-10', fournisseur: 'PlateformeX', montant: 7500 }];
  const r = T({ loyers: [L('a', 'B1', '2031-05-10', 'PlateformeX', 50000)], retenues: ret, credits: [] });
  assert.equal(r.size, 0); assert.equal(r.retenuesPrises.size, 0);
  const b = T({ loyers: [L('a', 'B1', '2031-05-10', 'PlateformeX', 50000)], retenues: ret, credits: [Cr('2031-05-12', 500, 'PLATEFORMEX')] });
  assert.equal(b.get('a').comment, 'credit'); assert.equal(b.retenuesPrises.size, 0);
});

test('D247 : relevé de gérance = loyers du mois de plusieurs biens − retenues = un seul versement ; chaque crédit sert une fois', () => {
  const r = T({ loyers: [L('a', 'B1', '2031-06', 'Gerantyy', 60000), L('b', 'B2', '2031-06', 'Gerantyy', 10000), L('c', 'B1', '2031-07', 'Gerantyy', 60000)],
    retenues: [{ id: 'r1', bien: 'B1', date: '2031-06', fournisseur: 'Gerantyy', montant: 5000 }], credits: [Cr('2031-07-03', 650, 'GERANTYY CRG', 'COMMUN')] });
  assert.equal(r.get('a').comment, 'groupe');
  assert.equal(r.get('b').comment, 'groupe');
  assert.equal(r.has('c'), false, 'juillet sans versement lu');
});

test('D247 : plateforme qui verse par réservation : brut du mois − commissions du mois = somme des versements nommés du mois', () => {
  const r = T({ loyers: [L('a', 'B1', '2031-03', 'PlateformeX', 100000)],
    retenues: [{ id: 'r1', bien: 'B1', date: '2031-03', fournisseur: 'PlateformeX', montant: 15000 }],
    credits: [Cr('2031-03-04', 300, 'PLATEFORMEX PAYOUT'), Cr('2031-03-20', 550, 'PLATEFORMEX PAYOUT'), Cr('2031-03-21', 550, 'AUTRE')] });
  assert.equal(r.get('a').comment, 'groupe');
  assert.equal(r.get('a').credits.length, 2);
});
