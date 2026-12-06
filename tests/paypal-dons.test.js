// 06/12 (COL5, règle perso des dons) : un don PayPal est une dépense perso ; sans décision ni débit bancaire tranché, il est
// « justifié » par son reçu fiscal (dossier « 31 - Impôts/Revenus AAAA ») ou « sans facture » (don, perso) ; le total des dons
// au reçu trouvé est le montant de la case 7UF, additionné en centimes. Règles : api/_paypal.js, config/perso.json › releves.dons.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireCsvPaypal, depensesPaypal, jugerPaypal, recuDuDon, dossierRecusDons, textePaypalJuge } from '../api/_paypal.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';

const NOM = '2026-12-05 - Releve PayPal activite (2026-01-03 au 2026-12-01).csv';
const CSV = fs.readFileSync(new URL(`./donnees/${NOM}`, import.meta.url), 'utf8');
const MAINTENANT = Date.parse('2026-12-06T12:00:00Z');
const RECU = { nom: '2026-06-10 - Reçu fiscal (don) revenus 2026 - Gustave Roussy (recu-fiscal-42S92581).pdf' };
const depenses = () => depensesPaypal(lireCsvPaypal(CSV), 2026).depenses;
const don = () => depenses().filter((x) => x.don);
// deux dons du même jour au même organisme + un autre : 0,10 + 0,20 doit donner 0,30 exactement (centimes)
const fauxDon = (nom, date, montant, cle) => ({ compte: 'PayPal', date, nom, libelle: `${nom} / Paiement de don`, montant, sens: 'debit', don: true, cle, financement: { type: 'solde' } });

test('dossier des reçus : « 31 - Impôts/Revenus AAAA » de l’année du don (où le tri des mails les range)', () => {
  assert.equal(dossierRecusDons(2026), '03 - Finances personnelles/31 - Impôts/Revenus 2026');
});

test('reçu reconnu par un mot distinctif de l’organisme, jamais par un mot commun ni sans « reçu fiscal »', () => {
  const d = don()[0];
  assert.equal(d.nom, 'GUSTAVE ROUSSY');
  assert.equal(recuDuDon(d, [{ nom: 'Avis impot 2026.pdf' }, RECU]), RECU);
  assert.equal(recuDuDon(d, [{ nom: '2026-06-10 - Facture Gustave Roussy.pdf' }]), null, 'pas un reçu fiscal');
  assert.equal(recuDuDon(d, [{ nom: '2026-06-10 - Reçu fiscal (don) revenus 2026 - Restos du coeur.pdf' }]), null, 'autre organisme');
  assert.equal(recuDuDon({ nom: 'Fondation de France' }, [{ nom: 'Reçu fiscal Fondation pour la recherche médicale France.pdf' }]), null, 'mots communs seuls : pas de rapprochement');
});

test('sans décision ni débit bancaire : don « justifié » par son reçu, sinon « sans facture » (perso), jamais « à justifier »', () => {
  const avec = jugerPaypal(don(), { recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual([avec.lignes[0].statut, avec.lignes[0].justif], ['justifié', RECU.nom]);
  assert.equal(avec.bloquant, false);
  assert.equal(avec.dons[0].recuFiscal, 'trouvé');
  assert.deepEqual([avec.caseDons.case, avec.caseDons.centimes, avec.caseDons.dons], ['7UF', 2500, 1]);
  const sans = jugerPaypal(don(), { recus: [], maintenant: MAINTENANT });
  assert.deepEqual([sans.lignes[0].statut, sans.lignes[0].raison], ['sans facture', "don (perso) : pas de facture, reçu fiscal pour la réduction d'impôt"]);
  assert.equal(sans.bloquant, false);
  assert.equal(sans.dons[0].recuFiscal, 'à fournir');
  assert.match(sans.dons[0].texte, /reçu fiscal à fournir \(à ranger dans « Revenus 2026 »\) pour la case 7UF/);
  assert.equal(sans.caseDons.centimes, 0);
  assert.equal(sans.caseDons.aFournir, 1);
});

test('dossier des reçus non lu : « non vérifié », rien compté en 7UF, la raison dite', () => {
  const j = jugerPaypal(don(), { recus: null, erreurRecus: 'OneDrive a répondu 503', maintenant: MAINTENANT });
  assert.equal(j.dons[0].recuFiscal, 'non vérifié');
  assert.match(j.dons[0].texte, /reçu fiscal non vérifié \(OneDrive a répondu 503\)/);
  assert.deepEqual([j.caseDons.centimes, j.caseDons.nonVerifies], [0, 1]);
});

test('décision de Franck « sans reçu » : le don sort de la case 7UF ; décision ou débit hérité gardent leur statut', () => {
  const d = don()[0];
  const j = jugerPaypal([d], { decisions: { [d.cle]: 'perso, sans reçu' }, recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual([j.lignes[0].statut, j.dons[0].recuFiscal, j.caseDons.centimes, j.caseDons.sansRecu], ['décidé', 'sans reçu', 0, 1]);
  const h = jugerPaypal([d], { decisions: { [d.cle]: 'perso' }, recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual([h.lignes[0].statut, h.dons[0].recuFiscal, h.caseDons.centimes], ['décidé', 'trouvé', 2500]);
});

test('total de la case en centimes entiers (0,10 + 0,20 = 0,30), un reçu peut couvrir plusieurs dons du même organisme', () => {
  const ds = [fauxDon('GUSTAVE ROUSSY', '2026-03-01', 0.1, 'PayPal|2026-03-01|0,10'), fauxDon('GUSTAVE ROUSSY', '2026-04-01', 0.2, 'PayPal|2026-04-01|0,20'), fauxDon('Les Restos du Coeur', '2026-05-01', 50, 'PayPal|2026-05-01|50,00')];
  const j = jugerPaypal(ds, { recus: [RECU], maintenant: MAINTENANT });
  assert.equal(j.caseDons.centimes, 30);
  assert.equal(j.caseDons.montant, 0.3);
  assert.deepEqual(j.dons.map((x) => x.recuFiscal), ['trouvé', 'trouvé', 'à fournir']);
  assert.match(textePaypalJuge(j), /3 dons : 0,30 € en case 7UF \(2 reçus fiscaux trouvés\)/);
});

test('outil perso : reçus lus (deps.recusDons) ou liste en panne (non vérifié, jamais bloquant pour la banque)', async () => {
  const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
  const p = { etat: 'lu', depenses: don(), annulees: [] };
  const ok = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [] }), { paypal: async () => ({ ...p }), decisionsLmnp: {}, recusDons: [RECU], aujourdhui: '2026-12-06' });
  assert.equal(ok.juge.paypal.juge.caseDons.centimes, 2500);
  assert.equal(ok.juge.paypal.juge.lignes[0].statut, 'justifié');
  assert.equal(ok.juge.bloquantDebits, false);
  const ko = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [] }), { paypal: async () => ({ ...p }), decisionsLmnp: {}, recusDons: async () => { throw new Error('OneDrive a répondu 500'); }, aujourdhui: '2026-12-06' });
  assert.equal(ko.juge.paypal.juge.dons[0].recuFiscal, 'non vérifié');
  assert.match(ko.juge.paypal.juge.dons[0].texte, /OneDrive a répondu 500/);
  assert.equal(ko.juge.paypal.juge.lignes[0].statut, 'sans facture');
  assert.equal(ko.juge.bloquantDebits, false);
});
