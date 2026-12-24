// Lot FCI-71e (étape 71, 24/12/2026) : libellé d'un compte de l'appli renuméroté = compte du FEC N-1 repris sous ce numéro (reprise),
// puis compte du grand livre de la correspondance ; jamais avec des alternatives. Un test au moins par cas de
// docs/lancements/LOT-FCI-71e.json. Comptes, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formeFec } from '../compta/preuves/forme-fec.js';

const AN = 2031, SIREN = '000000000';
const BASE = { journaux: { b: { code: 'BQ1', lib: 'Banque ZORGLUB' } }, ouverture: { code: 'AN', lib: 'A-nouveaux' } };
const CFG = { ...BASE, correspondance: { 411000: '41', 627100: '627501', 401000: '40', 518800: '518000', 512200: '503000' }, alternatives: { 512200: ['508000'], 455001: ['267000'] }, reprise: { 401: '401000', 518000: '518800' } };
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const E = (n, lignes) => ({ journal: 'BQ1', num: `BQ1-${String(n).padStart(4, '0')}`, date: `${AN}-02-0${n}`, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine: 'banque', lignes });
const AN_E = { journal: 'AN', num: 'AN-0001', date: `${AN}-01-01`, piece: 'AN', lib: 'À-nouveaux', source: 's', origine: 'ouverture', lignes: [L('512100', 5000), L('101000', -5000)] };
const FA = (compte, lib) => ({ journal_fec: 'BQ', date: `${AN - 1}-05-05`, compte_fec: compte, reference: null, libelle_imprime: 'x', champs: { ecriture_num: '1', debit: 0, credit: 0, compte_lib: lib } });
const AVANT = [FA('512100', 'Banque'), FA('101000', 'Capital'), FA('401', 'Fournisseurs'), FA('518000', 'Interets courus')];
const GL = { totaux: { 41: { lib: 'COLLECTIF ZORG' }, 627501: { lib: 'COMMISSIONS ZORG' }, 40: { lib: 'Fournisseurs' }, 518000: { lib: 'INTERETS COURUS' }, 503000: { lib: 'DEPOTS' } } };
const f = (lignes, o = {}) => formeFec({ an: AN, journal: { ecritures: [AN_E, E(1, lignes)] }, cfg: o.cfg || CFG, communs: {}, fecAvant: o.avant || AVANT, siren: SIREN, gl: o.gl === undefined ? GL : o.gl });
const R = (r) => [r.erreurs['libelle-a-verifier'], r.erreurs['libelle-ambigu'], r.dits['libelle-correspondance'], r.alertes['libelles-differents'], r.alertes['libelle-partage']];

test('cas 1 : correspondance seule, libellé au grand livre : pris, dit « libelle-correspondance »', () => {
  assert.deepEqual(R(f([L('411000', 100), L('627100', -100)])), [undefined, undefined, 2, undefined, undefined]);
});

test('cas 2 et 10 : reprise et correspondance : FEC N-1 d\'abord ; libellés différents = alerte « libelles-differents »', () => {
  assert.deepEqual(R(f([L('401000', 100), L('512100', -100)])), [undefined, undefined, 1, undefined, undefined]); // « Fournisseurs » = « Fournisseurs »
  assert.deepEqual(R(f([L('518800', 100), L('512100', -100)])), [undefined, undefined, 1, undefined, undefined]); // même texte à la casse et aux accents près
  const autre = f([L('401000', 100), L('512100', -100)], { gl: { totaux: { ...GL.totaux, 40: { lib: 'COLLECTIF ZORG' } } } });
  assert.deepEqual(R(autre), [undefined, undefined, 1, 1, undefined]);
  assert.equal(R(f([L('401000', 100), L('512100', -100)], { avant: AVANT.filter((x) => x.compte_fec !== '401') }))[2], 1, 'sans FEC N-1 : grand livre');
});

test('cas 3 : compte avec alternatives : « libelle-a-verifier », même avec correspondance et libellé lisible', () => {
  assert.deepEqual(R(f([L('512200', 100), L('455001', -100)])), [2, undefined, undefined, undefined, undefined]);
});

test('cas 4 : deux comptes repris de libellés différents, ou compte repris ambigu au FEC N-1 : « libelle-ambigu »', () => {
  const cfg = { ...CFG, reprise: { ...CFG.reprise, 4010: '401000' } };
  assert.deepEqual(R(f([L('401000', 100), L('512100', -100)], { cfg, avant: [...AVANT, FA('4010', 'Autres')] })), [undefined, 1, undefined, undefined, undefined]);
  assert.deepEqual(R(f([L('401000', 100), L('512100', -100)], { avant: [...AVANT, FA('401', 'Autre nom')] })), [undefined, 1, undefined, undefined, undefined]);
});

test('cas 5 : compte du grand livre imprimé deux fois, sans libellé, absent ; grand livre absent : ambigu ou à vérifier', () => {
  assert.deepEqual(R(f([L('411000', 100), L('512100', -100)], { gl: { totaux: { 41: { lib: null, double: true } } } })), [undefined, 1, undefined, undefined, undefined]);
  for (const gl of [{ totaux: { 41: { lib: '  ' } } }, { totaux: {} }, null]) assert.deepEqual(R(f([L('411000', 100), L('512100', -100)], { gl })), [1, undefined, undefined, undefined, undefined]);
});

test('cas 6 : correspondance mal écrite dans la config : ignorée', () => {
  for (const v of ['', 41, null]) assert.deepEqual(R(f([L('411000', 100), L('512100', -100)], { cfg: { ...CFG, correspondance: { 411000: v } } })), [1, undefined, undefined, undefined, undefined], String(v));
  assert.deepEqual(R(f([L('411000', 100), L('512100', -100)], { cfg: { ...CFG, correspondance: 'x' } })), [undefined, undefined, undefined, undefined, undefined]);
});

test('cas 7 et 8 : compte non renuméroté inchangé ; sans grand livre ni FEC N-1 libellé (location meublée) : à vérifier', () => {
  assert.deepEqual(R(f([L('512100', 100), L('101000', -100)])), [undefined, undefined, undefined, undefined, undefined]);
  assert.equal(R(f([L('411000', 100), L('512100', -100)], { gl: null, avant: [] }))[0], 1);
});

test('cas 9 : deux comptes de l\'appli vers le même compte du cabinet, ou compte du cabinet employé tel quel : alerte « libelle-partage »', () => {
  const cfg = { ...CFG, correspondance: { ...CFG.correspondance, 411001: '41' } };
  assert.deepEqual(R(f([L('411000', 100), L('411001', -100)], { cfg })), [undefined, undefined, 2, undefined, 2]);
  const tel = f([L('627100', 100), L('627501', -100)], { avant: [...AVANT, FA('627501', 'Commissions')] });
  assert.deepEqual(R(tel), [undefined, undefined, 1, undefined, 1]);
});

test('relecture 1 : reprise sous le même numéro (location meublée) jamais source de libellé ; reprise sans correspondance ; une seule reprise lue sur deux', () => {
  const ident = { ...BASE, reprise: { 467010: '467010' } };
  assert.deepEqual(R(f([L('467010', 100), L('512100', -100)], { cfg: ident, avant: [...AVANT, FA('467010', 'AUTRE CHOSE')], gl: null })), [1, undefined, undefined, undefined, undefined]);
  const seule = { ...BASE, reprise: { 4011: '401100' } };
  assert.deepEqual(R(f([L('401100', 100), L('512100', -100)], { cfg: seule, avant: [...AVANT, FA('4011', 'Fournisseurs Zorg')], gl: null })), [undefined, undefined, 1, undefined, undefined]);
  const deux = { ...BASE, reprise: { 4011: '401100', 4012: '401100' } };
  assert.deepEqual(R(f([L('401100', 100), L('512100', -100)], { cfg: deux, avant: [...AVANT, FA('4011', 'Fournisseurs Zorg')], gl: null })), [undefined, undefined, 1, undefined, undefined]);
});
