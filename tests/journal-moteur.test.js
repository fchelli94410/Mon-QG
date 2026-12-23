// Lot C1, sous-lot 3 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro », feuille de route 79) :
// moteur COMMUN du journal en partie double (compta/faits/journal.js), repris par FCI 78a et LMNP 77 sans le modifier.
// Données et configuration inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construireJournal, ecrituresVersFec, controlerConfigJournal, journalDe, aNouveauxDuFec } from '../compta/faits/journal.js';
import { parseFEC } from '../api/_fec.js';

const CFG = {
  journaux: { 'banque-a': { code: 'BQ1', lib: 'Banque A' }, 'banque-b': { code: 'BQ2', lib: 'Banque B' } },
  comptes: { 'banque-a': '512000', 'banque-b': '512100' },
  contreparties: { loyer: '613200', frais: '627800', interne: '580000', vente: '411000', ventile: null },
  attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'A nouveaux' }
};
const L = (id, compte, date, montant, regle, statut = 'a-prouver', raison = 'r') => ({ id, compte, date, montant, libelle: `lib ${id}`, regle, statut, raison });
const LIGNES = [
  L('l1', 'banque-a', '2030-02-01', -50000, 'loyer'),
  L('l2', 'banque-a', '2030-01-15', -1200, 'frais'),
  L('l3', 'banque-a', '2030-03-01', -10000, 'interne', 'reliee', null),
  L('l4', 'banque-b', '2030-03-01', 10000, 'interne', 'reliee', null),
  L('l5', 'banque-a', '2030-04-01', 2500, null, 'a-prouver', 'aucune règle'),
  L('l6', 'banque-a', '2029-12-31', -999, 'frais') // hors exercice : pas d'écriture
];
const OUV = [{ compte: '512000', debit: 100000, credit: 0 }, { compte: '512100', debit: 0, credit: 0 }, { compte: '101000', debit: 0, credit: 100000 }];

const J = () => construireJournal({ an: 2030, cfg: CFG, lignes: LIGNES, ouvertures: OUV, soldes: { 'banque-a': { date: '2030-12-31', solde: 41300 }, 'banque-b': { date: '2030-12-31', solde: 10000 } } });

test('JRN-1 : une ligne de banque de l\'exercice = une écriture équilibrée, contrepartie = compte de SA règle, statut sur la ligne', () => {
  const j = J();
  const banque = j.ecritures.filter((e) => e.origine === 'banque');
  assert.equal(banque.length, 5);
  assert.equal(j.controles.lignes_banque.attendu, 5);
  assert.equal(j.controles.lignes_banque.ecritures, 5);
  for (const e of j.ecritures) assert.equal(e.lignes.reduce((s, x) => s + x.debit - x.credit, 0), 0, e.num);
  const loyer = banque.find((e) => e.source === 'l1');
  assert.deepEqual(loyer.lignes.map((x) => [x.compte, x.debit, x.credit, x.statut]), [['512000', 0, 50000, 'prouve'], ['613200', 50000, 0, 'a-prouver']]);
  const sans = banque.find((e) => e.source === 'l5');
  assert.equal(sans.lignes[1].compte, '471000', 'ligne sans règle → 471');
  const interne = banque.filter((e) => e.source === 'l3' || e.source === 'l4');
  assert.ok(interne.every((e) => e.lignes[1].compte === '580000' && e.lignes[1].statut === 'reliee'));
});

test('JRN-2 : numérotation sans trou par journal, déterministe (journal, date, source)', () => {
  const a = J(), b = construireJournal({ an: 2030, cfg: CFG, lignes: [...LIGNES].reverse(), ouvertures: OUV });
  assert.deepEqual(a.ecritures.map((e) => [e.journal, e.num, e.source]), b.ecritures.map((e) => [e.journal, e.num, e.source]));
  const bq1 = a.ecritures.filter((e) => e.journal === 'BQ1').map((e) => e.num);
  assert.deepEqual(bq1, ['BQ1-000001', 'BQ1-000002', 'BQ1-000003', 'BQ1-000004']);
  assert.equal(a.ecritures.filter((e) => e.journal === 'BQ1')[0].source, 'l2', 'tri par date');
  assert.equal(a.ecritures[0].journal, 'AN');
});

test('JRN-3 : balance équilibrée, 512 = solde prouvé, 580 soldé, comptes « à prouver » marqués', () => {
  const j = J();
  assert.equal(j.controles.equilibre, true);
  assert.equal(j.balance['512000'].solde, 41300);
  assert.deepEqual(j.controles.soldes_banque, [{ compte: 'banque-a', num: '512000', date: '2030-12-31', attendu: 41300, journal: 41300, egal: true }, { compte: 'banque-b', num: '512100', date: '2030-12-31', attendu: 10000, journal: 10000, egal: true }]);
  assert.equal(j.controles.virement_interne_solde, 0);
  assert.equal(j.balance['613200'].statut, 'a-prouver');
  assert.equal(j.balance['580000'].statut, 'prouve');
  assert.equal(j.balance['101000'].statut, 'prouve');
  assert.equal(j.balance['471000'].statut, 'a-prouver');
  assert.ok(j.controles.a_prouver.some((x) => x.source === 'l5'));
  assert.equal(j.controles.ok, true);
});

test('JRN-4 : écriture ventilée à N jambes et écriture de pièce avec auxiliaire (M2, M10)', () => {
  const od = [{ journal: 'OD', date: '2030-12-31', piece: 'P1', lib: 'courus', source: 'od-1', lignes: [{ compte: '518800', debit: 300, credit: 0 }, { compte: '768000', debit: 0, credit: 300 }], statut: 'prouve' }];
  const pieces = [{ journal: 'AC', date: '2030-05-10', piece: 'F-1', lib: 'facture', source: 'p-1', lignes: [
    { compte: '606000', debit: 1000, credit: 0 }, { compte: '445660', debit: 200, credit: 0 }, { compte: '401000', aux: 'F001', auxLib: 'Fournisseur un', debit: 0, credit: 1200, lettrage: 'F-1', preuve: { fait: 'fait:x', doc: 'doc:y' } }], statut: 'prouve' }];
  const j = construireJournal({ an: 2030, cfg: CFG, lignes: [], ouvertures: [], od, pieces });
  const p = j.ecritures.find((e) => e.source === 'p-1');
  assert.equal(p.lignes.length, 3);
  assert.equal(p.lignes[2].aux, 'F001');
  assert.equal(p.lignes[2].lettrage, 'F-1');
  assert.deepEqual(p.lignes[2].preuve, { fait: 'fait:x', doc: 'doc:y' });
  assert.equal(j.balance['401000'].solde, -1200);
  assert.deepEqual(j.auxiliaires['401000'].F001, { lib: 'Fournisseur un', debit: 0, credit: 1200, solde: -1200 });
  assert.equal(j.controles.equilibre, true);
  const r = construireJournal({ an: 2030, cfg: CFG, lignes: [{ ...L('r1', 'banque-a', '2030-06-01', -1200, 'frais'), aux: 'F001', lettrage: 'F-1' }], ouvertures: [] });
  assert.deepEqual([r.ecritures[0].lignes[1].aux, r.ecritures[0].lignes[1].lettrage], ['F001', 'F-1']);
});

test('JRN-5 : écriture déséquilibrée ou date hors exercice = refusée et listée, jamais écrite', () => {
  const od = [{ journal: 'OD', date: '2030-06-30', piece: 'X', lib: 'faux', source: 'od-x', lignes: [{ compte: '600000', debit: 100, credit: 0 }, { compte: '512000', debit: 0, credit: 99 }] },
    { journal: 'OD', date: '2031-01-01', piece: 'Y', lib: 'hors', source: 'od-y', lignes: [{ compte: '600000', debit: 1, credit: 0 }, { compte: '512000', debit: 0, credit: 1 }] }];
  const j = construireJournal({ an: 2030, cfg: CFG, lignes: [], ouvertures: [], od });
  assert.equal(j.ecritures.length, 0);
  assert.equal(j.controles.refusees.length, 2);
  assert.equal(j.controles.ok, false);
});

test('JRN-6 : règle sans compte unique (null) → 471 ; règle absente de la config → erreur de config', () => {
  const j = construireJournal({ an: 2030, cfg: CFG, lignes: [L('v', 'banque-a', '2030-05-05', -10, 'ventile')], ouvertures: [] });
  assert.equal(j.ecritures[0].lignes[1].compte, '471000');
  assert.throws(() => construireJournal({ an: 2030, cfg: CFG, lignes: [L('z', 'banque-a', '2030-05-05', -10, 'inconnue')], ouvertures: [] }), /règle « inconnue » sans contrepartie en config/);
  assert.throws(() => construireJournal({ an: 2030, cfg: CFG, lignes: [L('z', 'banque-x', '2030-05-05', -10, 'frais')], ouvertures: [] }), /compte « banque-x » sans numéro en config/);
});

test('JRN-7 : FEC de contrôle relu par le lecteur commun (colonnes, auxiliaire, équilibre)', () => {
  const pieces = [{ journal: 'AC', date: '2030-05-10', piece: 'F-1', lib: 'facture', source: 'p-1', lignes: [
    { compte: '606000', debit: 1000, credit: 0 }, { compte: '401000', aux: 'F001', auxLib: 'Fournisseur un', debit: 0, credit: 1000 }] }];
  const j = construireJournal({ an: 2030, cfg: CFG, lignes: LIGNES, ouvertures: OUV, pieces });
  const { texte, erreurs } = ecrituresVersFec(j.ecritures, { an: 2030 });
  assert.deepEqual(erreurs, []);
  const r = parseFEC(texte, { details: true });
  assert.deepEqual(r.erreurs, []);
  assert.ok(texte.includes('\tF001\tFournisseur un\t'));
});

test('JRN-8 : configuration des entités valide (comptes numériques, aucune donnée réelle)', () => {
  for (const e of ['CHELSY']) {
    const c = journalDe(e);
    if (!c) continue; // l'entité n'a pas encore sa config (sous-lot 4)
    assert.deepEqual(controlerConfigJournal(c), []);
  }
  assert.deepEqual(controlerConfigJournal(CFG), []);
  assert.ok(controlerConfigJournal({ ...CFG, attente: '47' }).length > 0);
});

test('JRN-9 : à-nouveaux depuis le FEC de N-1 : bilan par compte et auxiliaire, résultat en 120/129, équilibrés', () => {
  const f = (compte, debit, credit, aux = null) => ({ compte_fec: compte, champs: { debit, credit, aux_num: aux, aux_lib: aux ? 'Nom ' + aux : null } });
  const faits = [f('101300', 0, 1000), f('512000', 1500, 0), f('401000', 200, 0, 'F1'), f('401000', 0, 500, 'F1'), f('401000', 0, 100, 'F2'),
    f('622600', 400, 0), f('768000', 0, 100), f('408100', 0, 0), f('512000', 0, 400)];
  const o = aNouveauxDuFec(faits);
  assert.deepEqual(o.map((x) => [x.compte, x.aux, x.debit, x.credit]), [['101300', null, 0, 1000], ['129000', null, 300, 0], ['401000', 'F1', 0, 300], ['401000', 'F2', 0, 100], ['512000', null, 1100, 0]]);
  assert.equal(o.reduce((s, x) => s + x.debit - x.credit, 0), 0);
  assert.throws(() => aNouveauxDuFec([f('801000', 1, 0)]), /hors classes/);
});

test('JRN-9 bis : un bénéfice de l\'an dernier est rouvert au 120, au crédit, avant répartition (lot 51i)', () => {
  const f = (compte, debit, credit) => ({ compte_fec: compte, champs: { debit, credit, aux_num: null, aux_lib: null } });
  const o = aNouveauxDuFec([f('512000', 700, 0), f('706000', 0, 1000), f('622600', 300, 0)]);
  assert.deepEqual(o.map((x) => [x.compte, x.debit, x.credit]), [['120000', 0, 700], ['512000', 700, 0]]);
});
