// Lot C2-SCI-B : compte de contrepartie d'une ligne de banque choisi par le nom de tiers imprimé dans le libellé (config
// journal-entites › compte_libelle), sans toucher la règle de classement ; moteur commun : champ « contre » facultatif.
// Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { construireJournal, controlerConfigJournal, journalDe } from '../compta/faits/journal.js';

const CFG = journalDe('CHELSY');
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const R = 'chelsy-avances', N = Object.entries(CFG.compte_libelle.noms);
const lig = (/** @type {string} */ id, /** @type {string} */ lib, regle = R, statut = 'a-prouver') => [id, 'chelsy-ca-courant', '2029-06-01', 12300, lib, regle, null, null, statut, statut === 'reliee' ? null : 'r', null];
const run = (/** @type {any[]} */ lignes, cfg = CFG) => journalEntite({ an: 2029, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null }).journal;
const contre = (/** @type {any} */ j, /** @type {string} */ id) => j.ecritures.find((/** @type {any} */ e) => e.source === id).lignes[1];

test('C2-SCI-B-1 : config CHELSY valide ; un nom de la table = son compte ; règle de classement inchangée', () => {
  assert.deepEqual(controlerConfigJournal(CFG), []);
  assert.ok(CFG.compte_libelle.regles.includes(R), 'remboursements de comptes courants des SCI dans la table');
  const j = run(N.map(([k], i) => lig(`n${i}`, `01.06 Virement SCI ${k.toLowerCase()} | rembccassocie`)));
  N.forEach(([, c], i) => assert.equal(contre(j, `n${i}`).compte, c));
  assert.equal(CFG.contreparties[R] !== undefined, true);
});

test('C2-SCI-B-2 : aucun nom ou deux noms = compte d\'attente, à prouver avec la raison ; autre règle non touchée', () => {
  const [a, b] = N.filter(([, c], i, t) => t.findIndex(([, x]) => x === c) === i);
  const j = run([lig('z', '01.06 Virement SCI Inconnue | rembcc'), lig('d', `01.06 Virement ${a[0]} ${b[0]}`), lig('o', `01.06 Virement ${a[0]}`, 'chelsy-interets')]);
  assert.equal(contre(j, 'z').compte, CFG.attente); assert.match(contre(j, 'z').raison, /aucun nom/); assert.equal(contre(j, 'z').statut, 'a-prouver');
  assert.equal(contre(j, 'd').compte, CFG.attente); assert.match(contre(j, 'd').raison, /plusieurs tiers/);
  assert.equal(contre(j, 'o').compte, CFG.contreparties['chelsy-interets']);
});

test('C2-SCI-B-3 : moteur commun : contre facultatif, illisible = refus ; config compte_libelle mal formée signalée', () => {
  const cfg = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512000' }, journaux: { b: { code: 'BQ' } }, contreparties: { r: '455001' } };
  const l = (/** @type {any} */ x) => ({ id: 'x', compte: 'b', date: '2029-02-01', montant: 500, libelle: 'l', regle: 'r', statut: 'a-prouver', ...x });
  assert.equal(construireJournal({ an: 2029, cfg, lignes: [l({})] }).ecritures[0].lignes[1].compte, '455001');
  assert.equal(construireJournal({ an: 2029, cfg, lignes: [l({ contre: '455000' })] }).ecritures[0].lignes[1].compte, '455000');
  assert.throws(() => construireJournal({ an: 2029, cfg, lignes: [l({ contre: '45x' })] }), /contrepartie illisible/);
  const e = controlerConfigJournal({ ...cfg, compte_libelle: { regles: ['inconnue'], noms: { AB: '1' } } }).join();
  assert.match(e, /compte_libelle\.regles/); assert.match(e, /compte_libelle\.noms/);
  assert.match(controlerConfigJournal({ ...cfg, compte_libelle: { regles: [], noms: { 'SCI X': '455000' } } }).join(), /compte_libelle\.regles/);
  assert.equal(controlerConfigJournal({ ...cfg, compte_libelle: { regles: ['r'], noms: { 'SCI X': '455000' } } }).length, 0);
});

test('C2-SCI-B-4 (relecture 1) : nom prolongé = attente ; espaces doubles ; deux noms du même compte = ce compte ; ligne reliée sans nom = à prouver', () => {
  const [k, c] = N[0], same = N.filter(([, x]) => x === c).map(([x]) => x);
  const j = run([lig('p', `01.06 Virement ${k}OULINS | rembcc`), lig('s', `01.06 Virement  ${k.replace(/ /g, '  ')}  | rembcc`), lig('r', '01.06 Virement Inconnue | rembcc', R, 'reliee'),
    ...(same.length > 1 ? [lig('m', `01.06 ${same[0]} ${same[1]}`)] : [])]);
  assert.equal(contre(j, 'p').compte, CFG.attente); assert.match(contre(j, 'p').raison, /aucun nom/);
  assert.equal(contre(j, 's').compte, c);
  assert.equal(contre(j, 'r').compte, CFG.attente); assert.equal(contre(j, 'r').statut, 'a-prouver'); assert.match(contre(j, 'r').raison, /aucun nom/);
  assert.ok(same.length > 1, 'config : deux graphies pour un même compte'); assert.equal(contre(j, 'm').compte, c);
});
