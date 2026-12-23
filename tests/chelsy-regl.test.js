// Lot chelsy-regl (23/12/2026, fiche docs/lancements/LOT-chelsy-regl.json) : paiement « à prouver » d'une dette déjà prouvée
// (à-nouveau du FEC de N-1, ou crédit d'une OD de factures lues) relié au centime, candidat unique des deux côtés.
// Données inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, relierReglements } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const R = { comptes: ['401000', '444000'], aux_obligatoire: ['401000'] };
const banque = (source, date, compte, aux, m, raison = 'r') => ({ journal: 'BQ1', num: `BQ1-${source}`, date, piece: source, source, origine: 'banque',
  lignes: [{ compte: '512000', aux: null, debit: 0, credit: m, statut: 'prouve', raison: null }, { compte, aux, debit: m, credit: 0, statut: 'a-prouver', raison }] });
const an = (lignes) => ({ journal: 'AN', num: 'AN-000001', date: '2029-01-01', piece: 'AN2029', source: 'ouverture-2029', origine: 'ouverture',
  lignes: lignes.map(([compte, aux, debit, credit, statut = 'prouve']) => ({ compte, aux, debit, credit, statut, raison: null })) });
const od = (date, compte, aux, m, statut = 'prouve', lettrage = 'F1+F2') => ({ journal: 'AC', num: 'AC-000001', date, piece: 'F1', source: 'fnp-F1', origine: 'od',
  lignes: [{ compte: '408100', aux: null, debit: m, credit: 0, statut, raison: null }, { compte, aux, debit: 0, credit: m, statut, raison: null, lettrage }] });
const jr = (ecritures) => ({ ecritures, balance: Object.fromEntries(ecritures.flatMap((x) => x.lignes.map((y) => [y.compte, {}]))), controles: {} });
const raisons = (ids) => new Map(ids.map((x) => [x, 'r']));
const contre = (j, s) => j.ecritures.find((x) => x.source === s).lignes[1];
const run = (ecritures, ids = ['b1']) => { const j = jr(ecritures); relierReglements(j, R, raisons(ids)); return j; };

test('REGL-1 : paiement = à-nouveau 401 du même auxiliaire → reliée, lettrage AN-<compte>-<aux>, balance recomptée', () => {
  const j = run([an([['401000', 'FX', 0, 1200], ['512000', null, 1200, 0]]), banque('b1', '2029-02-01', '401000', 'FX', 1200)]);
  const y = contre(j, 'b1');
  assert.equal(y.statut, 'reliee'); assert.equal(y.raison, null); assert.equal(y.lettrage, 'AN-401000-FX'); assert.match(y.preuve, /AN2029/);
  assert.equal(j.ecritures[0].lignes[0].lettrage, undefined, 'l\'à-nouveau ne porte pas de lettrage');
  assert.equal(j.balance['401000'].statut, 'prouve'); assert.equal(j.controles.a_prouver.length, 0);
});

test('REGL-2 : paiement = crédit 401 d\'une OD de factures lues datée avant → lettrage de l\'OD ; datée après = à prouver', () => {
  const j = run([od('2029-03-01', '401000', 'FX', 5000), banque('b1', '2029-04-01', '401000', 'FX', 5000)]);
  assert.equal(contre(j, 'b1').statut, 'reliee'); assert.equal(contre(j, 'b1').lettrage, 'F1+F2'); assert.match(contre(j, 'b1').preuve, /F1/);
  const k = run([od('2029-05-01', '401000', 'FX', 5000), banque('b1', '2029-04-01', '401000', 'FX', 5000)]);
  assert.equal(contre(k, 'b1').statut, 'a-prouver'); assert.equal(contre(k, 'b1').raison, 'r');
});

test('REGL-3 : prélèvement d\'impôt = à-nouveau 444 sans auxiliaire → lettrage AN-444000', () => {
  const j = run([an([['444000', null, 0, 853], ['512000', null, 853, 0]]), banque('b1', '2029-05-15', '444000', null, 853)]);
  assert.equal(contre(j, 'b1').statut, 'reliee'); assert.equal(contre(j, 'b1').lettrage, 'AN-444000');
});

test('REGL-4 (piège) : deux crédits, ou un autre débit du même montant → à prouver, raison dite', () => {
  const deux = run([an([['401000', 'FX', 0, 1200], ['512000', null, 1200, 0]]), od('2029-01-10', '401000', 'FX', 1200), banque('b1', '2029-02-01', '401000', 'FX', 1200)]);
  assert.equal(contre(deux, 'b1').statut, 'a-prouver'); assert.match(contre(deux, 'b1').raison, /plusieurs crédits ou débits du même montant/);
  const db = run([an([['401000', 'FX', 0, 1200], ['512000', null, 1200, 0]]), banque('b1', '2029-02-01', '401000', 'FX', 1200), banque('b2', '2029-03-01', '401000', 'FX', 1200)], ['b1', 'b2']);
  assert.equal(contre(db, 'b1').statut, 'a-prouver'); assert.equal(contre(db, 'b2').statut, 'a-prouver');
  assert.match(contre(db, 'b1').raison, /plusieurs/);
});

test('REGL-5 (piège) : un centime d\'écart, ou somme de deux factures sans OD qui les regroupe → à prouver', () => {
  const c = run([an([['401000', 'FX', 0, 1200], ['512000', null, 1200, 0]]), banque('b1', '2029-02-01', '401000', 'FX', 1201)]);
  assert.equal(contre(c, 'b1').statut, 'a-prouver'); assert.equal(contre(c, 'b1').raison, 'r');
  const s = run([an([['401000', 'FX', 0, 700], ['401000', 'FX', 0, 500], ['512000', null, 1200, 0]]), banque('b1', '2029-02-01', '401000', 'FX', 1200)]);
  assert.equal(contre(s, 'b1').statut, 'a-prouver');
});

test('REGL-6 (piège) : 401 sans auxiliaire → à prouver, jamais par le montant seul', () => {
  const j = run([an([['401000', null, 0, 1200], ['512000', null, 1200, 0]]), banque('b1', '2029-02-01', '401000', null, 1200)]);
  assert.equal(contre(j, 'b1').statut, 'a-prouver');
});

test('REGL-7 (piège) : crédit « à prouver » (fiche IA, à-nouveau marqué par config) → pas candidat', () => {
  const j = run([od('2029-01-10', '401000', 'FDON', 1000, 'a-prouver'), banque('b1', '2029-02-01', '401000', 'FDON', 1000)]);
  assert.equal(contre(j, 'b1').statut, 'a-prouver');
  const k = run([an([['444000', null, 0, 853, 'a-prouver'], ['512000', null, 853, 0]]), banque('b1', '2029-05-15', '444000', null, 853)]);
  assert.equal(contre(k, 'b1').statut, 'a-prouver');
});

test('REGL-8 (piège) : autre raison posée par le journal, encaissement, compte hors liste → inchangés', () => {
  const j = jr([an([['401000', 'FX', 0, 1200], ['467000', null, 0, 300], ['512000', null, 1500, 0]]), banque('b1', '2029-02-01', '401000', 'FX', 1200, 'r ; compte absent du plan de comptes de la société'),
    banque('b2', '2029-02-02', '467000', null, 300)]);
  relierReglements(j, R, raisons(['b1', 'b2']));
  assert.equal(contre(j, 'b1').statut, 'a-prouver'); assert.equal(contre(j, 'b2').statut, 'a-prouver');
  const e = jr([an([['401000', 'FX', 1200, 0], ['512000', null, 0, 1200]]), { ...banque('b1', '2029-02-01', '401000', 'FX', 1200), lignes: [{ compte: '512000', aux: null, debit: 1200, credit: 0, statut: 'prouve', raison: null }, { compte: '401000', aux: 'FX', debit: 0, credit: 1200, statut: 'a-prouver', raison: 'r' }] }]);
  relierReglements(e, R, raisons(['b1']));
  assert.equal(contre(e, 'b1').statut, 'a-prouver');
});

// ---- par journalEntite (config réelle, données inventées) ----
const CFG = journalDe('CHELSY');
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const CL = { colonnes: COL, compteurs: { lignes: 1 }, lignes: [['a4', 'chelsy-ca-courant', '2029-04-05', -1200, '05.04 Virement Web Capex Facture', 'chelsy-fournisseurs', null, null, 'a-prouver', 'r', null]] };
const fecL = (compte, debit, credit, aux = null) => ({ compte_fec: compte, date: '2028-12-31', libelle_imprime: 'x', journal_fec: 'AN', champs: { debit, credit, aux_num: aux, aux_lib: null } });
const FEC1 = [fecL('512000', 1200, 0), fecL('401', 0, 1200, 'FCAPEX')];
const args = { an: 2029, classement: CL, releves: null, suivants: [], fiches: [], dat: null, gl: null };

test('REGL-9 : config CHELSY reglements → paiement relié à l\'à-nouveau ; FEC absent → à prouver', () => {
  assert.deepEqual(CFG.reglements, R);
  const j = journalEntite({ ...args, cfg: CFG, fec: FEC1 }).journal;
  const y = j.ecritures.find((x) => x.source === 'a4').lignes[1];
  assert.equal(y.statut, 'reliee'); assert.equal(y.lettrage, 'AN-401000-FCAPEX');
  const k = journalEntite({ ...args, cfg: CFG, fec: [] }).journal;
  assert.equal(k.ecritures.find((x) => x.source === 'a4').lignes[1].statut, 'a-prouver');
});

test('REGL-10 (piège) : entité sans config reglements (FCI, LMNP) → aucune ligne reliée par ce lot', () => {
  for (const e of ['FCI']) assert.equal(journalDe(e).reglements, undefined);
  const sans = { ...CFG }; delete sans.reglements;
  const j = journalEntite({ ...args, cfg: sans, fec: FEC1 }).journal;
  assert.equal(j.ecritures.find((x) => x.source === 'a4').lignes[1].statut, 'a-prouver');
});
