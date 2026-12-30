// Lot causes-pret-expliquees-1 (29/12/2026) : une cause calculée « prêt » du cas « mêmes montants, écrits autrement » cite les
// empreintes de tous les tableaux lus de tous les prêts du compte et passe « explique » quand elles sont fournies et toutes les lignes
// citées prouvées ou reliées. Un test au moins par cas de docs/lancements/LOT-causes-pret-expliquees-1.json. Valeurs inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerFec, VERSION_FEC_COMPTES } from '../compta/preuves/fec-comptes.js';
import { causesCalculees, tableauxDesPrets } from '../compta/preuves/fec-causes.js';

const CFG = { comptes: { A: '512010', B: '512020' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
const E = ([source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m, statut = 'reliee']) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut })) });
const JR = (es, o = {}) => {
  const ecritures = es.map(E), balance = {}, b5 = (c) => ecritures.flatMap((e) => e.lignes).filter((y) => y.compte === c).reduce((s, y) => s + y.debit - y.credit, 0);
  for (const c of ['512010', '512020']) { const m = b5(c); if (m) ecritures.push(E([`passage-cloture|${c}`, '2031-12-31', [c, -m], ['108000', m]])); }
  for (const e of ecritures) for (const y of e.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { statut: 'brouillon', raisons: [], ecritures, balance, ...o };
};
const F = (es) => es.flatMap(([journal, ecriture, date, ...j]) => j.map(([compte, m], i) => ({ cle: `${journal}${ecriture}-${i}`, journal, ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
const PRET = (compte, o = {}) => ({ pret: `p${compte}`, compte, complet: true, attestation: null, ecart_restant_du: 0, ...o });
const EA = (n, c, m, i, st = 'reliee', p = 'A') => [[`${p}|${n}`, `2031-0${n}-05`, ['512010', -m, st], [c, m, st]], [`echeance|${p}|${n}`, `2031-0${n}-05`, ['661100', i, st], [c, -i, st]]];
const LOT = (c, m) => ['OD', `s${c}`, '2031-12-31', [c, m], ['108000', -m]];
const H = (n) => String(n).repeat(64).slice(0, 64);
const R = (app, cab, o = {}) => { const { prets = [], ...reste } = o; const r = comparerFec({ an: 2031, cfg: CFG, journal: JR(app, { prets }), fec: F(cab), biensQuotePart: [], calculees: true, dotationsEcartees: [], ...reste }); assert.equal(r.erreur, undefined); return r; };
const cause = (r, id) => r.resultat.passage.find((x) => x.id === id), cpt = (r, c) => r.comptes.find((x) => x.compte === c), calc = (r, id) => r.causes_calculees.find((x) => x.id === id);

// prêt p164100, « mêmes montants » : appli échéance par échéance, cabinet en deux OD et un remboursement de l'année
const APP = [...EA(1, '164100', 100, 10), ...EA(2, '164100', 100, 9)];
const CAB = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10]], ['OD', '2', '2031-02-05', ['164100', -9], ['661100', 9]], LOT('164100', 200)];
const OK = { prets: [PRET('164100')], tableauxPrets: { p164100: [H(1)] }, pieces: [{ id: H(1), date: '2031-01-02' }] };

test('cas 1 : mêmes montants, tableaux lus et fournis, lignes reliées : « explique », pièces citées, compte hors des écarts à prouver', () => {
  const r = R(APP, CAB, OK), k = calc(r, 'calcul|pret|164100');
  assert.match(k.motif, /mêmes montants, écrits autrement/); assert.deepEqual(k.pieces, [H(1)]);
  assert.equal(cause(r, 'calcul|pret|164100').statut, 'explique'); assert.ok(cpt(r, '164100').causes.every((x) => x.statut === 'explique'));
  assert.equal(r.compteurs.a_prouver, 0); assert.ok(!r.raisons.some((x) => x.code === 'ecarts-a-prouver'));
  assert.equal(VERSION_FEC_COMPTES, 'fec-comptes-8');
});

test('cas 2 : une ligne de l\'appli citée encore « à prouver » : la cause reste « a-prouver »', () => {
  const app = [...EA(1, '164100', 100, 10), ...EA(2, '164100', 100, 9, 'a-prouver')], r = R(app, CAB, OK);
  assert.deepEqual(calc(r, 'calcul|pret|164100').pieces, [H(1)]); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver'); assert.equal(r.compteurs.a_prouver, 2);
});

test('cas 3 : montants différents : aucune pièce citée, « a-prouver »', () => {
  const app = [...APP, ['echeance-differee|p|2031-07-05', '2031-07-05', ['661100', 8], ['164100', -8]]], r = R(app, CAB, OK), k = calc(r, 'calcul|pret|164100');
  assert.match(k.motif, /montants différents/); assert.equal(k.pieces, undefined); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver');
});

test('cas 4 : compte qui porte deux prêts : les deux listes citées ; un prêt sans tableau lu = aucune pièce', () => {
  const o = { prets: [PRET('164100'), PRET('164100', { pret: 'q164100' })], tableauxPrets: { p164100: [H(1)], q164100: [H(2)] }, pieces: [{ id: H(1) }, { id: H(2) }] };
  let r = R(APP, CAB, o); assert.deepEqual(calc(r, 'calcul|pret|164100').pieces, [H(1), H(2)]); assert.equal(cause(r, 'calcul|pret|164100').statut, 'explique');
  r = R(APP, CAB, { ...o, tableauxPrets: { p164100: [H(1)] } }); assert.equal(calc(r, 'calcul|pret|164100').pieces, undefined); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver');
  r = R(APP, CAB, { ...o, tableauxPrets: { p164100: [H(1)], q164100: [] } }); assert.equal(calc(r, 'calcul|pret|164100').pieces, undefined);
});

test('cas 5 : prêt à deux tableaux enchaînés : les deux cités ; un seul fourni = « a-prouver »', () => {
  const o = { ...OK, tableauxPrets: { p164100: [H(2), H(1)] }, pieces: [{ id: H(1) }, { id: H(2) }] };
  let r = R(APP, CAB, o); assert.deepEqual(calc(r, 'calcul|pret|164100').pieces, [H(1), H(2)]); assert.equal(cause(r, 'calcul|pret|164100').statut, 'explique');
  r = R(APP, CAB, { ...o, pieces: [{ id: H(1) }] }); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver');
});

test('cas 6 : tableau d\'attestation jamais cité comme tableau d\'échéances', () => {
  const tableaux = [{ pret: 'd1', lecteur: 'ca' }, { pret: 'd2', pretDe: 'd1', lecteur: 'attestation-ca' }];
  const lus = { d1: { texte: 'tableau', sha256: H(1) }, d2: { texte: 'attestation', sha256: H(2) } };
  const t = tableauxDesPrets({ tableaux, lus, ids: ['d1'], attestations: ['attestation-ca'] });
  assert.deepEqual(t.tableauxPrets, { d1: [H(1)] }); assert.deepEqual(t.pieces.map((p) => p.id), [H(1)]);
});

test('cas 7 : empreinte absente, texte vide ou empreinte non hexadécimale : aucune pièce pour ce prêt', () => {
  const tableaux = [{ pret: 'd1', lecteur: 'ca' }];
  for (const doc of [undefined, { texte: '', sha256: H(1) }, { texte: 'x' }, { texte: 'x', sha256: 'zz' }, { texte: 'x', sha256: H('a').toUpperCase() }]) {
    const t = tableauxDesPrets({ tableaux, lus: doc ? { d1: doc } : {}, ids: ['d1'], attestations: [] }); assert.deepEqual(t.tableauxPrets, { d1: [] }, JSON.stringify(doc));
  }
  for (const x of [null, undefined, { tableaux: null, lus: null, ids: null }]) assert.deepEqual(tableauxDesPrets(x), { tableauxPrets: {}, pieces: [] });
  const r = R(APP, CAB, { ...OK, tableauxPrets: { p164100: [] } }); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver');
});

test('cas 8 : même empreinte fournie deux fois dans les pièces : non fournie, « a-prouver »', () => {
  const r = R(APP, CAB, { ...OK, pieces: [{ id: H(1) }, { id: H(1) }] }); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver');
});

test('cas 9 : cause qui porte à la fois une pièce et une liste de pièces : refusée', () => {
  const lignes = R(APP, CAB, OK).causes_calculees[0].lignes;
  const r = R(APP, CAB, { ...OK, calculees: false, causes: [{ id: 'k', type: 'pret', motif: 'motif écrit pour cet essai', piece: H(1), pieces: [H(1)], lignes }] });
  assert.equal(r.causes_refusees.length, 1); assert.match(r.causes_refusees[0].raison, /pièce unique et liste de pièces/);
  const r2 = R(APP, CAB, { ...OK, calculees: false, causes: [{ id: 'k', type: 'pret', motif: 'motif écrit pour cet essai', pieces: 'x', lignes }] });
  assert.match(r2.causes_refusees[0].raison, /liste de pièces illisible/);
});

test('cas 10 : causes reçues et autres types calculés inchangés : aucune liste de pièces', () => {
  const D = (n, c28, m) => [`dotation-2031-${n}`, '2031-12-31', ['681120', m], [c28, -m]];
  const app = [D('a', '281300', 100), D('b', '281300', 50)], cab = [['DK', '9', '2031-12-31', ['281300', -150], ['681120', 150]]];
  const r = R(app, cab, OK); assert.equal(calc(r, 'calcul|amortissement|281300').pieces, undefined); assert.equal(cause(r, 'calcul|amortissement|281300').statut, 'a-prouver');
  const lignes = R(APP, CAB, OK).causes_calculees[0].lignes, r2 = R(APP, CAB, { ...OK, calculees: false, causes: [{ id: 'k', type: 'pret', motif: 'motif écrit pour cet essai', lignes }] });
  assert.equal(cause(r2, 'k').statut, 'a-prouver');
  const r3 = R(APP, CAB, { ...OK, calculees: false, causes: [{ id: 'k', type: 'pret', motif: 'motif écrit pour cet essai', piece: H(1), lignes }] });
  assert.equal(cause(r3, 'k').statut, 'explique', 'pièce unique reçue : règle d\'avant');
});

test('cas 11 : prêt refusé en amont : aucune cause de prêt calculée, pièces sans effet', () => {
  for (const p of [{ complet: false }, { attestation: { texte: 'x' } }, { ecart_restant_du: 5 }]) {
    const r = R(APP, CAB, { ...OK, prets: [PRET('164100', p)] }); assert.equal(calc(r, 'calcul|pret|164100'), undefined); assert.ok(cpt(r, '164100').sans_cause.nombre);
  }
});

test('cas 12 : compte touché par une cause expliquée et par une autre à prouver : reste à prouver', () => {
  const app = [...APP, ...EA(1, '164120', 70, 10, 'reliee', 'B')], cab = [...CAB, ['OD', '3', '2031-01-05', ['164120', -10], ['661100', 10]], LOT('164120', 71)];
  const o = { prets: [PRET('164100'), PRET('164120')], tableauxPrets: { p164100: [H(1)] }, pieces: [{ id: H(1) }] }, r = R(app, cab, o);
  assert.equal(cause(r, 'calcul|pret|164100').statut, 'explique');
  const c661 = cpt(r, '661100'); if (c661 && c661.causes.length > 1) assert.ok(c661.causes.some((x) => x.statut === 'a-prouver'));
  assert.ok(r.comptes.filter((x) => x.causes.some((k) => k.statut === 'a-prouver')).every((x) => r.compteurs.a_prouver >= 1));
});

test('cas 13 : sans pièces ni tableaux fournis (appel d\'avant) : tout reste « a-prouver » comme avant', () => {
  const r = R(APP, CAB, { prets: [PRET('164100')] }); assert.equal(calc(r, 'calcul|pret|164100').pieces, undefined); assert.equal(cause(r, 'calcul|pret|164100').statut, 'a-prouver');
  assert.deepEqual(causesCalculees({ an: 2031, exploitant: '108000', lignes: [], seules: new Set(), prets: null, dotationsEcartees: null }), { causes: [], non_calculees: [] });
});
