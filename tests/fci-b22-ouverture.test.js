// Lot FCI-B2-2-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-2.md v2 relu « pro ») : pièces d'ouverture comparées
// aux écritures entières du 31/12 N-1 du FEC du cabinet : « conforme » ou « sans écriture d'origine », jamais « prouvée ». Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, RAISONS_INVENTAIRE } from '../compta/faits/inventaire-entite.js';

const cfg = { journaux: ['IN'], rubriques: [{ id: 'r1', objet: 'o', comptes: ['111111'], regle: 'x', source: 'S', piece: 'p1' }] };
const e = (compte, piece, date, debit, credit, journal = 'IN') => ({ compte, piece, date, journal, libelle: 'L', debit, credit });
const f = (n, compte, solde, date = '2029-12-31', journal = 'IN') => ({ cle: `k${n}${compte}${solde}`, compte, date, journal, ecriture: `${journal}|${n}`, solde });
const clo = [e('111111', 'C', '2030-12-31', 5, 0), e('999999', 'C', '2030-12-31', 0, 5)];
const run = (ecritures, fecN1) => inventaireEntite({ an: 2030, ecritures: [...clo, ...ecritures], refus: 0, comptesTotalLu: ['111111', '999999', 'AUX1'], ecartsGl: 0, cfg, fecN1 });
const ext = (v, p = 'X') => [e('111111', p, '2030-01-01', 0, v), e('999999', p, '2030-01-01', v, 0)];
const sur = (r, p = 'X') => r.pieces.find((x) => x.piece === p);

test('B23-1 : écriture N-1 annulée (regroupement de 2 écritures) → conforme, statut à prouver, clés triées, compteur', () => {
  const r = run(ext(30), [f(2, '111111', 20), f(2, '999999', -20), f(1, '111111', 10), f(1, '999999', -10)]);
  assert.equal(sur(r).statut, 'a-prouver'); assert.equal(sur(r).fecN1.conforme, true);
  assert.deepEqual(sur(r).fecN1.ecritures, ['IN|1', 'IN|2']);
  assert.ok(sur(r).raisons.includes(RAISONS_INVENTAIRE.ouvertureConforme) && !sur(r).raisons.includes(RAISONS_INVENTAIRE.ouverture));
  assert.equal(r.compteurs.ouvertureConformes, 1); assert.equal(r.compteurs.prouvees, 0);
  assert.equal(sur(r, 'C').fecN1, undefined, 'pièce de clôture non concernée');
});

test('B23-2 : montant différent, même sens, autre date, autre journal, écriture N-1 en trop, sans FEC → non conforme', () => {
  for (const [nom, fec] of [['montant', [f(1, '111111', 29), f(1, '999999', -29)]], ['sens', [f(1, '111111', -30), f(1, '999999', 30)]],
    ['date', [f(1, '111111', 30, '2029-12-30'), f(1, '999999', -30, '2029-12-30')]], ['journal', [f(1, '111111', 30, '2029-12-31', 'BQ'), f(1, '999999', -30, '2029-12-31', 'BQ')]],
    ['en trop', [f(1, '111111', 30), f(1, '999999', -30), f(2, '111111', 4), f(2, '999999', -4)]], ['vide', []]]) {
    const r = run(ext(30), fec);
    assert.equal(sur(r).fecN1.conforme, false, nom); assert.ok(sur(r).raisons.includes(RAISONS_INVENTAIRE.ouvertureSansOrigine), nom);
  }
  assert.ok(sur(run(ext(30), null)).raisons.includes(RAISONS_INVENTAIRE.ouverture), 'FEC absent : raison d\'avant');
});

test('B23-3 : écriture N-1 partiellement hors comptes de la pièce ignorée ; écriture servant à deux pièces → les deux non conformes', () => {
  const r = run(ext(30), [f(1, '111111', 30), f(1, '888888', -30)]);
  assert.equal(sur(r).fecN1.conforme, false);
  const d = run([...ext(30, 'X'), ...ext(30, 'Y')], [f(1, '111111', 30), f(1, '999999', -30), f(2, '111111', 30), f(2, '999999', -30)]);
  assert.equal(sur(d, 'X').fecN1.conforme, false); assert.equal(sur(d, 'Y').fecN1.conforme, false);
});

test('B23-4 : compte auxiliaire (n° auxiliaire du FEC) comparé au compte du grand livre ; ordre des lignes du FEC indifférent', () => {
  const x = [e('111111', 'X', '2030-01-01', 0, 30), e('AUX1', 'X', '2030-01-01', 30, 0)];
  const fec = [f(1, 'AUX1', -30), f(1, '111111', 30)];
  const a = run(x, fec), b = run(x, [...fec].reverse());
  assert.equal(sur(a).fecN1.conforme, true); assert.deepEqual(a.pieces, b.pieces);
});

test('B23-5 : serveur : FEC N-1 lu dans le jeu fec-<e> (n° auxiliaire prioritaire) ; faits incomplets = FEC absent', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  const { createRequire } = await import('node:module');
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const [j] = C.entites.FCI.inventaire.journaux, c1 = C.entites.FCI.inventaire.rubriques[1].comptes[0];
  const g = (k, compte, date, debit, credit, jr = j) => [k, { reference: compte, date, libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'P', journal: jr, debit, credit } }];
  const lus = [{ faits: C.entites.FCI.inventaire.journaux.flatMap((jr, i) => [g(`A${jr}`, c1, i ? '2030-12-31' : '2030-01-01', 0, 30, jr), g(`B${jr}`, 'AUX1', i ? '2030-12-31' : '2030-01-01', 30, 0, jr)]).concat([g('N1', c1, '2030-01-01', 30, 0, 'AN'), g('N2', 'AUX1', '2030-01-01', 0, 30, 'AN')]) }]; // lot B2-2-2 : à-nouveaux
  const ff = (n, compte, aux, d, c, jr) => [`fait:fec:${'a'.repeat(64)}:o${n}:v`, { journal_fec: jr, date: '2029-12-31', compte_fec: compte, champs: { ecriture_num: String(n >> 1), debit: d, credit: c, aux_num: aux } }];
  const fecFaits = [ff(0, c1, null, 30, 0, j), ff(1, '401000', 'AUX1', 0, 30, j)];
  const mk = (lignes) => { let actif = null; return { jeuActif: async (nom) => (nom === 'fec-fci' ? { cle: 'jeu:fec', valeur: { doc: `doc:${'a'.repeat(64)}:v`, lignes } } : /^inventaire/.test(nom) ? actif : null),
    faitsDuDoc: async (t) => (t === 'fec' ? fecFaits : []), ajouter: async (x) => { for (const [k] of x) if (!/fin/.test(k)) actif = { cle: k }; return { ecrites: x.length }; } }; };
  const gl = { totaux: { [c1]: {}, AUX1: {} }, ecritures: { a_prouver: [] } };
  const ok = await rangerInventaireEntite(2030, 'FCI', { faits: mk(fecFaits.length), lus, gl });
  assert.deepEqual(ok.erreurs, []); assert.equal(ok.compteurs.ouverture, 1); assert.equal(ok.compteurs.ouvertureConformes, 1); assert.equal(ok.compteurs.aNouveauxConformes, 2);
  const inc = await rangerInventaireEntite(2030, 'FCI', { faits: mk(fecFaits.length + 1), lus, gl });
  assert.equal(inc.ok, false, 'lot B2-2-2 : FEC incomplet = jeu non rangé (robot rouge)'); assert.equal(inc.compteurs.ouvertureConformes, 0);
});
