// Lot 22 (étape 7 de la feuille de route : comparer, compte par compte, nos lignes au FEC du cabinet ; demande du coordinateur
// du 21/12/2026). Tests écrits AVANT le code. Données fictives.
// Pour chaque compte de charges, produits ou immobilisations (classes 2, 6, 7) du FEC de l'année :
//  - écriture du cabinet = ligne de banque classée sur ce compte (même montant au centime, fenêtre de la config) : égal, pas d'écart ;
//  - sinon = pièce LMNP rangée au même montant et datée du jour de l'écriture (le FEC est daté à la facture) : égal si la pièce
//    est reliée à un paiement, sinon écart « a-prouver » (pièce sans paiement relié) ;
//  - sinon écart « a-prouver » : écriture du cabinet sans ligne de banque ni pièce ;
//  - ligne de banque classée sur le compte sans écriture du cabinet : écart « a-prouver » ;
//  - écriture d'un compte jugé à l'étape 3 (intermédiaire) ou exclu par la config avec sa raison : statut « autre-etape », cause écrite (pas une preuve) ;
//  - pièce LMNP reliée à un débit, absente du FEC : écart « a-prouver » (compte inconnu).
// Rangé dans base-ecarts:<an> avec les liens, rendu par chercher_base table ecarts (filtres theme = compte, statut).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ecartsFec, VERSION_ECARTS, STATUTS_ECARTS } from '../compta/preuves/ecarts.js';
import { noterPieces, chercherBase, rangerBanque, CLE_TEXTE } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece } from '../api/_verite.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';

const F = (n, date, compte, debit, credit, libelle = 'ECRITURE', journal = 'AC') => ({ cle: `f${n}`, journal, date, compte, libelle, debit, credit, piece_date: null });
const B = (id, date, montant, pcg, type = 'lmnp') => ({ id, compte: 'banque1', date, montant, libelle: `LIGNE ${id}`, regle: 'r', type, pcg });
const P = (cle, date, montant, extra = {}) => ({ cle, domaine: 'lmnp', type: 'facture', vendeur: 'Vendeur Essai', date, montant, montant_verifie: true, ...extra });
const cfg = { fenetreJours: 366, journauxHorsJuge: ['AN'], comptesExclus: { '661100': 'intérêts jugés avec leur prêt' } };
const un = (r, cle) => r.ecarts.find((e) => e.cle === cle);

test('version', () => assert.equal(VERSION_ECARTS, 'ecarts-3'));

test('banque = FEC au centime : aucun écart ; ligne sans écriture et écriture sans ligne : a-prouver', () => {
  const r = ecartsFec({ fec: [F(1, '2025-03-01', '616100', 5000, 0), F(2, '2025-04-01', '616100', 7000, 0)], lignes: [B('b1', '2025-03-03', -5000, '616100'), B('b2', '2025-05-02', -900, '616100')], pieces: [], liens: [], cfg, an: 2025 });
  const c = r.comptes.find((x) => x.compte === '616100');
  assert.deepEqual([c.fec, c.banque, c.egal], [12000, 5900, 5000]);
  assert.equal(un(r, 'f1'), undefined);
  assert.deepEqual([un(r, 'f2').statut, un(r, 'f2').sens], ['a-prouver', 'fec']);
  assert.deepEqual([un(r, 'b2').statut, un(r, 'b2').sens], ['a-prouver', 'banque']);
  assert.match(un(r, 'f2').cause, /sans ligne de banque ni pièce/);
});

test('écriture = pièce LMNP du même jour au même montant : égal si la pièce est payée, sinon a-prouver', () => {
  const pieces = [P('p1', '2025-06-10', 2400), P('p2', '2025-07-10', 3100)];
  const liens = [{ piece: 'p1', ligne: 'b9', regle: 'unique', raison: null }, { piece: 'p2', ligne: null, regle: null, raison: 'aucune ligne' }];
  const r = ecartsFec({ fec: [F(1, '2025-06-10', '606300', 2400, 0), F(2, '2025-07-10', '606300', 3100, 0)], lignes: [B('b9', '2025-06-12', -2400, null, 'piece')], pieces, liens, cfg, an: 2025 });
  assert.equal(un(r, 'f1'), undefined);
  assert.deepEqual([un(r, 'f2').statut, un(r, 'f2').piece], ['a-prouver', 'p2']);
  assert.match(un(r, 'f2').cause, /pièce .* sans paiement relié/);
  // date différente : pas la même pièce
  const r2 = ecartsFec({ fec: [F(1, '2025-06-11', '606300', 2400, 0)], lignes: [], pieces, liens, cfg, an: 2025 });
  assert.equal(un(r2, 'f1').statut, 'a-prouver');
  // pièce d'un autre domaine jamais prise
  const r3 = ecartsFec({ fec: [F(1, '2025-06-10', '606300', 2400, 0)], lignes: [], pieces: [P('p1', '2025-06-10', 2400, { domaine: 'perso' })], liens, cfg, an: 2025 });
  assert.equal(un(r3, 'f1').statut, 'a-prouver');
});

test('pièce LMNP payée absente du FEC : a-prouver ; pièce non payée absente du FEC : rien (pas de dépense prouvée)', () => {
  const pieces = [P('p1', '2025-06-10', 2400), P('p2', '2025-07-10', 3100)];
  const liens = [{ piece: 'p1', ligne: 'b9', regle: 'unique', raison: null }, { piece: 'p2', ligne: null, regle: null, raison: 'x' }];
  const r = ecartsFec({ fec: [], lignes: [B('b9', '2025-06-12', -2400, null, 'piece')], pieces, liens, cfg, an: 2025 });
  assert.deepEqual([un(r, 'p1').statut, un(r, 'p1').sens, un(r, 'p1').compte], ['a-prouver', 'piece', null]);
  assert.match(un(r, 'p1').cause, /absente du FEC/);
  assert.equal(un(r, 'p2'), undefined);
});

test('compte exclu, journal hors juge, intermédiaire : expliqué avec la cause ; classes 1, 4, 5 hors comparaison', () => {
  const sources = [{ id: 'gerant1', fec: { libelle: 'gerant', totaux: { brut: { comptes: ['706100'], sens: 'credit' } } } }];
  const r = ecartsFec({ fec: [F(1, '2025-02-01', '661100', 1000, 0), F(2, '2025-01-01', '606300', 999, 0, 'A NOUVEAU', 'AN'),
    F(3, '2025-02-01', '706100', 0, 50000, 'LOYER GERANT JANV'), F(4, '2025-02-01', '108000', 0, 1000), F(5, '2025-02-01', '401000', 0, 1)], lignes: [], pieces: [], liens: [], cfg, an: 2025, sources });
  assert.deepEqual([un(r, 'f1').statut, un(r, 'f1').cause], ['autre-etape', 'compte exclu : intérêts jugés avec leur prêt']);
  assert.equal(un(r, 'f2'), undefined);
  assert.deepEqual([un(r, 'f3').statut], ['autre-etape']);
  assert.match(un(r, 'f3').cause, /étape 3 : source gerant1/);
  assert.equal(un(r, 'f4'), undefined);
  assert.equal(un(r, 'f5'), undefined);
});

test('produits : crédit du FEC = crédit de banque (signes) ; autre année ignorée', () => {
  const r = ecartsFec({ fec: [F(1, '2025-01-10', '706300', 0, 79900), F(2, '2024-12-10', '706300', 0, 79900)], lignes: [B('b1', '2025-01-10', 79900, '706300')], pieces: [], liens: [], cfg, an: 2025 });
  assert.equal(r.ecarts.length, 0);
  assert.deepEqual(r.compte, { explique: 0, 'a-corriger': 0, 'a-prouver': 0, 'autre-etape': 0 });
});

test('base : écarts rangés avec les liens et rendus par chercher_base table ecarts', async () => {
  const d = depotMemoire([]);
  const faits = creerFaits(stockageMemoire());
  d.faits = faits;
  const sha = 'a'.repeat(64);
  const doc = cleDoc(sha, 'fec-1');
  const f1 = cleFait({ type: 'fec', sha, position: 10, version: 'fec-1' }), f2 = cleFait({ type: 'fec', sha, position: 90, version: 'fec-1' });
  const v = (compte, debit, date) => ({ journal_fec: 'AC', date, compte_fec: compte, reference: null, libelle_imprime: 'ECR', montant: debit, sens_fec: 'D', champs: { ecriture_num: '1', piece_date: null, debit, credit: 0 }, texte_sha: sha });
  const jeuV = { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: 2, totaux: {}, docs_sans_fait: 0 };
  const jeu = cleJeu('fec', 2025, jeuV);
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }],
    [f1, v('616100', 5000, '2025-03-01')], [f2, v('616100', 7000, '2025-04-01')], [jeu, jeuV], [cleFin('fec', 2025, new Date('2025-12-31T10:00:00Z')), { jeu, version_code: 'fec-1', lignes: 2 }]]);
  const r = await rangerBanque({ an: 2025, lignes: [B('b1', '2025-03-03', -5000, '616100')] }, { depot: d, porte: async () => {}, maintenant: () => '2025-12-20T10:00:00.000Z' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const e = d.etat.get('base-ecarts:2025');
  assert.equal(e.version, 'ecarts-3');
  assert.equal(e.ecarts.length, 1);
  const c = await chercherBase({ table: 'ecarts', an: 2025, theme: '616100' }, { depot: d });
  assert.equal(c.nombre, 1);
  assert.equal(c.lignes[0].cle, f2);
  assert.equal(c.somme_centimes, 7000);
  assert.deepEqual(c.compte_ecarts, { explique: 0, 'a-corriger': 0, 'a-prouver': 1, 'autre-etape': 0 });
  assert.equal((await chercherBase({ table: 'ecarts', an: 2025, statut: 'autre-etape' }, { depot: d })).nombre, 0);
  assert.ok((await chercherBase({ table: 'ecarts', an: 2025, statut: 'faux' }, { depot: d })).erreur);
});

test('relecture 1 : écriture en double (facture + paiement) : un seul paiement ne sert jamais deux écritures', () => {
  const pieces = [P('p1', '2025-03-01', 5000)], liens = [{ piece: 'p1', ligne: 'L', regle: 'unique', raison: null }];
  const r = ecartsFec({ fec: [F(1, '2025-03-01', '606100', 5000, 0), F(2, '2025-03-05', '606100', 5000, 0)], lignes: [B('L', '2025-03-05', -5000, '606100')], pieces, liens, cfg, an: 2025 });
  assert.equal(r.ecarts.length, 1);
  assert.equal(r.ecarts[0].statut, 'a-prouver');
  assert.match(r.ecarts[0].cause, /déjà rapproché/);
  // deux comptes différents : même chose
  const r2 = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 5000, 0), F(2, '2025-03-05', '606100', 5000, 0)], lignes: [B('L', '2025-03-05', -5000, '606100')], pieces, liens, cfg, an: 2025 });
  assert.equal(r2.ecarts.length, 1);
  // pièce reliée à une ligne lmnp rapprochée : pas « absente du FEC »
  const r3 = ecartsFec({ fec: [F(2, '2025-03-05', '606100', 5000, 0)], lignes: [B('L', '2025-03-05', -5000, '606100')], pieces, liens, cfg, an: 2025 });
  assert.equal(r3.ecarts.length, 0);
});

test('relecture 1 : date de pièce du FEC (AAAAMMJJ), avoir, amortissements', () => {
  const pieces = [P('p1', '2025-02-20', 2400), P('a1', '2025-04-02', -1500, { type: 'avoir' })];
  const liens = [{ piece: 'p1', ligne: 'b1', regle: 'unique', raison: null }, { piece: 'a1', ligne: 'b2', regle: 'unique', raison: null }];
  const f1 = { ...F(1, '2025-03-01', '606300', 2400, 0), piece_date: '20250220' };
  const r = ecartsFec({ fec: [f1, F(2, '2025-04-02', '606300', 0, 1500), F(3, '2025-12-31', '681120', 90000, 0, 'DOTATION', 'OD')],
    lignes: [B('b1', '2025-02-25', -2400, null, 'piece'), B('b2', '2025-04-05', 1500, null, 'piece')], pieces, liens, cfg, an: 2025 });
  assert.deepEqual(r.ecarts.map((x) => [x.cle, x.statut]), [['f3', 'autre-etape']]);
});

test('relecture 1 : nouveau FEC rangé → écarts périmés ; nombre de faits ≠ lignes du jeu → aucun écart écrit', async () => {
  const d = depotMemoire([]);
  const faits = creerFaits(stockageMemoire());
  d.faits = faits;
  const sha = 'b'.repeat(64), doc = cleDoc(sha, 'fec-1');
  const f1 = cleFait({ type: 'fec', sha, position: 10, version: 'fec-1' });
  const v = { journal_fec: 'AC', date: '2025-03-01', compte_fec: '616100', reference: null, libelle_imprime: 'ECR', montant: 5000, sens_fec: 'D', champs: { ecriture_num: '1', piece_date: null, debit: 5000, credit: 0 }, texte_sha: sha };
  const jeuV = { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: 2, totaux: {}, docs_sans_fait: 0 };
  const jeu = cleJeu('fec', 2025, jeuV);
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], [f1, v], [jeu, jeuV], [cleFin('fec', 2025, new Date('2025-12-31T10:00:00Z')), { jeu, version_code: 'fec-1', lignes: 2 }]]);
  const r = await rangerBanque({ an: 2025, lignes: [B('b1', '2025-03-03', -5000, '616100')] }, { depot: d, porte: async () => {}, maintenant: () => '2025-12-20T10:00:00.000Z' });
  assert.equal(r.ecarts, null);
  assert.match(r.erreur_ecarts, /1 faits lus pour 2 lignes/);
  assert.equal(d.etat.get('base-ecarts:2025'), undefined);
  // un jeu complet, puis un nouveau FEC : écarts périmés
  const jeu1 = { ...jeuV, lignes: 1 }, k1 = cleJeu('fec', 2025, jeu1);
  await faits.ajouter([[k1, jeu1], [cleFin('fec', 2025, new Date('2026-01-01T10:00:00Z')), { jeu: k1, version_code: 'fec-1', lignes: 1 }]]);
  await rangerBanque({ an: 2025, lignes: [B('b1', '2025-03-03', -5000, '616100')] }, { depot: d, porte: async () => {}, maintenant: () => '2025-12-21T10:00:00.000Z' });
  assert.equal((await chercherBase({ table: 'ecarts', an: 2025 }, { depot: d })).nombre, 0);
  const jeu2 = { ...jeu1, fichier: { id: 'y', modifie: null } }, k2 = cleJeu('fec', 2025, jeu2);
  await faits.ajouter([[k2, jeu2], [cleFin('fec', 2025, new Date('2026-01-02T10:00:00Z')), { jeu: k2, version_code: 'fec-1', lignes: 1 }]]);
  assert.match((await chercherBase({ table: 'ecarts', an: 2025 }, { depot: d })).erreur, /FEC du cabinet changé/);
});

test('relecture 2 : paiement groupé, écart de classement, un paiement = un écart, devis, écriture à 0', () => {
  const pieces = [P('p1', '2025-03-01', 1999), P('p2', '2025-03-01', 3001)];
  const liens = [{ piece: 'p1', ligne: 'L', regle: 'groupe', raison: null }, { piece: 'p2', ligne: 'L', regle: 'groupe', raison: null }];
  const r = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 1999, 0), F(2, '2025-03-01', '606300', 3001, 0)], lignes: [B('L', '2025-03-04', -5000, null, 'piece')], pieces, liens, cfg, an: 2025 });
  assert.equal(r.ecarts.length, 0);
  // ligne lmnp classée 606100 prise par la pièce d'une écriture 606300 : un écart de classement, pas « absente du FEC »
  const l1 = [{ piece: 'p1', ligne: 'M', regle: 'unique', raison: null }];
  const r2 = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 1999, 0)], lignes: [B('M', '2025-03-04', -1999, '606100')], pieces: [pieces[0]], liens: l1, cfg, an: 2025 });
  assert.equal(r2.ecarts.length, 1);
  assert.match(r2.ecarts[0].cause, /^classement : notre ligne classée 606100 .*écriture du cabinet f1 au compte 606300/);
  // ligne lmnp non rapprochée reliée à une pièce absente du FEC : un seul écart (banque), la pièce nommée
  const r3 = ecartsFec({ fec: [], lignes: [B('M', '2025-03-04', -1999, '606100')], pieces: [pieces[0]], liens: l1, cfg, an: 2025 });
  assert.deepEqual(r3.ecarts.map((x) => [x.sens, x.piece]), [['banque', 'p1']]);
  assert.match(r3.ecarts[0].cause, /absente du FEC/);
  // devis jamais « absent du FEC » ; écriture à 0 écartée
  const r4 = ecartsFec({ fec: [F(9, '2025-05-01', '606300', 0, 0)], lignes: [B('N', '2025-03-04', -700, null, 'piece')], pieces: [P('d1', '2025-03-01', 700, { type: 'devis' })], liens: [{ piece: 'd1', ligne: 'N', regle: 'unique', raison: null }], cfg, an: 2025 });
  assert.equal(r4.ecarts.length, 0);
});

test('relecture 3 : paiement groupé sur une ligne lmnp du même compte ; pièce du groupe absente du FEC', () => {
  const pieces = [P('p1', '2025-03-01', 1999), P('p2', '2025-03-01', 3001)];
  const liens = [{ piece: 'p1', ligne: 'L', regle: 'groupe', raison: null }, { piece: 'p2', ligne: 'L', regle: 'groupe', raison: null }];
  const fec = [F(1, '2025-03-01', '606300', 1999, 0, 'A'), F(2, '2025-03-01', '606300', 3001, 0, 'B')];
  const r = ecartsFec({ fec, lignes: [B('L', '2025-03-04', -5000, '606300')], pieces, liens, cfg, an: 2025 });
  assert.deepEqual(r.ecarts, []);
  const r2 = ecartsFec({ fec: [fec[0]], lignes: [B('L', '2025-03-04', -5000, null, 'piece')], pieces, liens, cfg, an: 2025 });
  assert.deepEqual(r2.ecarts.map((x) => [x.sens, x.cle, x.statut]), [['piece', 'p2', 'a-prouver']]);
});

test('relecture 4 : paiement groupé réparti sur deux comptes ou en partie hors FEC : un seul écart, chaque pièce nommée', () => {
  const pieces = [P('p1', '2025-03-01', 1999, { vendeur: 'Un' }), P('p2', '2025-03-01', 3001, { vendeur: 'Deux' })];
  const liens = [{ piece: 'p1', ligne: 'L', regle: 'groupe', raison: null }, { piece: 'p2', ligne: 'L', regle: 'groupe', raison: null }];
  for (const cl of ['606300', '615000']) {
    const r = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 1999, 0, 'A'), F(2, '2025-03-01', '615000', 3001, 0, 'B')], lignes: [B('L', '2025-03-04', -5000, cl)], pieces, liens, cfg, an: 2025 });
    assert.equal(r.ecarts.length, 1, cl);
    assert.match(r.ecarts[0].cause, /^classement : /);
  }
  const r2 = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 1999, 0, 'A')], lignes: [B('L', '2025-03-04', -5000, '616000')], pieces, liens, cfg, an: 2025 });
  assert.equal(r2.ecarts.length, 1);
  assert.match(r2.ecarts[0].cause, /f1 au compte 606300.*pièce Deux du 2025-03-01 absente du FEC/);
  const r3 = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 1999, 0, 'A')], lignes: [B('L', '2025-03-04', -5000, '606300')], pieces, liens, cfg, an: 2025 });
  assert.equal(r3.ecarts.length, 1);
  assert.match(r3.ecarts[0].cause, /sans écriture du cabinet au même montant ; pièce Deux du 2025-03-01 absente du FEC 2025 ; écriture du cabinet f1 au compte 606300/);
});

test('relecture 5 : la part déjà égale sur le même compte est citée et retirée du montant de l’écart', () => {
  const pieces = [P('p1', '2025-03-01', 1999, { vendeur: 'Un' }), P('p2', '2025-03-01', 3001, { vendeur: 'Deux' })];
  const liens = [{ piece: 'p1', ligne: 'L', regle: 'groupe', raison: null }, { piece: 'p2', ligne: 'L', regle: 'groupe', raison: null }];
  const r = ecartsFec({ fec: [F(1, '2025-03-01', '606300', 1999, 0, 'A'), F(2, '2025-03-01', '615000', 3001, 0, 'B')], lignes: [B('L', '2025-03-04', -5000, '606300')], pieces, liens, cfg, an: 2025 });
  assert.equal(r.ecarts.length, 1);
  assert.equal(r.ecarts[0].montant, 3001);
  assert.match(r.ecarts[0].cause, /f2 au compte 615000.*f1 au compte 606300/);
  const c = r.comptes.find((x) => x.compte === '606300');
  assert.equal(c.banque - c.egal, r.ecarts[0].montant);
});

test('lot 23 : écriture ↔ pièce par montant + vendeur imprimé dans le libellé, à une autre date ; pièces des sources de l’étape 3', () => {
  const pieces = [P('t1', '2025-01-07', 149414, { vendeur: 'ETC GESTION' }), P('x1', '2025-02-01', 5000, { vendeur: 'Autre Vendeur' })];
  const liens = [{ piece: 't1', ligne: 'L', regle: 'unique', raison: null }, { piece: 'x1', ligne: 'M', regle: 'unique', raison: null }];
  const lignes = [B('L', '2025-01-08', -149414, null, 'piece'), B('M', '2025-02-02', -5000, null, 'piece')];
  const fec = [F(1, '2025-01-15', '614000', 149414, 0, 'ETC GESTION 1T2025'), F(2, '2025-03-01', '606300', 5000, 0, 'ACHAT DIVERS')];
  const r = ecartsFec({ fec, lignes, pieces, liens, cfg, an: 2025 });
  // ETC : rapprochée (vendeur dans le libellé) ; « Autre Vendeur » : montant seul → jamais rapprochée
  assert.deepEqual(r.ecarts.map((x) => [x.sens, x.cle]).sort(), [['fec', 'f2'], ['piece', 'x1']]);
  assert.equal(r.comptes.find((x) => x.compte === '614000').egal, 149414);
  // deux pièces candidates (même vendeur, même montant) : rien n'est rapproché
  const r2 = ecartsFec({ fec: [fec[0]], lignes: [lignes[0], B('L2', '2025-04-08', -149414, null, 'piece')], pieces: [pieces[0], P('t2', '2025-04-07', 149414, { vendeur: 'ETC GESTION' })], liens: [liens[0], { piece: 't2', ligne: 'L2', regle: 'unique', raison: null }], cfg, an: 2025 });
  assert.equal(r2.ecarts.filter((x) => x.sens === 'fec').length, 1);
  // hors fenêtre : rien
  const r3 = ecartsFec({ fec: [fec[0]], lignes, pieces, liens, cfg: { ...cfg, fenetreJours: 5 }, an: 2025 });
  assert.equal(r3.comptes.find((x) => x.compte === '614000').egal, 0);
  // pièce d'une source de l'étape 3 (vendeur reconnu par le libellé FEC de la source) : autre-etape
  const sources = [{ id: 'src1', fec: { libelle: 'conciergerie', totaux: { t: { comptes: ['622620'] } } } }];
  const r4 = ecartsFec({ fec: [], lignes: [B('N', '2025-03-02', -9000, null, 'piece')], pieces: [P('c1', '2025-03-01', 9000, { vendeur: 'CONCIERGERIE PARIS' })], liens: [{ piece: 'c1', ligne: 'N', regle: 'unique', raison: null }], cfg, an: 2025, sources });
  assert.deepEqual(r4.ecarts.map((x) => [x.cle, x.statut]), [['c1', 'autre-etape']]);
});

test('relecture lot 23 : pièce d’un autre exercice, unicité dans les deux sens, nom de bien ou mot de métier', () => {
  // pièce N-1 payée en N-1 : jamais l'égale d'une écriture de N
  const r = ecartsFec({ fec: [F(1, '2025-12-31', '616100', 45000, 0, 'ASSURANCE PNO ALLIANZ')], lignes: [B('L', '2024-12-20', -45000, null, 'piece')],
    pieces: [P('a', '2024-12-30', 45000, { vendeur: 'ALLIANZ IARD' })], liens: [{ piece: 'a', ligne: 'L', regle: 'unique', raison: null }], cfg, an: 2025 });
  assert.equal(r.comptes[0].egal, 0);
  // A a deux candidates {p1, p2}, B n'a que p1 : rien n'est rapproché
  const pieces = [P('p1', '2025-03-01', 5000, { vendeur: 'Zorglub' }), P('p2', '2025-05-01', 5000, { vendeur: 'Zorglub' })];
  const liens = [{ piece: 'p1', ligne: 'L1', regle: 'unique', raison: null }, { piece: 'p2', ligne: 'L2', regle: 'unique', raison: null }];
  const fec = [F(1, '2025-04-01', '606300', 5000, 0, 'ZORGLUB A'), F(2, '2025-01-15', '606300', 5000, 0, 'ZORGLUB B')];
  const r2 = ecartsFec({ fec, lignes: [B('L1', '2025-03-02', -5000, null, 'piece'), B('L2', '2025-05-02', -5000, null, 'piece')], pieces, liens, cfg: { ...cfg, fenetreJours: 60 }, an: 2025 });
  assert.equal(r2.comptes[0].egal, 0);
  // nom du bien (config) ou mot de métier seul : jamais le vendeur
  const biens = [{ id: 'ville1', nom: 'Villeneuve', nomCourt: 'Villeneuve' }];
  const r3 = ecartsFec({ fec: [F(1, '2025-10-15', '635120', 90300, 0, 'TF VILLENEUVE 2025'), F(2, '2025-04-01', '614000', 7000, 0, 'HONORAIRES GESTION LOCATIVE')],
    lignes: [B('L', '2025-08-11', -90300, null, 'piece'), B('M', '2025-03-02', -7000, null, 'piece')],
    pieces: [P('t', '2025-08-07', 90300, { vendeur: 'SIP VILLENEUVE' }), P('g', '2025-03-01', 7000, { vendeur: 'ABC GESTION' })],
    liens: [{ piece: 't', ligne: 'L', regle: 'unique', raison: null }, { piece: 'g', ligne: 'M', regle: 'unique', raison: null }], cfg, an: 2025, biens });
  assert.deepEqual(r3.comptes.map((x) => x.egal), [0, 0]);
});

test('relecture 2 lot 23 : tous les mots du vendeur, dont un distinctif (sigle de métier, nom commun)', () => {
  const lien = (cle, l) => ({ piece: cle, ligne: l, regle: 'unique', raison: null });
  const r = ecartsFec({ fec: [F(1, '2025-06-30', '614000', 30000, 0, 'APPEL FONDS SDC T2'), F(2, '2025-05-01', '615200', 12000, 0, 'PLOMBERIE FUITE')],
    lignes: [B('L', '2025-01-10', -30000, null, 'piece'), B('M', '2025-04-02', -12000, null, 'piece')],
    pieces: [P('s', '2025-01-09', 30000, { vendeur: 'SDC LES PINS' }), P('p', '2025-04-01', 12000, { vendeur: 'PLOMBERIE MARTIN' })], liens: [lien('s', 'L'), lien('p', 'M')], cfg, an: 2025 });
  assert.deepEqual(r.comptes.map((x) => x.egal), [0, 0]);
  // vendeur entièrement dans le libellé, texte entre parenthèses ignoré : rapproché
  const r2 = ecartsFec({ fec: [F(1, '2025-02-10', '218430', 19900, 0, 'BOULANGER ASPIRATEUR')], lignes: [B('L', '2025-01-23', -19900, null, 'piece')],
    pieces: [P('b', '2025-01-22', 19900, { vendeur: 'Boulanger SA (Boulanger VAD)' })], liens: [lien('b', 'L')], cfg, an: 2025 });
  assert.equal(r2.comptes[0].egal, 19900);
});

test('relecture 3 lot 23 : sigle de syndic et numéro exigés', () => {
  const lien = { piece: 's', ligne: 'L', regle: 'unique', raison: null }, lignes = [B('L', '2025-01-10', -30000, null, 'piece')];
  for (const [v, lib] of [['SDC 144', 'APPEL FONDS SDC 200 T2'], ['SDC', 'APPEL FONDS SDC T2'], ['Syndic SDC 144', 'APPEL SYNDIC SDC 999']]) {
    const r = ecartsFec({ fec: [F(1, '2025-06-30', '614000', 30000, 0, lib)], lignes, pieces: [P('s', '2025-01-09', 30000, { vendeur: v })], liens: [lien], cfg, an: 2025 });
    assert.equal(r.comptes[0].egal, 0, v);
  }
  const r2 = ecartsFec({ fec: [F(1, '2025-06-30', '614000', 30000, 0, 'APPEL SDC 144 T2')], lignes, pieces: [P('s', '2025-01-09', 30000, { vendeur: 'SDC 144' })], liens: [lien], cfg, an: 2025 });
  // même syndic, numéro compris : rapproché
  assert.equal(r2.comptes[0].egal, 30000);
});

test('lot 24 : décisions d’expert (règle + source), toutes ou rien, écart par écart si « chacun »', () => {
  const base = { fec: [F(1, '2025-10-15', '635120', 90300, 0, 'TF VILLE 2025'), F(2, '2025-12-31', '614000', -5000, 0, 'REAFFECT')], lignes: [B('L', '2025-08-11', -90300, null, 'piece')],
    pieces: [P('t', '2025-08-07', 90300, { vendeur: 'SIP AUTRE' })], liens: [{ piece: 't', ligne: 'L', regle: 'unique', raison: null }], cfg, an: 2025 };
  const d1 = { id: 'tf', an: 2025, statut: 'explique', regle: 'même taxe', source: 'CGI art. 39', ecarts: [{ cle: 'f1', montant: 90300 }, { cle: 't', montant: 90300 }] };
  const r = ecartsFec({ ...base, decisions: [d1] });
  assert.deepEqual(r.ecarts.filter((x) => x.statut === 'explique').map((x) => x.cle).sort(), ['f1', 't']);
  assert.match(r.ecarts.find((x) => x.cle === 'f1').cause, /décision tf : même taxe \(source : CGI art\. 39\)$/);
  assert.equal(r.compte.explique, 2);
  // un montant changé : la décision ne vaut plus pour aucun de ses écarts
  const r2 = ecartsFec({ ...base, decisions: [{ ...d1, ecarts: [{ cle: 'f1', montant: 90300 }, { cle: 't', montant: 90301 }] }] });
  assert.equal(r2.compte.explique, 0);
  // sans source ou autre année : ignorée ; « chacun » : écart par écart
  assert.equal(ecartsFec({ ...base, decisions: [{ ...d1, source: '' }] }).compte.explique, 0);
  assert.equal(ecartsFec({ ...base, decisions: [{ ...d1, an: 2024 }] }).compte.explique, 0);
  const q = { id: 'q', an: 2025, statut: 'a-prouver', chacun: true, regle: 'QUESTION', source: 'CGI', ecarts: [{ cle: 'f2', montant: -5000 }, { cle: 'absent', montant: 1 }] };
  assert.match(ecartsFec({ ...base, decisions: [q] }).ecarts.find((x) => x.cle === 'f2').cause, /QUESTION/);
});

test('lot 24 : config/decisions-ecarts.json bien formée (règle, source, statut connu, montants entiers)', async () => {
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  const c = req('../config/decisions-ecarts.json');
  assert.ok(c._source && Array.isArray(c.decisions) && c.decisions.length);
  for (const d of c.decisions) {
    assert.ok(d.id && Number.isInteger(d.an) && STATUTS_ECARTS.includes(d.statut) && d.regle && d.source, d.id);
    assert.ok(d.ecarts.length && d.ecarts.every((x) => typeof x.cle === 'string' && Number.isInteger(x.montant)), d.id);
  }
  assert.equal(new Set(c.decisions.map((d) => d.id)).size, c.decisions.length);
});

test('relecture lot 24 : « chacun » jamais pour expliquer ; statut a-corriger', () => {
  const base = { fec: [F(1, '2025-12-31', '616100', 19054, 0, 'PNO')], lignes: [], pieces: [], liens: [], cfg, an: 2025 };
  const d = { id: 'x', an: 2025, statut: 'explique', chacun: true, regle: 'r', source: 's', ecarts: [{ cle: 'f1', montant: 19054 }, { cle: 'absent', montant: 1 }] };
  assert.equal(ecartsFec({ ...base, decisions: [d] }).compte.explique, 0);
  const c = ecartsFec({ ...base, decisions: [{ ...d, chacun: false, statut: 'a-corriger', ecarts: [{ cle: 'f1', montant: 19054 }] }] });
  assert.equal(c.compte['a-corriger'], 1);
});
