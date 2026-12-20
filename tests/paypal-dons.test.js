// 06/12 (COL5, règle perso des dons) : un don PayPal est une dépense perso ; sans décision ni débit bancaire tranché, il est
// « justifié » par son reçu fiscal (dossier « 31 - Impôts/Revenus AAAA ») ou « sans facture » (don, perso) ; le total des dons
// au reçu trouvé est additionné en centimes par case (7UF, 7UD). Règles : api/_paypal.js, config/perso.json › releves.dons.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireCsvPaypal, depensesPaypal, jugerPaypal, recuDuDon, recusPossibles, dossierRecusDons, textePaypalJuge, caseDuDon, centimesDuNom } from '../api/_paypal.js';
import { rienEnTropNuit } from '../api/_rien_en_trop.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';
import { PERSO } from '../api/_config.js';
import { donnee, testDonnees } from './donnees-lues.js';

const NOM = '2026-12-05 - Releve PayPal activite (2026-01-03 au 2026-12-01).csv';
const CSV = donnee(NOM, 'utf8');
const testD = testDonnees(NOM);
const MAINTENANT = Date.parse('2026-12-06T12:00:00Z');
const RECU = { nom: '2026-06-10 - Reçu fiscal (don) revenus 2026 - Gustave Roussy (recu-fiscal-42S92581).pdf' };
const depenses = () => depensesPaypal(lireCsvPaypal(CSV), 2026).depenses;
const don = () => depenses().filter((x) => x.don);
// deux dons du même jour au même organisme + un autre : 0,10 + 0,20 doit donner 0,30 exactement (centimes)
const fauxDon = (nom, date, montant, cle) => ({ compte: 'PayPal', date, nom, libelle: `${nom} / Paiement de don`, montant, sens: 'debit', don: true, cle, financement: { type: 'solde' } });

testD('dossier des reçus : « 31 - Impôts/Revenus AAAA » de l’année du don (où le tri des mails les range)', () => {
  assert.equal(dossierRecusDons(2026), '03 - Finances personnelles/31 - Impôts/Revenus 2026');
});

testD('reçu reconnu par un mot distinctif de l’organisme, jamais par un mot commun ni sans « reçu fiscal »', () => {
  const d = don()[0];
  assert.equal(d.nom, 'GUSTAVE ROUSSY');
  assert.equal(recuDuDon(d, [{ nom: 'Avis impot 2026.pdf' }, RECU]), RECU);
  assert.equal(recuDuDon(d, [{ nom: '2026-06-10 - Facture Gustave Roussy.pdf' }]), null, 'pas un reçu fiscal');
  assert.equal(recuDuDon(d, [{ nom: '2026-06-10 - Reçu fiscal (don) revenus 2026 - Restos du coeur.pdf' }]), null, 'autre organisme');
  assert.equal(recuDuDon({ nom: 'Fondation de France' }, [{ nom: 'Reçu fiscal Fondation pour la recherche médicale France.pdf' }]), null, 'mots communs seuls : pas de rapprochement');
});

testD('sans décision ni débit bancaire : don « justifié » par son reçu, sinon « sans facture » (perso), jamais « à justifier »', () => {
  const avec = jugerPaypal(don(), { recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual([avec.lignes[0].statut, avec.lignes[0].justif], ['justifié', RECU.nom]);
  assert.equal(avec.bloquant, false);
  assert.equal(avec.dons[0].recuFiscal, 'trouvé');
  assert.deepEqual([avec.caseDons.cases['7UF'].centimes, avec.caseDons.centimes, avec.caseDons.dons], [2500, 2500, 1]);
  const sans = jugerPaypal(don(), { recus: [], maintenant: MAINTENANT });
  assert.deepEqual([sans.lignes[0].statut, sans.lignes[0].raison], ['sans facture', "don (perso) : pas de facture, reçu fiscal pour la réduction d'impôt"]);
  assert.equal(sans.bloquant, false);
  assert.equal(sans.dons[0].recuFiscal, 'à fournir');
  assert.match(sans.dons[0].texte, /reçu fiscal à fournir \(à ranger dans « Revenus 2026 »\) pour la case 7UF/);
  assert.equal(sans.caseDons.centimes, 0);
  assert.equal(sans.caseDons.aFournir, 1);
});

testD('dossier des reçus non lu : « non vérifié », rien compté en 7UF, la raison dite', () => {
  const j = jugerPaypal(don(), { recus: null, erreurRecus: 'OneDrive a répondu 503', maintenant: MAINTENANT });
  assert.equal(j.dons[0].recuFiscal, 'non vérifié');
  assert.match(j.dons[0].texte, /reçu fiscal non vérifié \(OneDrive a répondu 503\)/);
  assert.deepEqual([j.caseDons.centimes, j.caseDons.nonVerifies], [0, 1]);
});

testD('décision de Franck « sans reçu » : le don sort de la case 7UF ; décision ou débit hérité gardent leur statut', () => {
  const d = don()[0];
  const j = jugerPaypal([d], { decisions: { [d.cle]: 'perso, sans reçu' }, recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual([j.lignes[0].statut, j.dons[0].recuFiscal, j.caseDons.centimes, j.caseDons.sansRecu], ['décidé', 'sans reçu', 0, 1]);
  const h = jugerPaypal([d], { decisions: { [d.cle]: 'perso' }, recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual([h.lignes[0].statut, h.dons[0].recuFiscal, h.caseDons.centimes], ['décidé', 'trouvé', 2500]);
});

testD('total par case en centimes entiers (0,10 + 0,20 = 0,30) avec un reçu annuel ; 7UD pour les Restos du Coeur', () => {
  const ds = [fauxDon('GUSTAVE ROUSSY', '2026-03-01', 0.1, 'PayPal|2026-03-01|0,10'), fauxDon('GUSTAVE ROUSSY', '2026-04-01', 0.2, 'PayPal|2026-04-01|0,20'), fauxDon('Les Restos du Coeur', '2026-05-01', 50, 'PayPal|2026-05-01|50,00')];
  const annuel = { nom: 'Reçu fiscal annuel 2026 - Gustave Roussy.pdf' }, restos = { nom: 'Reçu fiscal 2026 - Restos du Coeur.pdf' };
  const j = jugerPaypal(ds, { recus: [annuel, restos], maintenant: MAINTENANT });
  assert.equal(j.caseDons.centimes, 5030);
  assert.deepEqual(j.caseDons.cases['7UF'], { centimes: 30, montant: 0.3, dons: 2 });
  assert.deepEqual(j.caseDons.cases['7UD'], { centimes: 5000, montant: 50, dons: 1 });
  assert.deepEqual(j.dons.map((x) => [x.recuFiscal, x.case]), [['trouvé', '7UF'], ['trouvé', '7UF'], ['trouvé', '7UD']]);
  assert.match(textePaypalJuge(j), /3 dons : 0,30 € en case 7UF, 50,00 € en case 7UD \(3 reçus fiscaux trouvés\)/);
});

testD('relecture : jamais le reçu d’un autre organisme qui partage un seul mot', () => {
  assert.equal(recuDuDon({ nom: 'CROIX ROUGE FRANCAISE', montant: 20 }, [{ nom: 'Reçu fiscal (don) revenus 2026 - Ligue française contre le cancer.pdf' }]), null);
  assert.equal(recuDuDon({ nom: 'MEDECINS SANS FRONTIERES', montant: 20 }, [{ nom: 'Reçu fiscal 2026 - Les amis sans abri.pdf' }]), null);
  assert.equal(recuDuDon({ nom: 'SECOURS POPULAIRE FRANCAIS', montant: 20 }, [{ nom: 'Reçu fiscal 2026 - Secours catholique français.pdf' }]), null);
  const bon = { nom: 'Reçu fiscal 2026 - Croix-Rouge française.pdf' };
  assert.equal(recuDuDon({ nom: 'CROIX ROUGE FRANCAISE', montant: 20 }, [bon]), bon);
  assert.equal(recuDuDon({ nom: 'MEDECINS SANS FRONTIERES', montant: 20 }, [{ nom: 'Reçu fiscal Médecins Sans Frontières.pdf' }]).nom, 'Reçu fiscal Médecins Sans Frontières.pdf');
});

testD('relecture : un reçu = un don ; montant du nom vérifié au centime ; reçu annuel faux = aucun don couvert', () => {
  const ds = [fauxDon('GUSTAVE ROUSSY', '2026-03-01', 25, 'PayPal|2026-03-01|25,00'), fauxDon('GUSTAVE ROUSSY', '2026-04-01', 50, 'PayPal|2026-04-01|50,00'), fauxDon('GUSTAVE ROUSSY', '2026-05-01', 100, 'PayPal|2026-05-01|100,00')];
  const un = jugerPaypal(ds, { recus: [RECU], maintenant: MAINTENANT });
  assert.deepEqual(un.dons.map((x) => x.recuFiscal), ['trouvé', 'à fournir', 'à fournir'], '3 dons, 1 reçu : 1 seul compté');
  assert.equal(un.caseDons.centimes, 2500);
  assert.deepEqual(un.lignes.map((x) => x.statut), ['justifié', 'sans facture', 'sans facture']);
  // reçu au montant du 2e don : il couvre ce don-là, pas le plus ancien
  const m = jugerPaypal(ds, { recus: [{ nom: 'Reçu fiscal Gustave Roussy 50,00 €.pdf' }], maintenant: MAINTENANT });
  assert.deepEqual(m.dons.map((x) => x.recuFiscal), ['à fournir', 'trouvé', 'à fournir']);
  assert.equal(m.caseDons.centimes, 5000);
  assert.equal(centimesDuNom('Reçu fiscal 1 000,50 € .pdf'), 100050);
  assert.equal(centimesDuNom('Reçu fiscal revenus 2026.pdf'), null, 'une année n’est pas un montant');
  // reçu annuel de 175 € : couvre les 3 ; de 25 € : n'en couvre aucun (la somme ne colle pas)
  assert.equal(jugerPaypal(ds, { recus: [{ nom: 'Reçu fiscal récapitulatif Gustave Roussy 175,00 €.pdf' }], maintenant: MAINTENANT }).caseDons.centimes, 17500);
  const faux = jugerPaypal(ds, { recus: [{ nom: 'Reçu fiscal annuel Gustave Roussy 25,00 €.pdf' }], maintenant: MAINTENANT });
  assert.deepEqual([faux.caseDons.centimes, faux.caseDons.aFournir], [0, 3]);
  // un don « sans reçu » décidé ne prend pas le reçu d'un autre
  const d = jugerPaypal(ds, { recus: [RECU], decisions: { 'PayPal|2026-03-01|25,00': 'perso, sans reçu' }, maintenant: MAINTENANT });
  assert.deepEqual(d.dons.map((x) => x.recuFiscal), ['sans reçu', 'trouvé', 'à fournir']);
});

test('case : 7UD pour les organismes d’aide aux personnes en difficulté de la config, 7UF sinon', () => {
  assert.equal(caseDuDon('Les Restos du Coeur'), '7UD');
  assert.equal(caseDuDon('SECOURS POPULAIRE FRANCAIS'), '7UD');
  assert.equal(caseDuDon('GUSTAVE ROUSSY'), '7UF');
});

testD('relecture : dossier des reçus non lu = don « à justifier » (jamais vert), raison dite', () => {
  const j = jugerPaypal(don(), { recus: null, erreurRecus: 'OneDrive a répondu 503', maintenant: MAINTENANT });
  assert.equal(j.lignes[0].statut, 'à justifier');
  assert.match(j.lignes[0].raison, /dossier des reçus fiscaux non lu \(OneDrive a répondu 503\)/);
  assert.equal(j.bloquant, true, 'don du 04/06 : plus de 45 jours');
});

test('rien en trop (nuit) : panne du dossier des reçus dite dans les erreurs', async () => {
  const r = await rienEnTropNuit(2026, { aujourdhui: '2026-12-06', closes: {}, pointage: async () => ({ lignes: [] }), decisionsPointage: async () => ({}), fiches: async () => ({ fiches: [] }),
    paypal: async () => ({ lignes: [], erreurRecus: 'OneDrive a répondu 503' }), etatLire: async () => ({}), etatEcrire: async () => ({}), poser: null });
  assert.ok((r.erreurs || []).some((e) => /reçus fiscaux des dons non lus \(OneDrive a répondu 503\)/.test(e)), JSON.stringify(r));
});

testD('outil perso : reçus lus (deps.recusDons) ou liste en panne (non vérifié, don « à justifier »)', async () => {
  const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
  // relevés perso lus de janvier à décembre (crédits dans « entrees ») : sans eux la banque est « contrôle impossible » (V3)
  const entrees = (PERSO.releves.comptes || []).flatMap((c) => Array.from({ length: 12 }, (_, i) => ({ compte: typeof c === 'string' ? c : c.compte, date: `2026-${String(i + 1).padStart(2, '0')}-28`, libelle: 'Vir salaire', montant: 100, sens: 'credit' })));
  const p = { etat: 'lu', depenses: don(), annulees: [] };
  // V3 (fusion du 07/12) : un pointage perso vide = « contrôle impossible » (bloquant) : un débit perso décidé y est mis
  const pointage = async () => ({ lignes: [{ compte: 'BRED', sens: 'debit', date: '2026-11-02', montant: 12, libelle: 'CB courses', statut: 'décidé', raison: 'perso : courses' }], entrees });
  const ok = await debitsSociete('t', perso, 2026, new Map(), {}, pointage, { paypal: async () => ({ ...p }), decisionsLmnp: {}, recusDons: [RECU], aujourdhui: '2026-12-06' });
  assert.equal(ok.juge.paypal.juge.caseDons.centimes, 2500);
  assert.equal(ok.juge.paypal.juge.lignes[0].statut, 'justifié');
  assert.equal(ok.juge.bloquantDebits, false);
  const ko = await debitsSociete('t', perso, 2026, new Map(), {}, pointage, { paypal: async () => ({ ...p }), decisionsLmnp: {}, recusDons: async () => { throw new Error('OneDrive a répondu 500'); }, aujourdhui: '2026-12-06' });
  assert.equal(ko.juge.paypal.juge.dons[0].recuFiscal, 'non vérifié');
  assert.match(ko.juge.paypal.juge.dons[0].texte, /OneDrive a répondu 500/);
  assert.equal(ko.juge.paypal.juge.lignes[0].statut, 'à justifier');
});

// contre-relecture du 06/12 (COL5)
test('contre-relecture : 7UD pour « Les Restaurants du Coeur » et « Restos du Cœur » (œ lu « oe »)', () => {
  assert.equal(caseDuDon('Les Restaurants du Coeur'), '7UD');
  assert.equal(caseDuDon('Les Restos du Cœur'), '7UD');
  assert.equal(caseDuDon('RESTOS DU CŒUR'), '7UD');
  assert.equal(recuDuDon({ nom: 'ŒUVRE DES PUPILLES ORPHELINS', montant: 10 }, [{ nom: 'Reçu fiscal Oeuvre des pupilles orphelins.pdf' }]) !== null, true, 'œ du nom = oe du fichier');
});

testD('contre-relecture : un reçu annuel rangé avant ne vole pas le don qui a son propre reçu', () => {
  const ds = [fauxDon('CROIX ROUGE', '2026-02-01', 25, 'PayPal|2026-02-01|25,00'), fauxDon('CROIX ROUGE', '2026-03-01', 30, 'PayPal|2026-03-01|30,00')];
  const indiv = { nom: 'Reçu fiscal Croix Rouge 25,00 €.pdf' };
  const faux = jugerPaypal(ds, { recus: [{ nom: 'Reçu fiscal annuel Croix Rouge 50,00 €.pdf' }, indiv], maintenant: MAINTENANT });
  assert.deepEqual(faux.dons.map((x) => x.recuFiscal), ['trouvé', 'à fournir'], 'le 25 € garde son reçu, l’annuel faux ne couvre pas le 30 €');
  assert.equal(faux.caseDons.centimes, 2500);
  // annuel de 55 € = tous les dons de l'année (25 € compris) : il couvre le 30 € restant, rien n'est compté deux fois
  const bon = jugerPaypal(ds, { recus: [{ nom: 'Reçu fiscal annuel Croix Rouge 55,00 €.pdf' }, indiv], maintenant: MAINTENANT });
  assert.deepEqual(bon.dons.map((x) => x.recuFiscal), ['trouvé', 'trouvé']);
  assert.equal(bon.caseDons.centimes, 5500);
  // annuel de 30 € = le seul don restant
  assert.equal(jugerPaypal(ds, { recus: [{ nom: 'Reçu fiscal annuel Croix Rouge 30,00 €.pdf' }, indiv], maintenant: MAINTENANT }).caseDons.centimes, 5500);
});

test('contre-relecture : organisme au sigle seul (« MSF », « WWF France ») rapproché de son reçu, jamais par « les »', () => {
  assert.equal(recusPossibles({ nom: 'MSF', montant: 20 }, [{ nom: 'Reçu fiscal MSF 2026.pdf' }]).length, 1);
  assert.equal(recusPossibles({ nom: 'WWF France', montant: 20 }, [{ nom: 'Reçu fiscal WWF.pdf' }]).length, 1);
  assert.equal(recusPossibles({ nom: 'WWF France', montant: 20 }, [{ nom: 'Reçu fiscal Fondation de France.pdf' }]).length, 0);
  assert.equal(recusPossibles({ nom: 'Les Amis', montant: 20 }, [{ nom: 'Reçu fiscal Les Restos.pdf' }]).length, 0, 'mot vide : pas de rapprochement');
});

testD('contre-relecture : don payé pour une société (« fci: … ») hors case 7UF, ne prend aucun reçu', () => {
  const ds = [fauxDon('GUSTAVE ROUSSY', '2026-02-01', 25, 'PayPal|2026-02-01|25,00'), fauxDon('GUSTAVE ROUSSY', '2026-03-01', 40, 'PayPal|2026-03-01|40,00')];
  const j = jugerPaypal(ds, { recus: [RECU], decisions: { 'PayPal|2026-02-01|25,00': 'fci: mécénat' }, maintenant: MAINTENANT });
  assert.deepEqual(j.dons.map((x) => x.recuFiscal), ['société', 'trouvé'], 'le reçu va au don perso');
  assert.equal(j.caseDons.centimes, 4000);
  assert.equal(j.caseDons.societe, 1);
  assert.match(j.dons[0].texte, /payé pour la société \(fci\) : hors case 7UF/);
});
