// Lot A77t (étape 77, a11) : affectation du résultat de N-1 en OD du 1er janvier (cas de docs/lancements/LOT-A77t.json).
// Montants et comptes INVENTÉS. Branchement sur la base : tests/compta-lotA77d.test.js (« A77t : »).
import test from 'node:test';
import assert from 'node:assert/strict';
import { aNouveauxDuFec, construireJournal } from '../compta/faits/journal.js';
import { odAffectation, journalAvecAffectation, CODES_AFFECTATION, RAISON_AFFECTATION } from '../compta/preuves/affectation.js';
import { RAISONS } from '../compta/preuves/journal-message.js';

const F = (compte, debit, credit, aux = null) => ({ compte_fec: compte, champs: { debit, credit, aux_num: aux } }); // inventé
const O = (compte, debit, credit, x = {}) => ({ compte, aux: null, auxLib: null, debit, credit, statut: 'prouve', ...x });
const R = (compte, debit, credit, x = {}) => O(compte, debit, credit, { resultat_n1: true, ...x });
const aff = (ouvertures, x = {}) => odAffectation({ an: 2031, ouvertures, exploitant: '108000', ...x });
const code = (r) => r.codes.map((c) => c.code);

test('A77t : aNouveauxDuFec marque seulement la ligne calculée depuis les classes 6 et 7, montants inchangés', () => {
  const a = aNouveauxDuFec([F('706000', 0, 5000), F('615000', 1200, 0), F('108000', 3800, 0), F('120000', 0, 700), F('108000', 700, 0)]);
  const m = a.filter((x) => x.resultat_n1);
  assert.deepEqual(m.map((x) => [x.compte, x.debit, x.credit]), [['120000', 0, 3800]]);
  assert.deepEqual(a.filter((x) => !x.resultat_n1 && x.compte === '120000').map((x) => [x.debit, x.credit]), [[0, 700]]); // ancien 120 repris du bilan, non marqué
  assert.deepEqual(aNouveauxDuFec([F('615000', 900, 0), F('108000', 0, 900)]).filter((x) => x.resultat_n1).map((x) => [x.compte, x.debit, x.credit]), [['129000', 900, 0]]);
  assert.equal(aNouveauxDuFec([F('213000', 100, 0), F('101000', 0, 100)]).some((x) => x.resultat_n1), false);
});

test('A77t : la marque ne passe pas dans le journal (champs nommés seulement)', () => {
  const cfg = { ouverture: { code: 'AN', lib: 'AN' }, comptes: {}, journaux: {} };
  const j = construireJournal({ an: 2031, cfg, ouvertures: [R('120000', 0, 500), O('108000', 500, 0)], attendu: 0 });
  const an = j.ecritures.find((e) => e.source === 'ouverture-2031');
  assert.ok(an); assert.ok(an.lignes.every((l) => !('resultat_n1' in l)));
});

test('A77t : bénéfice : OD du 1er janvier débit 120 / crédit exploitant, « a-prouver », pièce AFF<N-1>', () => {
  const r = aff([O('108000', 3800, 0), R('120000', 0, 3800)]);
  assert.deepEqual(code(r), []); assert.equal(r.od.length, 1);
  const o = r.od[0];
  assert.deepEqual([o.journal, o.date, o.piece, o.source, o.statut], ['OD', '2031-01-01', 'AFF2030', 'affectation|2031', 'a-prouver']);
  assert.deepEqual(o.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut, l.raison]), [['120000', 3800, 0, 'a-prouver', RAISON_AFFECTATION], ['108000', 0, 3800, 'a-prouver', RAISON_AFFECTATION]]);
  assert.deepEqual(aff([O('108000', 3800, 0), R('120000', 0, 3800)]), r); // même calcul, même OD
});

test('A77t : perte : débit exploitant / crédit 129 ; config : journal et compte de l’exploitant lus, rien en dur', () => {
  const r = aff([R('129000', 900, 0)]);
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['108000', 900, 0], ['129000', 0, 900]]);
  const z = aff([R('129000', 900, 0)], { exploitant: '101300', journal: 'ODX' });
  assert.deepEqual([z.od[0].journal, z.od[0].lignes[0].compte], ['ODX', '101300']);
});

test('A77t : résultat nul, FEC de N-1 absent ou première année : rien, sans code ; report à nouveau (11) : OD quand même', () => {
  for (const o of [null, undefined, [], [O('108000', 100, 0), O('213000', 0, 100)]]) assert.deepEqual([aff(o).od, code(aff(o))], [[], []]);
  const r = aff([O('110000', 0, 400), R('120000', 0, 3800)]);
  assert.equal(r.od.length, 1); assert.deepEqual(code(r), []);
});

test('A77t : vieux 120 ou 129 repris du bilan (avec ou sans résultat de N-1), deux lignes marquées : rien, « affectation-a-prouver »', () => {
  for (const o of [[O('120000', 0, 700)], [O('129000', 300, 0)], [R('120000', 0, 3800), O('120000', 0, 700)], [R('120000', 0, 3800), O('129000', 300, 0)],
    [R('120000', 0, 3800), O('120100', 0, 5)], [R('120000', 0, 100), R('129000', 50, 0)]]) {
    const r = aff(o); assert.deepEqual([r.od, code(r)], [[], ['affectation-a-prouver']]);
  }
});

test('A77t : forme inattendue (auxiliaire, montant non entier, deux sens, sens inverse, autre compte) : rien, « affectation-a-prouver »', () => {
  for (const m of [R('120000', 0, 3800, { aux: 'X' }), R('120000', 0, 38.5), R('120000', 10, 3800), R('120000', 3800, 0), R('129000', 0, 900), R('120100', 0, 3800), R('120000', 0, 0), R('120000', 0, -5)]) {
    const r = aff([m]); assert.deepEqual([r.od, code(r)], [[], ['affectation-a-prouver']]);
  }
});

test('A77t : compte de l’exploitant absent ou illisible : rien, « affectation-sans-destination », jamais le 119', () => {
  for (const exploitant of [undefined, null, '', '1O8', 108000]) {
    const r = aff([R('120000', 0, 3800)], { exploitant }); assert.deepEqual([r.od, code(r)], [[], ['affectation-sans-destination']]);
  }
});

test('A77t : à-nouveaux écartés par le journal : calcul refait sans l’affectation, code « affectation-sans-a-nouveaux » ; écrits : un seul calcul', () => {
  const a = aff([R('120000', 0, 3800)]), vus = [];
  const sans = journalAvecAffectation({ an: 2031, affectation: a, calculer: (od) => { vus.push(od.length); return { ecritures: [{ source: 'x' }, ...od] }; } });
  assert.deepEqual(vus, [1, 0]); assert.deepEqual(sans.codes, [{ code: 'affectation-sans-a-nouveaux' }]); assert.equal(sans.j.ecritures.length, 1);
  vus.length = 0;
  const avec = journalAvecAffectation({ an: 2031, affectation: a, calculer: (od) => { vus.push(od.length); return { ecritures: [{ source: 'ouverture-2031' }, ...od] }; } });
  assert.deepEqual(vus, [1]); assert.deepEqual(avec.codes, []);
  vus.length = 0;
  const err = journalAvecAffectation({ an: 2031, affectation: a, calculer: (od) => { vus.push(od.length); return { erreur: 'x' }; } });
  assert.deepEqual(vus, [1]); assert.equal(err.j.erreur, 'x');
  const rien = journalAvecAffectation({ an: 2031, affectation: aff([O('120000', 0, 7)]), calculer: () => ({ ecritures: [] }) });
  assert.deepEqual(rien.codes, [{ code: 'affectation-a-prouver' }]);
});

test('A77t : chaque code d’affectation est dans la liste fermée du robot', () => {
  for (const c of CODES_AFFECTATION) assert.ok(RAISONS.includes(c), c);
});

test('A77t : second calcul mesuré : deux calculs d’un journal de deux mille écritures inventées sous 2 s', () => {
  const cfg = { ouverture: { code: 'AN', lib: 'AN' }, comptes: {}, journaux: {} };
  const od = Array.from({ length: 2000 }, (_, i) => ({ journal: 'OD', date: '2031-06-01', source: `s${i}`, lignes: [{ compte: '615000', debit: 10, credit: 0 }, { compte: '108000', debit: 0, credit: 10 }] }));
  const t = Date.now();
  journalAvecAffectation({ an: 2031, affectation: aff([R('120000', 0, 3800)]), calculer: (x) => construireJournal({ an: 2031, cfg, od: [...od, ...x], attendu: 0 }) });
  assert.ok(Date.now() - t < 2000);
});
