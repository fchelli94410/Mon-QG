// Lot A-5a-1d1 (21/12/2026) : lecture stricte d'une ligne du FEC (compta/preuves/ligne-fec.js › lireLigneFec), cause commune des
// relectures « non » des lots A-5a-1c2 et A-5a-1c3 (lignes lues brutes : journal et compte jamais trimés ni contrôlés ; journal
// absent pris pour « pas d'ouverture »). Le module rend { ligne normalisée | null, raisons[] }. Données INVENTÉES (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireLigneFec, dateOk, codeJournal } from '../compta/preuves/ligne-fec.js';

const ok = { cle: 'k1', journal: 'AN', date: '2031-01-01', compte: '512000', debit: 500, credit: 0, aux_num: 'T1' }; // inventé
const fait = { journal_fec: 'AN', date: '2031-01-01', compte_fec: '512000', champs: { debit: 500, credit: 0, aux_num: 'T1' } }; // inventé

test('ligne-fec : ligne lisible = { ligne normalisée, raisons [] }, champs d\'origine gardés', () => {
  const { ligne, raisons } = lireLigneFec(ok);
  assert.deepEqual(raisons, []);
  assert.equal(ligne?.journal, 'AN'); assert.equal(ligne?.compte, '512000'); assert.equal(ligne?.date, '2031-01-01');
  assert.equal(ligne?.debit, 500); assert.equal(ligne?.credit, 0); assert.equal(ligne?.cle, 'k1'); assert.equal(ligne?.aux_num, 'T1');
});

test('ligne-fec : journal trimé et en majuscules', () => {
  for (const j of ['an', 'AN  ', ' An', ' an ']) {
    const r = lireLigneFec({ ...ok, journal: j });
    assert.equal(r.ligne?.journal, 'AN', `« ${j} »`); assert.deepEqual(r.raisons, [], `« ${j} »`);
  }
  assert.equal(codeJournal(' an '), 'AN'); assert.equal(codeJournal('OD'), 'OD');
});

test('ligne-fec : journal null, absent, vide, blanc ou non texte = « journal-illisible », jamais « pas d\'ouverture »', () => {
  for (const j of [null, undefined, '', '   ', 7, {}, [], true]) {
    const r = lireLigneFec({ ...ok, journal: j });
    assert.ok(r.raisons.includes('journal-illisible'), String(j)); assert.equal(r.ligne?.journal, null, String(j));
  }
  const sans = /** @type {any} */ ({ ...ok }); delete sans.journal;
  assert.ok(lireLigneFec(sans).raisons.includes('journal-illisible'));
  for (const j of [null, undefined, '', 7, {}]) assert.equal(codeJournal(j), null, String(j));
});

test('ligne-fec : compte trimé ; moins de 3 chiffres, pas uniquement des chiffres, classe hors 1-7 = « compte-illisible »', () => {
  for (const c of [' 775000', '775000 ', ' 775000 ', '512']) {
    const r = lireLigneFec({ ...ok, compte: c }); assert.equal(r.ligne?.compte, String(c).trim(), String(c)); assert.deepEqual(r.raisons, [], String(c));
  }
  for (const c of [null, undefined, '', '   ', 'abc', '77a000', '775 000', '101 000', '0775', '800000', '900', '-775', '7.75', 7.5, NaN, {}, '7', '77', ' 51 ', 51, 775000, 512, '７７５０００', '775\u200b000', '\u200b775000', '٧٧٥٠٠٠']) {
    const r = lireLigneFec({ ...ok, compte: c });
    assert.equal(r.ligne?.compte, null, String(c)); assert.ok(r.raisons.includes('compte-illisible'), String(c));
  }
  const sans = /** @type {any} */ ({ ...ok }); delete sans.compte;
  assert.ok(lireLigneFec(sans).raisons.includes('compte-illisible'));
});

test('ligne-fec : fait du FEC rangé (compte_fec, journal_fec, champs) lu de la même façon que compte', () => {
  const r = lireLigneFec({ ...fait, compte_fec: ' 512000 ', journal_fec: ' an' });
  assert.deepEqual(r.raisons, []);
  assert.equal(r.ligne?.compte, '512000'); assert.equal(r.ligne?.journal, 'AN'); assert.equal(r.ligne?.debit, 500); assert.equal(r.ligne?.credit, 0);
  for (const c of [null, '', '101 000', '51', 'abc']) {
    const x = lireLigneFec({ ...fait, compte_fec: c });
    assert.equal(x.ligne?.compte, null, String(c)); assert.ok(x.raisons.includes('compte-illisible'), String(c));
  }
  for (const champs of [null, undefined, 3, { debit: NaN, credit: 0 }, { debit: 0, credit: '5' }]) {
    assert.ok(lireLigneFec({ ...fait, champs }).raisons.includes('montant-illisible'), JSON.stringify(champs));
  }
});

test('ligne-fec : date AAAA-MM-JJ réelle, sinon « fec-ligne-non-datee »', () => {
  for (const d of [null, undefined, '', '2031-02-30', '2031-13-01', '01/01/2031', '2031-1-1', ' 2031-01-01', 20310101]) {
    const r = lireLigneFec({ ...ok, date: d }); assert.equal(r.ligne?.date, null, String(d)); assert.ok(r.raisons.includes('fec-ligne-non-datee'), String(d));
  }
  assert.equal(dateOk('2032-02-29'), true); assert.equal(dateOk('2031-02-29'), false);
});

test('ligne-fec : débit ou crédit qui n\'est pas un entier = « montant-illisible »', () => {
  for (const v of [null, undefined, NaN, '500', 2.5, Infinity, 2 ** 53, -(2 ** 53), Number.MAX_VALUE, 1e300]) for (const [d, c] of [[v, 0], [0, v]]) {
    const r = lireLigneFec({ ...ok, debit: d, credit: c });
    assert.ok(r.raisons.includes('montant-illisible'), `${d}/${c}`);
  }
});

test('ligne-fec : élément null ou non objet = { ligne: null, raisons: [« ligne-fec-illisible »] }, jamais ignoré', () => {
  for (const l of [null, undefined, 3, 'AN;512000', [], true]) {
    const r = lireLigneFec(l);
    assert.equal(r.ligne, null, String(l)); assert.deepEqual(r.raisons, ['ligne-fec-illisible'], String(l));
  }
});

test('ligne-fec : chaque raison rendue est d\'une liste fermée, plusieurs raisons à la fois', () => {
  const r = lireLigneFec({ journal: null, compte: '7', date: 'x', debit: NaN, credit: 0 });
  assert.deepEqual([...r.raisons].sort(), ['compte-illisible', 'fec-ligne-non-datee', 'journal-illisible', 'montant-illisible']);
  assert.ok(r.ligne !== null);
});

// relecture 1 du lot A-5a-1d1 (21/12/2026) : corrections GRAVE, MOYEN et FAIBLE
test('ligne-fec (GRAVE) : journal invisible, pollué, homoglyphe ou signe seul = « journal-illisible »', () => {
  const pollues = ['\u200b', '\u2060', '\u00ad', '\u0000', '\u0085', 'AN\u200b', 'A\u200bN', '\u200bAN', 'AN\u0000', 'ＡＮ', '\u0410N', 'A\u041d',
    '?', '-', '_', '.', 'A--N', 'AN-', '-AN', 'A  N', 'A\tN', 'É', 'ÀN'];
  for (const j of pollues) {
    assert.equal(codeJournal(j), null, JSON.stringify(j));
    const r = lireLigneFec({ ...ok, journal: j });
    assert.equal(r.ligne?.journal, null, JSON.stringify(j)); assert.ok(r.raisons.includes('journal-illisible'), JSON.stringify(j));
  }
});

test('ligne-fec (GRAVE) : toUpperCase n\'invente pas de journal (« ﬁ » ≠ FI, « ſ » ≠ S) : liste blanche ASCII avant les majuscules', () => {
  for (const j of ['\ufb01', 'ſ', 'AN\u017f', '\u0131', 'ß']) assert.equal(codeJournal(j), null, JSON.stringify(j));
  for (const [j, v] of [[' an ', 'AN'], ['ach', 'ACH'], ['A-N', 'A-N'], ['bq_1', 'BQ_1'], ['O.D', 'O.D'], ['A N', 'A N'], ['01', '01']]) assert.equal(codeJournal(j), v, j);
});

test('ligne-fec (MOYEN) : compte en nombre = « compte-illisible » (texte seul, chiffres ASCII après trim)', () => {
  for (const c of [512000, 775000, 6061]) {
    const r = lireLigneFec({ ...ok, compte: c }); assert.equal(r.ligne?.compte, null, String(c)); assert.ok(r.raisons.includes('compte-illisible'), String(c));
    assert.ok(lireLigneFec({ ...fait, compte_fec: c }).raisons.includes('compte-illisible'), String(c));
  }
});

test('ligne-fec (MOYEN) : montant entier hors des entiers sûrs (2^53 et plus) = « montant-illisible »', () => {
  assert.deepEqual(lireLigneFec({ ...ok, debit: 2 ** 53 - 1, credit: 0 }).raisons, []);
  for (const v of [2 ** 53, 2 ** 60, -(2 ** 53)]) {
    assert.ok(lireLigneFec({ ...ok, debit: v }).raisons.includes('montant-illisible'), String(v));
    assert.ok(lireLigneFec({ ...fait, champs: { debit: 0, credit: v } }).raisons.includes('montant-illisible'), String(v));
  }
});

test('ligne-fec (MOYEN) : champs contradictoires (compte / compte_fec, journal / journal_fec, débit-crédit / champs) = ligne illisible', () => {
  const contra = [
    { ...fait, compte: '512000', compte_fec: '411000' }, { ...fait, compte: '512000', compte_fec: null }, { ...fait, compte: '512000', compte_fec: '51' },
    { ...fait, journal: 'AN', journal_fec: 'OD' }, { ...fait, journal: 'AN', journal_fec: '' },
    { ...ok, journal_fec: 'OD' }, { ...ok, compte_fec: '411000' },
    { ...fait, debit: 600 }, { ...fait, credit: 1 }, { ...fait, debit: '500' }, { ...ok, champs: { debit: 400, credit: 0 } },
    { ...ok, champs: { debit: 500, credit: 0, aux_num: 'T2' } },
  ]; // inventé
  for (const l of contra) {
    const r = lireLigneFec(l);
    assert.equal(r.ligne, null, JSON.stringify(l)); assert.deepEqual(r.raisons, ['ligne-fec-illisible'], JSON.stringify(l));
  }
  // les mêmes valeurs lues des deux côtés ne se contredisent pas
  for (const l of [{ ...fait, compte: '512000', compte_fec: ' 512000 ' }, { ...fait, journal: 'an', journal_fec: ' AN' }, { ...fait, debit: 500, credit: 0 },
    { ...ok, champs: { debit: 500, credit: 0, aux_num: 'T1' } }]) assert.deepEqual(lireLigneFec(l).raisons, [], JSON.stringify(l));
});

test('ligne-fec (FAIBLE) : aux_num au premier niveau, journal_fec et compte_fec bruts non recopiés', () => {
  const r = lireLigneFec({ ...fait, journal_fec: ' an', compte_fec: ' 512000 ' });
  assert.equal(r.ligne?.aux_num, 'T1');
  assert.ok(!('journal_fec' in /** @type {any} */ (r.ligne)) && !('compte_fec' in /** @type {any} */ (r.ligne)));
  const sansAux = lireLigneFec({ ...fait, champs: { debit: 500, credit: 0 } });
  assert.ok(!Object.prototype.hasOwnProperty.call(sansAux.ligne, 'aux_num'), 'pas de champ aux_num inventé');
  const plat = /** @type {any} */ ({ ...ok }); delete plat.aux_num;
  assert.ok(!Object.prototype.hasOwnProperty.call(lireLigneFec(plat).ligne, 'aux_num'));
});

test('ligne-fec (FAIBLE) : année de la date entre 1900 et 2099', () => {
  for (const d of ['1899-12-31', '2100-01-01', '0000-01-01', '9999-12-31']) {
    assert.equal(dateOk(d), false, d); assert.ok(lireLigneFec({ ...ok, date: d }).raisons.includes('fec-ligne-non-datee'), d);
  }
  for (const d of ['1900-01-01', '2099-12-31']) assert.equal(dateOk(d), true, d);
});
