import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFEC, controleFEC, comparerAvecOutil, montantCentimes } from '../api/_fec.js';

const EN = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise'];
const ligne = (j, n, cpt, lib, d, c, date = '20251231') => [j, 'J', n, date, cpt, lib, '', '', 'P' + n, date, 'ecr ' + n, d, c, '', '', date, '', ''].join('\t');
const fec = (lignes, sep = '\t') => [EN.join('\t'), ...lignes].join('\n').replaceAll('\t', sep);

test('montantCentimes : virgule, point, espaces, négatif, illisible', () => {
  assert.equal(montantCentimes('1 234,56'), 123456);
  assert.equal(montantCentimes('12.5'), 1250);
  assert.equal(montantCentimes(''), 0);
  assert.equal(montantCentimes('-0,01'), -1);
  assert.equal(montantCentimes('12,345'), null);
  assert.equal(montantCentimes('abc'), null);
});

test('FEC équilibré : totaux, résultat, 408100', () => {
  const t = fec([
    ligne('VT', 1, '706000', 'Loyers', '0,00', '1000,00'), ligne('VT', 1, '512000', 'Banque', '1000,00', '0,00'),
    ligne('AC', 2, '606300', 'Charges', '300,50', '0,00'), ligne('AC', 2, '408100', 'FNP', '0,00', '300,50'),
    ligne('OD', 3, '681120', 'Dotation', '200,00', '0,00'), ligne('OD', 3, '281300', 'Amort', '0,00', '200,00')
  ]);
  const r = parseFEC(t);
  assert.deepEqual(controleFEC(r), []);
  assert.equal(r.produits, 100000); assert.equal(r.chargesHorsAmort, 30050); assert.equal(r.amort, 20000);
  assert.equal(r.resultatComptable, 49950); assert.equal(r.resultatAvantAmort, 69950);
  assert.deepEqual(r.fnp, { debit: 0, credit: 30050, solde: 30050 });
});

test('séparateur barre verticale accepté', () => {
  const r = parseFEC(fec([ligne('VT', 1, '706000', 'L', '0', '10'), ligne('VT', 1, '512000', 'B', '10', '0')], '|'));
  assert.equal(r.equilibre.ok, true); assert.equal(r.lignes, 2);
});

test('écriture déséquilibrée signalée même si le total global équilibre', () => {
  const r = parseFEC(fec([ligne('VT', 1, '706000', 'L', '0', '10'), ligne('VT', 1, '512000', 'B', '9', '0'), ligne('VT', 2, '512000', 'B', '1', '0'), ligne('VT', 2, '706000', 'L', '0', '0')]));
  assert.equal(r.equilibre.ok, true);
  assert.ok(controleFEC(r).some((a) => a.code === 'fec_ecriture_desequilibree'));
});

test('déséquilibre global détecté, au centime', () => {
  const r = parseFEC(fec([ligne('VT', 1, '706000', 'L', '0', '10,00'), ligne('VT', 1, '512000', 'B', '9,99', '0')]));
  const a = controleFEC(r);
  assert.ok(a.some((x) => x.code === 'fec_desequilibre'));
});

test('montant illisible, compte illisible, colonnes manquantes, vide', () => {
  assert.ok(controleFEC(parseFEC(fec([ligne('VT', 1, '706000', 'L', '0', 'xx')]))).some((a) => a.code === 'fec_ligne_illisible'));
  assert.ok(controleFEC(parseFEC(fec([ligne('VT', 1, 'AB', 'L', '0', '1')]))).some((a) => a.code === 'fec_ligne_illisible'));
  assert.ok(controleFEC(parseFEC('JournalCode\tDebit\n1\t2')).some((a) => a.code === 'fec_illisible'));
  assert.ok(controleFEC(parseFEC('')).some((a) => a.code === 'fec_illisible'));
});

test('débit et crédit sur une même ligne signalés', () => {
  assert.ok(controleFEC(parseFEC(fec([ligne('VT', 1, '706000', 'L', '5', '5')]))).some((a) => a.code === 'fec_ligne_illisible'));
});

test('comparerAvecOutil : zéro écart exigé, un centime suffit', () => {
  const r = parseFEC(fec([ligne('OD', 3, '681120', 'D', '31574,87', '0'), ligne('OD', 3, '281300', 'A', '0', '31574,87')])); // inventé
  assert.deepEqual(comparerAvecOutil(r, { amort: 3157487 }), []);
  assert.equal(comparerAvecOutil(r, { amort: 3157500 }).length, 1);
});

test('propriété : FEC aléatoire équilibré, toute année, toujours ok et somme exacte', () => {
  let s = 20261203; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (let k = 0; k < 300; k++) {
    const an = 2026 + Math.floor(rnd() * 10); const L = []; let prod = 0, ch = 0, am = 0;
    for (let e = 1; e <= 1 + Math.floor(rnd() * 8); e++) {
      const c = Math.floor(rnd() * 500000); const type = Math.floor(rnd() * 3);
      const cpt = type === 0 ? '706000' : type === 1 ? '606300' : '681120';
      const v = (c / 100).toFixed(2).replace('.', ',');
      if (type === 0) { L.push(ligne('VT', e, cpt, 'x', '0', v, an + '1231'), ligne('VT', e, '512000', 'B', v, '0', an + '1231')); prod += c; }
      else { L.push(ligne('AC', e, cpt, 'x', v, '0', an + '1231'), ligne('AC', e, '512000', 'B', '0', v, an + '1231')); if (type === 1) ch += c; else am += c; }
    }
    const r = parseFEC(fec(L));
    assert.deepEqual(controleFEC(r), []);
    assert.equal(r.produits, prod); assert.equal(r.chargesHorsAmort, ch); assert.equal(r.amort, am);
  }
});

import { provisionsDepuisFEC } from '../api/_fec.js';
test('provisionsDepuisFEC : lit les 408 au crédit, ignore soldes nuls et autres comptes, aucun montant en dur', () => {
  const r = parseFEC(fec([
    ligne('AC', 1, '606300', 'x', '1128,00', '0'), ligne('AC', 1, '408100', 'FNP CAPEX BILAN 2025', '0', '1128,00'), // inventé
    ligne('AC', 2, '606300', 'x', '50,00', '0'), ligne('AC', 2, '408200', 'FNP Autre', '0', '50,00'),
    ligne('OD', 3, '408200', 'FNP Autre', '50,00', '0'), ligne('OD', 3, '512000', 'B', '0', '50,00')
  ]));
  const p = provisionsDepuisFEC(r, { an: 2025 });
  assert.equal(p.length, 1); assert.equal(p[0].montant, 1128); assert.equal(p[0].compte, '408100');
  assert.deepEqual(provisionsDepuisFEC(null), []);
});

import { genererFEC } from '../api/_fec.js';
test('genererFEC : relu par parseFEC, équilibré, 18 colonnes, refuse déséquilibre et hors exercice', () => {
  const ok = { journal: 'VT', num: 1, date: '2027-03-05', piece: 'F1', lib: 'Loyer', lignes: [{ compte: '512000', compteLib: 'Banque', debit: 123456, credit: 0 }, { compte: '706000', compteLib: 'Loyers', debit: 0, credit: 123456 }] };
  const g = genererFEC([ok, { ...ok, num: 2, lignes: [{ compte: '512000', debit: 1, credit: 0 }] }, { ...ok, num: 3, date: '2026-12-31' }], { an: 2027 });
  assert.equal(g.erreurs.length, 2);
  assert.ok(g.texte.split('\n')[0].split('\t').length === 18);
  const r = parseFEC(g.texte);
  assert.deepEqual(controleFEC(r), []);
  assert.equal(r.produits, 123456); assert.equal(r.lignes, 2);
  assert.ok(g.texte.includes('1234,56'));
});

import { fusionProvisions } from '../api/_fec.js';
test('fusionProvisions : garde le nom connu, ajoute l\'inconnu du FEC, ne perd pas une connue absente du FEC', () => {
  const fecP = [{ fournisseur: 'FACTURES NON PARVENUES', montant: 1128, compte: '408100' }, { fournisseur: 'FNP X', montant: 50, compte: '408200' }];
  const connues = [{ fournisseur: 'Fideliance', montant: 1128, compte: '408100' }, { fournisseur: 'Y', montant: 7, compte: '408300' }];
  const f = fusionProvisions(fecP, connues);
  assert.deepEqual(f.map((p) => p.fournisseur), ['Fideliance', 'FNP X', 'Y']);
  assert.deepEqual(fusionProvisions([], []), []);
});

import { comparerFEC } from '../api/_fec.js';
test('comparerFEC : arrondi à l\'euro toléré mais tracé, au-delà = anomalie, recettes/charges exactes', () => {
  const r = { amort: 3157487, produits: 6643543, chargesHorsAmort: 4657840 };
  const a = comparerFEC(r, { amort: 3157500, recettes: 6643543, charges: 4657840 }, { amort: 15 });
  assert.equal(a.ecarts.length, 0); assert.equal(a.arrondis.length, 1); assert.equal(a.arrondis[0].ecart, -13);
  assert.equal(comparerFEC(r, { amort: 3158500 }, { amort: 15 }).ecarts.length, 1);
  assert.equal(comparerFEC(r, { recettes: 6643542 }, {}).ecarts.length, 1);
  assert.equal(comparerFEC(r, { amort: 3157487 }, { amort: 15 }).arrondis.length, 0);
});
