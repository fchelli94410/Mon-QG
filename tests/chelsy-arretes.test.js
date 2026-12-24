// Lot chelsy-arretes (fiche docs/lancements/LOT-chelsy-arretes.json) : Chelsy a l'option « arretes » dans les vrais réglages ; chaque
// relevé arrêté dans l'exercice est contrôlé (règle du lot FCI-B3-78a-2c, inchangée). Relevés et montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arretesDuJournal } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const CFG = journalDe('CHELSY');
const COMPTES = Object.entries(CFG.comptes); // [id, numéro] des vrais réglages
const rel = (/** @type {string} */ h, /** @type {string} */ au, /** @type {number | null} */ nouveau, o = {}) => ({ doc: `releve:${h}`, au, nouveau, equilibre: true, operations: 1, ...o });
const ouv = (/** @type {string} */ num, /** @type {number} */ m) => ({ origine: 'ouverture', date: '2029-01-01', source: 'an', lignes: [{ compte: num, debit: m, credit: 0, statut: 'prouve' }] });
const bq = (/** @type {string} */ id, /** @type {string} */ h, /** @type {string} */ num, /** @type {number} */ m) => ({ origine: 'banque', date: '2029-01-10', source: `${id}|${h}|1`, lignes: [{ compte: num, debit: Math.max(m, 0), credit: Math.max(-m, 0) }] });
/** chaque compte réel : à-nouveau 100,00 ; relevé de N-1 au 31/12, deux relevés de l'exercice (+5,00 puis −2,00), un relevé de N+1 */
function monde(/** @type {any} */ o = {}) {
  const ecritures = [], comptes = [];
  for (const [id, num] of COMPTES) {
    ecritures.push(ouv(num, 10000), bq(id, `${id}-1`, num, 500), bq(id, `${id}-2`, num, -200)); // inventé
    comptes.push({ compte: id, releves: [rel(`${id}-0`, '2028-12-31', 10000), rel(`${id}-1`, '2029-01-31', o.faux === id ? 10499 : 10500), rel(`${id}-2`, '2029-02-28', 10300), rel(`${id}-3`, '2030-01-31', 99999)] }); // inventé
  }
  const balance = Object.fromEntries(COMPTES.map(([, num]) => [num, { statut: 'prouve', a_prouver: 0 }]));
  return { j: { ecritures, balance, controles: { ok: true } }, rl: { comptes, a_prouver: [] } };
}

test('arretes-1 : option lue dans les vrais réglages de Chelsy, tous les comptes suivis contrôlés', () => {
  assert.equal(CFG.arretes, true);
  assert.ok(COMPTES.length >= 1);
  const { j, rl } = monde(); const st = /** @type {any[]} */ ([]);
  arretesDuJournal(j, rl, CFG, 2029, st);
  // relevés de N-1 et de N+1 hors exercice : jamais comptés
  assert.deepEqual(j.controles.arretes, { total: 2 * COMPTES.length, controles: 2 * COMPTES.length, egaux: 2 * COMPTES.length, ecarts: [], non_controles: [] });
  assert.equal(j.controles.ok, true); assert.deepEqual(st, []);
});

test('arretes-2 : premier arrêté faux d\'un centime → écart listé, contrôles faux, à-nouveau du compte à prouver', () => {
  const [id, num] = COMPTES[0];
  const { j, rl } = monde({ faux: id }); const st = /** @type {any[]} */ ([]);
  arretesDuJournal(j, rl, CFG, 2029, st);
  assert.equal(j.controles.ok, false);
  assert.deepEqual(j.controles.arretes.ecarts.map((/** @type {any} */ e) => [e.compte, e.num]), [[id, num]]);
  const an = j.ecritures.find((/** @type {any} */ e) => e.origine === 'ouverture' && e.lignes[0].compte === num);
  assert.equal(an.lignes[0].statut, 'a-prouver'); assert.match(String(an.lignes[0].raison), /premier arrêté de relevé faux/);
});

test('arretes-3 : compte sans aucun relevé de l\'exercice → statut « arrêtés du compte » à prouver, jamais vert', () => {
  const { j, rl } = monde(); rl.comptes[0].releves = rl.comptes[0].releves.filter((/** @type {any} */ r) => !r.au.startsWith('2029'));
  const st = /** @type {any[]} */ ([]);
  arretesDuJournal(j, rl, CFG, 2029, st);
  assert.ok(st.some((s) => s.quoi === `arrêtés du compte ${COMPTES[0][0]}` && s.statut === 'a-prouver'));
});

test('arretes-4 : relevé sans opérations lues (absent) → non contrôlé ; operations 0 → contrôlé', () => {
  const { j, rl } = monde(); rl.comptes[0].releves[1].operations = null;
  arretesDuJournal(j, rl, CFG, 2029, []);
  assert.ok(j.controles.arretes.non_controles.length >= 2); // lui et le suivant du compte
  const m = monde(); m.j.ecritures = m.j.ecritures.filter((/** @type {any} */ e) => !(e.origine === 'banque' && e.source.startsWith(`${COMPTES[0][0]}|`)));
  m.rl.comptes[0].releves = [rel('d', '2029-12-31', 10000, { operations: 0 })]; // inventé
  arretesDuJournal(m.j, m.rl, CFG, 2029, []);
  assert.equal(m.j.controles.arretes.ecarts.length, 0);
  assert.equal(m.j.controles.arretes.non_controles.filter((/** @type {any} */ x) => x.compte === COMPTES[0][0]).length, 0, 'operations 0 : contrôlé, jamais « non contrôlé »');
  assert.equal(m.j.controles.arretes.egaux, m.j.controles.arretes.controles); assert.equal(m.j.controles.arretes.controles, 2 * COMPTES.length - 1);
});
