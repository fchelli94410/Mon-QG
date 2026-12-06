// 05/12 (COL5) : les débits de FCI et Chelsy étaient déclarés « sans facture » d'office par le robot de pointage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerDebitsSociete, montantsDuNom, cleBanque } from '../api/_banque_societe.js';
import { debitsSociete, decisionGestionValide, SOCIETES } from '../api/_gestion.js';
import { aTrancherGestion } from '../api/_garde.js';

const MAINTENANT = Date.parse('2026-12-05T12:00:00Z');
const ops = [
  { compte: '512001', date: '2026-07-28', libelle: 'Prlv Paypal Openai', montant: 23, sens: 'debit' },
  { compte: '512001', date: '2026-07-05', libelle: 'Ech Pret 123 Capital', montant: 800, sens: 'debit' },
  { compte: '512001', date: '2026-03-10', libelle: 'Carte Leroy Merlin', montant: 61.2, sens: 'debit' },
  { compte: '512001', date: '2026-11-20', libelle: 'Prlv Sfr', montant: 30, sens: 'debit' },
  { compte: '512001', date: '2026-10-02', libelle: 'Coupons Stmicro', montant: 8.07, sens: 'credit' },
  { compte: '512300', date: '2026-04-02', libelle: 'Achat Stmicroelectronics', montant: 500, sens: 'debit' },
];
const fichiers = [{ nom: '2026-07-27 - OpenAI - ChatGPT (reçu PayPal) - 23,00 € - FCI.msg' }, { nom: '2026-11 - Facture SFR.pdf' }];
const regles = [{ re: 'Ech Pr[êe]t', compte: '164100', piece: false, raison: "échéance de prêt : le tableau d'amortissement fait foi" }, { re: '^Achat Stmicro', compte: '503128', comptes: ['512300'], piece: false, raison: "avis d'opéré" }];

test('chaque débit d’une société a un statut : papier par montant, par fournisseur, règle sans facture, à justifier', () => {
  const r = jugerDebitsSociete({ operations: ops, fichiers, regles, maintenant: MAINTENANT });
  const st = Object.fromEntries(r.lignes.map((l) => [l.libelle, l.statut]));
  assert.deepEqual(st, { 'Prlv Paypal Openai': 'justifié', 'Ech Pret 123 Capital': 'sans facture', 'Carte Leroy Merlin': 'à justifier', 'Prlv Sfr': 'justifié', 'Achat Stmicroelectronics': 'sans facture' });
  assert.equal(r.total, 5); // le coupon (crédit) n'est pas jugé ici (COL12)
  assert.equal(r.bloquant, true); // Leroy Merlin à justifier depuis plus de 45 jours
  assert.equal(r.aJustifier[0].cle, 'banque|512001|2026-03-10|61.20');
});

test('règle propre à un compte : ne s’applique pas aux autres comptes ; décision écrite = décidé', () => {
  const autre = [{ ...ops[5], compte: '512001' }];
  assert.equal(jugerDebitsSociete({ operations: autre, fichiers: [], regles }).lignes[0].statut, 'à justifier');
  const r = jugerDebitsSociete({ operations: [ops[2]], fichiers: [], regles, decisions: { [cleBanque(ops[2])]: 'sans facture : achat perso remboursé' } });
  assert.equal(r.lignes[0].statut, 'décidé');
  assert.equal(r.bloquant, false);
});

test('un fichier ne justifie qu’un débit, et seulement à 45 jours au plus', () => {
  const deux = [ops[0], { ...ops[0], date: '2026-07-29' }, { ...ops[0], date: '2026-12-01' }];
  const r = jugerDebitsSociete({ operations: deux, fichiers: [fichiers[0]], maintenant: MAINTENANT });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'à justifier', 'à justifier']);
});

test('montants lus dans les noms de fichiers', () => {
  assert.deepEqual(montantsDuNom('2026-01 - x - 1 234,56 € - 23.00€ - 7,5 €'), [123456, 2300]);
  assert.deepEqual(montantsDuNom('Facture 2026-07-27.pdf'), []);
});

test('décision banque| acceptée pour FCI et Chelsy seulement, avec une raison', () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci'), perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
  assert.equal(decisionGestionValide('banque|512001|2026-03-10|61.20', 'sans facture : perso', fci), true);
  assert.equal(decisionGestionValide('banque|512001|2026-03-10|61.20', 'x', fci), false);
  assert.equal(decisionGestionValide('banque|512001|2026-03-10|61.20', 'sans facture : perso', perso), false);
});

test('relevés lus par compte : un relevé illisible est dit ; perso n’a pas de débits jugés ici', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const texte = 'Ancien solde créditeur au 30.06.2026 100,00\n28.07 28.07 Prlv Paypal Openai 23,00 ¨\nTotal des opérations 23,00\nNouveau solde créditeur au 31.07.2026 77,00';
  const lire = async () => ({ 512001: [{ nom: '2026-07 cc.pdf', texte }, { nom: '2026-08 cc.pdf', texte: 'rien' }], 512200: { nonLu: true, erreur: 'OneDrive a répondu 500' } });
  const lus = new Map([['d', { fichiers: [{ id: '1', ...fichiers[0] }] }]]);
  const { juge, erreurs } = await debitsSociete('t', fci, 2026, lus, {}, lire);
  assert.equal(juge.total, 1);
  assert.equal(juge.parStatut['justifié'], 1);
  assert.equal(erreurs.length, 2);
  const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
  assert.equal((await debitsSociete('t', perso, 2026, lus, {}, lire)).juge, null);
});

test('nuit : les débits à justifier d’une société deviennent un point à trancher', () => {
  const l = aTrancherGestion([{ nom: 'FCI', groupes: [], banque: { aJustifier: [{ date: '2026-03-10', libelle: 'Carte Leroy Merlin', montant: 61.2 }] } }]);
  assert.deepEqual(l, ['FCI · banque : 1 débit à justifier (10/03/2026 Carte Leroy Merlin 61.2 €)']);
});

test('relevé du compte excédent : « Intérêts De L’année » est un crédit (relevé de novembre 2026 illisible avant)', async () => {
  const { lireReleveCA } = await import('../api/_releves.js');
  const r = lireReleveCA("Ancien solde créditeur au 31.10.2026 500,44\n05.11 01.11 Intérêts De L'année 65055498193 90,77 ¨\nTotal des opérations 90,77\nNouveau solde créditeur au 30.11.2026 591,21", { an: 2026 });
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.operations[0].sens, 'credit');
});

test('contrat payé chaque mois : un papier de l’année couvre tous ses prélèvements, pas ceux d’une autre année', () => {
  const regles = [{ re: 'La Mondiale', compte: '646210', annuel: 'mondiale' }];
  const ops = ['2026-01-08', '2026-02-05', '2027-01-07'].map((date) => ({ compte: '512001', date, libelle: 'Prlv La Mondiale', montant: 284.36, sens: 'debit' }));
  const r = jugerDebitsSociete({ operations: ops, fichiers: [{ nom: '2026 - Attestation La Mondiale prévoyance - FCI.pdf' }], regles });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'justifié', 'à justifier']);
  assert.equal(r.lignes[0].annuel, true);
});

test('contrat permanent : la convention du bureau signée en 2013 couvre le loyer de 2026, pas un contrat daté d’après', () => {
  const regles = [{ re: 'chelli Sg.*Lyr', compte: '613200', contrat: 'convention .{0,40}bureau|contrat bureau' }];
  const op = { compte: '512001', date: '2026-01-06', libelle: 'Virement Web chelli Sg / Lyr', montant: 799, sens: 'debit' };
  assert.equal(jugerDebitsSociete({ operations: [op], fichiers: [{ nom: '2013-03-01 - Convention de prêt à usage du bureau de Saint-Maurice - FCI.doc' }], regles }).lignes[0].statut, 'justifié');
  assert.equal(jugerDebitsSociete({ operations: [op], fichiers: [{ nom: '2027-01-01 - Contrat bureau et parking - FCI.docx' }], regles }).lignes[0].statut, 'à justifier');
});

test('facture payée bien après sa date (« PAYEE 27-10-2026 ») et reçu de don en montant rond', () => {
  const ops = [
    { date: '2026-10-27', libelle: 'Virement Vir Inst vers Fideliance Serris', montant: 679.2, sens: 'debit' },
    { date: '2026-01-12', libelle: 'Chèque 3728878', montant: 1000, sens: 'debit' },
  ];
  const fichiers = [
    { nom: '2026-06-10 - Facture Fideliance 00403332 (AG 2025) - 679,20 EUR - PAYEE 27-10-2026 - Chelsy Invest.pdf' },
    { nom: '2025-12-23 - Reçu fiscal don 1000 € association Saint-Amour - Chelsy Invest.pdf' },
  ];
  const l = jugerDebitsSociete({ operations: ops, fichiers, maintenant: Date.parse('2026-12-06') }).lignes;
  assert.equal(l[0].statut, 'justifié');
  assert.equal(l[1].statut, 'justifié');
  assert.deepEqual(montantsDuNom('2026-05 - x - 1000 € - y.pdf'), [100000]);
});

// 06/12 (COL9) : une facture pour plusieurs paiements, et l'inverse
test('une facture pour 2 ou 3 débits du même fournisseur (somme), à 45 jours au plus, un fichier ne sert qu’une fois', () => {
  const o = (date, montant, libelle = 'Prlv Ovh Sas') => ({ compte: '512001', date, libelle, montant, sens: 'debit' });
  const deux = [o('2026-05-02', 60), o('2026-05-20', 40), o('2026-05-21', 15, 'Carte Boulanger')];
  let r = jugerDebitsSociete({ operations: deux, fichiers: [{ nom: '2026-05-01 - Facture OVH - 100,00 €.pdf' }], maintenant: MAINTENANT });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'justifié', 'à justifier']);
  assert.equal(r.lignes[0].justif, '2026-05-01 - Facture OVH - 100,00 €.pdf');
  assert.deepEqual(r.lignes[0].plusieursDebits, ['banque|512001|2026-05-02|60.00', 'banque|512001|2026-05-20|40.00']);
  const trois = [o('2026-05-02', 10), o('2026-05-10', 20), o('2026-05-12', 30)];
  r = jugerDebitsSociete({ operations: trois, fichiers: [{ nom: '2026-05-01 - Facture OVH - 60,00 €.pdf' }], maintenant: MAINTENANT });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'justifié', 'justifié']);
  // sans mot commun (autre fournisseur) ou trop loin : rien
  r = jugerDebitsSociete({ operations: [o('2026-05-02', 60, 'Carte Boulanger'), o('2026-05-20', 40, 'Carte Boulanger')], fichiers: [{ nom: '2026-05-01 - Facture OVH - 100,00 €.pdf' }], maintenant: MAINTENANT });
  assert.equal(r.aJustifier.length, 2);
  r = jugerDebitsSociete({ operations: [o('2026-05-02', 60), o('2026-08-20', 40)], fichiers: [{ nom: '2026-05-01 - Facture OVH - 100,00 €.pdf' }], maintenant: MAINTENANT });
  assert.equal(r.aJustifier.length, 2);
  // le même fichier ne justifie pas deux groupes
  const quatre = [o('2026-05-02', 60), o('2026-05-03', 40), o('2026-05-04', 60), o('2026-05-05', 40)];
  r = jugerDebitsSociete({ operations: quatre, fichiers: [{ nom: '2026-05-01 - Facture OVH - 100,00 €.pdf' }], maintenant: MAINTENANT });
  assert.equal(r.aJustifier.length, 2);
});

test('deux factures pour un débit (somme), un fichier ne sert qu’une fois', () => {
  const d = { compte: '512001', date: '2026-06-10', libelle: 'Carte Amazon Payments', montant: 75.5, sens: 'debit' };
  const fs = [{ nom: '2026-06-08 - Amazon - 50,00 €.pdf' }, { nom: '2026-06-09 - Amazon - 25,50 €.pdf' }];
  let r = jugerDebitsSociete({ operations: [d], fichiers: fs, maintenant: MAINTENANT });
  assert.equal(r.lignes[0].statut, 'justifié');
  assert.deepEqual(r.lignes[0].justifs, fs.map((f) => f.nom));
  r = jugerDebitsSociete({ operations: [d, { ...d, date: '2026-06-11' }], fichiers: fs, maintenant: MAINTENANT });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'à justifier']);
  // fichiers d'un autre fournisseur : pas de rapprochement
  r = jugerDebitsSociete({ operations: [d], fichiers: [{ nom: '2026-06-08 - Darty - 50,00 €.pdf' }, { nom: '2026-06-09 - Darty - 25,50 €.pdf' }], maintenant: MAINTENANT });
  assert.equal(r.lignes[0].statut, 'à justifier');
});
