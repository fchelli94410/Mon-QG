// 06/12 (relecture indépendante du PayPal jugé, COL5) : un test par point relevé. Règles : api/_paypal.js, api/_banque_perso.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireCsvPaypal, depensesPaypal, jugerPaypal, nombre } from '../api/_paypal.js';
import { etatPaypal, ligneBanquePerso } from '../api/_banque_perso.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';

const DOSSIER = '03 - Finances personnelles/Banques/PayPal/2026';
const APRES = '2027-02-01', MAINTENANT = Date.parse('2026-12-06T12:00:00Z');
const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
const ENTETE = '﻿"Date","Heure","Fuseau horaire","Nom","Type","État","Devise","Montant","Frais","Total","Taux de change","Numéro de reçu","Solde","Numéro de transaction","Description"';
let n = 0;
const l = (date, heure, nom, type, montant, { etat = 'Terminé', devise = 'EUR', id = `T${++n}` } = {}) => `"${date}","${heure}","CET","${nom}","${type}","${etat}","${devise}","${montant}","0,00","${montant}","","","0,00","${id}",""`;
const PAIE = "Paiement préapprouvé d'un utilisateur de facture de paiement", VIR = 'Virement bancaire sur le compte PayPal ';
// un paiement financé par virement bancaire (2 lignes à la même minute)
const paie = (date, heure, nom, m, fin = VIR) => [l(date, heure, nom, PAIE, `-${m}`), l(date, heure, '', fin, m, { etat: 'En attente' })];
const csv = (...lignes) => [ENTETE, ...lignes.flat()].join('\n');
const ca = (date, m, statut = 'décidé', raison = 'perso') => ({ cle: `Crédit Agricole|${date}|${m}`, compte: 'Crédit Agricole', date, montant: Number(m.replace(',', '.')), libelle: 'PRLV SEPA PAYPAL EUROPE', sens: 'debit', statut, raison });
const deps = (texte) => depensesPaypal(lireCsvPaypal(texte), 2026);
const etat = (fichiers, aujourdhui = APRES) => etatPaypal(2026, { lister: async () => fichiers.map(([nom]) => ({ nom, dossier: DOSSIER })), lire: async (f) => { const x = fichiers.find(([nom]) => nom === f.nom)[1]; if (x instanceof Error) throw x; return x; }, aujourdhui });
const ANNEE = 'Releve PayPal (2026-01-01 au 2026-12-31).csv';

test('1. export sans nom de titulaire : il faut une preuve dans le contenu (PayPal de FCI, que des recettes : jamais « lu »)', async () => {
  const recettes = csv(l('05/01/2026', '10:00:00', 'Client SA', 'Paiement reçu', '1 200,00'), l('20/12/2026', '10:00:00', 'Client SA', 'Paiement reçu', '800,00'));
  const r = await etat([[ANNEE, recettes]]);
  assert.equal(r.etat, 'à vérifier');
  assert.match(r.alerte, /sans aucune dépense/);
  // des dépenses financées par virement, mais aucun prélèvement PayPal sur un compte perso : « à vérifier »
  const depenses = csv(paie('05/01/2026', '10:00:00', 'Marchand', '12,00'), paie('20/12/2026', '10:00:00', 'Marchand', '30,00'));
  const p = await etat([[ANNEE, depenses]]);
  assert.equal(p.etat, 'lu');
  const sans = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [] }), { paypal: async () => p, decisionsLmnp: {}, aujourdhui: APRES });
  assert.equal(sans.juge.paypal.etat, 'à vérifier');
  assert.equal(ligneBanquePerso(sans).bloquant, true);
  assert.match(ligneBanquePerso(sans).texte, /ne correspond à un prélèvement PayPal d'un compte perso/);
  const avec = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [ca('2026-01-07', '12,00')] }), { paypal: async () => p, decisionsLmnp: {}, aujourdhui: APRES });
  assert.equal(avec.juge.paypal.etat, 'lu');
});

test('2. période du nom crue seulement si les opérations sont dedans ; opérations à plus de 45 jours du début ou de la fin = « partiel »', async () => {
  const hors = await etat([['Releve PayPal (2026-03-01 au 2026-12-31).csv', csv(paie('03/01/2026', '10:00:00', 'Marchand', '12,00'), paie('28/12/2026', '10:00:00', 'Marchand', '30,00'))]]);
  assert.equal(hors.periode.du, '2026-01-03');
  assert.equal(hors.etat, 'partiel');
  assert.match(hors.alerte, /hors de la période écrite dans le nom/);
  const court = await etat([[ANNEE, csv(paie('02/01/2026', '10:00:00', 'Marchand', '12,00'), paie('15/08/2026', '10:00:00', 'Marchand', '30,00'))]]);
  assert.equal(court.etat, 'partiel');
  assert.deepEqual(court.manquants, ['août', 'septembre', 'octobre', 'novembre', 'décembre']);
  assert.match(court.alerte, /dernière opération le 15\/08\/2026, plus de 45 jours avant la fin annoncée/);
});

test('3. deux paiements identiques du même jour : 2e clé « |r2 », la 1re garde la clé simple', () => {
  const d = deps(csv(paie('09/08/2026', '13:44:44', 'OVH', '0,36'), paie('09/08/2026', '13:49:16', 'OVH', '0,36')));
  assert.deepEqual(d.depenses.map((x) => x.cle), ['PayPal|2026-08-09|0,36', 'PayPal|2026-08-09|0,36|r2']);
  const j = jugerPaypal(d.depenses, { decisions: { 'PayPal|2026-08-09|0,36': 'perso' }, regles: [], maintenant: MAINTENANT });
  assert.deepEqual(j.lignes.map((x) => x.statut), ['décidé', 'à justifier']);
});

test('4. rapprochement par la ligne de financement, un pour un ; carte ou solde : rien à hériter ; ambigu : rien d’hérité', () => {
  const carte = deps(csv(paie('17/09/2026', '18:30:47', "SAVEUR EXPRESS'O", '59,71', 'Dépôt sur carte standard'), l('18/09/2026', '10:00:00', 'Solde seul', PAIE, '-5,00')));
  assert.deepEqual(carte.depenses.map((x) => x.financement.type), ['carte', 'solde']);
  const j1 = jugerPaypal(carte.depenses, { pointage: { lignes: [ca('2026-09-19', '59,71'), ca('2026-09-19', '5,00')] }, regles: [], maintenant: MAINTENANT });
  assert.deepEqual(j1.lignes.map((x) => [x.statut, x.via]), [['à justifier', undefined], ['à justifier', undefined]]);
  // deux paiements de 8,99 € à un jour d'écart, un seul prélèvement possible pour les deux : ambigu
  const deux = deps(csv(paie('18/06/2026', '21:11:18', 'Apple Services', '8,99'), paie('19/06/2026', '13:11:44', 'Apple Services', '8,99')));
  const j2 = jugerPaypal(deux.depenses, { pointage: { lignes: [ca('2026-06-22', '8,99')] }, regles: [], maintenant: MAINTENANT });
  assert.deepEqual(j2.lignes.map((x) => x.statut), ['à justifier', 'à justifier']);
  assert.deepEqual(j2.lignes[0].ambigu, ['Crédit Agricole|2026-06-22|8,99']);
  assert.equal(j2.ambigus, 2);
  // un prélèvement, deux candidats pour un paiement : ambigu aussi
  const j3 = jugerPaypal(deux.depenses.slice(0, 1), { pointage: { lignes: [ca('2026-06-20', '8,99'), ca('2026-06-22', '8,99')] }, regles: [], maintenant: MAINTENANT });
  assert.equal(j3.lignes[0].ambigu.length, 2);
  const j4 = jugerPaypal(deux.depenses, { pointage: { lignes: [ca('2026-06-18', '8,99'), ca('2026-06-26', '8,99')] }, regles: [], maintenant: MAINTENANT });
  assert.deepEqual(j4.lignes.map((x) => x.via), ['Crédit Agricole|2026-06-18|8,99', 'Crédit Agricole|2026-06-26|8,99'], 'un candidat chacun : hérité');
});

test('5. montant « -1.787,68 » lu ; une ligne de paiement illisible n’est jamais ignorée (bloquante)', async () => {
  assert.equal(nombre('-1.787,68'), -1787.68);
  assert.equal(nombre('-1 787,68'), -1787.68);
  assert.equal(nombre('1,787.68'), 1787.68);
  const d = deps(csv(paie('13/05/2026', '13:18:22', 'OY SRG Finland', '1.787,68'), l('14/05/2026', '10:00:00', 'Marchand X', PAIE, '-12,3O')));
  assert.equal(d.depenses[0].montant, 1787.68);
  assert.equal(d.depenses[1].montant, null);
  assert.equal(d.illisibles.length, 1);
  const j = jugerPaypal(d.depenses, { regles: [], maintenant: MAINTENANT });
  assert.equal(j.sansStatut.length, 1);
  assert.equal(j.bloquant, true);
  const p = await etat([[ANNEE, csv(paie('02/01/2026', '10:00:00', 'Marchand', '12,00'), l('14/05/2026', '10:00:00', '', VIR, 'douze'), paie('20/12/2026', '10:00:00', 'Marchand', '30,00'))]]);
  const b = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [ca('2026-01-03', '12,00'), ca('2026-12-21', '30,00')] }), { paypal: async () => p, decisionsLmnp: {}, aujourdhui: APRES });
  const lb = ligneBanquePerso(b);
  assert.equal(lb.bloquant, true, 'ligne illisible sans Nom : bloquante quand même');
  assert.match(lb.texte, /1 ligne illisible/);
});

test('6. etat_gestion : relevé PDF lu sans jugement = bloquant, comme la feuille', async () => {
  const b = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [] }), { paypal: async () => ({ etat: 'lu', releve: 'P/2026 PayPal.pdf', operations: 12, debits: 3 }), aujourdhui: APRES });
  assert.equal(b.juge.bloquant, true);
  assert.equal(b.juge.bloquantDebits, true);
  assert.equal(ligneBanquePerso(b).bloquant, true);
});

test('7. règles « sans facture » : seulement celles marquées pour PayPal (« Franck Dupont » n’est pas un virement entre comptes)', () => {
  const d = deps(csv(paie('05/03/2026', '10:00:00', 'Franck Dupont', '40,00'), paie('06/03/2026', '10:00:00', 'Bolt Operations OÜ', '12,50')));
  const j = jugerPaypal(d.depenses, { maintenant: MAINTENANT });
  assert.deepEqual(j.lignes.map((x) => [x.statut, x.raison]), [['à justifier', undefined], ['décidé', 'fci: Déplacement VTC (Bolt/Uber)']], 'Bolt : FCI par défaut (06/12)');
  assert.deepEqual(jugerPaypal(deps(csv(paie('07/03/2026', '10:00:00', 'Uber Eats', '18,00'))).depenses, { maintenant: MAINTENANT }).lignes.map((x) => x.raison), ['personnel']);
});

test('8. plusieurs exports : une opération vue deux fois compte une fois ; remboursement cherché dans tous les fichiers', async () => {
  const a = csv(l('08/02/2026', '08:50:43', 'Apple Services', PAIE, '-9,99', { id: 'A1' }), l('08/02/2026', '08:50:43', '', VIR, '9,99', { etat: 'En attente', id: 'A2' }), l('01/01/2026', '10:00:00', 'Marchand', PAIE, '-5,00', { id: 'A3' }));
  const b = csv(l('01/01/2026', '10:00:00', 'Marchand', PAIE, '-5,00', { id: 'A3' }), l('09/02/2026', '07:09:40', 'Apple Services', 'Remboursement de paiement', '9,99', { id: 'B1' }), l('31/12/2026', '10:00:00', 'Marchand', PAIE, '-6,00', { id: 'B2' }));
  const r = await etat([['PayPal 2026 (2026-01-01 au 2026-06-30).csv', a], ['PayPal 2026 (2026-07-01 au 2026-12-31).csv', b]]);
  assert.deepEqual(r.depenses.map((x) => x.id), ['A3', 'B2']);
  assert.deepEqual(r.annulees.map((x) => x.id), ['A1']);
  assert.equal(r.releves.length, 2);
});

test('9. fichier en panne ou décisions illisibles : dits même si un autre relevé est lu', async () => {
  const bon = csv(paie('02/01/2026', '10:00:00', 'Marchand', '12,00'), paie('20/12/2026', '10:00:00', 'Marchand', '30,00'));
  const p = await etat([[ANNEE, bon], ['PayPal 2026 bis.csv', new Error('OneDrive a répondu 500')]]);
  assert.equal(p.etat, 'lu');
  assert.match(p.erreurs[0], /bis\.csv : OneDrive a répondu 500/);
  const b = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [ca('2026-01-03', '12,00'), ca('2026-12-21', '30,00')] }), { paypal: async () => p, decisionsLmnp: async () => { throw new Error('fichier verrouillé'); }, aujourdhui: APRES });
  const t = ligneBanquePerso(b).texte;
  assert.match(t, /PayPal, fichiers non lus : PayPal 2026 bis\.csv : OneDrive a répondu 500/);
  assert.match(t, /décisions du pointage non lues \(fichier verrouillé\)/);
  const illisible = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [] }), { paypal: async () => p, decisionsLmnp: '<html>', aujourdhui: APRES });
  assert.match(ligneBanquePerso(illisible).texte, /décisions du pointage illisibles/);
});
