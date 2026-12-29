// Lot FCI-B3-78a-2b-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2b.md v3-v4) : frais sur titres de l'appli construits
// depuis CHAQUE opération lue de l'historique du compte-titres (frais imprimé), jamais depuis les pièces du cabinet ; prouvés seulement avec
// une ligne de banque reliée ; contrôle inverse des lignes de banque titres ; correspondance inverse. Données inventées, centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const T = '503999', F = '627100', FC = '627999';
const rub = { id: 'titres', objet: 'o', comptes: [T, FC], regle: 'x', source: 'S', piece: 'pi', preuve: { type: 'titres', entree: 'titres', compte: T, frais: FC, fraisRegle: '6271', fraisAppli: F } };
const cfgInv = { journaux: ['OD'], rubriques: [rub] };
const op = (cle, date, type, montant, frais) => ({ cle, date, type, montant, frais, valeur: 'X - FR0000000000', quantite: '10' });
const OPS = [op('o1', '2030-05-02', 'ACHAT COMPTANT', -1010, 10), op('o2', '2030-05-09', 'VENTE COMPTANT', 1188, 12), op('o3', '2030-06-01', 'ACHAT COMPTANT', -500, 0),
  op('o4', '2030-06-02', 'PAIEMENT DE COUPON', 7, 0), op('o5', '2029-12-30', 'ACHAT COMPTANT', -300, 3)];
const e = (compte, piece, date, debit, credit) => ({ compte, piece, date, journal: 'OD', libelle: 'L', debit, credit });
const pieceAchat = [e(T, 'A', '2030-05-02', 1000, 0), e(T, 'A', '2030-05-02', 0, 1010), e(FC, 'A', '2030-05-02', 10, 0)];
const inv = (titres, ecritures = pieceAchat, cfg = cfgInv) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: [T, FC], ecartsGl: 0, cfg, titres });

test('78a-2b-1-1 : une écriture par opération de l\'exercice à frais > 0, même sans pièce du cabinet ; frais 0, coupon, hors exercice : rien', () => {
  const r = inv({ doc: 'doc:t', operations: OPS, manquantes: [] });
  assert.deepEqual(r.titresAppli, { lu: true, cles: ['o1', 'o2', 'o3', 'o4'], autresFrais: 0, operations: [{ cle: 'o1', date: '2030-05-02', frais: 10 }, { cle: 'o2', date: '2030-05-09', frais: 12 }] });
  const p = r.pieces.find((x) => x.piece === 'A');
  assert.equal(p.statut, 'prouvee'); assert.equal(p.couverte, 'o1'); assert.equal(p.appli, undefined);
  assert.equal(VERSION_INVENTAIRE, 'inventaire-entite-17');
});

test('78a-2b-1-2 : historique absent ou incomplet → lu: false ; sans fraisAppli → pas de titresAppli', () => {
  assert.deepEqual(inv(null).titresAppli, { lu: false, raison: 'historique du compte-titres de l\'exercice non lu' });
  assert.deepEqual(inv({ doc: 'doc:t', operations: OPS, manquantes: ['mois manquant (inventé)'] }).titresAppli, { lu: false, raison: 'mois manquant (inventé)' });
  const sans = { ...cfgInv, rubriques: [{ ...rub, preuve: { ...rub.preuve, fraisAppli: undefined } }] };
  assert.equal(inv({ doc: 'doc:t', operations: OPS, manquantes: [] }, pieceAchat, sans).titresAppli, undefined);
});

// journal
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { tit: T, cou: '764000' },
  correspondance: { [F]: FC }, od: { inventaire: { journal: 'OD', titres: { compte: T, frais: F, banque: 'bt' } } } };
const ligne = (id, date, montant, statut, preuve, regle = 'tit') => [id, 'bt', date, montant, 'L', regle, 'piece', 14, statut, null, null, preuve];
const BQ = [ligne('l1', '2030-05-02', -1010, 'reliee', 'o1 doc:t'), ligne('l2', '2030-05-09', 1188, 'reliee', 'o2 doc:t'), ligne('l3', '2030-06-01', -500, 'reliee', 'o3 doc:t'), ligne('l4', '2030-06-02', 7, 'reliee', 'o4 doc:t', 'cou')];
const jeu = (titresAppli, pieces = []) => ({ version_code: VERSION_INVENTAIRE, pieces, titresAppli });
const TA = { lu: true, cles: ['o1', 'o2', 'o3', 'o4'], operations: [{ cle: 'o1', date: '2030-05-02', frais: 10 }, { cle: 'o2', date: '2030-05-09', frais: 12 }] };
const jr = (lignes, inventaire, cfg = CFG) => journalEntite({ an: 2030, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, inventaire });
const tit = (r) => r.journal.ecritures.filter((x) => String(x.source).startsWith('titres-'));
const st = (r) => r.journal.statuts || r.statuts;

test('78a-2b-1-3 : écritures de frais prouvées (débit frais / crédit titres, date et frais imprimés), banque reliée au compte titres', () => {
  const r = jr(BQ, jeu(TA));
  assert.deepEqual(tit(r).map((x) => [x.date, x.lignes.map((y) => [y.compte, y.debit, y.credit, y.statut, y.preuve])]), [
    ['2030-05-02', [[F, 10, 0, 'prouve', 'o1'], [T, 0, 10, 'prouve', 'o1']]], ['2030-05-09', [[F, 12, 0, 'prouve', 'o2'], [T, 0, 12, 'prouve', 'o2']]]]);
  assert.ok(!st(r).some((s) => s.quoi === 'frais sur titres'));
  assert.equal(r.journal.balance[F].statut === 'a-prouver', false);
});

test('78a-2b-1-4 : banque non reliée, clé en sous-chaîne, autre contrepartie, deux lignes → jambes à prouver', () => {
  const cas = [
    [ligne('l1', '2030-05-02', -1010, 'a-prouver', 'o1 doc:t'), ...BQ.slice(1)],
    [ligne('l1', '2030-05-02', -1010, 'reliee', 'o1x doc:t'), ...BQ.slice(1)],
    [ligne('l1', '2030-05-02', -1010, 'reliee', 'o1 doc:t', 'cou'), ...BQ.slice(1)],
    [...BQ, ligne('l5', '2030-05-02', -1010, 'reliee', 'o1 doc:t')],
  ];
  for (const l of cas) {
    const x = tit(jr(l, jeu(TA))).find((y) => y.date === '2030-05-02');
    assert.ok(x.lignes.every((y) => y.statut === 'a-prouver'), JSON.stringify(l[0]));
  }
});

test('78a-2b-1-5 : contrôle inverse : ligne de banque titres sans opération lue → frais et titres à prouver ; historique non lu → statut', () => {
  const r = jr([...BQ, ligne('l6', '2030-07-01', -900, 'a-prouver', null)], jeu(TA));
  const s = st(r).find((x) => x.quoi === 'frais sur titres');
  assert.match(s.raison, /sans opération lue/); assert.deepEqual(s.comptes, [F, T]);
  assert.equal(r.journal.balance[F].statut, 'a-prouver');
  const n = jr(BQ, jeu({ lu: false, raison: 'non lu (inventé)' }));
  assert.equal(tit(n).length, 0); assert.match(st(n).find((x) => x.quoi === 'frais sur titres').raison, /non lu/);
  const c = jr(BQ, jeu({ ...TA, autresFrais: 1 }));
  assert.match(st(c).find((x) => x.quoi === 'frais sur titres').raison, /autre qu'achat ou vente/);
  assert.equal(inv({ doc: 'doc:t', operations: [...OPS, op('o6', '2030-07-01', 'PAIEMENT DE COUPON', 5, 1)], manquantes: [] }).titresAppli.autresFrais, 1);
  const a = jr(BQ, jeu(undefined));
  assert.match(st(a).find((x) => x.quoi === 'frais sur titres').raison, /absents/);
});

test('78a-2b-1-6 : pièce du cabinet couverte : aucun statut si son opération est écrite ; sinon statut à prouver', () => {
  const pc = { journal: 'OD', piece: 'A', date: '2030-05-02', statut: 'prouvee', raisons: [], couverte: 'o1', lignes: [{ compte: T }, { compte: FC }] };
  assert.ok(!st(jr(BQ, jeu(TA, [pc]))).some((s) => /OD A$/.test(s.quoi)));
  assert.ok(st(jr(BQ, jeu(TA, [{ ...pc, couverte: 'o9' }]))).some((s) => /OD A$/.test(s.quoi)));
  assert.ok(st(jr(BQ, jeu({ lu: false, raison: 'x' }, [pc]))).some((s) => /OD A$/.test(s.quoi)));
  const sans = { ...CFG, od: { inventaire: { journal: 'OD' } } };
  assert.ok(st(jr(BQ, jeu(TA, [pc]), sans)).some((s) => /OD A$/.test(s.quoi)));
});

test('78a-2b-1-7 : correspondance inverse : un compte du grand livre à prouver marque chaque compte de l\'appli qui y correspond', () => {
  const pAP = { journal: 'OD', piece: 'Q', date: '2030-05-02', statut: 'a-prouver', raisons: ['pièce non lue (inventé)'], lignes: [{ compte: FC }] };
  const cfg = { ...CFG, correspondance: { [F]: FC, '627200': FC } };
  const r = jr([...BQ, ligne('l7', '2030-08-01', -5, 'reliee', 'x', 'aut')], jeu(TA, [pAP]), { ...cfg, contreparties: { ...cfg.contreparties, aut: '627200' } });
  assert.equal(r.journal.balance[F].statut, 'a-prouver');
  assert.equal(r.journal.balance['627200'].statut, 'a-prouver', 'le 2e compte de l\'appli vers le même compte du grand livre est marqué aussi');
});

test('78a-2b-1-8 : Chelsy sans option titres ; FCI réglé', () => {
  assert.equal(journalDe('CHELSY').od && journalDe('CHELSY').od.inventaire, undefined);
  const { cloture, ...titres } = journalDe('FCI').od.inventaire.titres; // lot FCI-34-portefeuille-1 : + réglage de clôture des titres
  assert.deepEqual(titres, { compte: '503128', frais: '627100', banque: 'fci-ca-titres', plusValue: '767100' });
  assert.deepEqual([cloture.entree, cloture.historique, cloture.delai_jours], ['portefeuille', 'titres', 31]);
  assert.equal(journalDe('FCI').correspondance['627100'], '627501');
  assert.equal(journalDe('FCI').correspondance['767100'], '767300'); // lot 78a-2b-2
});
