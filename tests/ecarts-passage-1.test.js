// Lot ecarts-passage-1 (30/12/2026) : cause calculée « passage » (compte d'un seul côté, soldé dans l'exercice). Écrit d'après
// docs/lancements/LOT-ecarts-passage-1.json ; harnais recopié de tests/compta-lotA63d.test.js. Chiffres et comptes inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { causesCalculees, dotationsManquantes } from '../compta/preuves/fec-causes.js';

const CFG = { comptes: { A: '512010', B: '512020' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
const E = ([source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m, statut = 'a-prouver']) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut })) });
const JR = (es, o = {}) => {
  const ecritures = es.map(E), balance = {}, b5 = (c) => ecritures.flatMap((e) => e.lignes).filter((y) => y.compte === c).reduce((s, y) => s + y.debit - y.credit, 0);
  for (const c of ['512010', '512020']) { const m = b5(c); if (m) ecritures.push(E([`passage-cloture|${c}`, '2031-12-31', [c, -m], ['108000', m]])); }
  for (const e of ecritures) for (const y of e.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { statut: 'brouillon', raisons: [], ecritures, balance, ...o };
};
const F = (es) => es.flatMap(([journal, ecriture, date, ...j]) => j.map(([compte, m], i) => ({ cle: `${journal}${ecriture}-${i}`, journal, ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
const PRET = (compte, o = {}) => ({ pret: `p${compte}`, compte, complet: true, attestation: null, ecart_restant_du: 0, ...o });
const R = (app, cab, o = {}) => { const { prets = [], ...reste } = o; const r = comparerFec({ an: 2031, cfg: CFG, journal: JR(app, { prets }), fec: F(cab), biensQuotePart: ['b1'], calculees: true, dotationsEcartees: [], ...reste }); assert.equal(r.erreur, undefined); return r; };
const cpt = (r, c) => r.comptes.find((x) => x.compte === c), types = (r) => r.resultat.passage.map((x) => x.id), raison = (r, c) => (r.causes_non_calculees.find((x) => x.compte === c) || {}).raison;
/** les causes ne changent aucun chiffre, aucune n'est refusée, somme des écarts à 0 */
const sain = (r, app, cab, o = {}) => {
  const s = R(app, cab, { ...o, calculees: false }), nu = (x) => x.comptes.map(({ compte, ecart, appli, cabinet, prouve }) => ({ compte, ecart, appli, cabinet, prouve }));
  assert.deepEqual(nu(r), nu(s)); assert.deepEqual([r.resultat.appli, r.resultat.cabinet, r.compteurs.egaux, r.compteurs.prouves], [s.resultat.appli, s.resultat.cabinet, s.compteurs.egaux, s.compteurs.prouves]);
  assert.deepEqual(r.causes_refusees, []); assert.equal(r.comptes.reduce((t, x) => t + x.ecart.solde, 0), 0);
  assert.ok(r.resultat.passage.every((x) => x.statut === 'a-prouver')); assert.equal(s.causes_non_calculees, undefined);
};

const P = (c) => `calcul|passage|${c}`;
const appliPassage = [['g1', '2031-03-02', ['467020', 100], ['512010', -100]], ['g2', '2031-03-09', ['615000', 100], ['467020', -100]]], cabDirect = [['HA', '1', '2031-03-09', ['615000', 100], ['108000', -100]]];

test('compte de passage de l\'appli soldé, absent du cabinet : cause « passage », à prouver, plus sans cause', () => {
  const r = R(appliPassage, cabDirect); sain(r, appliPassage, cabDirect);
  assert.ok(types(r).includes(P('467020'))); assert.equal(cpt(r, '467020').sans_cause.nombre, 0); assert.equal(cpt(r, '467020').causes[0].type, 'passage');
  assert.equal(cpt(r, '615000').etat, 'egal'); assert.match(r.causes_calculees.find((k) => k.id === P('467020')).motif, /seulement.*soldé/);
});

test('fournisseur du cabinet : facture puis paiement dans l\'année, charge directe dans l\'appli : cause côté cabinet', () => {
  const app = [['a1', '2031-04-02', ['606000', 30], ['512010', -30]]], cab = [['HA', '1', '2031-04-01', ['606000', 30], ['401000', -30]], ['BQ', '2', '2031-04-02', ['401000', 30], ['108000', -30]]], r = R(app, cab);
  sain(r, app, cab); assert.ok(types(r).includes(P('401000'))); assert.equal(cpt(r, '401000').sans_cause.nombre, 0);
});

test('un seul côté mais solde non nul, ou une seule ligne : aucune cause', () => {
  const app = [['g1', '2031-03-02', ['467020', 100], ['512010', -100]], ['g2', '2031-03-09', ['615000', 90], ['467020', -90]]], r = R(app, [['HA', '1', '2031-03-09', ['615000', 90], ['108000', -90]]]);
  assert.ok(!types(r).includes(P('467020'))); assert.ok(cpt(r, '467020').sans_cause.nombre > 0);
});

test('compte des deux côtés soldé à zéro : jamais « passage »', () => {
  const cab = [['OD', '1', '2031-03-02', ['467020', 70], ['108000', -70]], ['OD', '2', '2031-03-20', ['467020', -70], ['108000', 70]], ...cabDirect], r = R(appliPassage, cab);
  assert.ok(!types(r).includes(P('467020')));
});

test('comptes hors de la liste fermée (455, 622, 281, 580) : jamais « passage » ; reçue d\'une personne : refusée', () => {
  for (const c of ['455000', '622000', '281300', '580000']) {
    const app = [['x1', '2031-05-02', [c, 40], ['512010', -40]], ['x2', '2031-05-03', ['512010', 40], [c, -40]]], r = R(app, cabDirect);
    assert.ok(!types(r).includes(P(c)), c);
  }
  const app = [['x1', '2031-05-02', ['455000', 40], ['512010', -40]], ['x2', '2031-05-03', ['512010', 40], ['455000', -40]]];
  const r = R(app, cabDirect, { causes: [{ id: 'k1', type: 'passage', motif: 'compte soldé dans l\'année, un seul côté', lignes: ['appli:x1#0', 'appli:x2#1'] }] });
  assert.match(r.causes_refusees.find((k) => k.id === 'k1').raison, /passage/);
});

test('cause « passage » reçue : deux côtés ou somme non nulle : refusée', () => {
  const cab = [['OD', '1', '2031-03-02', ['467020', 100], ['108000', -100]]];
  let r = R(appliPassage, cab, { causes: [{ id: 'k1', type: 'passage', motif: 'compte soldé dans l\'année, un seul côté', lignes: ['appli:g1#0', 'appli:g2#1', 'cabinet:OD1-0'] }] });
  assert.ok(r.causes_refusees.some((k) => k.id === 'k1'));
  r = R(appliPassage, cabDirect, { causes: [{ id: 'k2', type: 'passage', motif: 'compte soldé dans l\'année, un seul côté', lignes: ['appli:g1#0'] }] });
  assert.ok(r.causes_refusees.some((k) => k.id === 'k2'));
});

test('ligne d\'à-nouveau dans le compte : aucune cause', () => {
  const app = [['ouverture-2031', '2031-01-01', ['467020', 50], ['108000', -50]], ['g2', '2031-03-09', ['615000', 50], ['467020', -50]]], r = R(app, [['HA', '1', '2031-03-09', ['615000', 50], ['108000', -50]]]);
  assert.ok(!types(r).includes(P('467020')));
});

test('471 d\'un seul côté où deux erreurs s\'annulent : cause sur le 471 seul, les contreparties restent en écart', () => {
  const app = [['e1', '2031-06-01', ['606000', 25], ['471000', -25]], ['e2', '2031-06-02', ['471000', 25], ['706000', -25]]], r = R(app, cabDirect);
  assert.ok(types(r).includes(P('471000'))); assert.equal(cpt(r, '606000').etat, 'ecart'); assert.ok(cpt(r, '606000').sans_cause.nombre > 0); assert.ok(cpt(r, '706000').sans_cause.nombre > 0);
});

test('facture en double puis annulée au 401 du cabinet : cause sur le 401, la charge reste comparée', () => {
  const app = [['a1', '2031-04-02', ['606000', 30], ['512010', -30]]], cab = [['HA', '1', '2031-04-01', ['606000', 30], ['401000', -30]], ['HA', '2', '2031-04-01', ['606000', 30], ['401000', -30]], ['HA', '3', '2031-04-05', ['401000', 30], ['606000', -30]], ['BQ', '4', '2031-04-02', ['401000', 30], ['108000', -30]]];
  const r = R(app, cab); assert.ok(types(r).includes(P('401000'))); assert.ok(cpt(r, '606000').sans_cause.nombre > 0);
});

test('version de la comparaison montée', async () => {
  const { VERSION_FEC_COMPTES } = await import('../compta/preuves/fec-comptes.js'); assert.equal(VERSION_FEC_COMPTES, 'fec-comptes-8');
});

test('relecture 1 : à-nouveau du cabinet lu par son journal d\'ouverture (config), jamais deviné : aucune cause', async () => {
  const { createRequire } = await import('node:module'), AN = createRequire(import.meta.url)('../config/liasse_is.json').journauxOuverture[0];
  const app = [['a1', '2031-04-02', ['606000', 30], ['512010', -30]]], cab = [[AN, '1', '2031-01-01', ['108000', 30], ['401000', -30]], ['BQ', '2', '2031-02-02', ['401000', 30], ['108000', -30]], ['HA', '3', '2031-04-02', ['606000', 30], ['108000', -30]]];
  const r = R(app, cab); assert.ok(!types(r).includes(P('401000')));
});

test('relecture 1 : cause reçue qui cite une ligne déjà prise par une cause « passage » : la calculée cède', () => {
  const r = R(appliPassage, cabDirect, { causes: [{ id: 'k1', type: 'oubli', motif: 'ligne oubliée par le cabinet sur ce compte', lignes: ['appli:g1#0', 'appli:g1#1'] }] });
  assert.ok(!types(r).includes(P('467020')));
});

test('relecture 1 : cause « passage » reçue qui ne cite qu\'une partie du compte : refusée', () => {
  const app = [...appliPassage, ['g3', '2031-04-02', ['467020', 10], ['512010', -10]], ['g4', '2031-04-09', ['615000', 10], ['467020', -10]]];
  const r = R(app, [...cabDirect, ['HA', '2', '2031-04-09', ['615000', 10], ['108000', -10]]], { causes: [{ id: 'k1', type: 'passage', motif: 'compte soldé dans l\'année, un seul côté', lignes: ['appli:g1#0', 'appli:g2#1'] }] });
  assert.match(r.causes_refusees.find((k) => k.id === 'k1').raison, /toutes les lignes/);
});
