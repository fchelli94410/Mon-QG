// Lot FCI-B2-2-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-2.md B2-2-2 v2 relu « pro ») : à-nouveaux comparés au bilan
// de clôture avant répartition du FEC N-1 (PCG art. 112-2) ; « conforme » ou raison, jamais prouvés. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { inventaireEntite, RAISONS_INVENTAIRE as R } from '../compta/faits/inventaire-entite.js';

const cfg = { journaux: ['IN'], rubriques: [{ id: 'r1', objet: 'o', comptes: ['111111'], regle: 'x', source: 'S', piece: 'p1' }],
  aNouveaux: { journal: 'AN', resultat: { benefice: '120000', perte: '129000' }, source: 'S' } };
const e = (compte, piece, date, debit, credit, journal = 'IN') => ({ compte, piece, date, journal, libelle: 'L', debit, credit });
const piece = [e('111111', 'C', '2030-12-31', 5, 0), e('999999', 'C', '2030-12-31', 0, 5)];
let n = 0;
const f = (compte, solde, general = compte) => ({ cle: `k${n++}`, compte, general, date: '2029-12-31', journal: 'OD', ecriture: `OD|${n}`, solde });
const an = (compte, d, c, date = '2030-01-01') => e(compte, 'AN1', date, d, c, 'AN');
const run = (ans, fec) => inventaireEntite({ an: 2030, ecritures: [...piece, ...ans], refus: 0, comptesTotalLu: ['111111', '999999', '512000', 'FOUR1', '101000', '120000', '129000', '777777', '606000', '512100', '801000', 'CLI1', 'X9'], ecartsGl: 0, cfg, fecN1: fec });
const de = (r, c) => r.aNouveaux.find((x) => x.compte === c);
// FEC N-1 : banque 100 au débit, fournisseur auxiliaire 40 au crédit, capital 50 au crédit, charges 30, produits 40 → bénéfice 10
const fec = () => [f('512000', 100), f('FOUR1', -40, '401000'), f('101000', -50), f('606000', 30), f('706000', -40)];

test('B24-1 : tout égal (bénéfice en 120000, auxiliaire) → conformes, à prouver, jamais prouvés ; ordre indifférent', () => {
  const ok = [an('512000', 100, 0), an('FOUR1', 0, 40), an('101000', 0, 50), an('120000', 0, 10)];
  const r = run(ok, fec());
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.aNouveaux.map((x) => x.compte), ['101000', '120000', '512000', 'FOUR1']);
  assert.ok(r.aNouveaux.every((x) => x.conforme && x.statut === 'a-prouver' && x.raisons[0] === R.anConforme));
  assert.equal(r.compteurs.aNouveaux, 4); assert.equal(r.compteurs.aNouveauxConformes, 4); assert.equal(r.compteurs.prouvees, 0);
  assert.deepEqual(run([...ok].reverse(), fec().reverse()).aNouveaux, r.aNouveaux);
});

test('B24-2 : perte en 129000 ; 120000 toujours listé si oublié', () => {
  const p = [f('512000', 100), f('101000', -120), f('606000', 30), f('706000', -10)];
  const r = run([an('512000', 100, 0), an('101000', 0, 120), an('129000', 20, 0)], p);
  assert.ok(r.aNouveaux.every((x) => x.conforme));
  const oubli = run([an('512000', 100, 0), an('101000', 0, 120)], p);
  assert.deepEqual(de(oubli, '129000').raisons, [R.anManquant]);
});

test('B24-3 : écart, manquant, en trop, compte de gestion, hors 1er jour, somme nulle → raisons', () => {
  const r = run([an('512000', 99, 0), an('101000', 0, 50), an('120000', 0, 10), an('777777', 5, 0), an('606000', 1, 0), an('FOUR1', 0, 40, '2030-01-02'), an('512100', 3, 0), an('512100', 0, 3)], [...fec(), f('512100', 0)]);
  assert.deepEqual(de(r, '512000').raisons, [R.anEcart]);
  assert.ok(de(r, '777777').raisons.includes(R.anHorsFec));
  assert.ok(de(r, '606000').raisons.includes(R.anGestion));
  assert.ok(de(r, 'FOUR1').raisons.includes(R.anDate));
  assert.equal(de(r, '512100').conforme, true, 'compte soldé, lignes de somme nulle');
  const m = run([an('101000', 0, 50), an('120000', 0, 10), an('FOUR1', 0, 40)], fec());
  assert.deepEqual(de(m, '512000').raisons, [R.anManquant]);
});

test('B24-4 : classe 8 soldée, auxiliaire sur deux généraux → raison ; FEC absent ou aucun à-nouveau = erreur', () => {
  const r = run([an('512000', 100, 0), an('FOUR1', 0, 40), an('101000', 0, 50), an('120000', 0, 10), an('801000', 7, 0)], [...fec(), f('801000', 7), f('FOUR1', 0, '411000')]);
  assert.ok(de(r, '801000').raisons.includes(R.anSpecial));
  assert.ok(de(r, 'FOUR1').raisons.includes(R.anAuxDeux));
  assert.ok(run([an('512000', 100, 0)], null).erreurs.some((x) => /FEC de l'exercice précédent absent/.test(x)));
  assert.ok(run([], fec()).erreurs.some((x) => /aucun à-nouveau lu/.test(x)));
  assert.ok(!('aNouveaux' in inventaireEntite({ an: 2030, ecritures: piece, refus: 0, comptesTotalLu: ['111111', '999999'], ecartsGl: 0, cfg: { ...cfg, aNouveaux: undefined }, fecN1: null }).compteurs));
});

test('B24-5 : réglage FCI : journal AN, comptes de résultat à 6 chiffres, source citée', () => {
  const a = createRequire(import.meta.url)('../config/classement-entites.json').entites.FCI.inventaire.aNouveaux;
  assert.equal(a.journal, 'AN'); assert.ok(/^\d{6}$/.test(a.resultat.benefice) && /^\d{6}$/.test(a.resultat.perte));
  assert.ok(/112-2/.test(a.source));
});

test('B24-6 (relecture code 1) : auxiliaire sur deux généraux ou sans général, solde non nul, sans à-nouveau → listé avec raison ; total refusé', () => {
  const ok = [an('512000', 100, 0), an('FOUR1', 0, 40), an('101000', 0, 50), an('120000', 0, 10)];
  const r = run(ok, [...fec(), f('CLI1', 3, '411000'), f('CLI1', 2, '419000'), f('X9', 4, '')]);
  assert.equal(de(r, 'CLI1').conforme, false); assert.ok(de(r, 'CLI1').raisons.includes(R.anAuxDeux) && de(r, 'CLI1').raisons.includes(R.anManquant));
  assert.ok(de(r, 'X9').raisons.includes(R.anClasse));
  const t = inventaireEntite({ an: 2030, ecritures: [...piece, ...ok], refus: 0, comptesTotalLu: ['111111', '999999', '512000', 'FOUR1', '101000'], ecartsGl: 0, cfg, fecN1: fec() });
  assert.ok(de(t, '120000').raisons.includes(R.totalRefuse));
});
