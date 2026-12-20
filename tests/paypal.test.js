// 06/12 (COL5, PayPal jugé) : le relevé PayPal perso jugé dépense par dépense, sur le format réel de l'export CSV
// (tests/donnees : extrait fidèle du relevé du 03/01 au 01/12/2026). Règles : api/_paypal.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireCsvPaypal, depensesPaypal, jugerPaypal } from '../api/_paypal.js';
import { etatPaypal, ligneBanquePerso } from '../api/_banque_perso.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';
import { donnee, testDonnees } from './donnees-lues.js';

const NOM = '2026-12-05 - Releve PayPal activite (2026-01-03 au 2026-12-01).csv';
const CSV = donnee(NOM, 'utf8');
const testD = testDonnees(NOM);
const DOSSIER = '03 - Finances personnelles/Banques/PayPal/2026';
const MAINTENANT = Date.parse('2026-12-06T12:00:00Z');
const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
const ca = (date, montant, statut, raison) => ({ cle: `Crédit Agricole|${date}|${montant.toFixed(2).replace('.', ',')}`, compte: 'Crédit Agricole', date, montant, libelle: 'PRLV SEPA PAYPAL EUROPE S.A.R.L. ET CIE S.C.A', sens: 'debit', statut, ...(raison ? { raison } : {}) });
// débits du Crédit Agricole qui ont payé PayPal (2 à 4 jours après), avec les décisions déjà prises dans le pointage
const POINTAGE = { lignes: [
  ca('2026-01-06', 23.6, 'décidé', 'perso'),
  ca('2026-05-15', 1787.68, 'décidé', 'perso'),
  ca('2026-06-05', 25, 'décidé', 'perso'),
  ca('2026-10-13', 10.69, 'décidé', 'fci: GitHub'),
  { cle: 'BRED|2026-05-15|1787,68', compte: 'BRED', date: '2026-05-15', montant: 1787.68, libelle: 'Carte Leroy Merlin', sens: 'debit', statut: 'à justifier' }
] };
const DECISIONS = { 'PayPal|2026-01-31|6,67': 'fci: OpenAI' };

testD('format réel : CSV avec BOM, montants « -1 787,68 », dépenses = lignes avec Nom, négatives, Terminé', () => {
  const rows = lireCsvPaypal(CSV);
  assert.equal(rows.length, 30);
  assert.equal(rows[0].nom, 'Bolt Operations OÜ');
  const d = depensesPaypal(rows, 2026);
  assert.deepEqual(d.depenses.map((x) => x.nom), ['Bolt Operations OÜ', 'MEUBLES IKEA FRANCE', 'OpenAI Ireland Limited', 'OY SRG Finland', 'GUSTAVE ROUSSY', 'OpenAI Ireland Limited', 'ASSURANCES COURTAGES ET SERVICES', "SAVEUR EXPRESS'O", 'GitHub, Inc.', 'OVH']);
  assert.equal(d.depenses.find((x) => /SRG/.test(x.nom)).montant, 1787.68);
  assert.equal(d.depenses.find((x) => /SRG/.test(x.nom)).cle, 'PayPal|2026-05-13|1787,68');
  assert.ok(d.depenses.every((x) => x.nom), 'financement, conversion et retrait ne sont jamais des dépenses');
  assert.equal(lireCsvPaypal('Relevé d’activité PayPal\nFranck Chelli\n"Date","Heure","Nom","Brut"\n'), null, 'autre format : pas lu comme l’export CSV');
});

testD('paiement en USD (GitHub) : montant en euros de la ligne EUR de la même minute', () => {
  const g = depensesPaypal(lireCsvPaypal(CSV), 2026).depenses.find((x) => /GitHub/.test(x.nom));
  assert.equal(g.montant, 10.69);
  assert.equal(g.devise, 'USD');
  assert.equal(g.montantDevise, 11.46);
  assert.equal(g.cle, 'PayPal|2026-10-09|10,69');
  const sansEuros = depensesPaypal(lireCsvPaypal(CSV.split(/\r?\n/).filter((l) => !/"10,69"|"-10,69"/.test(l)).join('\n')), 2026).depenses.find((x) => /GitHub/.test(x.nom));
  assert.equal(sansEuros.montant, null);
  assert.equal(jugerPaypal([sansEuros], { maintenant: MAINTENANT }).sansStatut.length, 1, 'montant en euros introuvable : sans statut (bloquant)');
});

testD('remboursement du même marchand et du même montant (30 jours au plus) : la dépense est annulée', () => {
  const d = depensesPaypal(lireCsvPaypal(CSV), 2026);
  assert.deepEqual(d.annulees.map((x) => `${x.nom} ${x.date} ${x.heure}`), ['Apple Services 2026-02-08 08:50:43', 'OpenAI Ireland Limited 2026-07-27 11:16:06']);
  assert.ok(d.depenses.some((x) => /OpenAI/.test(x.nom) && x.heure === '16:48:10'), 'le paiement refait après le remboursement reste');
  const tard = CSV.replace('"09/02/2026","07:09:40","CET","Apple Services"', '"20/03/2026","07:09:40","CET","Apple Services"');
  assert.ok(depensesPaypal(lireCsvPaypal(tard), 2026).depenses.some((x) => /Apple/.test(x.nom)), 'remboursement 40 jours après : la dépense reste');
});

testD('décisions existantes reconnues : clé PayPal (decider_lmnp) ou débit de la banque qui a payé PayPal', () => {
  const j = jugerPaypal(depensesPaypal(lireCsvPaypal(CSV), 2026).depenses, { pointage: POINTAGE, decisions: DECISIONS, maintenant: MAINTENANT });
  const de = (re) => j.lignes.find((x) => re.test(x.nom));
  assert.deepEqual([de(/GitHub/).statut, de(/GitHub/).raison, de(/GitHub/).via], ['décidé', 'fci: GitHub', 'Crédit Agricole|2026-10-13|10,69']);
  assert.deepEqual([de(/^OpenAI/).statut, de(/^OpenAI/).raison], ['décidé', 'fci: OpenAI']);
  assert.equal(de(/SRG/).via, 'Crédit Agricole|2026-05-15|1787,68', 'le débit PayPal du Crédit Agricole, pas le débit BRED du même montant');
  assert.equal(de(/SRG/).raison, 'perso');
  assert.equal(de(/Bolt/).via, 'Crédit Agricole|2026-01-06|23,60');
  assert.equal(j.rattachees, 5);
  // sans débit bancaire trouvé : règles « sans facture » du pointage (Bolt = personnel)
  const seul = jugerPaypal(depensesPaypal(lireCsvPaypal(CSV), 2026).depenses.filter((x) => /Bolt/.test(x.nom)), { maintenant: MAINTENANT });
  assert.deepEqual([seul.lignes[0].statut, seul.lignes[0].raison], ['sans facture', 'personnel']);
});

testD('sans papier ni décision : « à justifier », bloquant après 45 jours ; don signalé (reçu fiscal à vérifier)', () => {
  const j = jugerPaypal(depensesPaypal(lireCsvPaypal(CSV), 2026).depenses, { pointage: POINTAGE, decisions: DECISIONS, maintenant: MAINTENANT });
  assert.deepEqual(j.aJustifier.map((x) => x.nom), ['MEUBLES IKEA FRANCE', 'OpenAI Ireland Limited', 'ASSURANCES COURTAGES ET SERVICES', "SAVEUR EXPRESS'O", 'OVH']);
  assert.deepEqual(j.enRetard.map((x) => x.date), ['2026-01-15', '2026-07-27', '2026-09-15', '2026-09-17'], 'OVH du 01/12 : moins de 45 jours');
  assert.equal(j.bloquant, true);
  assert.equal(j.dons.length, 1);
  assert.match(j.dons[0].texte, /GUSTAVE ROUSSY 25,00 € le 04\/06\/2026 : reçu fiscal non vérifié/);
  assert.equal(j.caseDons.centimes, 0, 'dossier des reçus non lu : rien compté en 7UF');
  assert.equal(j.lignes.find((x) => x.don).statut, 'décidé', 'le don garde son statut (débit perso décidé)');
});

testD('relevé réel du 03/01 au 01/12 : lu sans nom de titulaire (rangé dans PayPal perso), « partiel » après le 15/01/N+1', async () => {
  const lister = async () => [{ nom: NOM, dossier: DOSSIER }];
  const r = await etatPaypal(2026, { lister, lire: async () => CSV, aujourdhui: '2027-02-01' });
  assert.equal(r.etat, 'partiel');
  assert.deepEqual(r.manquants, ['janvier', 'décembre']);
  assert.match(r.alerte, /relevé partiel, mois manquants : janvier, décembre \(relevé du 03\/01\/2026 au 01\/12\/2026\)/);
  assert.equal(r.depenses.length, 10);
  assert.equal(r.debits, 10);
  const avant = await etatPaypal(2026, { lister, lire: async () => CSV, aujourdhui: '2026-12-06' });
  assert.equal(avant.etat, 'à venir');
  assert.equal(avant.depenses.length, 10, 'jugé même avant d’être dû');
  const ailleurs = await etatPaypal(2026, { lister: async () => [{ nom: NOM, dossier: 'Téléchargements/PayPal' }], lire: async () => CSV, aujourdhui: '2027-02-01' });
  assert.equal(ailleurs.etat, 'non vérifié', 'export sans nom hors du dossier PayPal perso : titulaire non reconnu');
  const complet = await etatPaypal(2026, { lister: async () => [{ nom: NOM.replace('2026-01-03 au 2026-12-01', '2026-01-01 au 2026-12-31'), dossier: DOSSIER }], lire: async () => CSV, aujourdhui: '2027-02-01' });
  assert.equal(complet.etat, 'lu');
});

testD('feuille perso : la ligne banque intègre les dépenses PayPal jugées', async () => {
  const p = await etatPaypal(2026, { lister: async () => [{ nom: NOM, dossier: DOSSIER }], lire: async () => CSV, aujourdhui: '2027-02-01' });
  const propre = { lignes: [{ cle: 'BRED|2026-11-05|820,00', compte: 'BRED', date: '2026-11-05', libelle: 'Ech Pret', montant: 820, sens: 'debit', statut: 'sans facture', raison: "échéance de prêt (tableau d'amortissement)" }, ...POINTAGE.lignes.slice(0, 4)] };
  const b = await debitsSociete('t', perso, 2026, new Map(), {}, async () => propre, { paypal: async () => p, decisionsLmnp: DECISIONS, aujourdhui: '2027-02-01' });
  assert.equal(b.juge.paypal.juge.total, 10);
  assert.equal(b.juge.bloquantDebits, true, 'PayPal à justifier de plus de 45 jours : débits à justifier');
  const l = ligneBanquePerso(b);
  assert.equal(l.bloquant, true);
  assert.match(l.texte, /relevé partiel, mois manquants : janvier, décembre/);
  assert.match(l.texte, /10 dépenses PayPal jugées \(5 rattachées à une décision ou au débit de la banque, 0 sans facture, 5 à justifier dont 5 de plus de 45 jours\)/);
  assert.match(l.texte, /1 don : 0,00 € en case 7UF \(0 reçu fiscal trouvé\) : don GUSTAVE ROUSSY 25,00 € le 04\/06\/2026 : reçu fiscal non vérifié \(dossier des reçus non lu\)/);
});
