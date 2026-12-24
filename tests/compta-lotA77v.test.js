// Lot A77v (étape 77, validation commune des journaux, 24/12/2026) : comparaison d'un journal validé et d'un journal recalculé.
// Un test au moins par cas et par panne de docs/lancements/LOT-A77v.json. Données inventées, centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerJournaux, classerEcriture, canon } from '../compta/faits/validation.js';

const L = (compte, debit, credit, x = {}) => ({ compte, debit, credit, ...x });
const E = (source, x = {}) => ({ journal: 'BQ1', date: '2025-03-10', num: 'BQ1-000001', piece: source, lib: 'libellé inventé', source, origine: 'banque',
  lignes: [L('512010', 0, 1234, { statut: 'prouve', raison: null }), L('606300', 1234, 0, { statut: 'a-prouver', raison: 'à prouver', preuve: null, lettrage: null })], ...x });
const J = (...ecritures) => ({ ecritures });
const cmp = (a, b, o) => comparerJournaux(J(...a), J(...b), o);
const vide = { identiques: 0, preuve: [], descriptif: [], comptable: [], nouvelles: [], disparues: [], corrections_requises: 0 };
const res = (x) => ({ version: 'validation-1', ...vide, ...x });

test('recalcul sans changement : tout identique', () => {
  assert.deepEqual(cmp([E('a'), E('b')], [E('a'), E('b')]), res({ identiques: 2 }));
});

test('preuve, raison et lettrage ajoutés : preuve seule, aucune correction', () => {
  const b = E('a'); b.lignes[1] = { ...b.lignes[1], statut: 'reliee', raison: null, preuve: { fait: 'f1', doc: 'd1' } };
  assert.deepEqual(cmp([E('a')], [b]), res({ preuve: ['a'] }));
  const c = E('a'); c.lignes[1] = { ...c.lignes[1], lettrage: 'AA' };
  assert.deepEqual(cmp([E('a')], [c]), res({ preuve: ['a'] }));
  assert.deepEqual(classerEcriture(E('a'), c), { classe: 'preuve', champs: ['lettrage'] });
});

test('montant ou compte changé : comptable, champ nommé', () => {
  const b = E('a'); b.lignes = [L('512010', 0, 1235), L('606300', 1235, 0)];
  assert.deepEqual(cmp([E('a')], [b]), res({ comptable: [{ source: 'a', champs: ['lignes'] }], corrections_requises: 1 }));
  const c = E('a'); c.lignes = [c.lignes[0], { ...c.lignes[1], compte: '615200' }];
  assert.equal(cmp([E('a')], [c]).comptable[0].source, 'a');
});

test('date et libellé changés ensemble : comptable, les deux champs nommés', () => {
  assert.deepEqual(cmp([E('a')], [E('a', { date: '2025-03-11', lib: 'autre' })]).comptable, [{ source: 'a', champs: ['date', 'lib'] }]);
});

test('libellé, pièce, date de pièce, libellé de journal, origine ou nom de tiers seuls : descriptif, compté à corriger', () => {
  for (const [k, v] of [['lib', 'autre'], ['piece', 'p2'], ['pieceDate', '2025-03-01'], ['journalLib', 'Banque'], ['origine', 'od']]) {
    assert.deepEqual(cmp([E('a')], [E('a', { [k]: v })]), res({ descriptif: [{ source: 'a', champs: [k] }], corrections_requises: 1 }), k);
  }
  const b = E('a'); b.lignes = [b.lignes[0], { ...b.lignes[1], aux: 'T1', auxLib: 'Nom un' }];
  const c = E('a'); c.lignes = [c.lignes[0], { ...c.lignes[1], aux: 'T1', auxLib: 'Nom deux' }];
  assert.deepEqual(cmp([b], [c]).descriptif, [{ source: 'a', champs: ['auxLib'] }]);
});

test('nouvelle et disparue, jamais appariées par le contenu', () => {
  assert.deepEqual(cmp([E('a'), E('b')], [E('a'), E('c')]), res({ identiques: 1, nouvelles: ['c'], disparues: ['b'], corrections_requises: 2 }));
});

test('renumérotation seule : identique', () => {
  assert.deepEqual(cmp([E('a', { num: 'BQ1-000001' })], [E('z', { num: 'BQ1-000001', date: '2025-01-02' }), E('a', { num: 'BQ1-000002' })]), res({ identiques: 1, nouvelles: ['z'], corrections_requises: 1 }));
});

test('lignes dans un autre ordre : identique ; deux lignes égales puis une seule : comptable', () => {
  const b = E('a'); b.lignes = [b.lignes[1], b.lignes[0]];
  assert.deepEqual(cmp([E('a')], [b]), res({ identiques: 1 }));
  const d = E('a', { lignes: [L('512010', 0, 200), L('606300', 100, 0), L('606300', 100, 0)] });
  const u = E('a', { lignes: [L('512010', 0, 200), L('606300', 200, 0)] });
  assert.equal(cmp([d], [u]).comptable.length, 1);
});

test('lignes égales avec preuves différentes, réordonnées : identique', () => {
  const p = (x) => L('606300', 100, 0, { preuve: { doc: x, fait: 'f' } });
  const a = E('a', { lignes: [L('512010', 0, 200), p('d1'), p('d2')] }), b = E('a', { lignes: [p('d2'), L('512010', 0, 200), p('d1')] });
  assert.deepEqual(cmp([a], [b]), res({ identiques: 1 }));
});

test('changement de journal : comptable', () => {
  assert.deepEqual(cmp([E('a', { journal: 'OD' })], [E('a', { journal: 'PG' })]).comptable, [{ source: 'a', champs: ['journal'] }]);
});

test('même source réattribuée à une autre opération : comptable', () => {
  assert.equal(cmp([E('a')], [E('a', { date: '2025-07-01', lignes: [L('512010', 999, 0), L('706000', 0, 999)] })]).comptable.length, 1);
});

test('à-nouveaux : une ligne changée = comptable', () => {
  const an = (n) => E('ouverture-2025', { journal: 'AN', date: '2025-01-01', origine: 'ouverture', lignes: [L('101000', 0, n), L('211000', n, 0), L('164000', 0, 0), L('120000', 0, 0)] });
  assert.equal(cmp([an(500)], [an(501)]).comptable[0].source, 'ouverture-2025');
});

test('absent contre null : identique ; clés de preuve dans un autre ordre : identique', () => {
  const a = E('a'); a.lignes = [L('512010', 0, 1234), L('606300', 1234, 0)];
  const b = E('a'); b.lignes = [L('512010', 0, 1234, { preuve: null, lettrage: null, aux: null, raison: null, statut: null }), L('606300', 1234, 0, { auxLib: null })];
  assert.deepEqual(cmp([a], [b]), res({ identiques: 1 }));
  const c = E('a'); c.lignes[1] = { ...c.lignes[1], preuve: { doc: 'd', fait: 'f' } };
  const d = E('a'); d.lignes[1] = { ...d.lignes[1], preuve: { fait: 'f', doc: 'd' } };
  assert.deepEqual(cmp([c], [d]), res({ identiques: 1 }));
  assert.equal(canon({ b: 1, a: [null, undefined] }), canon({ a: [null, null], b: 1 }));
});

test('journal LMNP contre journal de société (champs facultatifs absents d\'un seul côté) : descriptif', () => {
  const lmnp = E('a', { journalLib: 'Banque', pieceDate: '2025-03-10' }), soc = E('a');
  assert.deepEqual(cmp([soc], [lmnp]).descriptif, [{ source: 'a', champs: ['pieceDate', 'journalLib'] }]);
});

test('champ inconnu : erreur, rien de classé', () => {
  assert.deepEqual(cmp([E('a')], [E('a', { nouveauChamp: 1 })]), { erreur: 'champ-inconnu', champs: ['nouveauChamp'] });
  const b = E('a'); b.lignes[0] = { ...b.lignes[0], bien: 'x' };
  assert.deepEqual(cmp([b], [E('a')]), { erreur: 'champ-inconnu', champs: ['lignes.bien'] });
});

test('source absente ou en double : erreur', () => {
  assert.deepEqual(cmp([E('a', { source: '' })], [E('a')]), { erreur: 'source-absente' });
  assert.deepEqual(cmp([E('a')], [E('a'), E('a')]), { erreur: 'source-en-double' });
});

test('exercices différents : erreur ; an passé par l\'appelant', () => {
  assert.deepEqual(comparerJournaux({ an: 2025, ecritures: [E('a')] }, { an: 2026, ecritures: [E('a')] }), { erreur: 'exercice-different' });
  assert.deepEqual(comparerJournaux({ an: 2025, ecritures: [E('a')] }, J(E('a')), { an: 2026 }), { erreur: 'exercice-different' });
  assert.equal(comparerJournaux({ an: 2025, ecritures: [E('a')] }, J(E('a')), { an: 2025 }).identiques, 1);
});

test('pannes : journal absent, illisible, montant manquant jamais lu comme zéro', () => {
  assert.deepEqual(comparerJournaux(null, J()), { erreur: 'valide-absent' });
  assert.deepEqual(comparerJournaux(J(), undefined), { erreur: 'nouveau-absent' });
  const mauvais = [
    'x', {}, { ecritures: 'x' }, J(null), J(E('a', { lignes: [] })), J(E('a', { lignes: 'x' })), J(E('a', { date: '' })), J(E('a', { date: '10/03/2025' })), J(E('a', { journal: '' })),
    J(E('a', { journal: undefined })), J(E('a', { lignes: [L('512010', 0, 10), { compte: '606300', debit: 10 }] })), J(E('a', { lignes: [L('512010', 0, 10), L('606300', 10.5, 0)] })),
    J(E('a', { lignes: [L('512010', 0, 10), L('', 10, 0)] })), J(E('a', { lignes: [L('512010', 0, 10), null] }))
  ];
  for (const m of mauvais) {
    assert.deepEqual(comparerJournaux(m, J(E('a'))), { erreur: 'journal-illisible' }, JSON.stringify(m));
    assert.deepEqual(comparerJournaux(J(E('a')), m), { erreur: 'journal-illisible' }, JSON.stringify(m));
  }
});

test('sortie : sources et nombres seulement, aucun montant', () => {
  const b = E('a'); b.lignes = [L('512010', 0, 98765), L('606300', 98765, 0)];
  assert.doesNotMatch(JSON.stringify(cmp([E('a'), E('b')], [b, E('c')])), /1234|98765/);
});

// Lot FCI-71j : pieceManque = champ d'écriture « preuve » (apparition ou disparition seule) ; avec une date de pièce qui change = descriptif
test('71j-8 : classerEcriture : pieceManque seul = preuve ; pieceDate posée en même temps = descriptif ; journal qui le porte : pas de champ inconnu', () => {
  const m = { pieceManque: { cas: 'lecture-ia', papier: 'p' } };
  assert.deepEqual(classerEcriture(E('a'), E('a', m)), { classe: 'preuve', champs: ['pieceManque'] });
  assert.deepEqual(classerEcriture(E('a', m), E('a')), { classe: 'preuve', champs: ['pieceManque'] });
  assert.equal(classerEcriture(E('a', m), E('a', { pieceDate: '2025-03-01' })).classe, 'descriptif');
  const r = comparerJournaux({ ecritures: [E('a', m)] }, { ecritures: [E('a', m)] });
  assert.ok(!r.erreur, JSON.stringify(r));
});
