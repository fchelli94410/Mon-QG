// D101 (13/12/2026, demande de Franck « oui » 18 h 50 : fermer les dépenses LMNP 2026 « à justifier » comme un expert-comptable).
// Tests écrits AVANT le code (D65), sur les vrais cas du pointage 2026 (noms de papiers et libellés recopiés du relevé).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';
import { montantsDesFiches } from '../robots/pointage_regles.mjs';

const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });

// R1 : montant LU dans la fiche du papier (qg_pieces), quand le nom n'en porte pas
const T1 = 'LMNP26/Courbevoie/3 - Appels de fonds et charges/2026-01-01 - Appel provisions T1 2026 - L\'ADB - Courbevoie.pdf';
test('D101 R1+R2 : appel de copro sans montant dans le nom, montant lu dans la fiche au centime = justifié', () => {
  const r = pointer([d('Crédit Agricole', '2026-01-12', 153.47, 'Prlv Sdc 26 Blvd De La Paix / Appel 1 01/01/2026-31/03/2026')], [T1], {}, { montantsLus: { [T1]: 153.47 } })[0];
  assert.equal(r.statut, 'justifié');
  assert.equal(r.justif, T1);
});
test('D101 R1 : montant lu différent du débit = pas justifié', () => {
  const r = pointer([d('Crédit Agricole', '2026-01-12', 153.47, 'Prlv Sdc 26 Blvd De La Paix / Appel 1')], [T1], {}, { montantsLus: { [T1]: 150 } })[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R1 : un montant dans le nom passe avant le montant lu', () => {
  const p = 'LMNP26/Arles/2026-04-02 - Boulanger - Lampe - 50,00 € - Arles.pdf';
  const r = pointer([d('Crédit Agricole', '2026-04-03', 60, 'CARTE BOULANGER ARLES')], [p], {}, { montantsLus: { [p]: 60 } })[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R1 : montantsDesFiches garde seulement les fiches sûres, à jour, sans erreur, et les papiers sans montant dans le nom', () => {
  const fichiers = [
    { id: 'a', chemin: 'X/2026-01-01 - Appel T1 - L\'ADB.pdf', modifie: '2026-01-02T10:00:00Z' },
    { id: 'b', chemin: 'X/2026-01-01 - Appel T2.pdf', modifie: '2026-01-02T10:00:00Z' },
    { id: 'c', chemin: 'X/2026-01-01 - Appel T3.pdf', modifie: '2026-01-05T10:00:00Z' },
    { id: 'd', chemin: 'X/2026-01-01 - Facture - 12,00 €.pdf', modifie: '2026-01-02T10:00:00Z' },
    { id: 'e', chemin: 'X/2026-01-01 - Appel T4.pdf', modifie: '2026-01-02T10:00:00Z' }
  ];
  const fiches = new Map([
    ['a', { montant_centimes: 15347, confiance: 1, modifie: '2026-01-02T10:00:00Z' }],
    ['b', { montant_centimes: 15347, confiance: 0.7, modifie: '2026-01-02T10:00:00Z' }],
    ['c', { montant_centimes: 15347, confiance: 1, modifie: '2026-01-02T10:00:00Z' }], // fichier changé depuis la lecture
    ['d', { montant_centimes: 1300, confiance: 1, modifie: '2026-01-02T10:00:00Z' }],
    ['e', { montant_centimes: 15347, confiance: 1, modifie: '2026-01-02T10:00:00Z', erreur: 'illisible' }]
  ]);
  assert.deepEqual(montantsDesFiches(fichiers, fiches), { 'X/2026-01-01 - Appel T1 - L\'ADB.pdf': 153.47 });
});

// R2 : le fournisseur des réglages reconnaît le libellé ET le papier = même tiers
test('D101 R2 : syndic de Saint-Maurice (libellé « c0381 sdc 144 mal leclerc ») et papier « AF T1 - ETC Gestion » = justifié', () => {
  const p = 'LMNP26/Saint-Maurice/2026-01-15 - AF T1 2026 - ETC Gestion - 1 572,75 € - Saint-Maurice.pdf';
  const r = pointer([d('BRED', '2026-01-26', 1572.75, 'Prélèvement SEPA 2851944 / c0381 sdc 144 mal leclerc / fr55z')], [p], {})[0];
  assert.equal(r.statut, 'justifié');
});

// R3 : montant exact, papier daté au jour, 3 jours au plus, 10 € au moins, seul possible dans les deux sens
test('D101 R3 : virement Gedimat (« POUR: pnm ») avec la facture du même montant le même jour = justifié', () => {
  const p = 'LMNP26/Courbevoie/2026-03-13 - Gedimat - Placo, doublage, enduit - 626,56 € - Courbevoie.pdf';
  const r = pointer([d('Société Générale', '2026-03-13', 626.56, '000001 VIR EUROPEEN EMIS LOGITEL / POUR: pnm / 13 03 BQ 3000')], [p], {})[0];
  assert.equal(r.statut, 'justifié');
});
test('D101 R3 : écart de plus de 3 jours = reste une question', () => {
  const p = 'LMNP26/Courbevoie/2026-03-05 - Gedimat - Placo - 626,56 € - Courbevoie.pdf';
  const r = pointer([d('Société Générale', '2026-03-13', 626.56, '000001 VIR EUROPEEN EMIS LOGITEL / POUR: pnm')], [p], {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R3 : deux papiers possibles = reste une question', () => {
  const ps = ['LMNP26/Arles/2026-07-03 - Carburant Tarascon - 62,91 EUR - Arles.pdf', 'LMNP26/Arles/2026-07-04 - Peinture Tarascon - 62,91 EUR - Arles.pdf'];
  const r = pointer([d('Société Générale', '2026-07-06', 62.91, 'CARTE X6649 03/07 ITAM')], ps, {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R3 : moins de 10 € = reste une question', () => {
  const p = 'LMNP26/Arles/2026-07-03 - Carburant Tarascon - 6,91 EUR - Arles.pdf';
  const r = pointer([d('Société Générale', '2026-07-03', 6.91, 'CARTE X6649 03/07 ITAM')], [p], {})[0];
  assert.notEqual(r.statut, 'justifié');
});

// R4 : prélèvement qui cite la référence de la facture (« Facture R260440637 ») : solde de cette facture, au plus son montant
const OHM = 'LMNP26/Courbevoie/2026-04 - Ohm Energie facture electricite R260440637 - 152,21 EUR - Courbevoie.pdf';
test('D101 R4 : prélèvement « Facture R… » plus petit que la facture qui porte la référence = justifié (solde)', () => {
  const r = pointer([d('Crédit Agricole', '2026-05-15', 99.14, 'Prlv Ohm Energie / Prelevement Facture R260440637 du28-04-20')], [OHM], {})[0];
  assert.equal(r.statut, 'justifié');
  assert.match(r.raison, /R260440637/);
});
test('D101 R4 : prélèvement plus grand que la facture = question', () => {
  const r = pointer([d('Crédit Agricole', '2026-05-15', 199.14, 'Prlv Ohm Energie / Prelevement Facture R260440637')], [OHM], {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R4 : un avoir n’est jamais le justificatif', () => {
  const p = 'LMNP26/Arles/2026-08 - Ohm Energie avoir electricite R260989950 - -12,00 EUR - Arles.pdf';
  const r = pointer([d('bunq Arles', '2026-09-17', 5.49, 'Ohm Energie Prelevement facture R260989950 du')], [p], {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R1+R4 : facture qui porte la référence, montant lu dans la fiche au centime = justifié', () => {
  const p = 'LMNP26/Arles/2026-11 - Électricité OHM (R261340988) - Arles.pdf';
  const r = pointer([d('bunq Arles', '2026-12-10', 75.11, 'Ohm Energie Prelevement Facture R261340988 du')], [p], {}, { montantsLus: { [p]: 75.11 } })[0];
  assert.equal(r.statut, 'justifié');
});

// R5 : tickets groupés : un papier (« 3 tickets … 33,13 € ») pour plusieurs paiements carte dont la somme tombe au centime
const B3 = 'LMNP26/Courbevoie/2026-03-09 - Bricorama - 3 tickets pince, mécanisme, piles - 33,13 € - Courbevoie.pdf';
const B4 = 'LMNP26/Courbevoie/2026-03-21 - Bricorama - 4 tickets plinthes, colle, abrasif - 61,62 € - Courbevoie.pdf';
const SG = (date, m, j) => d('Société Générale', date, m, `CARTE X2204 ${j} BRICORAMA COURBE`);
const BRICO = [SG('2026-03-10', 6.69, '09/03'), SG('2026-03-10', 8.45, '09/03'), SG('2026-03-10', 17.99, '09/03'), SG('2026-03-17', 3.2, '16/03'), SG('2026-03-17', 44.34, '16/03'),
  SG('2026-03-23', 5.99, '21/03'), SG('2026-03-23', 16.39, '21/03'), SG('2026-03-23', 17.34, '21/03'), SG('2026-03-23', 21.9, '21/03')];
test('D101 R5 : 3 tickets Bricorama 33,13 € = 6,69 + 8,45 + 17,99 et 4 tickets 61,62 € = 5,99 + 16,39 + 17,34 + 21,90', () => {
  const r = pointer(BRICO, [B3, B4], {});
  const st = (m) => r.find((x) => x.montant === m);
  for (const m of [6.69, 8.45, 17.99]) { assert.equal(st(m).statut, 'justifié', String(m)); assert.equal(st(m).justif, B3); assert.equal(st(m).plusieursDebits.length, 3); }
  for (const m of [5.99, 16.39, 17.34, 21.9]) { assert.equal(st(m).statut, 'justifié', String(m)); assert.equal(st(m).justif, B4); }
  for (const m of [3.2, 44.34]) assert.notEqual(st(m).statut, 'justifié', String(m));
});
test('D101 R5 : deux groupes qui tombent juste = question, on ne choisit pas', () => {
  const p = 'LMNP26/Courbevoie/2026-03-09 - Bricorama - 2 tickets - 20,00 € - Courbevoie.pdf';
  const r = pointer([SG('2026-03-10', 10, '09/03'), SG('2026-03-10', 10, '09/03'), SG('2026-03-11', 10, '10/03')], [p], {});
  assert.ok(r.every((x) => x.statut !== 'justifié'));
});
test('D101 R5 : achats en ligne (Amazon) jamais justifiés par une somme', () => {
  const p = 'LMNP26/Arles/2026-03-28 - Amazon - Oreillers 65x65 lot n°2 - 14,30 € - Arles.pdf';
  const r = pointer([d('Société Générale', '2026-03-24', 6.3, 'CARTE X2204 23/03 AMAZON PAYMENTS'), d('Société Générale', '2026-03-31', 8, 'CARTE X2204 29/03 AMAZON PAYMENTS')], [p], {});
  assert.ok(r.every((x) => x.statut !== 'justifié'));
});

// R6 : échéancier dont le nom dit « X € par mois » : chaque prélèvement de X € à partir de sa date, un par mois
const ECH = 'LMNP26/Saint-Maurice/2026-08-29 - OHM Énergie - Échéancier électricité 47,91 € par mois - Saint-Maurice.pdf';
const BO = (date) => d('BRED', date, 47.91, 'Prélèvement SEPA 3016010 / ohm energie / echeancier electric');
test('D101 R6 : échéancier « 47,91 € par mois » : octobre et novembre justifiés, août (avant l’échéancier) non', () => {
  const r = pointer([BO('2026-08-05'), BO('2026-10-06'), BO('2026-11-05')], [ECH], {});
  assert.equal(r.find((x) => x.date === '2026-10-06').statut, 'justifié');
  assert.equal(r.find((x) => x.date === '2026-11-05').statut, 'justifié');
  assert.notEqual(r.find((x) => x.date === '2026-08-05').statut, 'justifié');
});
test('D101 R6 : deux prélèvements le même mois = le 2e n’est pas justifié', () => {
  const r = pointer([BO('2026-10-06'), BO('2026-10-20')], [ECH], {});
  assert.equal(r.filter((x) => x.statut === 'justifié').length, 1);
});

// R7 : assurance annuelle payée par mois : avis annuel (total dans le nom), prélèvements de total/12 à 1 % près, cumul au plus le total
const PNO = 'LMNP26/Le Havre/2026-06-08 - Pacifica LCL - Assurance PNO 2026-2027 - 202,49 € - Le Havre.pdf';
const L = (date, m) => d('LCL', date, m, 'PRLV SEPA ASSURANCE LCL / LIBELLE:LCL ASSURANCE HABITATION -');
test('D101 R7 : PNO 202,49 € par an payée 16,92 € puis 16,87 € par mois = justifiés', () => {
  const r = pointer([L('2026-06-08', 16.92), L('2026-07-08', 16.87), L('2026-08-10', 16.87)], [PNO], {});
  assert.ok(r.every((x) => x.statut === 'justifié'), JSON.stringify(r.map((x) => x.statut)));
  assert.match(r[0].raison, /202,49/);
});
test('D101 R7 : prélèvement avant l’avis ou hors de 1 % = pas justifié par cet avis', () => {
  const r = pointer([L('2026-03-09', 15.88), L('2026-06-08', 18.5)], [PNO], {});
  assert.ok(r.every((x) => x.statut !== 'justifié'));
});
test('D101 R7 : cumul plus grand que le total annuel = le prélèvement en trop n’est pas justifié', () => {
  const ls = []; for (let m = 6; m <= 12; m++) ls.push(L(`2026-${String(m).padStart(2, '0')}-08`, 16.87)), ls.push(L(`2026-${String(m).padStart(2, '0')}-20`, 16.87));
  const r = pointer(ls, [PNO], {});
  assert.equal(r.filter((x) => x.statut === 'justifié').length, 12);
});
test('D101 R7 : papier sans période annuelle (pas « 2026-2027 » ni « annuel ») = pas cette règle', () => {
  const p = 'LMNP26/Le Havre/2026-06-08 - Pacifica LCL - Assurance PNO - 202,49 € - Le Havre.pdf';
  const r = pointer([L('2026-07-08', 16.87)], [p], {});
  assert.notEqual(r[0].statut, 'justifié');
});
test('D101 R2 : même enseigne connue dans le libellé et le papier (« PAYPAL *COFFEEWEBST » / « Coffee Webstore ») = justifié', () => {
  const p = 'LMNP26/Arles/2026-09-17 - Coffee Webstore - Dosettes Tassimo - 59,71 € - Arles.pdf';
  const r = pointer([d('bunq Arles', '2026-09-17', 59.71, 'PAYPAL *COFFEEWEBST PAYPAL *COFFEEWEBST BEYNOST, FR')], [p], {})[0];
  assert.equal(r.statut, 'justifié');
});
test('D101 R3 : libellé d’un fournisseur connu (EDF) et papier nommé par sa nature = reste une question (V5 fin)', () => {
  const r = pointer([d('Crédit Agricole', '2026-03-12', 45.3, 'PRLV SEPA EDF')], ['LMNP26/Arles/2026-03-12 Electricité 45,30 € - Arles.pdf'], {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 R7 : une attestation d’assurance n’est pas l’avis de cotisation', () => {
  const p = 'LMNP26/Le Havre/2026-06-08 - Pacifica LCL - Attestation PNO 2026-2027 - 202,49 € - Le Havre.pdf';
  assert.notEqual(pointer([L('2026-07-08', 16.87)], [p], {})[0].statut, 'justifié');
});
// Relecture D101 (2e agent) : cas qui ne doivent PAS être justifiés
test('relecture D101 G1 : papier d’un autre fournisseur connu (AXA) pour un prélèvement « assurance LCL » = refusé', () => {
  const p = 'LMNP26/Le Havre/2026-06-08 - AXA - Avis PNO - 420,00 € - Le Havre.pdf';
  assert.notEqual(pointer([L('2026-06-10', 420)], [p], {})[0].statut, 'justifié');
});
test('relecture D101 G2 : facture annuelle de régularisation d’énergie = jamais des mensualités', () => {
  const p = 'LMNP26/Arles/2026-03-02 - EDF - Facture annuelle de régularisation 2025-2026 - 840,00 € - Arles.pdf';
  const r = pointer([d('Crédit Agricole', '2026-04-05', 70, 'PRLV SEPA EDF ECHEANCE')], [p], {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('relecture D101 G3 : échéancier « par mois » : deux prélèvements fin août = un seul justifié', () => {
  const r = pointer([BO('2026-08-30'), BO('2026-08-31')], [ECH], {});
  assert.equal(r.filter((x) => x.statut === 'justifié').length, 1);
});
test('relecture D101 G4 : ticket Leroy Merlin ne justifie pas des paiements Castorama', () => {
  const p = 'LMNP26/Courbevoie/2026-03-09 - Leroy Merlin - 3 tickets - 33,13 € - Courbevoie.pdf';
  const c = (m) => d('Société Générale', '2026-03-10', m, 'CARTE X2204 09/03 CASTORAMA COURBE');
  assert.ok(pointer([c(6.69), c(8.45), c(17.99)], [p], {}).every((x) => x.statut !== 'justifié'));
});
test('relecture D101 M5 : deux avis annuels possibles = pas de choix', () => {
  const ps = [PNO, 'LMNP26/Le Havre/2026-06-09 - Pacifica LCL - Assurance PNO 2026-2027 - 202,49 € - Le Havre (2).pdf'];
  assert.notEqual(pointer([L('2026-07-08', 16.87)], ps, {})[0].statut, 'justifié');
});
test('relecture D101 M6 : prélèvement PayPal sans marchand et papier d’un marchand inconnu = reste une question', () => {
  const p = 'LMNP26/Arles/2026-04-02 - Boutique Machin - Lampe - 59,71 € - Arles.pdf';
  const r = pointer([d('Crédit Agricole', '2026-04-03', 59.71, 'Prlv Paypal Europe S.a.r.l. et Cie S. / 1047627745605/PAYPAL')], [p], {})[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D101 suite : motif de virement qui cite la ville du bien (« mareriel courbevoie ») : Gedimat au centime le même jour = justifié', () => {
  const p = '116-Comptabilité & Fiscalité LMNP/LMNP26/Courbevoie/2026-03-13 - Gedimat - Placo, doublage, enduit - 626,56 € - Courbevoie.pdf';
  const r = pointer([d('Société Générale', '2026-03-13', 626.56, '000001 VIR EUROPEEN EMIS LOGITEL / POUR: pnm / 13 03 BQ 3000403130 / MOTIF: mareriel courbevoie / CHEZ: BNPAFRPP')], [p], {})[0];
  assert.equal(r.statut, 'justifié');
});
test('D101 suite : échéancier « par mois du 2026-04 au 2027-03 » : avril à août justifiés, février non', () => {
  const p = 'LMNP26/Saint-Maurice/2026-08-29 - OHM Energie - Echeancier electricite 47,91 € par mois du 2026-04 au 2027-03 - Saint-Maurice.pdf';
  const ca = (date) => d('Crédit Agricole', date, 47.91, 'Prlv Ohm Energie / Echeancier Electricite Ohm Energie');
  const r = pointer([ca('2026-02-19'), ca('2026-04-08'), ca('2026-07-07'), BO('2026-08-05')], [p], {});
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'justifié', 'justifié', 'justifié']);
});
test('relecture D101 suite : sous-dossier au nom du tiers ou autre bénéficiaire : la règle V4 tient', () => {
  const p1 = 'LMNP26/Le Havre/Syndic/2026-02-01 - Syndic Le Havre - Appel de fonds - 300,00 EUR - Le Havre.pdf';
  assert.notEqual(pointer([d('LCL', '2026-02-03', 300, 'VIR SYNDIC COPRO LE HAVRE')], [p1], {})[0].statut, 'justifié');
  const p2 = 'LMNP26/Le Havre/2026-02-01 - Syndic Le Havre - Appel de fonds - 300,00 EUR - Le Havre.pdf';
  assert.notEqual(pointer([d('LCL', '2026-02-03', 300, 'VIR DUPONT LE HAVRE')], [p2], {})[0].statut, 'justifié');
});
test('relecture D101 suite : période d’échéancier invalide (mois 00, inversée, trop longue) ignorée ; période d’un dossier jamais prise', () => {
  for (const per of ['du 2026-00 au 2026-12', 'du 2027-03 au 2026-04', 'du 2020-01 au 2030-12']) {
    const p = `LMNP26/Saint-Maurice/2026-08-29 - OHM Energie - Echeancier electricite 47,91 € par mois ${per} - Saint-Maurice.pdf`;
    assert.notEqual(pointer([BO('2026-01-05')], [p], {})[0].statut, 'justifié', per);
  }
  const p = 'LMNP26/Saint-Maurice du 2026-01 au 2026-12/2026-08-29 - OHM Energie - Echeancier electricite 47,91 € par mois - Saint-Maurice.pdf';
  assert.notEqual(pointer([BO('2026-05-05')], [p], {})[0].statut, 'justifié');
});
test('relecture D101 suite : échéancier lu par son texte : la période du nom borne aussi', () => {
  const p = 'LMNP26/Saint-Maurice/2026-08-29 - OHM Energie - Echeancier electricite 47,91 € par mois du 2026-04 au 2027-03 - Saint-Maurice.pdf';
  const r = pointer([BO('2026-05-05'), BO('2027-06-05')], [p], {}, { echeanciers: { [p]: { echeances: [], mensualite: 4791 } } });
  assert.deepEqual(r.map((x) => x.statut === 'justifié'), [true, false]);
});
