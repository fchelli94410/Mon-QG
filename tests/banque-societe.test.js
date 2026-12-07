// 05/12 (COL5) : les débits de FCI et Chelsy étaient déclarés « sans facture » d'office par le robot de pointage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerDebitsSociete, montantsDuNom, cleBanque } from '../api/_banque_societe.js';
import { lireEcheancier } from '../api/_rapprochement.js';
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
  // V5 fin (07/12) : « Facture SFR » sans montant dans le nom (société sans contrôles) = question avec le papier en candidat, plus « approx »
  assert.deepEqual(st, { 'Prlv Paypal Openai': 'justifié', 'Ech Pret 123 Capital': 'sans facture', 'Carte Leroy Merlin': 'à justifier', 'Prlv Sfr': 'à justifier', 'Achat Stmicroelectronics': 'sans facture' });
  const sfr = r.lignes.find((l) => l.libelle === 'Prlv Sfr');
  assert.equal(sfr.candidat, '2026-11 - Facture SFR.pdf');
  assert.match(sfr.question, /montant de ce débit n’est pas vérifié/);
  assert.equal(sfr.approx, undefined);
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

test('relevés lus par compte : un relevé illisible est dit', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const texte = 'Ancien solde créditeur au 30.06.2026 100,00\n28.07 28.07 Prlv Paypal Openai 23,00 ¨\nTotal des opérations 23,00\nNouveau solde créditeur au 31.07.2026 77,00';
  const lire = async () => ({ 512001: [{ nom: '2026-07 cc.pdf', texte }, { nom: '2026-08 cc.pdf', texte: 'rien' }], 512200: { nonLu: true, erreur: 'OneDrive a répondu 500' } });
  const lus = new Map([['d', { fichiers: [{ id: '1', ...fichiers[0] }] }]]);
  const { juge, erreurs } = await debitsSociete('t', fci, 2026, lus, {}, lire);
  assert.equal(juge.total, 1);
  assert.equal(juge.parStatut['justifié'], 1);
  assert.equal(erreurs.length, 2);
});

// 06/12 (COL5 perso) : débits des comptes perso repris du pointage LMNP, jamais jugés deux fois
const pointage = { maj: '2026-12-05T03:00:00Z', lignes: [
  { cle: 'BRED|2026-10-26|1856,00', compte: 'BRED', date: '2026-10-26', libelle: 'Prlv Dgfip Taxe Fonciere', montant: 1856, sens: 'debit', statut: 'décidé', raison: 'LMNP Saint-Maurice' },
  { cle: 'BRED|2026-11-05|820,00', compte: 'BRED', date: '2026-11-05', libelle: 'Ech Pret 0123', montant: 820, sens: 'debit', statut: 'sans facture', raison: "échéance de prêt (tableau d'amortissement)" },
  { cle: 'BRED|2026-11-06|8,00', compte: 'BRED', date: '2026-11-06', libelle: 'Cotisation Carte', montant: 8, sens: 'debit', statut: 'sans facture', raison: 'frais bancaires (le relevé suffit)' },
  { cle: 'BRED|2026-11-07|61,20', compte: 'BRED', date: '2026-11-07', libelle: 'Carte Leroy Merlin', montant: 61.2, sens: 'debit', statut: 'à justifier' },
  { cle: 'Crédit Agricole|2026-11-08|500,00', compte: 'Crédit Agricole', date: '2026-11-08', libelle: 'Vir Inst vers Franck Chelli', montant: 500, sens: 'debit', statut: 'sans facture', raison: 'virement entre tes comptes' },
  { cle: 'Crédit Agricole|2026-11-09|42,00', compte: 'Crédit Agricole', date: '2026-11-09', libelle: 'Carte Fnac', montant: 42, sens: 'debit', statut: 'décidé', raison: 'perso' },
  { cle: 'Crédit Agricole|2026-11-10|90,00', compte: 'Crédit Agricole', date: '2026-11-10', libelle: 'Carte Ikea', montant: 90, sens: 'debit', statut: 'justifié', justif: 'Courbevoie/2026-11 Ikea 90,00 €.pdf' },
  { cle: 'LCL|2026-11-10|30,00', compte: 'LCL', date: '2026-11-10', libelle: 'Prlv Sfr', montant: 30, sens: 'debit', statut: 'sans facture', raison: 'frais bancaires (le relevé suffit)' },
  { cle: 'FCI|2026-11-10|30,00', compte: 'FCI', date: '2026-11-10', libelle: 'Prlv Ovh', montant: 30, sens: 'debit', statut: 'sans facture', raison: 'compte d’une société (hors LMNP)' },
] };

test('perso : débits des comptes BRED et Crédit Agricole repris du pointage ; ce qui est LMNP reste « voir LMNP »', async () => {
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { PERSO } = await import('../api/_config.js');
  const noms = PERSO.releves.comptes.map((c) => (typeof c === 'string' ? c : c.compte)); // nom ou { compte, ouvert, ferme }
  assert.deepEqual(noms.slice(0, 2), ['BRED', 'Crédit Agricole']);
  assert.ok(!noms.includes('LCL')); // comptes des biens LMNP : pas repris
  const r = jugerDebitsPerso(pointage, PERSO.releves, MAINTENANT);
  assert.deepEqual(r.lignes.map((l) => l.libelle), ['Ech Pret 0123', 'Cotisation Carte', 'Vir Inst vers Franck Chelli', 'Carte Fnac']);
  assert.equal(r.total, 4);
  assert.deepEqual(r.parStatut, { 'justifié': 0, 'décidé': 1, 'sans facture': 3, 'à justifier': 0 });
  assert.equal(r.bloquant, false);
  // taxe foncière décidée LMNP, Leroy Merlin à justifier, Ikea justifié par un papier LMNP : comptés une fois, côté LMNP
  assert.deepEqual(r.voirLmnp, { total: 3, aJustifier: 1, enRetard: 0 }); // Leroy Merlin du 07/11 : moins de 45 jours
  const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
  const { juge, erreurs } = await debitsSociete('t', perso, 2026, new Map(), {}, async () => pointage);
  assert.equal(juge.total, 4);
  assert.equal(juge.lignes, undefined);
  assert.match(juge.consigne, /1 débit\(s\) des comptes perso à justifier dans l'outil LMNP/);
  assert.deepEqual(erreurs, []);
  // pointage pas encore déposé, ou illisible : dit, jamais « 0 débit »
  let x = await debitsSociete('t', perso, 2026, new Map(), {}, async () => null);
  assert.equal(x.juge, null);
  assert.match(x.erreurs[0], /pas encore déposé/);
  x = await debitsSociete('t', perso, 2026, new Map(), {}, async () => { throw new Error('OneDrive a répondu 500'); });
  assert.match(x.erreurs[0], /non lu \(OneDrive a répondu 500\)/);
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

test('contrat payé chaque mois : un papier de l’année couvre ses prélèvements seulement par l’échéance lue au centime, pas ceux d’une autre année', () => {
  const regles = [{ re: 'La Mondiale', compte: '646210', annuel: 'mondiale' }];
  const ops = ['2026-01-08', '2026-02-05', '2027-01-07'].map((date) => ({ compte: '512001', date, libelle: 'Prlv La Mondiale', montant: 284.36, sens: 'debit' }));
  const nom = '2026 - Attestation La Mondiale prévoyance - FCI.pdf';
  // V5 fin (07/12) : sans échéancier lu, le papier annuel ne dit pas le montant du prélèvement : question, jamais vert
  let r = jugerDebitsSociete({ operations: ops, fichiers: [{ nom }], regles });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['à justifier', 'à justifier', 'à justifier']);
  assert.equal(r.lignes[0].annuel, true);
  assert.equal(r.lignes[0].candidat, nom);
  assert.match(r.lignes[0].question, /montant de ce prélèvement n’est pas lu/);
  // échéancier lu (texte de l'attestation) : chaque prélèvement rapproché de SON échéance au centime
  const echeanciers = { [nom]: lireEcheancier('Échéancier 2026\n08/01/2026  284,36 €\n05/02/2026  284,36 €\n05/03/2026  284,36 €\nTotal 853,08 €') };
  r = jugerDebitsSociete({ operations: ops, fichiers: [{ nom }], regles, echeanciers });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'justifié', 'à justifier']);
  assert.equal(r.lignes[0].echeance, '2026-01-08');
  // un centime d'écart avec l'échéance : question
  r = jugerDebitsSociete({ operations: [{ ...ops[0], montant: 284.37 }], fichiers: [{ nom }], regles, echeanciers });
  assert.equal(r.lignes[0].statut, 'à justifier');
  // l'échéancier porté par le contrôle lu de la pièce (api/_facture_controle.js › controleDePiece) vaut aussi
  r = jugerDebitsSociete({ operations: [ops[0]], fichiers: [{ nom, id: 'x1' }], regles, controles: [{ id: 'x1', devise: 'EUR', montant_devise: 3412.32, echeancier: echeanciers[nom] }] });
  assert.equal(r.lignes[0].statut, 'justifié');
});

test('contrat permanent : la convention du bureau signée en 2013 couvre le loyer de 2026, pas un contrat daté d’après', () => {
  const regles = [{ re: 'chelli Sg.*Lyr', compte: '613200', contrat: 'convention .{0,40}bureau|contrat bureau' }];
  const op = { compte: '512001', date: '2026-01-06', libelle: 'Virement Web chelli Sg / Lyr', montant: 799, sens: 'debit' };
  // V5 fin : la convention ne dit pas le montant (pas lue) : question ; mensualité lue dans son texte (799 €) : justifié au centime
  const conv = '2013-03-01 - Convention de prêt à usage du bureau de Saint-Maurice - FCI.doc';
  assert.equal(jugerDebitsSociete({ operations: [op], fichiers: [{ nom: conv }], regles }).lignes[0].statut, 'à justifier');
  assert.equal(jugerDebitsSociete({ operations: [op], fichiers: [{ nom: conv }], regles, echeanciers: { [conv]: lireEcheancier('Loyer : mensualité de 799,00 euros payable le 5') } }).lignes[0].statut, 'justifié');
  assert.equal(jugerDebitsSociete({ operations: [op], fichiers: [{ nom: conv }], regles, echeanciers: { [conv]: lireEcheancier('mensualité de 800,00 euros') } }).lignes[0].statut, 'à justifier');
  // relecture du 07/12 (G2) : deux virements en janvier 2026 sur la convention de 2013 : le 2e est une question, jamais vert ;
  // un montant dans le nom de la convention ne justifie pas non plus
  const deux = jugerDebitsSociete({ operations: [op, { ...op, date: '2026-01-20' }], fichiers: [{ nom: conv }], regles, echeanciers: { [conv]: lireEcheancier('Loyer : mensualité de 799,00 euros payable le 5') } }).lignes;
  assert.deepEqual(deux.map((l) => l.statut), ['justifié', 'à justifier']);
  assert.equal(deux[1].candidat, conv);
  const convNom = '2013-03-01 - Convention de prêt à usage du bureau - 799,00 € - FCI.doc';
  assert.equal(jugerDebitsSociete({ operations: [op], fichiers: [{ nom: convNom }], regles }).lignes[0].statut, 'à justifier');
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
  const fid = l.find((x) => /Fideliance/.test(x.libelle)), chq = l.find((x) => /Chèque/.test(x.libelle));
  assert.equal(fid.statut, 'justifié');
  // V5 fin (07/12) : chèque = le relevé ne dit pas à qui : question avec le reçu en candidat, plus « approx »
  assert.equal(chq.statut, 'à justifier');
  assert.match(chq.question, /chèque/);
  assert.equal(chq.candidat, fichiers[1].nom);
  assert.deepEqual(montantsDuNom('2026-05 - x - 1000 € - y.pdf'), [100000]);
});

// 06/12 (COL9) : une facture pour plusieurs paiements, et l'inverse
const opx = (date, montant, libelle = 'Prlv Ovh Sas') => ({ compte: '512001', date, libelle, montant, sens: 'debit' });
const jugeG = (operations, fichiers) => jugerDebitsSociete({ operations, fichiers: fichiers.map((nom) => ({ nom })), maintenant: MAINTENANT });

test('une facture pour 2 ou 3 débits du même fournisseur (somme exacte), un fichier ne sert qu’une fois', () => {
  let r = jugeG([opx('2026-05-02', 60), opx('2026-05-10', 40), opx('2026-05-11', 15, 'Carte Boulanger')], ['2026-05-01 - Facture OVH - 100,00 €.pdf']);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'justifié', 'à justifier']);
  assert.equal(r.lignes[0].justif, '2026-05-01 - Facture OVH - 100,00 €.pdf');
  assert.equal(r.lignes[0].approx, undefined, 'V5 fin : somme exacte au centime = règle exacte, plus « approx »');
  assert.deepEqual(r.lignes[0].plusieursDebits, ['banque|512001|2026-05-02|60.00', 'banque|512001|2026-05-10|40.00']);
  r = jugeG([opx('2026-05-02', 10), opx('2026-05-10', 20), opx('2026-05-12', 30)], ['2026-05-01 - Facture OVH - 60,00 €.pdf']);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'justifié', 'justifié']);
  // autre fournisseur : rien
  assert.equal(jugeG([opx('2026-05-02', 60, 'Carte Boulanger'), opx('2026-05-03', 40, 'Carte Boulanger')], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).aJustifier.length, 2);
  // le même fichier ne justifie pas deux groupes
  assert.equal(jugeG([opx('2026-05-02', 60), opx('2026-05-03', 40), opx('2026-05-04', 60), opx('2026-05-05', 40)], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).aJustifier.length, 2);
});

test('groupes : 46 jours = trop loin ; débits à plus de 10 jours entre eux = somme par hasard', () => {
  // 1er débit à 45 jours, 2e à 46 jours de la facture
  assert.equal(jugeG([opx('2026-06-15', 60), opx('2026-06-16', 40)], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).aJustifier.length, 2);
  assert.equal(jugeG([opx('2026-06-14', 60), opx('2026-06-15', 40)], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).aJustifier.length, 0);
  assert.equal(jugeG([opx('2026-05-02', 60), opx('2026-05-13', 40)], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).aJustifier.length, 2);
  // 2 fichiers pour 1 débit : 46 jours = trop loin
  const d = { compte: '512001', date: '2026-06-16', libelle: 'Carte Amazon', montant: 75.5, sens: 'debit' };
  assert.equal(jugeG([d], ['2026-05-01 - Amazon - 50,00 €.pdf', '2026-05-01 - Amazon commande 2 - 25,50 €.pdf']).lignes[0].statut, 'à justifier');
});

test('groupes : fournisseur reconnu par mot entier, PayPal et mots courants ne suffisent pas', () => {
  const r = jugeG([opx('2026-05-02', 10.99, 'Prlv Paypal Spotify'), opx('2026-05-03', 22.99, 'Prlv Paypal Netflix')], ['2026-05-01 - Canva (reçu PayPal) - 33,98 €.pdf']);
  assert.equal(r.aJustifier.length, 2);
  // « ovh » n'est pas un mot de « Couvhaut »
  assert.equal(jugeG([opx('2026-05-02', 60), opx('2026-05-03', 40)], ['2026-05-01 - Facture Couvhaut - 100,00 €.pdf']).aJustifier.length, 2);
});

test('groupes : facture PAYEE à 10 jours au plus ; HT et TTC : seul le plus grand ; papier annuel exclu', () => {
  // payée le 01-06 : débits du 20/05 et 21/05 à plus de 10 jours du paiement
  assert.equal(jugeG([opx('2026-05-20', 60), opx('2026-05-21', 40)], ['2026-05-01 - Facture OVH PAYEE 01-06-2026 - 100,00 €.pdf']).aJustifier.length, 2);
  assert.equal(jugeG([opx('2026-05-25', 60), opx('2026-05-26', 40)], ['2026-05-01 - Facture OVH PAYEE 01-06-2026 - 100,00 €.pdf']).aJustifier.length, 0);
  // HT 100 € et TTC 120 € : 60 + 40 = HT, refusé ; 70 + 50 = TTC, accepté
  assert.equal(jugeG([opx('2026-05-02', 60), opx('2026-05-03', 40)], ['2026-05-01 - Facture OVH - 100,00 € HT - 120,00 € TTC.pdf']).aJustifier.length, 2);
  assert.equal(jugeG([opx('2026-05-02', 70), opx('2026-05-03', 50)], ['2026-05-01 - Facture OVH - 100,00 € HT - 120,00 € TTC.pdf']).aJustifier.length, 0);
  // l'attestation annuelle qui couvre le contrat ne sert pas à un groupe
  const regles = [{ re: 'Mutuelle Alan', compte: '646000', annuel: 'attestation alan' }];
  const ops2 = [opx('2026-05-02', 60, 'Prlv Mutuelle Alan'), opx('2026-05-03', 40, 'Carte Alan Boutique'), opx('2026-05-04', 60, 'Carte Alan Boutique')];
  const r = jugerDebitsSociete({ operations: ops2, fichiers: [{ nom: '2026-05-01 - Attestation Alan 2026 - 100,00 €.pdf' }], regles, maintenant: MAINTENANT });
  // V5 fin : l'attestation porte 100 €, le prélèvement 60 € : question (annuel), et elle ne sert pas aux groupes
  assert.deepEqual(r.lignes.map((l) => l.statut), ['à justifier', 'à justifier', 'à justifier']);
  assert.equal(r.lignes[0].annuel, true);
  assert.equal(r.lignes.filter((l) => l.justif).length, 0);
  // relecture du 07/12 (G2) : montant du nom = prélèvement au centime : question avec le papier en candidat (le nom n'est pas le
  // texte : il ne limite ni le nombre de prélèvements ni leur mois)
  const alan = '2026-05-01 - Attestation Alan 2026 - 100,00 €.pdf';
  const q = jugerDebitsSociete({ operations: [opx('2026-05-02', 100, 'Prlv Mutuelle Alan'), opx('2026-05-03', 100, 'Prlv Mutuelle Alan')], fichiers: [{ nom: alan }], regles, maintenant: MAINTENANT }).lignes;
  assert.deepEqual(q.map((l) => l.statut), ['à justifier', 'à justifier'], 'prélèvement en double : jamais vert');
  assert.equal(q[0].candidat, alan);
  assert.match(q[0].question, /nom du fichier/);
  // mensualité lue dans le TEXTE : vert, une fois par mois au plus ; le 2e prélèvement du mois = question (double ?)
  const lu = jugerDebitsSociete({ operations: [opx('2026-05-02', 100, 'Prlv Mutuelle Alan'), opx('2026-05-03', 100, 'Prlv Mutuelle Alan'), opx('2026-06-02', 100, 'Prlv Mutuelle Alan')], fichiers: [{ nom: alan }], regles, maintenant: MAINTENANT, echeanciers: { [alan]: lireEcheancier('Cotisation mensuelle : 100,00 €') } }).lignes;
  assert.deepEqual(lu.map((l) => l.statut), ['justifié', 'à justifier', 'justifié']);
  assert.match(lu[1].question, /double/);
  // relecture du 07/12 (M-B) : échéancier daté 01/04, 01/05, 01/06 ; débits 01/04, 30/04, 01/06 : le 30/04 prend l'échéance du
  // 01/05 (même mois que le 1er débit, mais pas un double) : tout vert, aucun « prélèvement en double »
  const datee = jugerDebitsSociete({ operations: ['2026-04-01', '2026-04-30', '2026-06-01'].map((d) => opx(d, 100, 'Prlv Mutuelle Alan')), fichiers: [{ nom: alan }], regles, maintenant: MAINTENANT, echeanciers: { [alan]: lireEcheancier('01/04/2026 100,00 €\n01/05/2026 100,00 €\n01/06/2026 100,00 €') } }).lignes;
  assert.deepEqual(datee.map((l) => l.statut), ['justifié', 'justifié', 'justifié'], JSON.stringify(datee));
  assert.deepEqual(datee.map((l) => l.echeance), ['2026-04-01', '2026-05-01', '2026-06-01']);
  assert.ok(datee.every((l) => !/double/.test(l.question || '')));
});

test('deux factures pour un débit (somme) ; un papier et son double (.pdf et .msg) ne s’additionnent pas', () => {
  const d = { compte: '512001', date: '2026-06-10', libelle: 'Carte Amazon Payments', montant: 75.5, sens: 'debit' };
  const fs = ['2026-06-08 - Amazon - 50,00 €.pdf', '2026-06-09 - Amazon - 25,50 €.pdf'];
  let r = jugeG([d], fs);
  assert.equal(r.lignes[0].statut, 'justifié');
  assert.equal(r.lignes[0].approx, undefined, 'V5 fin : somme exacte = règle exacte');
  assert.deepEqual(r.lignes[0].justifs, fs);
  r = jugeG([d, { ...d, date: '2026-06-11' }], fs);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['justifié', 'à justifier']);
  // fichiers d'un autre fournisseur : pas de rapprochement
  assert.equal(jugeG([d], ['2026-06-08 - Darty - 50,00 €.pdf', '2026-06-09 - Darty - 25,50 €.pdf']).lignes[0].statut, 'à justifier');
  // double : 2 × 37,75 € le même jour, même fournisseur = un seul papier
  assert.equal(jugeG([d], ['2026-06-08 - Amazon - 37,75 €.pdf', '2026-06-08 - Amazon - 37,75 €.msg']).lignes[0].statut, 'à justifier');
  // et le double ne justifie pas un 2e débit du même montant
  const e = { ...d, montant: 37.75 };
  assert.deepEqual(jugeG([e, { ...e, date: '2026-06-11' }], ['2026-06-08 - Amazon - 37,75 €.pdf', '2026-06-08 - Amazon - 37,75 €.msg']).lignes.map((l) => l.statut), ['justifié', 'à justifier']);
});

// 06/12 (2e relecture COL9) : mots de catégorie, noms collés, doubles par mois, HT/TTC en 1 pour 1
test('groupes : un mot de catégorie (assurance, abonnement, loyer, mois…) n’est pas un fournisseur', () => {
  assert.equal(jugeG([opx('2026-05-02', 60, 'Prlv Sepa Assurance Axa'), opx('2026-05-03', 40, 'Prlv Sepa Assurance Axa')], ['2026-05-01 - Assurance Generali - 100,00 €.pdf']).aJustifier.length, 2);
  assert.equal(jugeG([opx('2026-05-02', 75, 'Prlv Abonnement Canal')], ['2026-05-01 - Abonnement Netflix - 50,00 €.pdf', '2026-05-01 - Abonnement Spotify - 25,00 €.pdf']).aJustifier.length, 1);
  assert.equal(jugeG([opx('2026-05-02', 60, 'Prlv Edf Mai'), opx('2026-05-03', 40, 'Prlv Sfr Mai')], ['2026-05-01 - Facture mai Orange - 100,00 €.pdf']).aJustifier.length, 2);
  assert.equal(jugeG([opx('2026-05-02', 60, 'Vir Loyer Bureau'), opx('2026-05-03', 40, 'Vir Loyer Parking')], ['2026-05-01 - Loyer Appartement Nogent - 100,00 €.pdf']).aJustifier.length, 2);
  // un même vrai fournisseur pour tout le groupe : « Facture EDF SFR » ne réunit pas un débit EDF et un débit SFR
  assert.equal(jugeG([opx('2026-05-02', 60, 'Prlv Edf'), opx('2026-05-03', 40, 'Prlv Sfr')], ['2026-05-01 - Facture EDF SFR - 100,00 €.pdf']).aJustifier.length, 2);
  // un vrai fournisseur commun reste accepté
  assert.equal(jugeG([opx('2026-05-02', 60, 'Prlv Sepa Assurance Axa'), opx('2026-05-03', 40, 'Prlv Sepa Assurance Axa')], ['2026-05-01 - Assurance AXA - 100,00 €.pdf']).aJustifier.length, 0);
});

test('1 fichier pour 1 débit : nom collé ou plus long accepté (OVHcloud, GoogleWorkspace, Freemobile)', () => {
  const cas = [['Prlv Ovh Sas', '2026-05-03 - Facture OVHcloud.pdf'], ['Carte Google Workspace', '2026-05-03 - GoogleWorkspace.pdf'], ['Prlv Free Mobile', '2026-05-03 - Freemobile.pdf']];
  // V5 fin (07/12) : le nom seul ne dit pas le montant : sans contrôle lu, question avec le papier en candidat ; contrôle lu en
  // euros au montant du débit (au centime) : justifié ; autre montant lu : pas ce papier
  for (const [lib, nom] of cas) {
    const l = jugeG([opx('2026-05-02', 12.5, lib)], [nom]).lignes[0];
    assert.equal(l.statut, 'à justifier', lib);
    assert.equal(l.candidat, nom, lib);
    const lu = (m) => jugerDebitsSociete({ operations: [opx('2026-05-02', 12.5, lib)], fichiers: [{ nom, id: 'f1' }], controles: [{ id: 'f1', devise: 'EUR', montant_devise: m, infos: [], alertes: [] }], maintenant: MAINTENANT }).lignes[0];
    assert.equal(lu(12.5).statut, 'justifié', lib);
    assert.equal(lu(12.51).candidat, undefined, lib);
  }
  // un mot de catégorie seul ne suffit pas
  assert.equal(jugeG([opx('2026-05-02', 12.5, 'Prlv Assurance Axa')], ['2026-05-03 - Assurance Generali.pdf']).lignes[0].statut, 'à justifier');
});

test('double : même mois si l’un n’a pas le jour, même montant, un mot fournisseur commun = même papier', () => {
  const d = { compte: '512001', date: '2026-06-10', libelle: 'Carte Amazon', montant: 75.5, sens: 'debit' };
  assert.equal(jugeG([d], ['2026-06 - Amazon - 37,75 €.pdf', '2026-06-08 - Amazon commande - 37,75 €.msg']).lignes[0].statut, 'à justifier');
});

test('1 fichier pour 1 débit : HT et TTC dans le nom, seul le plus grand (TTC) compte', () => {
  assert.equal(jugeG([opx('2026-05-02', 100)], ['2026-05-01 - Facture OVH - 100,00 € HT - 120,00 € TTC.pdf']).lignes[0].statut, 'à justifier');
  assert.equal(jugeG([opx('2026-05-02', 120)], ['2026-05-01 - Facture OVH - 100,00 € HT - 120,00 € TTC.pdf']).lignes[0].statut, 'justifié');
});

test('perso : comptes mixtes N26, Société Générale, Trade Republic repris (« perso probable ») ; ligne sans statut = sans statut', async () => {
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { PERSO, POINTAGE } = await import('../api/_config.js');
  for (const c of ['N26', 'Société Générale', 'Trade Republic']) {
    assert.ok(PERSO.releves.comptes.some((x) => (typeof x === 'string' ? x : x.compte) === c), c);
    assert.ok(POINTAGE.comptesMixtes.test(c), c); // bien un compte mixte du pointage
  }
  const p = { lignes: [
    { cle: 'N26|2026-11-02|12,00', compte: 'N26', date: '2026-11-02', libelle: 'Uber Eats', montant: 12, sens: 'debit', statut: 'sans facture', raison: 'perso probable (compte mixte)' },
    { cle: 'BRED|2026-11-03|5,00', compte: 'BRED', date: '2026-11-03', libelle: 'Inconnu', montant: 5, sens: 'debit' },
  ] };
  const r = jugerDebitsPerso(p, PERSO.releves, MAINTENANT);
  assert.equal(r.total, 2);
  assert.equal(r.parStatut['sans facture'], 1);
  assert.equal(r.sansStatut.length, 1);
  assert.equal(r.bloquant, true);
});
