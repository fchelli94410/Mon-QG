// 06/12/2026, décision de Franck : « tout en FCI par défaut … je parlais de Bolt et de Uber. Ça veut dire que les
// déplacements a priori sont des déplacements professionnels. Si ce n'est pas le cas, je le dirai directement par une remarque. »
// Une course Bolt ou Uber (pas Uber Eats) payée sur un compte suivi a la destination « fci: … » par défaut, dite comme un défaut ;
// une décision de Franck gagne toujours ; le reçu est réclamé une seule fois, par la note de frais FCI (PayPal compris : tests/paypal-ndf.test.js) ;
// mois de notes de frais faites à la main (jusqu'à octobre 2026) : « personnel » comme avant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { destinationParDefaut, POINTAGE } from '../api/_config.js';
import { pointer } from '../robots/pointage.mjs';
import { ventiler, ajouterPaypal, noteDeFrais, ecarts, NDF_MANUELLES } from '../robots/depenses.mjs';
import { jugerPaypal } from '../api/_paypal.js';

const FCI_VTC = 'fci: Déplacement VTC (Bolt/Uber)';
const RAISON = 'fci par défaut : Déplacement VTC (Bolt/Uber) — dis-le si perso';
const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const societes = (fci = []) => ({ FCI: { comptes: /^FCI/, justifs: fci }, Chelsy: { comptes: /^Chelsy/, justifs: [] } });
const pp = (nom, date, montant, plus = {}) => ({ compte: 'PayPal', date, nom, libelle: `${nom} / Paiement`, montant, sens: 'debit', cle: `PayPal|${date}|${montant.toFixed(2).replace('.', ',')}`, ...plus });
const MAINTENANT = Date.parse('2026-12-06T12:00:00Z');
const dest = (lib, compte = 'Société Générale', date = '2026-11-15') => (destinationParDefaut(lib, compte, date) || {}).destination || null;

test('libellés : le marchand Bolt ou Uber nommé → FCI ; repas, abonnement, courses et autre « bolt » → non', () => {
  for (const lib of ['CARTE X6649 BOLT.EU/O/2611', 'CARTE X6649 05/11 UBER *TRIP HELP.UBER.COM', 'UBR* PENDING.UBER.COM', 'Uber BV', 'Uber.com BV', 'Bolt Operations OÜ',
    'UBER *TRIP / Transport', 'PAIEMENT PAR CARTE X1234 BOLT', 'CB UBER 05/11', 'FACTURE CARTE DU 051126 UBER TRIP']) assert.equal(dest(lib), FCI_VTC, lib);
  for (const lib of ['CARTE UBER EATS', 'UBER *EATS PARIS', 'UBER *EATSPARIS', 'CARTE UBEREATS', 'UBR* EATS', 'UBER *ONE MEMBERSHIP', 'UBR* ONE', 'BOLT FOOD', 'BOLT MARKET PARIS',
    'CARTE X6649 BOLT.EU/F/2611', 'VIR USAIN BOLT', 'PRLV SEPA EDF BOLT', 'CARTE MONOPRIX', 'UBERTI SARL']) assert.equal(dest(lib), null, lib);
  assert.equal(destinationParDefaut('CARTE BOLT.EU', 'FCI', '2026-11-15'), null, 'compte de FCI : dépense de la société elle-même');
  assert.equal(destinationParDefaut('CARTE UBER TRIP', 'Chelsy', '2026-11-15'), null);
  assert.deepEqual(destinationParDefaut('CARTE UBER TRIP', 'Société Générale', '2026-11-15'), { destination: FCI_VTC, raison: RAISON });
});

test('pointage : Uber Eats, UBR* EATS, Bolt Food et les autres motifs « personnel » restent « personnel » (jamais « à justifier »)', () => {
  const libs = ['CARTE UBER EATS', 'UBR* EATS', 'UBER *ONE', 'BOLT FOOD', 'CARTE X6649 BOLT.EU/F/2611', 'BOLT MARKET', 'PRLV BASIC FIT', 'CARTE SNCF INTERNET', 'PRLV CPAM'];
  const r = pointer(libs.map((l, i) => d('Société Générale', `2026-11-${String(10 + i)}`, 10 + i, l)), [], {});
  assert.deepEqual(r.map((x) => [x.libelle, x.statut, x.raison]), libs.map((l) => [l, 'sans facture', 'personnel']));
  const motifs = POINTAGE.sansFacture.find(([, raison]) => raison === 'personnel')[0].source;
  for (const m of ['basic fit', 'cpam', 'sncf', 'tam montpellier', 'playtomic', 'ret dab', 'ovh sas', 'wise avenue', 'naia lab', 'sahagun']) assert.ok(motifs.includes(m), m);
});

test('pointage : Bolt sur un compte perso ou LMNP → « fci par défaut » lisible ; une décision « perso » de Franck gagne', () => {
  const ops = [d('Société Générale', '2026-11-04', 14.2, 'CARTE X6649 BOLT.EU/O/2611'), d('N26', '2026-11-05', 22, 'UBER *TRIP / Transport'), d('Société Générale', '2026-11-06', 9.5, 'CARTE X6649 BOLT.EU/O/2611')];
  const r = pointer(ops, [], { 'Société Générale|2026-11-06|9,50': 'perso' });
  assert.deepEqual(r.map((x) => [x.statut, x.raison, !!x.parDefaut]), [['décidé', RAISON, true], ['décidé', RAISON, true], ['décidé', 'perso', false]]);
  assert.equal(pointer([d('bunq Arles', '2026-11-07', 18, 'BOLT.EU / Tallinn')], [], {})[0].raison, RAISON, 'compte LMNP : même règle');
  assert.equal(pointer([d('Société Générale', '2026-11-08', 50, 'VIR USAIN BOLT')], [], {})[0].statut, 'à justifier', 'virement à un M. Bolt : pas une course');
});

test('mois de notes de frais faites à la main (jusqu’à octobre 2026) : course « personnel » comme avant, rien pour FCI', () => {
  assert.ok(POINTAGE.parDefautDepuis > NDF_MANUELLES.FCI, 'le défaut commence après le dernier mois fait à la main');
  const ops = [d('Société Générale', '2026-10-28', 14.2, 'CARTE BOLT.EU/O/2610')];
  assert.deepEqual(pointer(ops, [], {}).map((x) => [x.statut, x.raison]), [['sans facture', 'personnel']]);
  assert.equal(ventiler(ops, pointer(ops, [], {}), societes()).length, 0);
  assert.deepEqual(jugerPaypal([pp('Uber BV', '2026-10-02', 17.4)], { comptes: [], maintenant: MAINTENANT }).lignes.map((x) => [x.statut, x.raison]), [['sans facture', 'personnel']]);
});

test('note de frais FCI : la course va dans la note du mois, reçu MANQUANT et écart tant qu’il n’est pas rangé ; avec le reçu → justifiée', () => {
  const ops = [d('Société Générale', '2026-11-04', 14.2, 'CARTE X6649 BOLT.EU/O/2611')];
  const sans = ventiler(ops, pointer(ops, [], {}), societes());
  assert.deepEqual([sans[0].societe, sans[0].paye, sans[0].statut, sans[0].raison, sans[0].objet], ['FCI', 'perso', 'à justifier', RAISON, 'Déplacement VTC (Bolt/Uber)']);
  assert.equal(noteDeFrais(sans, 'FCI', '2026-11').items[0].justificatif, 'MANQUANT');
  assert.match(ecarts(sans)[0].question, /il manque la facture/);
  const avec = ventiler(ops, pointer(ops, [], {}), societes(['FCI/214 - Factures fournisseurs et frais/FRAIS 2026/1126/2026-11-04 - Bolt - course - 14,20 € - FCI.pdf']));
  assert.equal(avec[0].statut, 'justifié');
  assert.equal(ventiler(ops, [], societes(), { 'Société Générale|2026-11-04|14,20': 'perso' }).length, 0, 'décision « perso » : rien pour FCI');
  assert.equal(ventiler([d('Société Générale', '2026-11-11', 16.9, 'CARTE UBER EATS')], [], societes()).length, 0, 'Uber Eats jamais pour FCI');
});

test('PayPal : Uber par défaut → « fci par défaut » (reçu réclamé par la note de frais seule, pas « à justifier » ici) ; Uber Eats → personnel ; décision « perso » → perso', () => {
  const deps = [pp('Uber BV', '2026-11-02', 17.4), pp('Uber Eats', '2026-11-03', 21), pp('Bolt Operations OÜ', '2026-11-04', 12.5)];
  const j = jugerPaypal(deps, { decisions: { 'PayPal|2026-11-04|12,50': 'perso' }, comptes: [], maintenant: MAINTENANT });
  assert.deepEqual(j.lignes.map((x) => [x.statut, x.raison, x.destination]), [['décidé', RAISON, FCI_VTC], ['sans facture', 'personnel', undefined], ['décidé', 'perso', undefined]]);
  assert.deepEqual(j.aJustifier, [], 'une seule demande de reçu : celle de la note de frais FCI');
  const ndf = ajouterPaypal([], j.lignes, {});
  assert.deepEqual(ndf.map((l) => [l.cle, l.statut, l.raison]), [['PayPal|2026-11-02|17,40', 'à justifier', RAISON]]);
  assert.equal(noteDeFrais(ndf, 'FCI', '2026-11').items[0].justificatif, 'MANQUANT');
});

test('PayPal financé par virement : prélèvement décidé « perso » → perso ; resté « à justifier » → FCI par défaut ; prélèvement ambigu → « à justifier » comme avant', () => {
  const fin = pp('Uber BV', '2026-11-02', 17.4, { financement: { type: 'virement', montant: 17.4 } });
  const sg = (date, statut, raison) => ({ cle: `SG|${date}|17,40`, compte: 'Société Générale', date, montant: 17.4, libelle: 'PRLV PAYPAL EUROPE', sens: 'debit', statut, ...(raison ? { raison } : {}) });
  const juge = (lignes) => jugerPaypal([fin], { pointage: { lignes }, comptes: [], maintenant: MAINTENANT }).lignes[0];
  assert.deepEqual([juge([sg('2026-11-04', 'décidé', 'perso')]).raison], ['perso']);
  const def = juge([sg('2026-11-04', 'à justifier')]);
  assert.deepEqual([def.statut, def.destination, def.via], ['décidé', FCI_VTC, 'SG|2026-11-04|17,40']);
  const amb = juge([sg('2026-11-03', 'décidé', 'perso'), sg('2026-11-05', 'décidé', 'perso')]);
  assert.deepEqual([amb.statut, amb.ambigu, amb.destination], ['à justifier', ['SG|2026-11-03|17,40', 'SG|2026-11-05|17,40'], undefined]);
});

test('decider_lmnp « perso » sur une course posée par défaut : la ligne du pointage devient « décidé perso » tout de suite', async () => {
  const { deciderPointage } = await import('../api/_lmnp.js');
  const cle = 'Société Générale|2026-11-04|14,20';
  const ligne = { ...d('Société Générale', '2026-11-04', 14.2, 'CARTE BOLT.EU'), cle, statut: 'décidé', raison: RAISON, destination: FCI_VTC, parDefaut: true };
  const pointage = { lignes: [ligne], depenses: { lignes: [{ cle, societe: 'FCI', statut: 'à justifier', raison: RAISON, parDefaut: true }], ecarts: [{ cle }] } };
  const avant = globalThis.fetch; const puts = [];
  globalThis.fetch = async (u, o) => {
    if (o && o.method === 'PUT') { puts.push([decodeURIComponent(String(u)), JSON.parse(o.body)]); return { ok: true, status: 200 }; }
    const corps = /bancaire/i.test(decodeURIComponent(String(u))) ? pointage : {};
    return { ok: true, status: 200, json: async () => corps, text: async () => JSON.stringify(corps) };
  };
  try {
    assert.deepEqual(await deciderPointage('t', 2026, cle, 'perso'), { ok: true });
  } finally { globalThis.fetch = avant; }
  const p = puts.find(([u]) => /bancaire/i.test(u))[1];
  assert.deepEqual([p.lignes[0].statut, p.lignes[0].raison, p.lignes[0].parDefaut, p.lignes[0].destination], ['décidé', 'perso', undefined, undefined]);
  assert.deepEqual([p.depenses.lignes[0].societe, p.depenses.lignes[0].parDefaut, p.depenses.ecarts.length], ['hors sociétés', undefined, 0]);
});
