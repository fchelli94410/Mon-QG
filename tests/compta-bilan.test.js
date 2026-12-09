// Onglet « Bilan » de l'écran Compta v4 (public/compta-bilan.js) : extraits réduits des réponses etat_lmnp / etat_gestion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// Le dossier est en modules ES : les fichiers de public/ s'enregistrent sur globalThis (comme dans le navigateur).
require('../public/compta-ui.js');
require('../public/compta-bilan.js');
require('../public/compta-comptable.js'); // D57 : années passées et pièces de la déclaration dans Bilan comptable
const ui = globalThis.ComptaUI;
const bilan = globalThis.ComptaVues.bilan;
const comptable = globalThis.ComptaVues.comptable;

const LMNP = {
  annee: 2026,
  manquants: [{ periode: '2026-01', debits: [{ date: '2026-01-08', montant: 15.88 }, { date: '2026-01-20', montant: 100 }] }, { periode: '2026-03', debits: [{ date: '2026-03-02', montant: 50 }] }],
  banque: {
    total: 20, parStatut: { justifié: 5, décidé: 2, 'sans facture': 10, 'à justifier': 3 },
    enRetard: [{ date: '2026-01-20', montant: 100, question: 'relevé : ligne mal lue, à relire' }],
    moisManquants: ['2026-01'], comptesManquants: [{ compte: 'BANQUE-X', mois: ['2026-01'] }],
    etat: 'contrôle impossible', raison: 'relevé de janvier manquant',
    entrees: { total: 7, classees: 4, questions: [{ date: '2026-01-02', montant: 200 }, { date: '2026-02-02', montant: 10.5 }] }
  }
};
const FCI = {
  annee: 2026, calcule_le: '2027-01-05T09:00:00Z', // décembre fini : son relevé non couvert est « manquant » (en cours avant)
  banque: {
    total: 9, parStatut: { justifié: 1, décidé: 0, 'sans facture': 6, 'à justifier': 2 }, enRetard: [], moisManquants: [],
    aJustifier: [{ date: '2026-02-05', montant: 46.14 }, { date: '2026-11-03', montant: 10 }],
    generique: { mois: { '2026-01': { couvert: true, total: 3 }, '2026-02': { couvert: true, total: 4 }, '2026-11': { couvert: true, total: 7, recents: 3 }, '2026-12': { couvert: false, nonCouverts: ['512001'], total: 0 } } },
    entrees: { total: 3, classees: 2, questions: [{ date: '2026-01-09', montant: 12.23 }] }
  }
};
const PERSO = {
  annee: 2026,
  chiffres_a_relire: [{ an: 2021, libelle: 'Salaires', montant: 4420 }, { an: 2022, libelle: 'Salaires', montant: 5000 }],
  banque: { total: 4, parStatut: { justifié: 0, décidé: 1, 'sans facture': 3, 'à justifier': 0 }, aJustifier: [], moisManquants: ['2026-01', '2026-02'] }
};
const CHELSY_RESUME = { banque: { total: 3, parStatut: { justifié: 1, 'à justifier': 2 }, aJustifier: [['2026-01-06', 249], ['2026-02-06', 249]], moisManquants: ['2026-09'], entrees: { total: 2, classees: 1, questions: [['2026-01-09', 3000, 'X']] } } };
const E = (id) => ({ id, nom: id });

test('Location meublée : mois, lignes, mal lue, entrées, pièces', () => {
  const h = bilan(E('lmnp'), LMNP, ui);
  assert.match(h, /Provisoire/);
  assert.match(h, /Résultats 2026 en construction/);
  assert.match(h, /165,88 €/); // somme des 3 débits sans papier
  assert.match(h, /2 à justifier, dont 1 mal lue/);
  assert.match(h, /relevés incomplets · manque BANQUE-X/);
  assert.match(h, /Toutes les lignes/);
  assert.match(h, /\+210,50 €/); // entrées à expliquer
  assert.match(comptable(E('lmnp'), LMNP, ui), /data-action="pieces"/); assert.doesNotMatch(h, /data-action="pieces"/);
  assert.match(h, /Résultat 2026<\/span><b style="color:#6B7280">incomplet/);
  assert.match(h, /contrôle impossible/);
});

test('FCI : 3 mois visibles puis « Voir les N mois », relevé manquant = incomplet', () => {
  const h = bilan(E('fci'), FCI, ui);
  assert.match(h, /Voir les 12 mois/);
  const avant = h.split('<details>')[0];
  assert.match(avant, /Déc\./);
  assert.match(avant, /Nov\./);
  assert.match(avant, /relevé manquant \(512001\)/);
  assert.match(h, /3 récents/);
  assert.match(h, /56,14 €/);
  assert.match(h, /sans besoin de facture : 6/);
});

test('Perso : chiffres des années passées marqués « pas encore vérifiés »', () => {
  const h = bilan(E('perso'), PERSO, ui), c = comptable(E('perso'), PERSO, ui); // D57 : années passées dans Bilan comptable
  assert.match(c, /pas encore vérifiés/);
  assert.match(c, /2022 · 1 chiffre/);
  assert.match(c, /4 420,00 €/);
  assert.doesNotMatch(h, /Années passées/);
  assert.match(h, /2 mois incomplets/);
  assert.doesNotMatch(bilan(E('fci'), FCI, ui), /Années passées/);
});

test('Résumé (lignes en tableaux) et données vides ne plantent pas', () => {
  const h = bilan(E('chelsy'), CHELSY_RESUME, ui);
  assert.match(h, /498,00 €/);
  assert.match(h, /\+3 000,00 €/);
  for (const d of [{}, null, { banque: {} }, { annee: 2027 }]) {
    const v = bilan(E('x'), d, ui);
    assert.match(v, /Provisoire/);
    assert.match(comptable(E('x'), {}, ui), /data-action="pieces"/);
  }
});

test('Texte venant des données échappé', () => {
  const h = bilan(E('x'), { annee: 2026, banque: { etat: '<script>', moisManquants: ['2026-01'], comptesManquants: [{ compte: '<b>', mois: ['2026-01'] }] } }, ui);
  assert.doesNotMatch(h, /<script>|manque <b>/);
});

test('lignes mal lues : le total les signale « à vérifier » ; mois pas fini = « mois en cours »', () => {
  const d = { annee: 2026, calcule_le: '2026-12-09T10:00:00Z', banque: { aJustifier: [{ cle: 'k1', date: '2026-12-02', montant: 10 }, { cle: 'k2', date: '2026-11-03', montant: 5 }], enRetard: [{ cle: 'k1', question: 'ligne du relevé mal lue (pas de libellé lisible)' }], generique: { mois: { '2026-12': { couvert: false }, '2026-11': { couvert: true } } } } };
  const t = bilan(E('x'), d, ui).replace(/<[^>]+>/g, ' ');
  assert.match(t, /dont 1 mal lue \(10,00 €\) à vérifier/);
  assert.match(t, /mois en cours/);
});
