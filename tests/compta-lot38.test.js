// Lot 38 (21/12/2026, métriques en base, conception v3.1 relue « pro ») : le jeu des relevés compte les relevés en double
// (même compte, même date d'arrêté) et les mois couverts de l'exercice par des relevés équilibrés. Tests écrits avant le code.
// Données INVENTÉES (dépôt public), même fabrique que tests/chelsy35-releves.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireReleve } from '../compta/preuves/releves.js';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const droite = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin = 130) => g.padEnd(fin - m.length) + m;

function dat(/** @type {string} */ avant, /** @type {string} */ apres, capital = '1 000,00') { // inventé
  const p1 = ['                    RELEVÉ ANNUEL DÉPÔT À TERME', `                    SITUATION AU ${apres}`, 'SYNTHÈSE DE VOTRE CONTRAT',
    droite('   DAT FICTIF        01.01.2020   01.01.2030', `${capital}     ${capital}`)].join('\n');
  const p2 = ['                    DÉTAIL DE VOS PRODUITS', droite('   Echéance au 01.01.2030', 'Mouvements              Solde'),
    droite(`   VALORISATION EN CAPITAL DE VOTRE DAT AU ${avant}`, '1 000,00'), // inventé
    droite(`   VALORISATION EN CAPITAL DE VOTRE DAT AU ${apres}`, capital)].join('\n');
  return `${p1}\n\f${p2}\n`;
}

function jeu(/** @type {[string, string, string?][]} */ periodes) {
  const docs = [], journal = new Map();
  periodes.forEach(([avant, apres, capital], i) => {
    const t = dat(avant, apres, capital), s = sha(t + i);
    const f = faitsReleve({ texte: t, banque: 'CA', octetsSha: s, nom: `${i}.pdf`, id: String(i) });
    const l = lireReleve(t, 'CA');
    journal.set(s, { releve: { ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, du: l.du, au: l.au, operations: 0 }, lignes: [] });
    docs.push({ doc: f.doc[0], compte: 'd', id: String(i), nom: `${i}.pdf`, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits, aProuver: f.aProuver });
  });
  return jeuReleves(2025, { comptes: [{ id: 'd', banque: 'CA' }], docs, journal, manquants: [] }, new Date('2026-01-20T00:00:00Z'), 'releves-test').jeu[1];
}

test('lot 38 : année entière couverte, aucun doublon → 12/12 et 0 doublon', () => {
  const j = jeu([['31.12.2024', '31.12.2025']]);
  assert.equal(j.comptes[0].mois_couverts, 12); assert.equal(j.comptes[0].mois_attendus, 12);
  assert.equal(j.comptes[0].doublons, 0); assert.equal(j.compteurs.doublons, 0);
  assert.equal(j.compteurs.mois_couverts, 12); assert.equal(j.compteurs.mois_attendus, 12);
});

test('lot 38 : deux relevés du même compte arrêtés à la même date = doublon compté et à prouver', () => {
  const j = jeu([['31.12.2024', '31.12.2025'], ['31.12.2024', '31.12.2025']]);
  assert.equal(j.comptes[0].doublons, 1); assert.equal(j.compteurs.doublons, 1);
  assert.ok(j.a_prouver.some((/** @type {any} */ x) => /en double/.test(x.raison)));
  assert.equal(j.complet, false);
});

test('lot 38 : un mois sans relevé = mois non couvert (11/12)', () => {
  const j = jeu([['31.12.2024', '31.05.2025'], ['30.06.2025', '31.12.2025']]);
  assert.equal(j.comptes[0].mois_couverts, 11); assert.equal(j.comptes[0].doublons, 0);
});

test('lot 38 : fin d\'année manquante → décembre non couvert', () => {
  const j = jeu([['31.12.2024', '30.11.2025']]);
  assert.equal(j.comptes[0].mois_couverts, 11);
});

test('lot 38 : aucun relevé lisible → 0 mois couvert sur 12 attendus', () => {
  const j = jeuReleves(2025, { comptes: [{ id: 'd', banque: 'CA' }], docs: [], journal: new Map(), manquants: [] }, new Date('2026-01-20T00:00:00Z'), 'releves-test').jeu[1];
  assert.equal(j.comptes[0].mois_couverts, 0);
  assert.equal(j.compteurs.mois_couverts, 0); assert.equal(j.compteurs.mois_attendus, 12);
});

test('lot 38 : compte ouvert en cours d\'année → mois attendus = mois d\'activité', () => {
  const j = jeuReleves(2025, { comptes: [{ id: 'd', banque: 'CA', debut: '2025-04-15' }], docs: [], journal: new Map(), manquants: [] }, new Date('2026-01-20T00:00:00Z'), 'releves-test').jeu[1];
  assert.equal(j.compteurs.mois_attendus, 9);
});

// ── historique du journal de banque (métrique 11c) ──
import { jeuJournalBanque } from '../compta/faits/releves.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const S = (/** @type {string} */ c) => c.repeat(64);
const journalDe = (/** @type {[string, number, number][]} */ l) => new Map(l.map(([e, ops, lignes]) => [S(e), { releve: { compte: 'x', operations: ops }, lignes: Array.from({ length: lignes }, (_, i) => ({ rang: i + 1 })) }]));

test('lot 38 : journal de banque — 1er passage = fin (tout nouveau), 2e passage identique = 0 écriture', async () => {
  const faits = creerFaits(stockageMemoire());
  const j1 = jeuJournalBanque(2025, journalDe([['a', 3, 3], ['b', 2, 2]]), null, new Date('2026-01-01T00:00:00Z'));
  assert.equal(j1.fin && j1.fin[1].releves_nouveaux, 2); assert.equal(j1.fin && j1.fin[1].lignes_nouveaux, 5);
  assert.equal((await faits.ajouter([j1.jeu, /** @type {[string, any]} */ (j1.fin)])).ecrites, 2);
  const actif = await faits.jeuActif('journal-banque', 2025);
  const j2 = jeuJournalBanque(2025, journalDe([['b', 2, 2], ['a', 3, 3]]), actif, new Date('2026-01-02T00:00:00Z'));
  assert.equal(j2.jeu[0], j1.jeu[0]); assert.equal(j2.fin, null);
  assert.equal(JSON.stringify(j1.jeu[1]).match(/montant/), null);
});

test('lot 38 : journal de banque — lignes ajoutées sur un relevé connu comptées (réimport), relevé nouveau à part', () => {
  const actif = { cle: 'jeu:journal-banque:2025:' + S('0'), valeur: { releves: [{ releve: S('a'), lignes: 2 }] } };
  const j = jeuJournalBanque(2025, journalDe([['a', 3, 3], ['c', 4, 4]]), actif, new Date('2026-01-03T00:00:00Z'));
  const f = /** @type {[string, any]} */ (j.fin)[1];
  assert.deepEqual([f.releves_connus, f.lignes_ajoutees_connus, f.releves_nouveaux, f.lignes_nouveaux, f.precedent], [1, 1, 1, 4, actif.cle]);
  assert.equal(j.jeu[1].compteurs.releves_incomplets, 0); assert.equal(j.jeu[1].compteurs.lignes_en_trop, 0);
  assert.equal(jeuJournalBanque(2025, journalDe([['a', 2, 3]]), null, new Date('2026-01-03T00:00:00Z')).jeu[1].compteurs.lignes_en_trop, 1);
});

test('lot 38 : journal de banque — A→B→A écrit 3 fins (le retour à A est un changement)', async () => {
  const faits = creerFaits(stockageMemoire());
  const etats = [[['a', 1, 1]], [['a', 1, 1], ['b', 1, 1]], [['a', 1, 1]]];
  let n = 0;
  for (const [i, e] of etats.entries()) {
    const actif = await faits.jeuActif('journal-banque', 2025);
    const j = jeuJournalBanque(2025, journalDe(/** @type {any} */ (e)), actif, new Date(Date.UTC(2026, 0, 1 + i)));
    if (j.fin) { n++; await faits.ajouter([j.jeu, j.fin]); }
  }
  assert.equal(n, 3);
  assert.equal((await faits.tranche('fin:journal-banque:2025:')).length, 3);
});
