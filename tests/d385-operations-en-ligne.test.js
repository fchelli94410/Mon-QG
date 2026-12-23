// D385 (17/12/2026) : page « Mes opérations » de la banque lue en ligne par le robot du PC (D372), rangée en PDF texte
// « AAAA-MM-JJ - Operations <banque> compte <n> (AAAA-MM-JJ au AAAA-MM-JJ).pdf » : lue par le pointage comme un relevé partiel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estOperationsEnLigne, lireOperationsEnLigne, jugerEnLigne, dedoublonnerEnLigne } from '../robots/releves_en_ligne.mjs';
import { dedoublonner } from '../robots/pointage.mjs';
import { couvertureDesReleves } from '../api/_banque_juge.js';

const NOM = '2026-12-17 - Operations BRED compte 626021896 (2026-11-17 au 2026-12-17).pdf';
// texte de pdftotext -layout du vrai fichier (extrait, mêmes retraits)
const TEXTE = [
  '                                                                                                 Solde :', '                                                                            5 437,42 €             0,00 €',
  '   Catégorie q                                               Date q          Opération q              Montant q', '   Décembre 2026', '',
  '', '08/12/2026', '', 'Ohm Energie', '                                         -47,91 €      f',
  '', '07/12/2026', '', 'PRET 0000000', '                                      -1 627,16 €      f', // inventé
  '', '04/12/2026', 'AIRBNB PAYMENTS LUXEMBOURG S.A.', '                               2 120,88 €   f',
  '', '02/12/2026', 'Booking.com BV', '                                 462,23 €   f', '  Novembre 2026', '',
  '17/11/2026', "Frais attestation d'intérêts 0016146137", '                                 -15,00 €   f', "                                          Charger plus d'opérations",
].join('\n');

test('D385 : nom reconnu (période entre parenthèses), un relevé ordinaire non', () => {
  assert.deepEqual(estOperationsEnLigne(NOM), { du: '2026-11-17', au: '2026-12-17' });
  assert.equal(estOperationsEnLigne('2026-12-01 - Releve BRED compte 626021896 n13.pdf'), null);
});

test('D385 : date, libellé, montant sur 3 lignes ; signe = sens ; milliers', () => {
  const ops = lireOperationsEnLigne(TEXTE);
  assert.deepEqual(ops.map((o) => [o.date, o.libelle, o.montant, o.sens]), [
    ['2026-12-08', 'Ohm Energie', 47.91, 'debit'], ['2026-12-07', 'PRET 0000000', 1627.16, 'debit'], // inventé
    ['2026-12-04', 'AIRBNB PAYMENTS LUXEMBOURG S.A.', 2120.88, 'credit'], ['2026-12-02', 'Booking.com BV', 462.23, 'credit'],
    ['2026-11-17', "Frais attestation d'intérêts 0016146137", 15, 'debit']]);
});

test('D385 : jugé lu du … au … du nom, enLigne, jamais un mois entier ; opération hors période = non lu', () => {
  const ops = lireOperationsEnLigne(TEXTE);
  const j = jugerEnLigne({ rel: { nom: NOM, compte: 'BRED' }, lues: ops, aujourdhui: '2026-12-17' });
  assert.equal(j.lu.du, '2026-11-17'); assert.equal(j.lu.au, '2026-12-17'); assert.equal(j.lu.enLigne, true); assert.equal(j.lu.operations, 5);
  assert.deepEqual(couvertureDesReleves([j.lu]).filter((c) => c.du && c.au && !c.periode), []); // aucun mois couvert d'office
  assert.ok(jugerEnLigne({ rel: { nom: NOM, compte: 'BRED' }, lues: [...ops, { date: '2026-11-10', libelle: 'x', montant: 1, sens: 'debit' }], aujourdhui: '2026-12-17' }).nonLu);
  assert.ok(jugerEnLigne({ rel: { nom: NOM, compte: 'BRED' }, lues: [], aujourdhui: '2026-12-17' }).nonLu); // 0 opération : non lu
  assert.ok(jugerEnLigne({ rel: { nom: NOM, compte: 'BRED' }, lues: ops, aujourdhui: '2026-12-10' }).nonLu); // fin future
  // relecture : période qui commence un 1er du mois : jamais un mois couvert (la page peut être tronquée)
  assert.deepEqual(couvertureDesReleves([{ compte: 'BRED', du: '2026-11-01', au: '2026-12-17', enLigne: true }]).filter((c) => !c.periode), []);
  // relecture : une date dont le libellé ou le montant ne se lit pas = page non lue
  const abime = lireOperationsEnLigne(TEXTE.replace('Booking.com BV\n                                 462,23 €   f', 'Booking.com BV\nsuite du libellé\n                                 462,23 €   f'));
  assert.equal(abime.rejetees, 1);
  assert.match(jugerEnLigne({ rel: { nom: NOM, compte: 'BRED' }, lues: abime, aujourdhui: '2026-12-17' }).nonLu.raison, /lecture partielle/);
});

test('D385 : opération déjà lue sur un relevé (même compte, jour, montant, sens) gardée une fois, même libellé différent', () => {
  const r = { compte: 'BRED', releve: 'n13.pdf' }, l = { compte: 'BRED', releve: NOM, enLigne: true };
  const ops = [{ ...r, date: '2026-11-17', montant: 15, sens: 'debit', libelle: "Frais attestation d'intérêts i 001614613" },
    { ...l, date: '2026-11-17', montant: 15, sens: 'debit', libelle: "Frais attestation d'intérêts 0016146137" },
    { ...l, date: '2026-12-02', montant: 462.23, sens: 'credit', libelle: 'Booking.com BV' },
    { ...l, date: '2026-12-07', montant: 1.5, sens: 'debit', libelle: 'Abonnement BREDConnect' }, { ...l, date: '2026-12-07', montant: 1.5, sens: 'debit', libelle: 'Abonnement BREDConnect' },
    { compte: 'SG', releve: 'sg.pdf', date: '2026-12-02', montant: 462.23, sens: 'credit', libelle: 'autre compte' }];
  const out = dedoublonnerEnLigne(ops, dedoublonner);
  assert.equal(out.filter((o) => o.compte === 'BRED' && o.date === '2026-11-17').length, 1);
  assert.equal(out.filter((o) => o.compte === 'BRED' && o.date === '2026-12-02').length, 1);
  assert.equal(out.filter((o) => o.date === '2026-12-07').length, 2); // 2 lignes identiques de la même page = 2 opérations (D361)
  assert.equal(out.length, 5);
  assert.ok(out.every((o) => !('releve' in o) && !('enLigne' in o)));
});
