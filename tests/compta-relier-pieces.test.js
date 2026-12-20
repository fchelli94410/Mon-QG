// Étape 5 du plan de reconstruction : chaque ligne « pièce attendue » est reliée à la pièce rangée dont le TEXTE contient son
// montant exact, dans la fenêtre de date du nom de la pièce. Une seule pièce candidate = reliée (bien = dossier) ; plusieurs
// dossiers différents = ambiguë (rien deviné) ; aucune = sans pièce. Données fictives (dépôt public, règle 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, fenetreDuNom, relierPieces } from '../compta/preuves/relier.js';

test('montants lus dans un texte de pièce, formats français et anglais', () => {
  const m = montantsDuTexte('Total TTC : 1 234,56 €\nRemise 12.30\nRéf 2025-03 n° 77 ; 45,95€ ; −8,00');
  for (const v of [123456, 1230, 4595, 800]) assert.ok(m.has(v), String(v));
  assert.ok(!m.has(77) && !m.has(7700));
});

test('fenêtre de date tirée du nom (mois ou année seule)', () => {
  assert.deepEqual(fenetreDuNom('2025-03 - EDF - Facture - Arles.pdf'), { debut: '2025-01-15', fin: '2025-06-01' });
  assert.deepEqual(fenetreDuNom('2025 - AXA - Assurance - Arles.pdf'), { debut: '2025-01-01', fin: '2026-01-31' });
  assert.equal(fenetreDuNom('facture.pdf'), null);
});

const p = (dossier, nom, texte) => ({ dossier, nom, id: `${dossier}/${nom}`, texte });
const l = (id, date, montant, libelle = 'PRLV SEPA FOURNISSEUR X') => ({ id, date, montant, libelle });

test('une pièce candidate = reliée, son dossier donne le bien', () => {
  const r = relierPieces([l('a', '2025-03-10', -4595)], [p('Arles', '2025-03 - X - Facture - Arles.pdf', 'Fournisseur SA, Total 45,95 €'), p('Courbevoie', '2025-03 - Y.pdf', 'Total 12,00')]);
  assert.equal(r.reliees.length, 1);
  assert.equal(r.reliees[0].dossier, 'Arles');
  assert.equal(r.sansPiece.length + r.ambigues.length, 0);
});

test('hors fenêtre de date ou montant absent = sans pièce (jamais deviné)', () => {
  const r = relierPieces([l('a', '2025-11-10', -4595), l('b', '2025-03-10', -4596)], [p('Arles', '2025-03 - X.pdf', 'Total 45,95 €')]);
  assert.equal(r.reliees.length, 0);
  assert.equal(r.sansPiece.length, 2);
});

test('deux dossiers différents contiennent le montant = ambiguë', () => {
  const r = relierPieces([l('a', '2025-03-10', -4595)], [p('Arles', '2025-03 - X.pdf', 'Fournisseur 45,95'), p('Courbevoie', '2025-03 - Y.pdf', 'Fournisseur 45,95')]);
  assert.equal(r.ambigues.length, 1);
  assert.equal(r.reliees.length, 0);
});

test('plusieurs pièces du MÊME dossier : bien sûr, pièce non choisie (rien deviné)', () => {
  const r = relierPieces([l('a', '2025-04-02', -1000)], [p('Arles', '2025-02 - X.pdf', 'Fournisseur 10,00'), p('Arles', '2025-04 - X.pdf', 'Fournisseur 10,00')]);
  assert.equal(r.reliees.length, 1);
  assert.equal(r.reliees[0].dossier, 'Arles');
  assert.equal(r.reliees[0].piece, null);
  assert.equal(r.reliees[0].plusieurs, true);
});

test('mois impossible dans le nom = sans date, jamais de plantage', () => {
  assert.equal(fenetreDuNom('2025-13 - x.pdf'), null);
  assert.equal(fenetreDuNom('2025-00 - x.pdf'), null);
});

test('dates et taux ne sont pas des montants ; quantité collée au prix gardée des deux façons', () => {
  const m = montantsDuTexte('le 10.03.2025, TVA 20.00 %, 3 459,50');
  assert.ok(!m.has(1003) && !m.has(2000));
  assert.ok(m.has(45950) && m.has(345950));
});

test('pièce sans texte lisible (scan) comptée à part', () => {
  const r = relierPieces([l('a', '2025-03-10', -4595)], [p('Arles', '2025-03 - scan.pdf', '   ')]);
  assert.equal(r.sansTexte, 1);
  assert.equal(r.sansPiece.length, 1);
});

test('pièces des biens : seuls les dossiers configurés sont permis (même profondeur que la liste)', async () => {
  const { cheminPieceBienPermis } = await import('../api/_compta_intermediaires.js');
  const R = 'racine/compta';
  const pb = { dossiers: ['Arles'], autres: [{ chemin: 'immo/115-Arles', sous: ['3 - Factures', '5 - Copropriété'] }] };
  assert.ok(cheminPieceBienPermis('racine/compta/LMNP25/Arles', pb, R));
  assert.ok(!cheminPieceBienPermis('racine/compta/LMNP25/Arles/sous', pb, R));
  assert.ok(!cheminPieceBienPermis('racine/compta/LMNP25/Lyon', pb, R));
  assert.ok(cheminPieceBienPermis('immo/115-Arles/3 - Factures', pb, R));
  assert.ok(cheminPieceBienPermis('immo/115-Arles/3 - Factures/a/b', pb, R));
  assert.ok(!cheminPieceBienPermis('immo/115-Arles/3 - Factures/a/b/c', pb, R));
  assert.ok(!cheminPieceBienPermis('immo/115-Arles/2 - Locataires', pb, R));
  assert.ok(!cheminPieceBienPermis('immo/115-Arles/5 - Copropriété X', pb, R));
});

test('un 2e indice est exigé : sans mot du libellé dans la pièce, seulement « candidat » (jamais relié)', () => {
  const r = relierPieces([l('a', '2025-03-10', -50000, 'VIR SEPA A M. DUPONT LOYER'), l('b', '2025-03-10', -50000, 'VIR SEPA PLOMBIER MARTIN')],
    [p('Arles', '2025-03 - Devis.pdf', 'Plomberie Martin, acompte 500,00 €')]);
  assert.equal(r.reliees.length, 1);
  assert.equal(r.reliees[0].ligne, 'b');
  assert.equal(r.candidats.length, 1);
  assert.equal(r.candidats[0].ligne, 'a');
});

test('mots communs de banque ignorés comme indice', async () => {
  const { motsDuLibelle } = await import('../compta/preuves/relier.js');
  assert.deepEqual(motsDuLibelle('PRLV SEPA EDF CLIENTS PARTICULIERS | ECHEANCE 03/25'), []);
  assert.deepEqual(motsDuLibelle('16.12 Prlv Paypal Europe S.a.r.l. et Cie S.'), ['paypal']);
});

test('mot entier seulement, libellé vide = candidat, mot présent dans plus d\'un tiers des pièces ignoré', () => {
  const pieces = [p('Arles', '2025-03 - A.pdf', 'Martine Durand 500,00'), p('Arles', '2025-03 - B.pdf', 'Durand 12,00'), p('Arles', '2025-03 - C.pdf', 'Durand 13,00')];
  const r = relierPieces([l('a', '2025-03-10', -50000, 'VIR MARTIN'), l('b', '2025-03-10', -50000, ''), l('c', '2025-03-10', -50000, 'VIR DURAND')], pieces);
  assert.equal(r.reliees.length, 0);
  assert.deepEqual(r.candidats.map((x) => x.ligne), ['a', 'b', 'c']);
});
