// Lot fec-libelles-lmnp-1 (étape 71, partie 2025) : libellés des comptes que Mon QG crée lui-même pour la location meublée (config), PCG pour
// attente et virement interne. Un test au moins par cas de docs/lancements/LOT-fec-libelles-lmnp-1.json. Clés, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formeFec, VERSION_FORME_FEC } from '../compta/preuves/forme-fec.js';
import { cfgFormeLmnp } from '../api/_compta_fec_forme.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json'), COMMUNS = JE.journaux_communs, PCG = JE.libelles_pcg, AN = 2031, SIREN = '000000000'; // inventé
const LM0 = JE.lmnp;
// config inventée sur le modèle de la vraie : banques, intermédiaires, carte
const LM = { ...structuredClone(LM0), comptes: { ZB: '512901', ZC: '512902' }, journaux: { ZB: { code: 'ZQ1', lib: 'Banque Zorglub' }, ZC: { code: 'ZQ2', lib: 'Banque Zarbi' } },
  intermediaires: { 'cle-y': '467901', 'cle-z': '467902' }, journal_intermediaires: { code: 'PG', lib: 'Journal X' }, journal_carte: { code: 'CB', lib: 'Carte Zorg' }, carte: '467999' };
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const D = (m) => `${AN}-${m}`;
const E = (journal, compte) => ({ journal, num: 'x', date: D('03-10'), piece: 'P1', pieceDate: D('03-10'), lib: 'ZORGLUB', source: 's', origine: 'od', lignes: [L(compte, 5), L('627000', -5)] });
function forme(es, { cfg = cfgFormeLmnp(LM, AN), fecAvant = [], pcg = PCG } = {}) {
  const par = {};
  const tri = es.map((e) => { par[e.journal] = (par[e.journal] || 0) + 1; return { ...e, num: `${e.journal}-${String(par[e.journal]).padStart(6, '0')}` }; });
  return formeFec({ an: AN, journal: { ecritures: tri }, cfg, communs: COMMUNS, fecAvant, siren: SIREN, libellesPcg: pcg });
}
const avec627 = [{ compte_fec: '627000', champs: { compte_lib: 'Services bancaires', debit: 0, credit: 0 } }]; // inventé : seul le 627 a un libellé N-1

test('version : forme-fec-10 ou suivante', () => assert.match(VERSION_FORME_FEC, /^forme-fec-(1[0-9]|[2-9][0-9])$/)); // lot fec-libelles-lmnp-4 : forme-fec-11

test("Ligne d'un compte de banque de passage 512 de la location meublée", () => {
  const r = forme([E('OD', '512901'), E('OD', '512902')], { fecAvant: avec627 });
  assert.equal(r.dits['libelle-propre'], 2); assert.equal(r.erreurs['libelle-a-verifier'], undefined); assert.equal(r.erreurs['compte-sans-libelle'], undefined);
  assert.deepEqual(cfgFormeLmnp(LM, AN).libelles_propres['512901'], 'Banque Zorglub');
});

test("Ligne d'un compte d'intermédiaire 467 (gérant, plateforme, conciergerie)", () => {
  const r = forme([E('OD', '467901')], { fecAvant: avec627 });
  assert.equal(r.dits['libelle-propre'], 1); assert.equal(r.erreurs['libelle-a-verifier'], undefined);
  assert.equal(cfgFormeLmnp(LM, AN).libelles_propres['467902'], 'Journal X - cle-z');
});

test('Ligne du compte de la carte à débit différé', () => {
  assert.equal(cfgFormeLmnp(LM, AN).libelles_propres['467999'], 'Carte Zorg');
  assert.equal(forme([E('OD', '467999')], { fecAvant: avec627 }).dits['libelle-propre'], 1);
});

test("Ligne du compte d'attente 471000 ou du virement interne 580000 de la location meublée", () => {
  const r = forme([E('OD', String(LM.attente)), E('OD', String(LM.virement_interne))], { fecAvant: avec627 });
  assert.equal(r.dits['libelle-pcg'], 2); assert.equal(r.erreurs['compte-sans-libelle'], undefined);
});

test("Ligne d'un compte du cabinet (charges, produits, immobilisations, emprunts, 108) sans libellé au FEC N-1 rangé", () => {
  const r = forme([{ ...E('OD', '606100'), lignes: [L('606100', 5), L('108000', -5)] }]);
  assert.equal(r.erreurs['compte-sans-libelle'], 2); // 606100 et 108000
});

test('Banque de config sans journal ou journal sans libellé, intermédiaire sans clé lisible, deux comptes propres de même numéro avec des libellés différents', () => {
  const c = structuredClone(LM);
  c.comptes = { ZB: '512901', ZD: '512903', ZE: '512904', ZF: '512901' }; c.journaux = { ZB: { code: 'ZQ1', lib: 'Banque Zorglub' }, ZE: { code: 'ZQ3', lib: '   ' }, ZF: { code: 'ZQ4', lib: 'Banque Autre' } };
  c.intermediaires = { '  ': '467901' };
  const p = cfgFormeLmnp(c, AN).libelles_propres;
  for (const n of ['512901', '512903', '512904', '467901']) assert.equal(Object.hasOwn(p, n), false, n);
  const r = forme([E('OD', '512903'), E('OD', '512901')], { cfg: cfgFormeLmnp(c, AN), fecAvant: avec627 });
  assert.equal(r.erreurs['libelle-a-verifier'], 2); assert.equal(r.dits['libelle-propre'], undefined);
  const sansLib = structuredClone(LM); sansLib.journal_intermediaires = { code: 'PG', lib: '' };
  assert.equal(Object.hasOwn(cfgFormeLmnp(sansLib, AN).libelles_propres, '467901'), false);
});

test('Sociétés (FCI, Chelsy) : pas de libelles_propres dans leur config de forme', () => {
  for (const e of ['FCI', 'CHELSY']) { const cfg = JE.entites[e]; assert.ok(cfg, e); assert.equal(cfg.libelles_propres, undefined, e); }
});

test('libelles_propres mal formé (pas un objet, numéro non numérique, libellé vide)', () => {
  for (const mal of [[], 'x', { abc: 'Banque' }, { 512901: '' }, { 512901: '  ' }, { 512901: 5 }, null]) {
    const cfg = { ...cfgFormeLmnp(LM, AN), libelles_propres: mal };
    const r = forme([E('OD', '512901')], { cfg, fecAvant: avec627 });
    assert.equal(r.erreurs['libelles-propres-illisibles'], 1, JSON.stringify(mal)); assert.equal(r.dits['libelle-propre'], undefined);
  }
});

test('Libellé propre et libellé du FEC N-1 pour le même numéro', () => {
  const n1 = (lib) => [...avec627, { compte_fec: '512901', champs: { compte_lib: lib, debit: 0, credit: 0 } }];
  const r = forme([E('OD', '512901')], { fecAvant: n1('Autre chose') });
  assert.equal(r.dits['libelle-propre'], 1); assert.equal(r.alertes['libelles-differents'], 1);
  const s = forme([E('OD', '512901')], { fecAvant: n1(' banque  zorglub ') });
  assert.equal(s.alertes['libelles-differents'], undefined);
  // relecture : le CompteLib écrit dans le FEC est le libellé propre, jamais celui du cabinet
  let texte = ''; formeFec({ an: AN, journal: { ecritures: [{ ...E('OD', '512901'), num: 'OD-000001' }] }, cfg: cfgFormeLmnp(LM, AN), communs: COMMUNS, fecAvant: n1('Autre chose'), siren: SIREN, libellesPcg: PCG, voir: (t) => { texte = t; } });
  const lignes = texte.split(/\r?\n/).filter(Boolean), tete = lignes[0].split(/[\t|]/), i = tete.indexOf('CompteNum'), j = tete.indexOf('CompteLib');
  const ligne = lignes.slice(1).map((l) => l.split(/[\t|]/)).find((c) => c[i] === '512901');
  assert.ok(ligne); assert.equal(ligne[j], 'Banque Zorglub'); assert.ok(!texte.includes('Autre chose'));
});

test('Compte non_rattache (sous-compte du 108 créé par la config)', () => {
  const nr = LM0.non_rattache && LM0.non_rattache.compte; assert.ok(nr);
  assert.equal(Object.hasOwn(cfgFormeLmnp(LM0, AN).libelles_propres, String(nr)), false);
});
