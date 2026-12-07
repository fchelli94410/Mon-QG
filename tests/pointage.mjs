// Pointage bancaire : une mensualité (EDF, OHM, eau, charges) a un autre montant que la facture (16/11 : EDF 190 € prélevés,
// facture 227,41 €). Décision du 16/11 (« la facture du même fournisseur suffit ») remplacée le 07/12 par la règle exacte de V5 :
// seul un échéancier ou un contrat LU donne le montant de chaque prélèvement, rapproché au centime ; sans échéancier lu, le débit
// est une question (jamais vert), avec la facture en candidat ; la facture de régularisation justifie son propre débit.
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';
import { lireEcheancier } from '../api/_rapprochement.js';

const justifs = [
  'LMNP26/Arles/2026-03-19 - EDF facture electricite - 227,41 EUR - Arles.pdf',
  'LMNP26/Arles/2026-05-15 - ACCM Eau - Facture 681261051588 - 42,01 EUR - Arles.pdf',
  'LMNP26/Courbevoie/2026-03-09 - Bricorama - 3 tickets pince - 33,13 € - Courbevoie.pdf'
];
const ops = [
  { compte: 'Crédit Agricole', date: '2026-03-12', montant: 190, sens: 'debit', libelle: 'Prlv Electricité De France / Chelli Franck' },
  { compte: 'bunq Arles', date: '2026-06-05', montant: 28, sens: 'debit', libelle: 'ACCM EAU Facture ACCM EAU / FR76' },
  { compte: 'Crédit Agricole', date: '2026-09-12', montant: 190, sens: 'debit', libelle: 'Prlv Electricité De France / Chelli Franck' },
  { compte: 'Société Générale', date: '2026-03-10', montant: 50, sens: 'debit', libelle: 'CARTE X2204 BRICORAMA COURBE' }
];
const res = pointer(ops, justifs, {});
const r = ops.map((o) => res.find((x) => x.date === o.date && x.montant === o.montant));
assert.equal(r[0].statut, 'à justifier', 'mensualité EDF sans échéancier lu : question, plus jamais justifiée par une facture d’un autre montant');
assert.equal(r[0].candidat, justifs[0], 'la facture EDF d’Arles est proposée');
assert.match(r[0].question, /sans échéancier lu/);
assert.equal(r[1].statut, 'à justifier', 'mensualité eau : question, facture ACCM en candidat');
assert.equal(r[1].candidat, justifs[1]);
// échéancier EDF lu (texte) : la mensualité de mars est justifiée par SON échéance (190,00 € au centime), pas celle de septembre
const ech = 'LMNP26/Arles/2026-01-10 - EDF echeancier 2026 - Arles.pdf';
const lu = pointer(ops, [...justifs, ech], {}, { echeanciers: { [ech]: lireEcheancier('Échéancier\n12/03/2026 190,00 €\n12/05/2026 190,00 €') } });
assert.equal(lu.find((x) => x.date === '2026-03-12').statut, 'justifié', 'échéance du 12/03 lue : justifié');
assert.equal(lu.find((x) => x.date === '2026-03-12').justif, ech);
assert.equal(lu.find((x) => x.date === '2026-09-12').statut, 'à justifier', 'aucune échéance en septembre');
// facture de régularisation : son propre débit, au centime
assert.equal(pointer([{ ...ops[0], date: '2026-03-25', montant: 227.41 }], justifs, {})[0].statut, 'justifié', 'régularisation EDF : son débit');
assert.equal(r[2].statut, 'à justifier', 'pas de facture EDF près de septembre');
assert.equal(r[3].statut, 'à justifier', 'achat Bricorama : le montant doit toujours correspondre');
// Même montant, mais 7 mois plus tard : ce n'est pas la même dépense ; et un justificatif ne sert qu'une fois
const j2 = ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur sans fil - 9,99 € - Arles.pdf'];
const o2 = [{ compte: 'Crédit Agricole', date: '2026-04-01', montant: 9.99, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' },
  { compte: 'Crédit Agricole', date: '2026-04-02', montant: 9.99, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' },
  { compte: 'Crédit Agricole', date: '2026-10-05', montant: 9.99, sens: 'debit', libelle: 'PRELEVEMENT FREE MOBILE' }];
const r2 = pointer(o2, j2, {});
assert.equal(r2.filter((x) => x.statut === 'justifié').length, 1, 'un justificatif = un seul paiement');
assert.notEqual(r2.find((x) => x.date === '2026-10-05').statut, 'justifié', 'octobre ne peut pas être justifié par un achat de mars');
// 06/12 (COL19) : montant de 1 000 € et plus écrit sans espace (« 1840,00 € », anciens noms) ou avec (« 1 840,00 EUR », nom unique)
for (const j of ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Lave-linge - 1840,00 € - Arles.pdf', 'LMNP26/Arles/2026-03-31 - Boulanger Arles - Lave-linge - 1 840,00 EUR - Arles.pdf'])
  assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: 1840, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], [j], {})[0].statut, 'justifié', j);
// N26 met ses achats dans la catégorie « Frais professionnels » : ce ne sont pas des frais bancaires (erreur du 16/11, 66 achats Amazon écartés)
const n26 = pointer([{ compte: 'N26', date: '2026-01-24', montant: 143.64, sens: 'debit', libelle: 'AMAZON PAYMENTS / Mastercard • Frais professionnels' }], [], {});
assert.notEqual(n26[0].raison, 'frais bancaires (le relevé suffit)');
console.log('pointage : OK');
