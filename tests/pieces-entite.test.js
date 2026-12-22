// Lot C1 (21/12/2026) : grand livre du cabinet et relevé annuel de DAT d'une entité rangés en faits (compta/faits/pieces-entite.js).
// Textes inventés, même mise en page que les pièces lues (pdftotext -layout / OCR) : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireGrandLivre, lireDatAnnuel, faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';

// ligne Total en colonnes fixes (débit fin col. 94, crédit fin col. 120, solde fin col. 137), comme pdftotext -layout
const tot = (/** @type {string} */ d, /** @type {string} */ k, /** @type {string} */ sl, lib = 'Total') => ' '.repeat(59) + lib.padEnd(20) + d.padStart(15) + k.padStart(26) + sl.padStart(17);
const GL = [
  'Compte FTEST                  TEST',
  '01/01/2030 0001   AN    Honoraire                         C               100,00         -100,00', // inventé
  tot('1 100,00', '1 100,00', '0,00'), // inventé
  'Compte 101300                 CAPITAL',
  tot('', '2 000,00', '-2 000,00'), // inventé
  'Compte 261000                 TITRES',
  tot('300,00', '', '300,00'), // inventé
  'Compte 580000                 VIREMENTS',
  tot('', '450,00', '450,00'), // inventé : crédit 450 et solde 450 imprimés = incohérent, refusé
  'Compte 581000                 VIREMENTS',
  // ci-dessous : débit = crédit sans solde imprimé, jamais « crédit 0 » supposé : refusé
  tot('1 000,00', '1 000,00', ''), // inventé
  'Compte 512000                 BANQUE',
  tot('900,00', '800,00', '999,00'), // inventé
  tot('2 300,00', '3 900,00', '-1 600,00', 'Total des Mouvements') // inventé
].join('\n');
const DAT = [
  'VALORISATION EN CAPITAL DE VOTRE DAT AU 31.12.2030 10 000,00',  // inventé
  'Intérêts nets versés du 01.01.2030 au 31.12.2030 400,00', // inventé
  'Intérêts bruts 400,00', // inventé
  'Intérêts courus non échus du 24.11.2030 au 31.12.2030 (1) 41,10', // inventé
  'Taux en vigueur à la date du relevé 4,0000 % (2)'
].join('\n');
const E = '0'.repeat(64);

test('PE-1 : grand livre : un total par compte, solde imprimé = débit − crédit, sinon refusé', () => {
  const { comptes, refus } = lireGrandLivre(GL);
  assert.deepEqual(comptes.map((c) => [c.compte, c.debit, c.credit, c.solde]), [['FTEST', 110000, 110000, 0], ['101300', 0, 200000, -200000], ['261000', 30000, 0, 30000]]);
  assert.deepEqual(refus.map((r) => /compte (\w+)/.exec(r.raison)?.[1]), ['580000', '581000', '512000']);
});

test('PE-2 : relevé annuel de DAT : courus et versés imprimés avec leur période', () => {
  assert.deepEqual(lireDatAnnuel(DAT).map((x) => [x.etiquette, x.du, x.au, x.montant]), [['verses', '2030-01-01', '2030-12-31', 40000], ['courus', '2030-11-24', '2030-12-31', 4110]]);
});

test('PE-3 : faits et jeux : gl-<entité> (totaux + à prouver), dat-<entité> (courus au 31/12)', () => {
  const m = new Date('2026-01-01T00:00:00Z');
  const g = faitsPiece('gl', { texte: GL, nom: 'gl.pdf', id: 'G', empreinte: E });
  const jg = jeuPieces('gl', 'TEST', 2030, [g], m);
  assert.match(jg.jeu[0], /^jeu:gl-test:2030:/);
  assert.deepEqual(jg.jeu[1].totaux['101300'], { debit: 0, credit: 200000, solde: -200000, lib: 'CAPITAL' });
  assert.equal(jg.jeu[1].a_prouver.length, 3);
  const d = faitsPiece('dat', { texte: DAT, nom: 'dat.pdf', id: 'D', empreinte: E, origine: 'ocr' });
  assert.equal(d.doc[1].origine, 'ocr');
  const jd = jeuPieces('dat', 'TEST', 2030, [d], m);
  assert.equal(jd.jeu[1].courus.montant, 4110);
  assert.deepEqual(jd.jeu[1].a_prouver, []);
  assert.deepEqual(jeuPieces('dat', 'TEST', 2030, [], m).jeu[1].a_prouver, ['intérêts courus au 31/12 non imprimés sur un relevé rangé']);
  assert.throws(() => faitsPiece(/** @type {any} */ ('x'), { texte: '', nom: 'x', id: 'x', empreinte: E }), /sorte/);
});
