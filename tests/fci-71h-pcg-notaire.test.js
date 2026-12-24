// Lot FCI-71h (étape 71, 24/12/2026) : libellé PCG des comptes créés par la config du notaire (compte associé, natures, correction),
// seulement quand ni le FEC N-1 ni le grand livre n'en donnent. Un test par cas et par panne de docs/lancements/LOT-FCI-71h.json.
// Comptes, libellés, montants et dates inventés (sauf les libellés PCG de la config, vérifiés tels quels).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formeFec, VERSION_FORME_FEC } from '../compta/preuves/forme-fec.js';
import { comptesCreesNotaire } from '../compta/faits/journal-entite.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json');
const AN = 2031, SIREN = '000000000';
const NOT = { compte: '467000', regle: 'x', natures: [{ motif: 'a', compte: '622700' }, { motif: 'b', compte: '635800' }, { motif: 'c', compte: '622600' }], compte_associe: '455100', compte_cabinet: '635400', correction: '678000' };
const CFG = { attente: '471000', virement_interne: '580000', journaux: { b: { code: 'BQ1', lib: 'Banque ZORGLUB' } }, ouverture: { code: 'AN', lib: 'A-nouveaux' }, correspondance: {}, alternatives: {}, reprise: {}, od: { notaire: NOT } };
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const E = (n, lignes) => ({ journal: 'BQ1', num: `BQ1-${String(n).padStart(4, '0')}`, date: `${AN}-02-0${n}`, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine: 'banque', lignes });
const AN_E = { journal: 'AN', num: 'AN-0001', date: `${AN}-01-01`, piece: 'AN', lib: 'À-nouveaux', source: 's', origine: 'ouverture', lignes: [L('512100', 5000), L('101000', -5000)] };
const FA = (compte, lib) => ({ journal_fec: 'BQ', date: `${AN - 1}-05-05`, compte_fec: compte, reference: null, libelle_imprime: 'x', champs: { ecriture_num: '1', debit: 0, credit: 0, compte_lib: lib } });
const AVANT = [FA('512100', 'Banque'), FA('101000', 'Capital')];
const PCG = JE.libelles_pcg;
const f = (lignes, o = {}) => formeFec({ an: AN, journal: { ecritures: [AN_E, E(1, lignes)] }, cfg: CFG, communs: { OD: 'OD' }, fecAvant: AVANT, siren: SIREN, libellesPcg: PCG, gl: { totaux: {} }, ...o });
const un = (c, o) => f([L(c, 100), L('512100', -100)], o);

test('cas 1 et 2 : natures et correction du notaire sans libellé lu : libellé PCG de la config, dit « libelle-pcg »', () => {
  for (const c of ['622700', '635800', '678000']) { const r = un(c); assert.equal(r.erreurs['compte-sans-libelle'], undefined, c); assert.equal(r.dits['libelle-pcg'], 1, c); }
  assert.deepEqual([PCG.comptes['622700'], PCG.comptes['635800'], PCG.comptes['678000']], ['Frais d\'actes et de contentieux', 'Autres droits', 'Autres charges exceptionnelles']);
  assert.match(PCG._source, /à relire sur le texte officiel/);
});

test('cas 3 : compte courant d\'associé du notaire : libellé lu du compte 455, raison écrite', () => {
  const r = un('455100');
  assert.equal(r.dits['libelle-pcg'], 1);
  assert.equal(PCG.comptes['455100'], 'Associés - Comptes courants');
  assert.match(PCG._source, /4551/);
});

test('cas 4 : compte du cabinet, compte du notaire lui-même, nature déjà au grand livre : jamais le libellé PCG', () => {
  for (const c of ['635400', '467000']) { const r = un(c); assert.equal(r.dits['libelle-pcg'], undefined, c); assert.equal(r.erreurs['compte-sans-libelle'], 1, c); }
  const r = un('622600', { gl: { totaux: { 622600: { lib: 'HONORAIRES' } } } });
  assert.equal(r.dits['libelle-pcg'], undefined); assert.equal(r.dits['libelle-gl-n'], 1);
  assert.deepEqual(comptesCreesNotaire(CFG).sort(), ['455100', '622600', '622700', '635800', '678000']);
});

test('cas 5 : config du notaire mal formée ou absente : aucun compte créé', () => {
  for (const od of [undefined, null, { notaire: 'x' }, { notaire: { natures: 'x', compte_associe: 455100, correction: '' } }, { notaire: { natures: [null, { compte: 7 }] } }]) assert.deepEqual(comptesCreesNotaire({ od }), [], JSON.stringify(od));
  assert.deepEqual(comptesCreesNotaire(undefined), []);
});

test('cas 6 : compte créé absent de la liste PCG : compte-sans-libelle comme avant', () => {
  const r = un('622600');
  assert.equal(r.erreurs['compte-sans-libelle'], 1);
});

test('cas 7 : compte du notaire aussi renuméroté : branche des renumérotés d\'abord (libelle-a-verifier)', () => {
  const r = un('678000', { cfg: { ...CFG, alternatives: { 678000: ['671000'] } } });
  assert.equal(r.dits['libelle-pcg'], undefined); assert.equal(r.erreurs['libelle-a-verifier'], 1);
});

test('cas 8 : libellé ambigu (deux libellés au FEC N-1, ou imprimé deux fois au grand livre) : libelle-ambigu, jamais le PCG', () => {
  const r1 = un('678000', { fecAvant: [...AVANT, FA('678000', 'A'), FA('678000', 'B')] });
  assert.equal(r1.erreurs['libelle-ambigu'], 1); assert.equal(r1.dits['libelle-pcg'], undefined);
  const r2 = un('678000', { gl: { totaux: { 678000: { lib: null, double: true } } } });
  assert.equal(r2.erreurs['libelle-ambigu'], 1); assert.equal(r2.dits['libelle-pcg'], undefined);
});

test('cas 9 : sans od.notaire (location meublée, FCI) : dits et erreurs identiques à avant', () => {
  const sans = { ...CFG }; delete sans.od;
  const r = un('678000', { cfg: sans });
  assert.equal(r.erreurs['compte-sans-libelle'], 1); assert.equal(r.dits['libelle-pcg'], undefined);
});

test('version : forme-fec-8 (lot FCI-71j)', () => assert.equal(VERSION_FORME_FEC, 'forme-fec-8'));
