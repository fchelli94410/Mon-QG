// Lot chelsy-i13 : intérêts du compte excédent de l'entité reliés par le total imprimé du relevé annuel d'épargne (famille 13,
// règle commune de compta/faits/banque-entite.js), config réelle de l'entité ; données inventées (montants, dates, clés).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerBanqueEntite, reglesDe } from '../compta/faits/banque-entite.js';
import { entreesDe } from '../api/_compta_faits_documents.js';

const CFG = reglesDe('CHELSY');
const ENT = entreesDe('CHELSY').find((e) => e.id === 'epargne');
const L = (/** @type {string} */ id, /** @type {string} */ compte, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle) => ({ id, compte, date, montant, libelle });
const T = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ m) => L(id, ENT.compte, date, m, `${date.slice(8, 10)}.${date.slice(5, 7)} Intérêts Du Trimestre ${id}`);
const LIGNES = [T('t1', '2031-03-31', 101), T('t2', '2031-06-30', 202), T('t3', '2031-09-30', 303), T('t4', '2031-12-31', 404)]; // inventé
const EPA = (/** @type {number} */ montant, doc = 'doc:epa') => ({ id: 'epargne', lecteur: ENT.lecteur, compte: ENT.compte, familles: ENT.familles, doc, lecture: { interets: { cle: 'fait:i', montant } } }); // inventé
const juge = (/** @type {any[]} */ lignes, /** @type {any[]} */ annuels) => jugerBanqueEntite({ an: 2031, lignes, cfg: CFG, annuels });

test('i13-1 : config : l\'entrée épargne de l\'entité porte la famille 13 sur le compte excédent', () => {
  assert.deepEqual(ENT.familles, [13]);
  assert.match(ENT._source || '', /famille 13/);
});

test('i13-2 : somme des lignes = intérêts imprimés → toutes reliées par total annuel', () => {
  const j = juge(LIGNES, [EPA(1010)]);
  assert.equal(j.parTotal, 4);
  for (const l of j.lignes) { assert.equal(l.statut, 'reliee'); assert.match(String(l.preuve), /^total-annuel epargne doc:epa$/); }
  assert.deepEqual(j.sansLigne, []);
});

test('i13-3 : un centime d\'écart → tout le groupe à prouver ; relevé non contrôlé → raison du relevé manquant', () => {
  assert.ok(juge(LIGNES, [EPA(1011)]).lignes.every((l) => l.statut === 'a-prouver' && /somme des lignes différente du total annuel/.test(String(l.raison))));
  assert.ok(juge(LIGNES, [EPA(1010, /** @type {any} */ (null))]).lignes.every((l) => l.statut === 'a-prouver' && /aucun relevé annuel d'épargne lu et contrôlé/.test(String(l.raison))));
});

test('i13-4 : ligne hors exercice hors somme ; intérêts imprimés sans ligne listés ; intérêts du DAT sur le courant inchangés', () => {
  assert.equal(juge([...LIGNES, T('t0', '2030-12-31', 5)], [EPA(1010)]).parTotal, 4); // inventé
  assert.equal(juge([], [EPA(1010)]).sansLigne.length, 1);
  const dat = L('d1', 'chelsy-ca-courant', '2031-06-05', 700, '05.06 Intérêts Dat Prof Revenu'); // inventé
  const s = juge([dat, ...LIGNES], [EPA(1010)]).lignes.find((l) => l.id === 'd1');
  assert.equal(s?.statut, 'a-prouver'); assert.match(String(s?.raison), /versement non relié/);
});
