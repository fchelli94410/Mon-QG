// D310-D312 (15/12/2026) : points 2, 3 et 6 de LISTE-100 réglés par des règles d'expert-comptable écrites avec leur source.
// D310 : règle « sans facture » sourcée = pièce non requise sans validation ; D311 : remboursement écrit par la banque = pas une
// recette ; D312 : document de banque qui n'est pas un relevé = dit à part, jamais « non lu ». Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POINTAGE } from '../api/_config.js';
import { sourceRegle, toutesLesRegles } from '../api/_marchands.js';
import { reappliquerDecisions, vueMarchands } from '../api/_marchands_op.js';
import { jugerEntreesLMNP, marchandRemboursement } from '../api/_lmnp_entrees.js';
import { jugerReleve } from '../robots/releves_lecture.mjs';

test('D310 : chaque règle « sans facture » des réglages a sa source écrite', () => {
  for (const r of toutesLesRegles(POINTAGE)) assert.ok(sourceRegle(POINTAGE, r.raison), `règle sans source : ${r.raison}`);
  assert.equal(sourceRegle(POINTAGE, 'raison inconnue'), null);
  assert.equal(sourceRegle({ reglesSourcees: { a: '  ' } }, 'a'), null, 'source vide = pas de source');
});

test('D310 : ligne en attente de validation d’une règle sourcée = pièce non requise, source gardée', () => {
  const p = { lignes: [{ cle: 'A|2026-01-02|3,00', statut: 'sans facture', raison: 'frais bancaires (le relevé suffit)', regleAValider: 'regle|x|y' }, { cle: 'B', statut: 'sans facture', raison: 'règle sans source', regleAValider: 'regle|z|w' }] };
  assert.equal(reappliquerDecisions(p, {}), 1);
  assert.equal(p.lignes[0].regleAValider, undefined);
  assert.match(p.lignes[0].regleSource, /relevé/);
  assert.equal(p.lignes[1].regleAValider, 'regle|z|w', 'sans source : reste à valider');
  const v = vueMarchands({ lignes: [] }, {});
  assert.ok(v.regles.every((r) => r.source), 'l’écran reçoit la source de chaque règle');
});

const credit = (libelle, montant = 10, compte = 'Société Générale', date = '2026-03-10') => ({ cle: `banque|${compte}|${date}|${montant.toFixed(2)}|c`, compte, date, montant, libelle, sens: 'credit' });

test('D311 : marchand d’un remboursement lu après les codes de la banque', () => {
  assert.equal(marchandRemboursement('CARTE X2204 REMBT 08/02 ADEO*LEROY MERLI'), 'adeo');
  assert.equal(marchandRemboursement('REMBOURSEMENT PRLV EUROPEEN / DE: ALBA UP / REF OPE ORI'), 'alba');
  assert.equal(marchandRemboursement('VERCEL INC. Refund: VERCEL INC. COVINA, US 0.50 USD'), 'vercel');
  assert.equal(marchandRemboursement('CARTE X2204 REMBT 25/01'), null, 'marchand illisible');
});

test('D311 : remboursement écrit par la banque = classé, pas une recette ; question si la dépense est comptée hors perso', () => {
  const a = credit('CARTE X2204 REMBT 08/02 ADEO*LEROY MERLI', 453.71, 'Société Générale', '2026-02-09');
  const b = credit('REMBOURSEMENT PRLV EUROPEEN / DE: ALBA UP / REF OPE ORI', 22.99, 'Société Générale', '2026-07-08');
  const c = credit('IKEA VILLIERS IKEA VILLIERS, FR / 2026-11-29 TRANSPORT BUS Refund: TRANSPORT BUS', 15, 'Société Générale', '2026-11-29');
  const d = credit('CARTE X2204 REMBT 25/01', 9.96, 'Société Générale', '2026-01-27');
  const debits = [{ compte: 'Société Générale', date: '2026-06-20', libelle: 'PRLV SEPA ALBA UP', statut: 'à justifier', sens: 'debit' }];
  const r = jugerEntreesLMNP({ entrees: [a, b, c, d], recettes: [], decisions: {}, debits });
  const l = (x) => r.lignes.find((y) => y.cle === x.cle);
  assert.equal(l(a).statut, 'classée');
  assert.equal(l(a).sorte, 'remboursement');
  assert.equal(l(b).statut, 'question', 'dépense ALBA UP attendue hors perso : à déduire, jamais classé seul');
  assert.match(l(b).question, /à déduire/);
  assert.equal(l(c).statut, 'question', 'code « Refund » d’une autre opération collée après « / » : pas pris');
  assert.equal(l(d).statut, 'question', 'marchand illisible : question');
  // dépense du même marchand en perso (sans facture) : pas de conflit
  const r2 = jugerEntreesLMNP({ entrees: [b], recettes: [], decisions: {}, debits: [{ ...debits[0], statut: 'sans facture' }] });
  assert.equal(r2.lignes[0].statut, 'classée');
});

const texteVide = 'LCL\nLettre d’information annuelle\nAssurance des emprunteurs\nMontant garanti 120 000,00\n';
test('D312 : document de banque qui n’est pas un relevé = « autre », jamais « non lu »', () => {
  const nonReleve = POINTAGE.documentsNonReleves;
  const j = jugerReleve({ rel: { compte: 'LCL', nom: "2026-01-13 - LCL - Lettre d'information annuelle Assurance Des Emprunteurs - Perso.pdf" }, texte: texteVide, lues: [], nonReleve });
  assert.ok(j.autre && !j.nonLu);
  const j2 = jugerReleve({ rel: { compte: 'BRED', nom: '2026-01-09 - BRED - TABLEAU AMORTISSEMENT - Mon pret - Perso.pdf' }, texte: texteVide, lues: [], nonReleve });
  assert.ok(j2.autre);
  // un vrai relevé sans opération lue reste « non lu »
  const j3 = jugerReleve({ rel: { compte: 'LCL', nom: '2026-02-28 - LCL - Releve de compte - Perso.pdf' }, texte: texteVide, lues: [], nonReleve });
  assert.ok(j3.nonLu && !j3.autre);
  // sans réglage : comportement d’avant
  const j4 = jugerReleve({ rel: { compte: 'LCL', nom: "2026-01-13 - LCL - Lettre d'information annuelle - Perso.pdf" }, texte: texteVide, lues: [], });
  assert.ok(j4.nonLu);
});
