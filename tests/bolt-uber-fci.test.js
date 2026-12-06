// 06/12/2026, décision de Franck : « tout en FCI par défaut … je parlais de Bolt et de Uber. Ça veut dire que les
// déplacements a priori sont des déplacements professionnels. Si ce n'est pas le cas, je le dirai directement par une remarque. »
// Une course Bolt ou Uber (pas Uber Eats) payée sur un compte suivi prend la destination « fci: … » comme une décision ;
// une décision de Franck sur le débit gagne toujours ; le reçu reste à rattacher (note de frais FCI).
import test from 'node:test';
import assert from 'node:assert/strict';
import { destinationParDefaut, POINTAGE } from '../api/_config.js';
import { pointer } from '../robots/pointage.mjs';
import { ventiler, noteDeFrais } from '../robots/depenses.mjs';
import { jugerPaypal } from '../api/_paypal.js';

const FCI_VTC = 'fci: Déplacement VTC (Bolt/Uber)';
const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const societes = (fci = []) => ({ FCI: { comptes: /^FCI/, justifs: fci }, Chelsy: { comptes: /^Chelsy/, justifs: [] } });
const pp = (nom, date, montant) => ({ compte: 'PayPal', date, nom, libelle: `${nom} / Paiement`, montant, sens: 'debit', cle: `PayPal|${date}|${montant.toFixed(2).replace('.', ',')}` });
const MAINTENANT = Date.parse('2026-12-06T12:00:00Z');

test('libellés : courses Bolt, Uber, uber.com, UBR* → FCI ; Uber Eats, Uber One, Bolt Food et comptes de société → non', () => {
  for (const lib of ['CARTE X6649 BOLT.EU/O/2611', 'CARTE X6649 UBER *TRIP HELP.UBER.COM', 'UBR* PENDING.UBER.COM', 'Uber.com BV', 'Bolt Operations OÜ']) assert.equal(destinationParDefaut(lib, 'Société Générale'), FCI_VTC, lib);
  for (const lib of ['CARTE UBER EATS', 'UBER *EATS PARIS', 'UBER *ONE MEMBERSHIP', 'BOLT FOOD', 'CARTE MONOPRIX', 'UBERTI SARL']) assert.equal(destinationParDefaut(lib, 'Société Générale'), null, lib);
  assert.equal(destinationParDefaut('CARTE BOLT.EU', 'FCI'), null, 'compte de FCI : dépense de la société elle-même');
  assert.equal(destinationParDefaut('CARTE UBER TRIP', 'Chelsy'), null);
});

test('pointage : Bolt sur un compte perso → décidé « fci: … » (par défaut) ; une décision « perso » de Franck gagne', () => {
  const ops = [d('Société Générale', '2026-11-04', 14.2, 'CARTE X6649 BOLT.EU/O/2611'), d('N26', '2026-11-05', 22, 'UBER *TRIP / Transport'), d('Société Générale', '2026-11-06', 9.5, 'CARTE X6649 BOLT.EU/O/2611')];
  const r = pointer(ops, [], { 'Société Générale|2026-11-06|9,50': 'perso' });
  assert.deepEqual(r.map((x) => [x.statut, x.raison, !!x.parDefaut]), [['décidé', FCI_VTC, true], ['décidé', FCI_VTC, true], ['décidé', 'perso', false]]);
  // compte LMNP (bunq) : même règle
  assert.equal(pointer([d('bunq Arles', '2026-11-07', 18, 'BOLT.EU / Tallinn')], [], {})[0].raison, FCI_VTC);
});

test('pointage : Uber Eats et les autres motifs « personnel » sont inchangés', () => {
  const r = pointer([d('Société Générale', '2026-11-08', 16.9, 'CARTE UBER EATS'), d('Société Générale', '2026-11-09', 29.99, 'PRLV BASIC FIT'), d('Société Générale', '2026-11-10', 45, 'CARTE SNCF INTERNET'), d('Société Générale', '2026-11-11', 12, 'PRLV CPAM')], [], {});
  assert.deepEqual(r.map((x) => [x.statut, x.raison]), Array(4).fill(['sans facture', 'personnel']));
  const motifs = POINTAGE.sansFacture.find(([, raison]) => raison === 'personnel')[0].source;
  for (const m of ['basic fit', 'cpam', 'sncf', 'tam montpellier', 'playtomic', 'ret dab', 'ovh sas', 'wise avenue']) assert.ok(motifs.includes(m), m);
});

test('note de frais FCI : la course va dans la note du mois, reçu MANQUANT tant qu’il n’est pas rangé ; avec le reçu → justifiée', () => {
  const ops = [d('Société Générale', '2026-11-04', 14.2, 'CARTE X6649 BOLT.EU/O/2611')];
  const sans = ventiler(ops, pointer(ops, [], {}), societes());
  assert.deepEqual([sans[0].societe, sans[0].paye, sans[0].statut, sans[0].parDefaut], ['FCI', 'perso', 'à justifier', true]);
  assert.equal(noteDeFrais(sans, 'FCI', '2026-11').items[0].justificatif, 'MANQUANT');
  const avec = ventiler(ops, pointer(ops, [], {}), societes(['FCI/214 - Factures fournisseurs et frais/FRAIS 2026/1126/2026-11-04 - Bolt - course - 14,20 € - FCI.pdf']));
  assert.equal(avec[0].statut, 'justifié');
  // décision « perso » : rien pour FCI ; mois déjà faits à la main (jusqu'à octobre) : rien non plus
  assert.equal(ventiler(ops, [], societes(), { 'Société Générale|2026-11-04|14,20': 'perso' }).length, 0);
  assert.equal(ventiler([d('Société Générale', '2026-09-04', 14.2, 'CARTE BOLT.EU')], [], societes()).length, 0);
  assert.equal(ventiler([d('Société Générale', '2026-11-11', 16.9, 'CARTE UBER EATS')], [], societes()).length, 0, 'Uber Eats jamais pour FCI');
});

test('PayPal : Uber → « fci: … » ; Uber Eats → personnel ; décision « perso » existante ou prélèvement décidé « perso » → perso', () => {
  const deps = [pp('Uber BV', '2026-11-02', 17.4), pp('Uber Eats', '2026-11-03', 21), pp('Bolt Operations OÜ', '2026-11-04', 12.5)];
  const j = jugerPaypal(deps, { decisions: { 'PayPal|2026-11-04|12,50': 'perso' }, maintenant: MAINTENANT });
  assert.deepEqual(j.lignes.map((x) => [x.statut, x.raison]), [['décidé', FCI_VTC], ['sans facture', 'personnel'], ['décidé', 'perso']]);
  // financé par virement : le prélèvement PayPal décidé « perso » par Franck gagne ; resté « à justifier » : FCI par défaut
  const fin = { ...pp('Uber BV', '2026-11-02', 17.4), financement: { type: 'virement', montant: 17.4 } };
  const ligne = (statut, raison) => ({ pointage: { lignes: [{ cle: 'SG|2026-11-04|17,40', compte: 'Société Générale', date: '2026-11-04', montant: 17.4, libelle: 'PRLV PAYPAL EUROPE', sens: 'debit', statut, raison }] }, comptes: [], maintenant: MAINTENANT });
  assert.deepEqual([jugerPaypal([fin], ligne('décidé', 'perso')).lignes[0].raison], ['perso']);
  const def = jugerPaypal([fin], ligne('à justifier')).lignes[0];
  assert.deepEqual([def.statut, def.raison, def.via], ['décidé', FCI_VTC, 'SG|2026-11-04|17,40']);
});
