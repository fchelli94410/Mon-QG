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
const DEFAUT = { parDefaut: true, destination: 'fci: Déplacement VTC (Bolt/Uber)', raison: 'fci par défaut : Déplacement VTC (Bolt/Uber) — dis-le si perso' };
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

test('course Uber PayPal par défaut (destination FCI) : dans la note du mois, reçu MANQUANT, défaut dit', () => {
  const l = ajouterPaypal([], [pp('Uber BV', '2026-11-02', 17.4, 'décidé', DEFAUT)], {});
  assert.deepEqual(l.map((x) => [x.societe, x.statut, x.objet, x.raison, x.parDefaut, x.fournisseur]), [['FCI', 'à justifier', 'Déplacement VTC (Bolt/Uber)', DEFAUT.raison, true, 'VTC / taxi']]);
  assert.equal(noteDeFrais(l, 'FCI', '2026-11').items[0].justificatif, 'MANQUANT');
});

test('« perso », « lmnp … », sans facture personnel, à justifier sans destination : rien dans la note de frais', () => {
  const x = [pp('Uber BV', '2026-11-02', 17.4, 'décidé', { raison: 'perso' }), pp('IKEA', '2026-11-03', 80, 'décidé', { raison: 'lmnp Arles' }),
    pp('Uber Eats', '2026-11-04', 21, 'sans facture', { raison: 'personnel' }), pp('OVH', '2026-11-05', 9, 'à justifier'), pp('Bolt', '2026-11-06', 9, 'décidé', { raison: 'perso', parDefaut: true, destination: 'fci: x' })];
  assert.deepEqual(ajouterPaypal([], x, {}), []);
});

test('mois faits à la main (jusqu’à octobre 2026) : rien, même décidé FCI', () => {
  assert.deepEqual(ajouterPaypal([], [pp('GitHub, Inc.', '2026-10-09', 10.69, 'décidé', { raison: 'fci: GitHub' }), pp('Uber BV', '2026-10-02', 17.4, 'décidé', DEFAUT)], {}), []);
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
  const c = ajouterPaypal(ventiler(carte, pointer(carte, [], {}), societes()), [pp('Uber BV', '2026-11-02', 17.4, 'décidé', DEFAUT)], {});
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
  assert.deepEqual(r.lignes.map((x) => [x.nom, x.statut, x.raison || x.destination]), [['GitHub, Inc.', 'décidé', 'fci: GitHub'], ['Uber BV', 'décidé', DEFAUT.raison]]);
  assert.equal(ajouterPaypal([], r.lignes, {}).length, 2);
  const absent = await paypalJugees('t', 2026, async () => ({ lignes: [] }), { paypal: async () => ({ etat: 'à fournir' }), aujourdhui: '2026-12-06' });
  assert.deepEqual(absent.lignes, []);
  assert.match(absent.erreur, /PayPal non jugé/);
});

test('prélèvement déjà rapproché (via) d’une dépense PayPal : jamais pris pour une autre dépense du même montant', () => {
  const ops = [d('Crédit Agricole', '2026-11-12', 10.69, 'PRLV SEPA PAYPAL EUROPE')];
  const dec = { 'Crédit Agricole|2026-11-12|10,69': 'fci: GitHub' };
  const base = ventiler(ops, pointer(ops, [], dec), societes(), dec);
  // l'autre dépense (même montant, 3 jours avant le débit) vient AVANT celle du via dans la liste : elle n'est pas avalée par ce débit
  const autre = pp('OpenAI', '2026-11-09', 10.69, 'décidé', { raison: 'fci: OpenAI' });
  const lie = pp('GitHub, Inc.', '2026-11-10', 10.69, 'décidé', { raison: 'fci: GitHub', via: 'Crédit Agricole|2026-11-12|10,69' });
  const l = ajouterPaypal(base, [autre, lie], {});
  assert.deepEqual(noteDeFrais(l, 'FCI', '2026-11').items.map((i) => [i.paye, i.fournisseur]), [['PayPal', 'OpenAI'], ['Crédit Agricole', 'PRLV SEPA PAYPAL EUROPE']]);
});

test('chemin « via » seul : libellé sans « paypal » ou débit à plus de 7 jours, déjà FCI : la dépense PayPal n’est pas recomptée', () => {
  for (const [date, lib] of [['2026-11-12', 'PRLV SEPA PP EUROPE SARL'], ['2026-11-25', 'PRLV SEPA PAYPAL EUROPE']]) {
    const ops = [d('Crédit Agricole', date, 10.69, lib)];
    const k = `Crédit Agricole|${date}|10,69`, dec = { [k]: 'fci: GitHub' };
    const l = ajouterPaypal(ventiler(ops, pointer(ops, [], dec), societes(), dec), [pp('GitHub, Inc.', '2026-11-09', 10.69, 'décidé', { raison: 'fci: GitHub', via: k })], {});
    assert.deepEqual(noteDeFrais(l, 'FCI', '2026-11').items.map((i) => i.paye), ['Crédit Agricole'], lib);
  }
});

test('fin d’année : dépense PayPal FCI du 28/12 réglée par un débit FCI de janvier N+1 → pas ajoutée en décembre ; sans débit en janvier → ajoutée', () => {
  // comme robots/pointage-run.mjs : débits de janvier N+1 (relevé de janvier suivant) ventilés, puis passés en « suivants »
  const janvier = [d('Société Générale', '2027-01-02', 17.4, 'CARTE X6649 PAYPAL *UBER BV')];
  const suivants = ventiler(janvier, pointer(janvier, [], {}), societes()).filter((l) => l.societe === 'FCI');
  assert.equal(suivants.length, 1);
  const course = pp('Uber BV', '2026-12-28', 17.4, 'décidé', DEFAUT);
  assert.deepEqual(ajouterPaypal([], [course], {}, { suivants }), [], 'comptée en janvier N+1, jamais deux fois');
  assert.equal(ajouterPaypal([], [course], {}, { suivants: [] }).length, 1);
  assert.equal(ajouterPaypal([], [course], {}, { suivants }).filter((l) => l.date.startsWith('2027')).length, 0, 'les débits de janvier ne sont jamais ajoutés ici');
});
