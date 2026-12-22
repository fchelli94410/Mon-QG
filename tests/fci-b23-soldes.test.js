// Lot FCI-B2-3-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3.md B2-3-2 v2, relu « pro ») : statut de chaque solde de
// l'exigence 32 quater (racines et comptes exacts en config) = total imprimé du grand livre contrôlé par Σ des écritures ; toujours
// « à prouver » avec l'état de sa pièce (fouille). Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, RAISONS_INVENTAIRE } from '../compta/faits/inventaire-entite.js';

const soldes = { racines: ['411'], comptes: ['422222'], source: 'S', fouille: '01/01/2031',
  pieces: { 411001: { etat: 'trouvee', piece: 'comptes annuels' }, 411002: { etat: 'a-verifier', piece: 'archive non ouverte' }, 422222: { etat: 'introuvable', piece: 'convention' } } };
const cfg = { journaux: ['OD'], rubriques: [], soldes };
const e = (compte, debit, credit) => ({ compte, piece: 'P', date: '2030-05-02', journal: 'BQ', libelle: 'L', debit, credit });
const run = (ecritures, totaux) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: Object.keys(totaux || {}), ecartsGl: 0, cfg, totauxGl: totaux });
const t = (debit, credit) => ({ debit, credit, solde: debit - credit });
const sur = (r, c) => r.soldes.find((x) => x.compte === c);

test('B26-1 : comptes des racines et comptes exacts listés, solde = total imprimé, état de la pièce en raison', () => {
  const ec = [e('411001', 500, 0), e('411002', 0, 300), e('422222', 70, 0), e('499999', 9, 0), e('4220', 1, 0)]; // inventé
  const r = run(ec, { 411001: t(500, 0), 411002: t(0, 300), 422222: t(70, 0), 499999: t(9, 0), 4220: t(1, 0) }); // inventé
  assert.deepEqual(r.soldes.map((x) => x.compte), ['411001', '411002', '422222']);
  assert.deepEqual(r.soldes.map((x) => x.solde), [500, -300, 70]); // inventé
  assert.ok(r.soldes.every((x) => x.statut === 'a-prouver'));
  assert.ok(sur(r, '411001').raisons.includes(RAISONS_INVENTAIRE.soldePiece('trouvee', 'comptes annuels', '01/01/2031')));
  assert.ok(/à vérifier/.test(sur(r, '411002').raisons.join()));
  assert.ok(/introuvable \(fouille du 01\/01\/2031\)/.test(sur(r, '422222').raisons.join()));
  assert.equal(r.compteurs.soldes, 3); assert.equal(r.compteurs.soldesSansStatut, 0);
});

test('B26-2 : total absent ou ≠ Σ des écritures → solde null avec raison ; compte sans pièce configurée', () => {
  const r = run([e('411001', 500, 0), e('411002', 10, 0), e('411003', 4, 0)], { 411001: t(400, 0), 411003: t(4, 0) }); // inventé
  assert.equal(sur(r, '411001').solde, null); assert.ok(sur(r, '411001').raisons.includes(RAISONS_INVENTAIRE.soldeEcart));
  assert.equal(sur(r, '411002').solde, null); assert.ok(sur(r, '411002').raisons.includes(RAISONS_INVENTAIRE.soldeTotal));
  assert.equal(sur(r, '411003').solde, 4); assert.ok(sur(r, '411003').raisons.includes(RAISONS_INVENTAIRE.soldeSansPiece)); // inventé
});

test('B26-3 : compte imprimé sans écriture listé ; sans config soldes : aucun champ', () => {
  let r = run([], { 411001: t(0, 0) });
  assert.deepEqual(r.soldes.map((x) => x.compte), ['411001']); assert.equal(sur(r, '411001').solde, 0);
  r = inventaireEntite({ an: 2030, ecritures: [], refus: 0, comptesTotalLu: [], ecartsGl: 0, cfg: { journaux: ['OD'], rubriques: [] } });
  assert.equal(r.soldes, undefined); assert.equal(r.compteurs.soldes, undefined);
});

test('B26-6 (lot B2-3-2c) : état « lue », état inconnu ou absent jamais lu « introuvable », fouille sans date', () => {
  assert.match(RAISONS_INVENTAIRE.soldePiece('lue', 'h', 'd'), /^pièce lue, solde non encore prouvé/);
  for (const etat of ['trouve', undefined, '']) {
    const r = RAISONS_INVENTAIRE.soldePiece(etat, 'p', 'd');
    assert.ok(!/introuvable \(fouille/.test(r), String(etat)); assert.match(r, /non reconnu/);
  }
  assert.match(RAISONS_INVENTAIRE.soldePiece('introuvable', 'p', undefined), /fouille du date non notée/);
});
