// Lot FCI-B3-78a-2c (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2c.md v2 § 6) : solde du journal de l'appli à
// CHAQUE arrêté de relevé (option « arretes » de la config d'une entité). Lignes rattachées par relevé (id « compte|relevé|rang »),
// jamais par date ; cascade « non contrôlé » après un relevé non contrôlable ; option absente = aucun changement. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, arretesDuJournal } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { controlesOk } from '../api/_compta_journal_entite.js';

const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001', x: '512200' }, journaux: { b: { code: 'BQ1' }, x: { code: 'BQ2' } }, contreparties: { it: '768000', in: '580000' } };
const AR = { ...BASE, arretes: true };
// à-nouveau : 100,00 sur le compte b au 31/12 N-1
const FEC = [{ compte_fec: '512001', date: '2028-12-31', libelle_imprime: null, journal_fec: 'BQ', champs: { debit: 10000, credit: 0 } }, { compte_fec: '101000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 0, credit: 10000 } }];
const lig = (/** @type {string} */ rel, /** @type {number} */ rang, /** @type {string} */ date, /** @type {number} */ montant, compte = 'b', regle = 'it') => [`${compte}|${rel}|${rang}`, compte, date, montant, 'Opération', regle, null, null, 'reliee', null, null];
const rel = (/** @type {string} */ h, /** @type {string} */ du, /** @type {string} */ au, /** @type {number | null} */ nouveau, o = {}) => ({ doc: `releve:${h}`, du, au, ancien: 0, nouveau, total_debit: 0, total_credit: 0, equilibre: true, operations: 1, ...o });
const run = (/** @type {any[]} */ lignes, /** @type {any[]} */ rels, /** @type {any} */ cfg = AR, /** @type {any} */ x = {}) => journalEntite({ an: 2029, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: FEC, releves: { comptes: [{ compte: 'b', releves: rels, solde_31_12: x.solde ?? null }, ...(x.autres || [])], a_prouver: x.a_prouver || [] }, suivants: [], fiches: [], dat: null, gl: null });
// trois relevés justes : 100 → 105 (31/01) → 103 (28/02) → 110 (31/03)
const L3 = [lig('H1', 1, '2029-01-10', 500), lig('H2', 1, '2029-02-10', -200), lig('H3', 1, '2029-03-10', 700)];
const R3 = [rel('H1', '2029-01-01', '2029-01-31', 10500), rel('H2', '2029-02-01', '2029-02-28', 10300), rel('H3', '2029-03-01', '2029-03-31', 11000)];
const ouv = (/** @type {any} */ j) => j.ecritures.find((/** @type {any} */ e) => e.origine === 'ouverture').lignes.find((/** @type {any} */ y) => y.compte === '512001');

test('78a-2c-1 : trois relevés justes → 3/3 égaux, ok ; config FCI avec l\'option, Chelsy sans', () => {
  const r = run(L3, R3);
  const a = r.journal.controles.arretes;
  assert.deepEqual({ total: a.total, controles: a.controles, egaux: a.egaux, ecarts: a.ecarts, non: a.non_controles }, { total: 3, controles: 3, egaux: 3, ecarts: [], non: [] });
  assert.equal(r.journal.controles.ok, true);
  assert.equal(journalDe('FCI').arretes, true);
  assert.equal(journalDe('CHELSY').arretes, true); // lot chelsy-arretes : Chelsy a l'option
});

test('78a-2c-2 : option absente → aucun champ arretes, contrôles identiques', () => {
  const sans = run(L3, R3, BASE).journal.controles;
  assert.equal(sans.arretes, undefined);
  const avec = { ...run(L3, R3).journal.controles }; delete avec.arretes;
  assert.deepEqual(avec, sans);
});

test('78a-2c-3 : opération datée le jour d\'arrêté du relevé 1 mais portée par le relevé 2 → égaux (rattachement par relevé)', () => {
  const L = [lig('H1', 1, '2029-01-10', 500), lig('H2', 1, '2029-01-31', -200)];
  const R = [rel('H1', '2029-01-01', '2029-01-31', 10500), rel('H2', '2029-01-31', '2029-02-28', 10300)];
  const a = run(L, R).journal.controles.arretes;
  assert.equal(a.egaux, 2); assert.deepEqual(a.ecarts, []);
});

test('78a-2c-4 : relevé à cheval sur le 01/01 (ligne N-1 hors journal) → égal ; relevé arrêté après le 31/12 ignoré ; compte non suivi ignoré', () => {
  const L = [lig('H0', 2, '2029-01-05', 300), lig('H9', 1, '2029-12-20', 100)];
  const R = [rel('H0', '2028-12-15', '2029-01-15', 10300), rel('H9', '2029-12-15', '2030-01-15', 99999)];
  const autres = [{ compte: 'z', releves: [rel('Z1', '2029-01-01', '2029-01-31', 1)] }];
  const a = run(L, R, AR, { autres }).journal.controles.arretes;
  assert.deepEqual({ total: a.total, egaux: a.egaux }, { total: 1, egaux: 1 });
});

test('78a-2c-5 : ligne manquante au relevé 2 → écart relevés 2 et 3, ok faux, robot rouge même en a-comparer ; à-nouveau NON marqué', () => {
  const r = run([L3[0], L3[2]], R3);
  const a = r.journal.controles.arretes;
  assert.deepEqual(a.ecarts.map((/** @type {any} */ e) => [e.compte, e.num, e.date, e.attendu, e.journal]), [['b', '512001', '2029-02-28', 10300, 10500], ['b', '512001', '2029-03-31', 11000, 11200]]);
  assert.equal(r.journal.controles.ok, false);
  const k = { ...r.journal.controles, soldes_banque: [{ egal: true }, { egal: true }] };
  assert.equal(controlesOk(k, { absent: false, sansCause: 0 }, { ...AR, comparaison: 'a-comparer' }), false);
  assert.equal(controlesOk({ ...k, arretes: { ...a, ecarts: [] } }, { absent: false, sansCause: 0 }, { ...AR, comparaison: 'a-comparer' }), true);
  assert.equal(ouv(r.journal).statut, 'prouve');
});

test('78a-2c-6 : ligne manquante au relevé 1 → premier arrêté faux : jambe d\'ouverture du compte « à prouver »', () => {
  const r = run([L3[1], L3[2]], R3);
  assert.equal(ouv(r.journal).statut, 'a-prouver');
  assert.match(ouv(r.journal).raison, /premier arrêté de relevé faux au 31\/01\/2029/);
});

test('78a-2c-7 : relevé 2 aux lignes incomplètes → relevés 2 et 3 non contrôlés (cascade), ok vrai ; carte différée n\'écarte pas', () => {
  const ap = [{ compte: 'b', doc: 'releve:H2', raison: 'lignes du journal de banque incomplètes' }];
  const r = run([L3[0], L3[2]], R3, AR, { a_prouver: ap });
  const a = r.journal.controles.arretes;
  assert.deepEqual({ c: a.controles, e: a.egaux, n: a.non_controles.map((/** @type {any} */ x) => [x.date, x.raison]) }, { c: 1, e: 1, n: [['2029-02-28', 'lignes du journal de banque incomplètes'], ['2029-03-31', 'lignes du journal de banque incomplètes']] });
  assert.equal(r.journal.controles.ok, run([L3[0], L3[2]], R3, BASE, { a_prouver: ap }).journal.controles.ok, 'non contrôlé : ok inchangé par l\'option');
  assert.equal(controlesOk({ ...r.journal.controles, soldes_banque: [{ egal: true }, { egal: true }] }, { absent: false, sansCause: 0 }, { ...AR, comparaison: 'a-comparer' }), true);
  const c2 = run(L3, R3, AR, { a_prouver: [{ compte: 'b', doc: 'releve:H2', raison: 'carte à débit différé : écart' }] }).journal.controles.arretes;
  assert.equal(c2.egaux, 3);
  const c3 = run(L3, R3, AR, { a_prouver: [{ compte: 'b', doc: 'releve:H2', raison: 'nouveau non rangé en fait (introuvable dans le texte)' }] }).journal.controles.arretes;
  assert.equal(c3.controles, 1, '« non rangé en fait » écarte (raison qui ne commence pas par ces mots)');
  const c4 = run(L3, [R3[0], rel('H2', '2029-02-01', '2029-02-28', 10300, { equilibre: false }), R3[2]]).journal.controles.arretes;
  assert.equal(c4.controles, 1, 'soldes imprimés incohérents : non contrôlable');
  const c5 = run(L3, [R3[0], rel('H2', '2029-02-01', '2029-02-28', null), R3[2]]).journal.controles.arretes;
  assert.equal(c5.controles, 1, 'solde imprimé non lu : non contrôlable');
});

test('78a-2c-8 : point sans doc (rupture) → tous non contrôlés + statut « aucun arrêté contrôlé » ; « fin d\'année non couverte » n\'écarte pas', () => {
  const r = run(L3, R3, AR, { a_prouver: [{ compte: 'b', doc: null, raison: 'soldes non enchaînés (relevés x)' }] });
  const a = r.journal.controles.arretes;
  assert.equal(a.controles, 0); assert.equal(a.non_controles.length, 3);
  const s = r.statuts.find((/** @type {any} */ x) => /aucun arrêté de relevé contrôlé/.test(x.raison));
  assert.ok(s); assert.deepEqual(s.comptes, ['512001']);
  assert.equal(r.journal.balance['512001'].statut, 'a-prouver');
  assert.equal(run(L3, R3, AR, { a_prouver: [{ compte: 'b', doc: null, raison: 'fin d\'année non couverte' }] }).journal.controles.arretes.egaux, 3);
});

test('78a-2c-9 : prélèvement de carte en parts (#1, #2) et virement interne entre deux comptes suivis', () => {
  const L = [[`b|H1|1#1`, 'b', '2029-01-10', -100, 'Carte', 'it', null, null, 'reliee', null, null], [`b|H1|1#2`, 'b', '2029-01-10', -50, 'Carte', 'it', null, null, 'reliee', null, null], lig('H1', 2, '2029-01-20', -1000, 'b', 'in'), lig('X1', 1, '2029-01-21', 1000, 'x', 'in')];
  const autres = [{ compte: 'x', releves: [rel('X1', '2029-01-01', '2029-01-31', 1000)] }];
  const a = run(L, [rel('H1', '2029-01-01', '2029-01-31', 10000 - 150 - 1000)], AR, { autres }).journal.controles.arretes;
  assert.deepEqual({ total: a.total, egaux: a.egaux }, { total: 2, egaux: 2 });
});

test('78a-2c-11 : relevé sans date d\'arrêté → compté, non contrôlé, et les autres du compte non contrôlés ; OD datée ≤ arrêté comptée', () => {
  const a = run(L3, [...R3, rel('H4', '2029-04-01', null, 11000)]).journal.controles.arretes;
  assert.deepEqual({ t: a.total, c: a.controles, n: a.non_controles.length }, { t: 4, c: 0, n: 4 });
  // OD de l'appli sur le compte de banque : comptée à l'arrêté qui suit sa date, pas avant
  const j = { controles: { ok: true }, ecritures: [
    { origine: 'ouverture', source: 'o', date: '2029-01-01', lignes: [{ compte: '512001', debit: 10000, credit: 0 }] },
    { origine: 'banque', source: 'b|H1|1', date: '2029-01-10', lignes: [{ compte: '512001', debit: 500, credit: 0 }] },
    { origine: 'od', source: 'od-x', date: '2029-02-15', lignes: [{ compte: '512001', debit: 0, credit: 300 }] }] };
  arretesDuJournal(j, { comptes: [{ compte: 'b', releves: [rel('H1', '2029-01-01', '2029-01-31', 10500), rel('H2', '2029-02-01', '2029-02-28', 10200)] }], a_prouver: [] }, { comptes: { b: '512001' } }, 2029, []);
  assert.deepEqual([j.controles.arretes.egaux, j.controles.arretes.ecarts], [2, []]);
});

test('78a-2c-10 : coupon 764000 : raison « nature du montant retenu non lue »', () => {
  assert.match(journalDe('FCI').lignes_a_prouver['764000'], /nature du montant retenu non lue/);
});
