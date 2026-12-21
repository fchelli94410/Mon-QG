// Lot Chelsy-37b (21/12/2026) : factures d'honoraires du cabinet lues par programme (compta/faits/pieces-entite.js › lireFactureHonoraires),
// jeu fac-<entité>, 408 de clôture « prouvé » quand la facture est lue ; règle fixe « solde-egal » de la comparaison au grand livre.
// Textes inventés, même mise en page que pdftotext -layout : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireFactureHonoraires, faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { comparer } from '../compta/faits/journal-entite.js';

const fac = (/** @type {string} */ num, /** @type {string} */ date, /** @type {string[]} */ lignes, /** @type {string} */ base, /** @type {string} */ tva, /** @type {string} */ ttc) => [
  `Facture N° ${num}                                              1 RUE INVENTEE`,
  `Date : ${date}                                                 00000 VILLE`,
  '',
  '   Libellé                                                     Quantité        Prix     Montant H.T.',
  '',
  ...lignes,
  '',
  '        Base H.T.          Taux           Montant T.V.A.            Total H.T.                ' + base + ' €',
  '          ' + base + '          20,00 %              ' + tva, // inventé
  '                                                                   Total T.V.A.              ' + tva + ' €',
  '                                                                   Total T.T.C.              ' + ttc + ' €'
].join('\n');
const A = fac('00000001', '10/03/2031', [
  '   Honoraires pour l\'établissement de votre bilan',
  '                                                                                         100,00', // inventé
  '   clôturant au 31/12/2030',
  '   Registre des titres                                                                    10,00' // inventé
], '110,00', '22,00', '132,00'); // inventé
const E = '0'.repeat(64);

test('37b-1 : facture lue : lignes, clôture, contrôles Σ lignes = base, TVA, TTC', () => {
  const r = lireFactureHonoraires(A);
  assert.equal(r.numero, '00000001');
  assert.equal(r.date, '2031-03-10');
  assert.deepEqual([r.ht, r.tva, r.ttc], [11000, 2200, 13200]);
  assert.deepEqual(r.lignes.map((l) => [l.ht, l.cloture]), [[10000, '2030-12-31'], [1000, null]]);
  assert.deepEqual(r.refus, []);
});

test('37b-2 : facture refusée si un contrôle échoue (TTC faux, table illisible)', () => {
  assert.ok(lireFactureHonoraires(A.replace('132,00 €', '133,00 €')).refus.length > 0); // inventé
  assert.ok(lireFactureHonoraires(A.replace(/Libellé/, 'Rien')).refus.length > 0);
  assert.ok(lireFactureHonoraires('texte sans facture').refus.length > 0);
  // Σ lignes ≠ total H.T. ; TVA ≠ base × taux ; ligne à deux montants
  assert.ok(lireFactureHonoraires(A.replace('   Registre des titres                                                                    10,00', '   Registre des titres                                                                    11,00')).refus.length > 0); // inventé
  assert.ok(lireFactureHonoraires(A.replace(/22,00/g, '23,00').replace('132,00 €', '133,00 €')).refus.length > 0); // inventé
  assert.ok(lireFactureHonoraires(A.replace('   clôturant au 31/12/2030', '   clôturant au 31/12/2030          5,00     5,00')).refus.length > 0); // inventé
  // deux dates sur une ligne : refusée
  assert.ok(lireFactureHonoraires(A.replace('clôturant au 31/12/2030', 'clôturant au 31/12/2030 et au 31/12/2029')).refus.length > 0);
  // « cloturant » sans accent (sortie OCR) lu aussi
  assert.equal(lireFactureHonoraires(A.replace('clôturant', 'cloturant')).lignes[0].cloture, '2030-12-31');
});

test('37b-3 : jeu fac-<entité> : une facture par numéro, doublon et refus en « à prouver »', () => {
  const m = new Date('2031-12-01T00:00:00Z');
  const f1 = faitsPiece('fac', { texte: A, nom: 'a.pdf', id: 'A', empreinte: E });
  const f2 = faitsPiece('fac', { texte: A, nom: 'a-copie.pdf', id: 'B', empreinte: '1'.repeat(64) });
  const f3 = faitsPiece('fac', { texte: 'illisible', nom: 'c.pdf', id: 'C', empreinte: '2'.repeat(64) });
  const j = jeuPieces('fac', 'TEST', 2031, [f1, f2, f3], m);
  assert.match(j.jeu[0], /^jeu:fac-test:2031:/);
  assert.equal(j.jeu[1].factures.length, 1);
  assert.equal(j.jeu[1].factures[0].ttc, 13200);
  assert.equal(j.jeu[1].a_prouver.length, 2);
  assert.deepEqual(jeuPieces('fac', 'TEST', 2031, [], m).jeu[1].a_prouver, ['aucune facture lue dans le dossier rangé']);
});

test('37b-4 : comparaison : solde égal et mouvements différents sur un compte prouvé = « solde-egal » ; à prouver ou solde différent : non', () => {
  const j = { balance: { 622600: { debit: 100, credit: 0, solde: 100, statut: 'prouve' }, 408100: { debit: 0, credit: 100, solde: -100, statut: 'a-prouver' }, 626000: { debit: 5, credit: 0, solde: 5, statut: 'prouve' } }, ecritures: [] };
  const gl = { totaux: { 622600: { debit: 300, credit: 200, solde: 100 }, 408100: { debit: 200, credit: 300, solde: -100 }, 626000: { debit: 6, credit: 0, solde: 6 } } };
  const l = Object.fromEntries(comparer(j, gl, {}).lignes.map((x) => [x.gl, x]));
  assert.equal(l['622600'].egal, false);
  assert.equal(l['622600'].cause, 'solde-egal');
  assert.equal(l['408100'].cause, 'a-prouver');
  assert.equal(l['626000'].cause, null);
  // compte absent de l'appli (flux manquant) à solde nul : jamais « solde-egal »
  const l2 = comparer(j, { totaux: { ...gl.totaux, 471000: { debit: 50, credit: 50, solde: 0 } } }, {}).lignes.find((x) => x.gl === '471000');
  assert.equal(l2.cause, null);
  // auxiliaire comparé : statut du compte parent (401 à prouver = auxiliaire à prouver, jamais « solde-egal »)
  const ja = { balance: { 401000: { debit: 10, credit: 10, solde: 0, statut: 'a-prouver' } }, auxiliaires: { 401000: { FX: { debit: 10, credit: 10, solde: 0 } } }, ecritures: [] };
  const la = comparer(ja, { totaux: { FX: { debit: 20, credit: 20, solde: 0 } } }, { comparer_aux: ['401000'] }).lignes.find((x) => x.gl === 'FX');
  assert.equal(la.cause, 'a-prouver');
});

test('37c-1 : avoir (toutes les lignes négatives) lu ; signes mêlés refusés', () => {
  const AV = fac('00000002', '17/12/2031', ['   Avoir sur forfait de décembre                                                        -30,00'], '-30,00', '-6,00', '-36,00'); // inventé
  const r = lireFactureHonoraires(AV);
  assert.deepEqual(r.refus, []);
  assert.deepEqual([r.ht, r.ttc, r.lignes[0].cloture], [-3000, -3600, null]);
  const M = fac('00000003', '17/12/2031', ['   Forfait                                                                               40,00', '   Remise                                                                               -10,00'], '30,00', '6,00', '36,00'); // inventé
  assert.ok(lireFactureHonoraires(M).refus.some((x) => /signes/.test(x)));
});
