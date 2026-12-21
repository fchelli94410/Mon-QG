// Lot 38 : suivi de la liasse (métrique 13) — fraîcheur partagée, historique en ajout seul, non-régression. Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liasseAJour, contenuLiasse, jeuLiasse, historiqueLiasse, nonRegression } from '../api/_compta_liasse_suivi.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const H = (/** @type {string} */ c) => c.repeat(64);
const liasse = (/** @type {any[]} */ cases, autres = {}) => ({ version: 'liasse-x', maj: 'm1', banque_maj: 'b1', fec_jeu: 'jeu:fec:2025:' + H('f'), juge_sha: null, prec_sha: null, accuse_sha: null, prets_sig: null, cases, ...autres });
const C = (/** @type {string} */ id, /** @type {string} */ statut, /** @type {number|null} */ p = null) => ({ formulaire: '2033-B', case: id, statut, prouve_centimes: p, fec_centimes: 1234 }); // inventé
const entrees = { version: 'liasse-x', b: { maj: 'b1' }, li: { maj: 'm1' }, jeuFec: { cle: 'jeu:fec:2025:' + H('f') }, jg: null, jp: null, ja: null, jr: null };

test('fraîcheur : à jour, absente (version), périmée (banque, liens, FEC, liasse déposée)', () => {
  const l = liasse([C('A', 'prouvee', 0)]);
  assert.deepEqual(liasseAJour(l, entrees), { ok: true });
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, version: 'autre' }, entrees)).raison, 'absente');
  assert.equal(/** @type {any} */ (liasseAJour(null, entrees)).raison, 'absente');
  for (const e of [{ b: { maj: 'b2' } }, { li: { maj: 'm2' } }, { jeuFec: { cle: 'jeu:fec:2025:' + H('e') } }, { jeuFec: null }, { jg: { sha256: H('a') } }, { jr: { sig: 's' } }])
    assert.equal(/** @type {any} */ (liasseAJour(l, { ...entrees, ...e })).raison, 'perimee');
});

test('contenu : aucun montant, cases prouvées séparées (journal / sans écriture), compteurs par statut', () => {
  const c = contenuLiasse(liasse([C('A', 'prouvee', 500), C('B', 'prouvee', null), C('D', 'a-prouver', 700), C('E', 'lu-cabinet')])); // inventé
  assert.deepEqual(c.prouvees_journal, ['2033-B|A']); assert.deepEqual(c.prouvees_sans_ecriture, ['2033-B|B']);
  assert.deepEqual(c.compteurs, { cases: 4, prouvees: 2, prouvees_journal: 1, prouvees_sans_ecriture: 1, statuts: { prouvee: 2, 'a-prouver': 1, 'lu-cabinet': 1 } });
  assert.doesNotMatch(JSON.stringify(c), /500|700|1234|centimes"?:\s*\d/);
});

test('historique : 1er passage = jeu + fin ; même liasse = rien ; A→B→A = 3 fins ; échec = erreur à part', async () => {
  const faits = creerFaits(stockageMemoire());
  const A = liasse([C('A', 'prouvee', 0)]), B = liasse([C('A', 'prouvee', 0), C('B', 'prouvee', 0)]);
  assert.equal((await historiqueLiasse(faits, 2025, A, new Date('2026-01-01T00:00:00Z'))).ecrites, 2);
  assert.equal((await historiqueLiasse(faits, 2025, A, new Date('2026-01-02T00:00:00Z'))).ecrites, 0);
  await historiqueLiasse(faits, 2025, B, new Date('2026-01-03T00:00:00Z'));
  await historiqueLiasse(faits, 2025, A, new Date('2026-01-04T00:00:00Z'));
  assert.equal((await faits.tranche('fin:liasse:2025:')).length, 3);
  assert.equal((await historiqueLiasse(null, 2025, A)).ecrites, 0);
  const casse = { jeuActif: async () => { throw new Error('base 500 numéro 1234567'); } };
  const r = await historiqueLiasse(casse, 2025, A);
  assert.equal(r.ecrites, 0); assert.match(String(r.erreur_historique), /base 500/); assert.doesNotMatch(String(r.erreur_historique), /1234567/);
});

test('jeuLiasse : fin vise le précédent', () => {
  const j1 = jeuLiasse(2025, liasse([C('A', 'prouvee', 0)]), null, new Date('2026-01-01T00:00:00Z'));
  const j2 = jeuLiasse(2025, liasse([]), { cle: j1.jeu[0] }, new Date('2026-01-02T00:00:00Z'));
  assert.equal(/** @type {any} */ (j2.fin)[1].precedent, j1.jeu[0]);
  assert.equal(jeuLiasse(2025, liasse([C('A', 'prouvee', 0)]), { cle: j1.jeu[0] }, new Date()).fin, null);
});

test('non-régression : perte refusée, perte masquée par un gain refusée, baisse admise seulement avec choix « pro » et entrée changée', () => {
  const av = contenuLiasse(liasse([C('A', 'prouvee', 0), C('B', 'prouvee', null)]));
  assert.equal(nonRegression(null, av).ok, true);
  assert.equal(nonRegression(av, av).ok, true);
  const perte = contenuLiasse(liasse([C('A', 'prouvee', 0)]));
  assert.deepEqual(nonRegression(av, perte).refusees, ['2033-B|B']);
  const masque = contenuLiasse(liasse([C('A', 'prouvee', 0), C('Z', 'prouvee', 0)]));
  assert.equal(nonRegression(av, masque).ok, false, 'un gain ne masque jamais une perte');
  const nv = contenuLiasse(liasse([C('A', 'prouvee', 0)], { version: 'liasse-y' }));
  const baisse = [{ version: 'liasse-y', cases: ['2033-B|B'], choix: 'journal-partie-double' }];
  assert.equal(nonRegression(av, nv, baisse, [{ id: 'journal-partie-double', verdict: 'pro' }]).ok, true);
  assert.equal(nonRegression(av, nv, baisse, [{ id: 'journal-partie-double' }]).ok, false, 'choix sans verdict « pro »');
  assert.equal(nonRegression(av, nv, [{ version: 'liasse-y', cases: ['2033-B|Q'], choix: 'journal-partie-double' }], [{ id: 'journal-partie-double', verdict: 'pro' }]).ok, false, 'case hors liste');
  assert.equal(nonRegression(av, perte, baisse, [{ id: 'journal-partie-double', verdict: 'pro' }]).ok, false, 'aucune entrée changée');
  assert.equal(nonRegression(av, nv, [{ cases: ['*'], choix: 'journal-partie-double' }], [{ id: 'journal-partie-double', verdict: 'pro' }]).ok, false, '« * » sans version refusé');
  assert.equal(nonRegression(av, nv, [{ version: 'liasse-y', cases: ['*'], choix: 'journal-partie-double' }], [{ id: 'journal-partie-double', verdict: 'pro' }]).ok, true);
});
