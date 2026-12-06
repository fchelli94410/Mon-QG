// 06/12 : dépense PayPal décidée « fci: … » (décision de Franck) ou course Bolt/Uber PayPal proposée FCI par défaut →
// note de frais FCI du mois, une seule fois (robots/depenses.mjs › ajouterPaypal ; lignes de api/_paypal.js › jugerPaypal).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ventiler, ajouterPaypal, noteDeFrais, ecarts } from '../robots/depenses.mjs';
import { pointer } from '../robots/pointage.mjs';
import { paypalJugees } from '../api/_gestion.js';

const societes = (fci = []) => ({ FCI: { comptes: /^FCI/, justifs: fci }, Chelsy: { comptes: /^Chelsy/, justifs: [] } });
const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const cle = (date, montant) => `PayPal|${date}|${montant.toFixed(2).replace('.', ',')}`;
const pp = (nom, date, montant, statut, plus = {}) => ({ compte: 'PayPal', date, nom, libelle: `${nom} / Paiement`, montant, sens: 'debit', cle: cle(date, montant), statut, ...plus });
const DEFAUT = { parDefaut: true, destination: 'fci: Déplacement VTC (Bolt/Uber)', proposition: 'fci par défaut : Déplacement VTC (Bolt/Uber) — dis-le si perso' };
const RECU = 'FCI/FRAIS 2026/1126/2026-11-09 - GitHub - facture - 10,69 € - FCI.pdf';

test('décision « fci: GitHub » sur la dépense PayPal : ligne de la note de frais FCI, reçu MANQUANT puis OK une fois rangé', () => {
  const x = [pp('GitHub, Inc.', '2026-11-09', 10.69, 'décidé', { raison: 'fci: GitHub' })];
  const sans = ajouterPaypal([], x, { FCI: [] });
  assert.deepEqual(sans.map((l) => [l.cle, l.compte, l.societe, l.paye, l.statut, l.objet, l.raison]), [[cle('2026-11-09', 10.69), 'PayPal', 'FCI', 'perso', 'à justifier', 'GitHub', 'décidé par toi']]);
  const n = noteDeFrais(sans, 'FCI', '2026-11');
  assert.deepEqual([n.items.length, n.items[0].justificatif, n.items[0].paye, n.total, n.etat], [1, 'MANQUANT', 'PayPal', 10.69, 'en attente']);
  assert.match(ecarts(sans)[0].question, /il manque la facture/);
  const avec = ajouterPaypal([], x, { FCI: [RECU] });
  assert.deepEqual([avec[0].statut, avec[0].justif, noteDeFrais(avec, 'FCI', '2026-11').etat], ['justifié', RECU, 'définitive']);
});

test('course Uber PayPal par défaut (« à justifier », destination FCI) : dans la note du mois, reçu MANQUANT, défaut dit', () => {
  const l = ajouterPaypal([], [pp('Uber BV', '2026-11-02', 17.4, 'à justifier', DEFAUT)], {});
  assert.deepEqual(l.map((x) => [x.societe, x.statut, x.objet, x.raison, x.parDefaut, x.fournisseur]), [['FCI', 'à justifier', 'Déplacement VTC (Bolt/Uber)', DEFAUT.proposition, true, 'VTC / taxi']]);
  assert.equal(noteDeFrais(l, 'FCI', '2026-11').items[0].justificatif, 'MANQUANT');
});

test('« perso », « lmnp … », sans facture personnel, à justifier sans destination : rien dans la note de frais', () => {
  const x = [pp('Uber BV', '2026-11-02', 17.4, 'décidé', { raison: 'perso' }), pp('IKEA', '2026-11-03', 80, 'décidé', { raison: 'lmnp Arles' }),
    pp('Uber Eats', '2026-11-04', 21, 'sans facture', { raison: 'personnel' }), pp('OVH', '2026-11-05', 9, 'à justifier'), pp('Bolt', '2026-11-06', 9, 'décidé', { raison: 'perso', parDefaut: true, destination: 'fci: x' })];
  assert.deepEqual(ajouterPaypal([], x, {}), []);
});

test('mois faits à la main (jusqu’à octobre 2026) : rien, même décidé FCI', () => {
  assert.deepEqual(ajouterPaypal([], [pp('GitHub, Inc.', '2026-10-09', 10.69, 'décidé', { raison: 'fci: GitHub' }), pp('Uber BV', '2026-10-02', 17.4, 'à justifier', DEFAUT)], {}), []);
});

test('jamais deux fois : prélèvement PayPal de la banque décidé FCI (via), débit carte « PAYPAL *UBER » déjà FCI, clé déjà présente', () => {
  // prélèvement bancaire décidé « fci: GitHub » : déjà dans la note ; la dépense PayPal qui en hérite n'y va pas une 2e fois
  const ops = [d('Crédit Agricole', '2026-11-12', 10.69, 'PRLV SEPA PAYPAL EUROPE S.A.R.L. ET CIE S.C.A')];
  const dec = { 'Crédit Agricole|2026-11-12|10,69': 'fci: GitHub' };
  const base = ventiler(ops, pointer(ops, [], dec), societes(), dec);
  const viaBanque = pp('GitHub, Inc.', '2026-11-09', 10.69, 'décidé', { raison: 'fci: GitHub', via: 'Crédit Agricole|2026-11-12|10,69' });
  const l = ajouterPaypal(base, [viaBanque], {});
  assert.deepEqual(noteDeFrais(l, 'FCI', '2026-11').items.map((i) => [i.paye, i.montant]), [['Crédit Agricole', 10.69]]);
  // carte : le débit « PAYPAL *UBER BV » est FCI par défaut sur le compte ; la dépense PayPal du même montant n'est pas recomptée
  const carte = [d('Société Générale', '2026-11-03', 17.4, 'CARTE X6649 PAYPAL *UBER BV')];
  const c = ajouterPaypal(ventiler(carte, pointer(carte, [], {}), societes()), [pp('Uber BV', '2026-11-02', 17.4, 'à justifier', DEFAUT)], {});
  assert.deepEqual(noteDeFrais(c, 'FCI', '2026-11').items.map((i) => [i.paye, i.montant]), [['Société Générale', 17.4]]);
  // deux passages : une seule ligne
  const une = ajouterPaypal([], [pp('GitHub, Inc.', '2026-11-09', 10.69, 'décidé', { raison: 'fci: GitHub' })], {});
  assert.equal(ajouterPaypal(une, [pp('GitHub, Inc.', '2026-11-09', 10.69, 'décidé', { raison: 'fci: GitHub' })], {}).length, 1);
});

test('prélèvement rapproché resté question « c’est pour FCI ? » : la décision « fci » sur la dépense PayPal la remplace', () => {
  const ops = [d('Société Générale', '2026-11-12', 10.69, 'PRLV PAYPAL *GITHUB')];
  const base = ventiler(ops, pointer(ops, [], {}), societes());
  assert.equal(base[0].statut, 'à classer');
  const l = ajouterPaypal(base, [pp('GitHub, Inc.', '2026-11-09', 10.69, 'décidé', { raison: 'fci: GitHub', via: base[0].cle })], {});
  assert.deepEqual(l.map((x) => [x.compte, x.statut]), [['PayPal', 'à justifier']]);
  assert.equal(noteDeFrais(l, 'FCI', '2026-11').questions, 0);
});

test('serveur : paypalJugees rend les dépenses PayPal jugées (décision de Franck reprise) ; relevé absent : aucune ligne, erreur dite', async () => {
  const depenses = [pp('GitHub, Inc.', '2026-11-09', 10.69), pp('Uber BV', '2026-11-02', 17.4)].map(({ statut, ...x }) => x);
  const r = await paypalJugees('t', 2026, async () => ({ lignes: [] }), { paypal: async () => ({ etat: 'lu', releve: 'P/PayPal 2026.csv', depenses, annulees: [] }), decisionsLmnp: { [cle('2026-11-09', 10.69)]: 'fci: GitHub' }, aujourdhui: '2026-12-06' });
  assert.equal(r.erreur, null);
  assert.deepEqual(r.lignes.map((x) => [x.nom, x.statut, x.raison || x.destination]), [['GitHub, Inc.', 'décidé', 'fci: GitHub'], ['Uber BV', 'à justifier', DEFAUT.destination]]);
  assert.equal(ajouterPaypal([], r.lignes, {}).length, 2);
  const absent = await paypalJugees('t', 2026, async () => ({ lignes: [] }), { paypal: async () => ({ etat: 'à fournir' }), aujourdhui: '2026-12-06' });
  assert.deepEqual(absent.lignes, []);
  assert.match(absent.erreur, /PayPal non jugé/);
});
