// Lot GL-2 (22/12/2026, accord du coordinateur, plan /mnt/project-files/refaire-zero/fci/plan-B2.md, relecture : 32 bis demande chaque
// écriture) : lecteur du grand livre du cabinet gl-entite-v2 : mêmes totaux et mêmes refus qu'en v1, et en plus chaque écriture en
// faits (date, pièce, journal, libellé, débit ou crédit lu par le solde progressif imprimé). Σ des écritures d'un compte = total
// imprimé, sinon écritures du compte « à prouver ». Test écrit avant le code ; textes inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireGrandLivre, lireEcrituresGrandLivre, faitsPiece, jeuPieces, VERSIONS } from '../compta/faits/pieces-entite.js';

const pad = (s, n) => String(s).padStart(n);
const ligne = (date, piece, jnl, lib, debit, credit, solde) => `${date} ${piece.padEnd(16)} ${jnl.padEnd(5)} ${lib.padEnd(44)}${pad(debit, 12)}${pad('', 6)}${pad(credit, 12)}${pad(solde, 14)}`;
const total = (d, c, s) => `${pad('', 50)}Total${pad(d, 30)}${pad('', 6)}${pad(c, 12)}${pad(s, 14)}`;
const GL = [
  'Date       Pièce             Jnl   Libellé compte                                    Débit       Let.      Crédit         Solde',
  'Compte 518000                Intérêts courus',
  ligne('01/01/2030', '3001-AN -000001', 'AN', 'Solde à nouveau', '12,00', '', '12,00'), // inventé
  ligne('01/01/2030', '3001-DK -000002', 'DK', 'INTERETS COURUS', '', '12,00', '0,00'), // inventé
  ligne('31/12/2030', '3012-OD -000003', 'OD', 'Intérêts courus 2030 1 234,56', '7,50', '', '7,50'), // inventé (montant dans le libellé) // inventé
  total('19,50', '12,00', '7,50'), // inventé
  '',
  'Compte 455000                C/C ASSOCIE',
  ligne('01/01/2030', '3001-AN -000004', 'AN', 'Solde à nouveau', '', '1 000,00', '-1 000,00'), // inventé
  ' PAGE SUIVANTE                                                         Page - 2',
  'Compte 455000                C/C ASSOCIE                                                    (Suite)',
  ligne('15/03/2030', '3003-CA -000005', 'CA', 'VIREMENT', '400,00', '', '-600,00'), // inventé
  total('400,00', '1 000,00', '-600,00'), // inventé
  '',
  'Compte 486000                CHARGES CONSTATEES',
  ligne('31/12/2030', '3012-OD -000006', 'OD', 'CCA', '50,00', '', '60,00'), // inventé : solde progressif incohérent
  total('50,00', '', '50,00'), // inventé
  '',
  'Compte 408000                FNP',
  ligne('31/12/2030', '3012-OD -000007', 'OD', 'FNP', '', '30,00', '-30,00'), // inventé
  total('', '40,00', '-40,00') // inventé : total ≠ Σ écritures
].join('\n');

test('GL2-1 : version v3 (lot FCI-B2-3-3a-1 ; v2 = écritures) ; totaux et refus identiques à la lecture des totaux seule', () => {
  assert.equal(VERSIONS.gl, 'gl-entite-v4'); // lot FCI-B2-3-3a-1 : libellé du compte en plus
  const t = lireGrandLivre(GL);
  const f = faitsPiece('gl', { texte: GL, nom: 'gl.pdf', id: 'G', empreinte: 'a'.repeat(64) });
  const totaux = f.faits.filter(([, v]) => !(v.champs && v.champs.etiquette));
  assert.deepEqual(totaux.map(([, v]) => [v.reference, v.champs.debit, v.champs.credit, v.champs.solde]), t.comptes.map((c) => [c.compte, c.debit, c.credit, c.solde]));
  assert.deepEqual(f.refus, t.refus);
});

test('GL2-2 : écritures lues par le solde progressif ; (Suite) continue le solde ; montant dans le libellé ignoré', () => {
  const { ecritures, refus } = lireEcrituresGrandLivre(GL);
  const e518 = ecritures.filter((e) => e.compte === '518000');
  assert.deepEqual(e518.map((e) => [e.date, e.journal, e.debit, e.credit, e.solde]), [['2030-01-01', 'AN', 1200, 0, 1200], ['2030-01-01', 'DK', 0, 1200, 0], ['2030-12-31', 'OD', 750, 0, 750]]); // inventé
  assert.equal(e518[0].piece, '3001-AN -000001');
  assert.ok(/INTERETS COURUS/.test(e518[1].libelle));
  const e455 = ecritures.filter((e) => e.compte === '455000');
  assert.deepEqual(e455.map((e) => [e.debit, e.credit]), [[0, 100000], [40000, 0]]); // inventé
  assert.ok(refus.some((r) => r.compte === '486000' && /solde progressif/.test(r.raison)));
});

test('GL2-3 : jeu gl : totaux et à prouver inchangés ; écritures égales au total par compte, sinon à prouver', () => {
  const f = faitsPiece('gl', { texte: GL, nom: 'gl.pdf', id: 'G', empreinte: 'a'.repeat(64) });
  const v1 = lireGrandLivre(GL);
  const { jeu } = jeuPieces('gl', 'TEST', 2030, [f], new Date('2031-01-01T00:00:00Z'));
  const c = jeu[1];
  assert.deepEqual(Object.keys(c.totaux).sort(), v1.comptes.map((x) => x.compte).sort());
  assert.deepEqual(c.a_prouver, v1.refus.map((r) => r.raison));
  assert.deepEqual(c.ecritures.egaux.sort(), ['455000', '518000']);
  assert.ok(c.ecritures.a_prouver.some((r) => /486000/.test(r)));
  assert.ok(c.ecritures.a_prouver.some((r) => /408000/.test(r) && /total/.test(r)));
  assert.equal(c.ecritures.lues, 6);
});

test('GL2-4 : document déjà rangé : jeu refait depuis les faits seuls (sans texte), même résultat', () => {
  const f = faitsPiece('gl', { texte: GL, nom: 'gl.pdf', id: 'G', empreinte: 'a'.repeat(64) });
  const m = new Date('2031-01-01T00:00:00Z');
  const a = jeuPieces('gl', 'TEST', 2030, [f], m).jeu[1].ecritures;
  const b = jeuPieces('gl', 'TEST', 2030, [{ doc: f.doc, faits: f.faits, refus: f.refus }], m).jeu[1].ecritures;
  assert.deepEqual(a, b);
});
