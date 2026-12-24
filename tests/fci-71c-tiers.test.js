// Lot FCI-71c (étape 71, 24/12/2026) : nom d'un tiers (CompAuxLib) absent des auxiliaires du journal et du FEC de N-1, lu au compte
// auxiliaire de même code du grand livre de l'exercice rangé, pour les seuls collectifs de cfg.comparer_aux. Un test au moins par cas et
// par panne de docs/lancements/LOT-FCI-71c.json. Codes, noms, montants et dates inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formeFec } from '../compta/preuves/forme-fec.js';
import { glPourForme } from '../api/_compta_fec_forme.js';
import { VERSION_FORME_FEC } from '../compta/preuves/forme-fec.js';

const AN = 2031, SIREN = '000000000';
const CFG = { comparer_aux: ['411000', '401000'], journaux: { b: { code: 'BQ1', lib: 'Banque ZORGLUB' } }, ouverture: { code: 'AN', lib: 'A-nouveaux' }, correspondance: {}, alternatives: {}, reprise: {} };
const L = (compte, m, aux = null) => ({ compte, aux, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const E = (n, lignes) => ({ journal: 'BQ1', num: `BQ1-${String(n).padStart(4, '0')}`, date: `${AN}-02-0${n}`, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine: 'banque', lignes });
const AN_E = { journal: 'AN', num: 'AN-0001', date: `${AN}-01-01`, piece: 'AN', lib: 'À-nouveaux', source: 's', origine: 'ouverture', lignes: [L('512100', 5000), L('101000', -5000)] };
const FA = (compte, lib, aux = null, auxLib = null) => ({ journal_fec: 'BQ', date: `${AN - 1}-05-05`, compte_fec: compte, reference: null, libelle_imprime: 'x', champs: { ecriture_num: '1', debit: 0, credit: 0, compte_lib: lib, aux_num: aux, aux_lib: auxLib } });
const AVANT = [FA('512100', 'Banque'), FA('101000', 'Capital'), FA('411000', 'Clients', 'CANCIEN', 'ANCIEN CLIENT'), FA('401000', 'Fournisseurs')];
const GL = (totaux) => ({ totaux });
const f = (lignes, o = {}) => formeFec({ an: AN, journal: { ecritures: [AN_E, E(1, lignes)], ...(o.auxiliaires ? { auxiliaires: o.auxiliaires } : {}) }, cfg: o.cfg || CFG, communs: {}, fecAvant: o.avant || AVANT, siren: SIREN, gl: o.gl === undefined ? GL({ CNOUVEAU: { lib: 'NOUVEAU CLIENT' } }) : o.gl });
const T = (r) => [r.erreurs['tiers-sans-nom'], r.erreurs['tiers-ambigu'], r.dits['tiers-gl-n']];

test('version : forme-fec-5 (lot FCI-71d)', () => assert.equal(VERSION_FORME_FEC, 'forme-fec-5'));

test('cas 1 : code nouveau sur un collectif listé, libellé au grand livre : pris, dit « tiers-gl-n »', () => {
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)])), [undefined, undefined, 1]);
});

test('cas 2 et 3 : FEC N-1 puis auxiliaires du journal d\'abord ; le grand livre n\'est pas lu pour eux', () => {
  assert.deepEqual(T(f([L('411000', 100, 'CANCIEN'), L('512100', -100)], { gl: GL({ CANCIEN: { lib: 'AUTRE' } }) })), [undefined, undefined, undefined]);
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { auxiliaires: { 411000: { CNOUVEAU: { lib: 'DU JOURNAL' } } } })), [undefined, undefined, undefined]);
});

test('cas 4 et 15 : code imprimé deux fois au grand livre (ou grand livre lu deux fois) : « tiers-ambigu »', () => {
  const V = 'gl-entite-v4', g = glPourForme({ valeur: { version_code: V, totaux: { CNOUVEAU: { lib: 'B' } }, a_prouver: ['compte CNOUVEAU imprimé deux fois'] } }, V);
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { gl: g })), [undefined, 1, undefined]);
});

test('cas 5 et 14 : absent du grand livre, libellé vide ou de blancs : « tiers-sans-nom »', () => {
  for (const gl of [GL({}), GL({ CNOUVEAU: { lib: '' } }), GL({ CNOUVEAU: { lib: '   ' } })]) assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { gl })), [1, undefined, undefined]);
});

test('cas 6 : collectif non listé en comparer_aux : grand livre jamais lu', () => {
  assert.deepEqual(T(f([L('408100', 100, 'CNOUVEAU'), L('512100', -100)])), [1, undefined, undefined]);
});

test('cas 7 : code numérique : jamais pris comme nom de tiers', () => {
  assert.deepEqual(T(f([L('411000', 100, '627500'), L('512100', -100)], { gl: GL({ 627500: { lib: 'FRAIS' } }) })), [1, undefined, undefined]);
});

test('cas 8 : grand livre absent ou ignoré : comportement d\'avant', () => {
  for (const gl of [null, {}, { totaux: [] }]) assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { gl })), [1, undefined, undefined]);
});

test('cas 9 : appel sans grand livre (location meublée) : comportement d\'avant', () => {
  const r = formeFec({ an: AN, journal: { ecritures: [AN_E, E(1, [L('411000', 100, 'CNOUVEAU'), L('512100', -100)])] }, cfg: CFG, communs: {}, fecAvant: AVANT, siren: SIREN });
  assert.deepEqual(T(r), [1, undefined, undefined]);
});

test('cas 10 : deux noms en N-1 : « tiers-ambigu » sans lire le grand livre ; libellé vide au journal : cas suivant', () => {
  const avant = [...AVANT, FA('411000', 'Clients', 'CNOUVEAU', 'UN'), FA('411000', 'Clients', 'CNOUVEAU', 'DEUX')];
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { avant })), [undefined, 1, undefined]);
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { auxiliaires: { 411000: { CNOUVEAU: { lib: ' ' } } } })), [undefined, undefined, 1]);
});

test('cas 11 : code redirigé par aux_gl : nom du code redirigé, jamais du code d\'origine', () => {
  const cfg = { ...CFG, aux_gl: { CNOUVEAU: 'CCABINET' } };
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { cfg, gl: GL({ CCABINET: { lib: 'X' } }) })), [undefined, undefined, 1]);
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { cfg, gl: GL({ CNOUVEAU: { lib: 'X' } }) })), [1, undefined, undefined]);
});

test('cas 12 : même code sur deux collectifs du journal : « tiers-ambigu » (le grand livre ne dit pas le collectif)', () => {
  assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('401000', -100, 'CNOUVEAU')])), [undefined, 2, undefined]);
});

test('cas 13 : comparer_aux absent ou pas une liste : aucun nom emprunté', () => {
  for (const comparer_aux of [undefined, '411000', { 0: '411000' }]) assert.deepEqual(T(f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)], { cfg: { ...CFG, comparer_aux } })), [1, undefined, undefined], String(comparer_aux));
});

test('rangement : glPourForme garde les comptes auxiliaires (clés non numériques) ; la forme rangée ne garde que codes et nombres', () => {
  const V = 'gl-entite-v4';
  assert.deepEqual(glPourForme({ valeur: { version_code: V, totaux: { CNOUVEAU: { lib: 'NOUVEAU CLIENT' }, 411000: { lib: 'Clients' } }, a_prouver: [] } }, V), { totaux: { CNOUVEAU: { lib: 'NOUVEAU CLIENT' }, 411000: { lib: 'Clients' } } });
  const r = f([L('411000', 100, 'CNOUVEAU'), L('512100', -100)]);
  assert.doesNotMatch(JSON.stringify(r), /NOUVEAU CLIENT|CNOUVEAU/);
});
