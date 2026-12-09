import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-comptes.js');
const ui = globalThis.ComptaUI;
const comptes = globalThis.ComptaVues.comptes;
const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// Extraits minimaux de la forme réelle d'etat_lmnp / etat_gestion (valeurs fictives).
const LMNP = {
  annee: 2031, calcule_le: '2031-12-09T03:00:00.000Z',
  manquants: [
    { periode: '2031-01', debits: [{ cle: 'A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: '', compte: 'Banque A' }, { cle: 'B|2031-01-12|100', date: '2031-01-12', montant: 100, libelle: 'Prlv Syndic / Appel 1', compte: 'Banque B' }] },
    { periode: '2031-03', debits: [{ cle: 'C|2031-03-02|500', date: '2031-03-02', montant: 500, libelle: ' / Ref 1', compte: 'Banque B' }] },
    { periode: '2031', debits: [] },
  ],
  banque: {
    total: 40, parStatut: { 'justifié': 10, 'décidé': 5, 'sans facture': 22, 'à justifier': 3 },
    enRetard: [{ cle: 'A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: 'Assurance habitation / x', statut: 'à justifier', compte: 'Banque A' }],
    moisManquants: ['2031-02', '2031-10'],
    comptesManquants: [{ compte: 'Banque C', mois: ['2031-02'] }, { compte: 'Banque D', mois: ['2031-10'], partiels: { '2031-10': { lu: [['2031-10-01', '2031-10-26']], manque: [['2031-10-27', '2031-10-31']] } } }],
    nonLus: [{ compte: 'Banque C', nom: 'r1.pdf' }, { compte: 'Banque C', nom: 'r2.pdf' }, { compte: 'Banque E', nom: 'r3.pdf' }],
    etat: 'contrôle impossible',
    entrees: { total: 30, classees: 20, questions: [{ date: '2031-01-02', montant: 217.33, libelle: 'Virement' }, { date: '2031-02-02', montant: 10, libelle: 'Virement' }] },
  },
};
const FCI = {
  annee: 2031,
  banque: {
    total: 20, parStatut: { 'justifié': 2, 'décidé': 1, 'sans facture': 12, 'à justifier': 5 },
    moisManquants: [], comptesManquants: [], etat: 'bloquant',
    aJustifier: [
      { date: '2031-01-05', montant: 46.14, libelle: 'Prlv Assureur / contrat', compte: '512001', sens: 'debit' },
      { date: '2031-01-06', montant: 799, libelle: 'Virement Web X / Y', compte: '512001', sens: 'debit' },
      { date: '2031-02-06', montant: 799, libelle: 'Virement Web X / Y', compte: '512001', sens: 'debit' },
      { date: '2031-08-10', montant: 2409.6, libelle: 'Virement Web Fournisseur', compte: '512001', sens: 'debit' },
      { date: '2031-09-01', montant: 1, libelle: 'Frais', compte: '512001', sens: 'debit' },
      { date: '2031-09-02', montant: 999, libelle: 'Entrée', compte: '512001', sens: 'credit' },
    ],
    entrees: { total: 58, classees: 33, questions: [{ date: '2031-01-09', montant: 12.23, libelle: 'Ristourne' }] },
    generique: { mois: { '2031-01': { couvert: true }, '2031-02': { couvert: true }, '2031-04': { couvert: true }, '2031-08': { couvert: true }, '2031-09': { couvert: true }, '2031-12': { couvert: false } } },
  },
};
const PERSO = {
  annee: 2031,
  banque: { total: 690, parStatut: { 'justifié': 0, 'décidé': 83, 'sans facture': 607, 'à justifier': 0 }, moisManquants: ['2031-02'], comptesManquants: [{ compte: 'Banque N', mois: ['2031-01', '2031-02', '2031-03'] }], nonLus: [], aJustifier: [], voirLmnp: { total: 258, aJustifier: 75, enRetard: 68 }, etat: 'contrôle impossible' },
};

test('location meublée : grille, phrase des relevés manquants, lignes à justifier lues dans manquants[].debits', () => {
  const h = comptes({ id: 'lmnp', nom: 'L' }, LMNP, ui), t = texte(h);
  assert.match(t, /Relevés 2031/);
  assert.match(t, /contrôle impossible/);
  assert.match(t, /févr\. manque Banque C/);
  assert.match(t, /janv\. 2 à justifier/);
  assert.match(t, /oct\. manque Banque D/);
  assert.match(t, /déc\. à venir/);
  assert.match(t, /Il manque des relevés : Banque C \(févr\.\) ; Banque D \(du 27\/10 au 31\/10\)\./);
  assert.match(t, /3 relevés mal lus : Banque C \(2\), Banque E\./);
  assert.match(t, /3 lignes du relevé/);
  assert.match(t, /somme des 3 lignes −615,88 €/);
  assert.match(t, /Assurance habitation/, 'libellé vide repris de la même ligne (même clé) dans enRetard');
  assert.match(t, /Ref 1/, 'libellé commençant par « / » : premier morceau non vide');
  assert.match(t, /Dire ce que sont 2 entrées d’argent/);
  assert.match(t, /Toutes les lignes 40/);
  assert.match(t, /pas besoin de facture \(règle\) 22/);
});

test('société : couleur par mois depuis aJustifier et generique.mois, 4 plus grosses, crédits ignorés', () => {
  const h = comptes({ id: 'fci', nom: 'S' }, FCI, ui), t = texte(h);
  assert.match(t, /tous lus, 5 mois/);
  assert.match(h, /<div class="mo g">déc\.<small>/);
  assert.match(h, /<div class="mo v">avr\.<small>rien à justifier/);
  assert.match(h, /<div class="mo o">janv\.<small>2 à justifier/);
  assert.match(t, /5 lignes du relevé les 4 plus grosses/);
  assert.ok(!/Frais 01\/09/.test(t.split('somme des')[0]), 'la plus petite ligne n’est pas dans les 4 plus grosses');
  assert.match(t, /somme des 5 lignes −4 054,74 €/);
  assert.ok(!/999,00/.test(t), 'une entrée (crédit) n’est pas un débit à justifier');
  assert.match(t, /58 entrées lues, 33 classées/);
  assert.match(t, /Dépenses à justifier par mois/);
});

test('perso : débits traités avec la location meublée, barre par statut', () => {
  const t = texte(comptes({ id: 'perso', nom: 'P' }, PERSO, ui));
  assert.match(t, /75 débits perso à justifier/);
  assert.match(t, /sur 258 lignes/);
  assert.match(t, /Il manque des relevés : Banque N \(janv\. à mars\)\./);
  assert.match(t, /décidées 83/);
  assert.ok(!/lignes du relevé/.test(t), 'aucune ligne à justifier : pas de carte');
});

test('données vides ou partielles : rien ne plante, rien d’inventé', () => {
  for (const d of [{}, null, { banque: {} }, { banque: { aJustifier: [['2031-01-06', 249]], total: 2 } }, { banque: { entrees: {}, parStatut: {} } }]) {
    const h = comptes({ id: 'x', nom: 'X' }, d, ui);
    assert.equal(typeof h, 'string');
    assert.ok(h.length > 0);
    assert.ok(!/NaN|undefined/.test(h), h);
  }
  assert.match(texte(comptes({ id: 'x' }, {}, ui)), /Aucune donnée de banque reçue/);
});

test('texte venu des données échappé', () => {
  const d = { annee: 2031, banque: { etat: '<b>x</b>', comptesManquants: [{ compte: '<i>c</i>', mois: ['2031-01'] }], moisManquants: ['2031-01'], aJustifier: [{ date: '2031-01-01', montant: 1, libelle: '<script>', compte: '<u>' }] } };
  const h = comptes({ id: 'x' }, d, ui);
  assert.ok(!/<script>|<i>c<\/i>|<b>x<\/b>|<u>/.test(h));
});

test('lignes mal lues : montant marqué « à vérifier » et compté à part ; relevé non couvert d’un mois fini = « relevé manquant »', () => {
  const d = { annee: 2026, calcule_le: '2026-12-09T10:00:00Z', banque: { moisManquants: [], comptesManquants: [], aJustifier: [{ cle: 'k1', date: '2026-11-02', montant: 10, libelle: 'X' }, { cle: 'k2', date: '2026-11-03', montant: 5, libelle: 'Y' }], enRetard: [{ cle: 'k1', date: '2026-11-02', montant: 10, question: 'ligne du relevé mal lue' }], generique: { mois: { '2026-11': { couvert: false }, '2026-12': { couvert: false } } } } };
  const t = texte(comptes({ id: 'x', nom: 'X' }, d, ui));
  assert.match(t, /Ligne mal lue/);
  assert.match(t, /dont 1 ligne mal lue : montant à vérifier sur le relevé −10,00 €/);
  assert.match(t, /nov\. 2 à justifier · relevé manquant/);
  assert.match(t, /déc\. en cours/);
  assert.doesNotMatch(t, /tous lus/);
});
