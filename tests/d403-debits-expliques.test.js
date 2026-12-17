// D403 (17/12/2026, suite de D400, demande du coordinateur : traiter un par un les débits de la location hors des totaux, règle
// d'expert-comptable sourcée). Un débit de la location déjà expliqué n'est ni compté ni listé, et sa raison est écrite
// (banqueNonReliee.expliques) : 1) remboursé en entier (crédit lu qui dit remboursement, même montant au centime, même marchand,
// 0 à 90 jours après : un avoir annule l'achat) ; 2) cité par le registre (ligne Perso/Exclu de même montant et même fournisseur à
// 45 jours, ou ligne à 0 € qui écrit son montant, à 7 jours, sans « à vérifier »). Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const BR = await import('../api/_compta_banque_reliee.js');
const { LMNP } = await import('../api/_config.js');

const REGLES = LMNP.cashflow.banqueAttendue;
const D = (date, montant, libelle, x = {}) => ({ date, montant, libelle, compte: 'CPT', sens: 'debit', statut: 'justifié', justif: '112-Beauval/3 - Factures/facture.pdf', ...x });
const E = (date, montant, libelle, x = {}) => ({ date, montant, libelle, compte: 'CPT', sens: 'credit', ...x });
const L = (date, montant, traitement, fournisseur, objet, remarque = '') => ({ date, montant, deductible: traitement === 'Charge' ? montant : 0, traitement, fournisseur, objet, remarque });
const run = (lignes, entrees = [], charges = []) => BR.mouvementsNonRelies({ an: 2031, moisMax: 12, pointage: { lignes, entrees }, reliees: [], noms: ['Beauval'], biensDe: () => null, regles: REGLES, registre: [{ nom: 'Beauval', lignesCharges: charges }] });

test('achat remboursé en entier (crédit « REMBT » du même marchand, même montant, après) = expliqué, raison écrite', () => {
  const r = run([D('2031-02-23', 28.49, 'CARTE X1 21/02 GRANDMAGASIN PAYMENTS')], [E('2031-03-23', 28.49, 'CARTE X1 REMBT 20/03 GRANDMAGASIN PAYMENTS')]);
  assert.equal(r.lignes.length, 0);
  assert.equal(r.ecartes.length, 1);
  assert.match(r.ecartes[0].raison, /remboursé le 23\/03\/2031/);
});

test('remboursement : autre marchand, autre montant, avant l’achat, plus de 90 jours ou sans mot de remboursement = pas expliqué', () => {
  const deb = D('2031-02-23', 28.49, 'CARTE X1 21/02 GRANDMAGASIN PAYMENTS');
  for (const e of [E('2031-03-01', 28.49, 'CARTE X1 REMBT AUTREBOUTIQUE'), E('2031-03-01', 28.48, 'CARTE X1 REMBT GRANDMAGASIN'), E('2031-02-01', 28.49, 'CARTE X1 REMBT GRANDMAGASIN'),
    E('2031-06-01', 28.49, 'CARTE X1 REMBT GRANDMAGASIN'), E('2031-03-01', 28.49, 'VIREMENT GRANDMAGASIN')]) assert.equal(run([deb], [e]).lignes.length, 1, e.libelle);
});

test('un remboursement ne sert qu’une fois : deux achats identiques, un seul crédit = un débit reste listé', () => {
  const r = run([D('2031-03-18', 30.94, 'CARTE GRANDMAGASIN'), D('2031-03-18', 30.94, 'CARTE GRANDMAGASIN')], [E('2031-03-25', 30.94, 'CARTE REMBT GRANDMAGASIN')]);
  assert.equal(r.lignes.length, 1);
  assert.equal(r.ecartes.length, 1);
});

test('ligne Exclu ou Perso du registre, même montant, même fournisseur, à 45 jours = expliqué (raison du registre)', () => {
  const r = run([D('2031-05-20', 50.56, 'CARTE X2 19/05 STATIONSERVICE VILLE')], [], [L('2031-05-19', 5056, 'Exclu', 'Stationservice', 'Carburant')]);
  assert.equal(r.lignes.length, 0);
  assert.match(r.ecartes[0].raison, /Carburant.*\(Exclu\)/);
  assert.equal(run([D('2031-05-20', 50.56, 'CARTE AUTRE')], [], [L('2031-05-19', 5056, 'Exclu', 'Stationservice', 'Carburant')]).lignes.length, 1, 'fournisseur absent du libellé');
  assert.equal(run([D('2031-05-20', 50.56, 'CARTE STATIONSERVICE')], [], [L('2031-05-19', 5056, 'Charge', 'Stationservice', 'Carburant')]).lignes.length, 1, 'une charge comptée n’explique rien ici (elle se relie par le paiement)');
});

test('ligne à 0 € qui écrit le montant du débit (doublon, charge de l’an passé) = expliqué ; « à vérifier » ou trop loin = listé', () => {
  const deb = D('2031-01-12', 153.47, 'PRLV SYNDIC APPEL 1');
  assert.equal(run([deb], [], [L('2031-01-12', 0, 'Charge', 'Syndic', 'Appel T1 (153,47) déjà au grand livre de l’an passé : doublon, mis à 0')]).lignes.length, 0);
  assert.equal(run([deb], [], [L('2031-01-12', 0, 'Charge', 'Syndic', 'Appel T1 (153,47)', 'à vérifier, non compté')]).lignes.length, 1);
  assert.equal(run([deb], [], [L('2031-02-12', 0, 'Charge', 'Syndic', 'Appel T1 (153,47)')]).lignes.length, 1, 'à 31 jours');
  assert.equal(run([deb], [], [L('2031-01-12', 0, 'Charge', 'Syndic', 'Appel T1 (1153,47)')]).lignes.length, 1, 'montant cité au centime, pas un morceau');
});

test('les règles D403 sont lues dans config/lmnp.json (motif remboursement)', () => {
  assert.ok(REGLES.remboursement instanceof RegExp);
  assert.ok(REGLES.remboursement.test('carte x1 rembt 20/03'));
});

test('relecture GRAVE 1 : échéance de prêt impayée de l’année d’avant reprise en janvier = reste listée (aucune preuve lue qu’elle est comptée ailleurs)', () => {
  const x = { statut: 'sans facture', raison: 'échéance de prêt (tableau d’amortissement)', compte: 'ATT' };
  const r = BR.mouvementsNonRelies({ an: 2031, moisMax: 12, pointage: { lignes: [D('2031-01-06', 1771.28, 'Prelevement echeance impayee / du 05 12 2030 de votre / pret', x)], entrees: [] }, reliees: [], noms: ['Beauval'], biensDe: () => ['Beauval'], regles: REGLES, registre: [] });
  assert.equal(r.lignes.length, 1);
});

test('relecture GRAVE 2 : ligne à 0 € qui cite le montant mais ni le jour du débit ni le marchand = n’explique rien', () => {
  const deb = D('2031-01-12', 62.79, 'PRLV FOURNISSEURA CLIENTS');
  assert.equal(run([deb], [], [L('2031-01-14', 0, 'Charge', 'Autre', 'Autre dépense (62,79) mise à 0')]).lignes.length, 1);
  assert.equal(run([deb], [], [L('2031-01-14', 0, 'Charge', 'Fournisseura', 'Doublon (62,79) mis à 0')]).lignes.length, 0, 'marchand nommé');
  assert.equal(run([deb], [], [L('2031-01-12', 0, 'Charge', 'Fournisseura', 'Taux 62,79 %')]).lignes.length, 1, 'un pourcentage n’est pas un montant');
  assert.equal(run([deb], [], [L('2031-01-12', 0, 'Charge', 'X', 'Total 1 062,79')]).lignes.length, 1, 'milliers séparés par une espace');
});

test('relecture MOYEN 3, 6, 7 : fournisseur en mot entier ; mois et mots de la banque ne nomment pas un marchand ; remboursement de prêt exclu', () => {
  assert.equal(run([D('2031-05-20', 10, 'CARTE BARBIER VILLE')], [], [L('2031-05-20', 1000, 'Perso', 'Bar', 'x')]).lignes.length, 1, '« bar » dans « barbier »');
  assert.equal(run([D('2031-07-02', 20, 'PRLV JUILLET MENSUEL')], [E('2031-07-20', 20, 'REMBT JUILLET MENSUEL')]).lignes.length, 1, 'mois en commun seulement');
  assert.equal(run([D('2031-07-02', 20, 'CARTE GRANDMAGASIN')], [E('2031-07-20', 20, 'REMBOURSEMENT PRET GRANDMAGASIN')]).lignes.length, 1, 'remboursement de prêt');
});

test('relecture MOYEN 8 : deux remboursements possibles, le plus proche du débit est pris', () => {
  const r = run([D('2031-03-01', 30, 'CARTE GRANDMAGASIN')], [E('2031-04-20', 30, 'CARTE REMBT GRANDMAGASIN'), E('2031-03-05', 30, 'CARTE REMBT GRANDMAGASIN')]);
  assert.match(r.ecartes[0].raison, /05\/03\/2031/);
});

test('relecture MINEUR 12 : les débits expliqués sont montrés dans le tableau des preuves (feuille « Banque sans bien »), avec leur raison', async () => {
  const { feuillesPreuves } = await import('../api/_compta_preuves.js');
  const cf = { biens: [], total: {}, alertes: [], banqueNonReliee: { lignes: [], creditsObserves: [], expliques: [{ date: '2031-02-23', compte: 'CPT', libelle: 'CARTE GRANDMAGASIN', montant: 2849, raison: 'remboursé le 23/03/2031' }] } };
  const f = feuillesPreuves({ cashflow: cf }, 2031).find((x) => x.nom === 'Banque sans bien');
  assert.ok(f.lignes.some((l) => l.includes('remboursé le 23/03/2031')));
});
