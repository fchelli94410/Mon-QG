// Lot FCI-B2-3-3a-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-3.md v2, relu « pro ») : libellé imprimé de chaque
// compte du grand livre du cabinet gardé dans le fait de son total (gl-entite-v3) et dans les totaux du jeu gl-<entité>.
// Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faitsPiece, jeuPieces, libCompte, VERSIONS } from '../compta/faits/pieces-entite.js';

test('B27-1 : libCompte retire « (Suite) » et les espaces en trop, rien d\'autre', () => {
  assert.equal(libCompte('C/C  SOCIETE  A                                (Suite)'), 'C/C SOCIETE A');
  assert.equal(libCompte('PROD. NETS (SUR CESSIONS)'), 'PROD. NETS (SUR CESSIONS)');
  assert.equal(libCompte(undefined), '');
  assert.equal(VERSIONS.gl, 'gl-entite-v4');
});

const pad = (s, n) => String(s).padStart(n);
const ligne = (date, piece, jnl, lib, debit, credit, solde) => `${date} ${piece.padEnd(16)} ${jnl.padEnd(5)} ${lib.padEnd(44)}${pad(debit, 12)}${pad('', 6)}${pad(credit, 12)}${pad(solde, 14)}`;
const total = (d, c, s) => `${pad('', 50)}Total${pad(d, 30)}${pad('', 6)}${pad(c, 12)}${pad(s, 14)}`;
const GL = [
  'Date       Pièce             Jnl   Libellé compte                                    Débit       Let.      Crédit         Solde',
  'Compte 455000                C/C SOCIETE A',
  ligne('01/01/2030', '3001-AN -000004', 'AN', 'Solde à nouveau', '', '1 000,00', '-1 000,00'), // inventé
  ' PAGE SUIVANTE                                                         Page - 2',
  'Compte 455000                C/C SOCIETE A                                                  (Suite)',
  ligne('15/03/2030', '3003-CA -000005', 'CA', 'VIREMENT', '400,00', '', '-600,00'), // inventé
  total('400,00', '1 000,00', '-600,00'), // inventé
].join('\n');

test('B27-2 : fait du total et jeu gl portent le libellé lu, sans « (Suite) »', () => {
  const f = faitsPiece('gl', { texte: GL, nom: 'gl.pdf', id: 'G', empreinte: 'a'.repeat(64) });
  const t = f.faits.find(([, v]) => v.reference === '455000' && !(v.champs && v.champs.etiquette));
  assert.equal(t[1].champs.lib, 'C/C SOCIETE A');
  const { jeu } = jeuPieces('gl', 'TEST', 2030, [f], new Date('2031-01-01T00:00:00Z'));
  assert.equal(jeu[1].totaux['455000'].lib, 'C/C SOCIETE A');
  assert.equal(jeu[1].totaux['455000'].solde, -60000); // inventé
});
