// V5 fin (07/12/2026) : plus aucun rapprochement « approx ». Les cas propres à chaque outil sont testés dans
// tests/rapprochement-strict.test.js, tests/pointage.mjs, tests/banque-lmnp-plusieurs.test.js, tests/banque-societe.test.js,
// tests/depenses.test.js et tests/col21-devise-pointage.test.js ; ici : la lecture des échéanciers (choix des papiers, bornes,
// contrôle des pièces des sociétés), l'attestation d'artisan à somme exacte, et l'absence de tout « approx » dans les résultats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { echeanciersLus } from '../api/_echeanciers.js';
import { controleDePiece } from '../api/_facture_controle.js';
import { echeanceExacte, registrePieces, lireEcheancier } from '../api/_rapprochement.js';
import { pointer } from '../robots/pointage.mjs';
import { jugerDebitsSociete } from '../api/_banque_societe.js';
import { ventiler } from '../robots/depenses.mjs';

const op = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'debit' });

test('échéanciers LMNP : seuls les contrats, échéanciers et mensualisations de l’année sont lus ; illisible ou sans échéance = pas gardé', async () => {
  const fichiers = [
    { nom: '2026-01-05 - EDF echeancier - Arles.pdf', dossier: 'LMNP/LMNP26/Arles' },
    { nom: '2026-03-01 - Pacifica contrat pno - Arles.pdf', dossier: 'LMNP/LMNP26/Arles' },
    { nom: '2026-03-19 - EDF facture - 227,41 € - Arles.pdf', dossier: 'LMNP/LMNP26/Arles' },
    { nom: '2019-05-01 - Contrat de bail - Arles.pdf', dossier: 'LMNP/Archive' },
    { nom: '2026-02-01 - Ohm mensualisation - Arles.pdf', dossier: 'LMNP/LMNP26/Arles' }
  ];
  const lus = [];
  const lire = async (f) => {
    lus.push(f.nom);
    if (/Ohm/.test(f.nom)) throw new Error('PDF illisible');
    return { texte: /EDF/.test(f.nom) ? '05/01/2026 190,00 €\n05/02/2026 190,00 €' : 'Conditions générales, sans montant' };
  };
  const r = await echeanciersLus(fichiers, (f) => `${f.dossier}/${f.nom}`, lire, { an: 2026 });
  assert.deepEqual(lus.sort(), ['2026-01-05 - EDF echeancier - Arles.pdf', '2026-02-01 - Ohm mensualisation - Arles.pdf', '2026-03-01 - Pacifica contrat pno - Arles.pdf'], 'ni la facture, ni le bail de 2019');
  assert.deepEqual(Object.keys(r.echeanciers), ['LMNP/LMNP26/Arles/2026-01-05 - EDF echeancier - Arles.pdf']);
  assert.equal(r.echeanciers['LMNP/LMNP26/Arles/2026-01-05 - EDF echeancier - Arles.pdf'].echeances.length, 2);
  assert.deepEqual(r.nonLus.sort(), ['2026-02-01 - Ohm mensualisation - Arles.pdf', '2026-03-01 - Pacifica contrat pno - Arles.pdf']);
  // lecture trop longue : coupée, rien d'inventé
  const lent = await echeanciersLus([fichiers[0]], (f) => f.nom, () => new Promise(() => {}), { an: 2026, ms: 20 });
  assert.deepEqual(lent.echeanciers, {});
});

test('contrôle des pièces des sociétés : un contrat ou une attestation porte son échéancier lu ; une facture non', () => {
  const texte = 'Attestation La Mondiale\nCotisation mensuelle : 284,36 €\n08/01/2026 284,36 €';
  const c = controleDePiece({ id: 'a', nom: '2026 - Attestation La Mondiale - FCI.pdf', bien: 'fci' }, texte);
  assert.equal(c.echeancier.mensualite, 28436);
  assert.equal(c.echeancier.echeances[0].date, '2026-01-08');
  assert.equal(controleDePiece({ id: 'b', nom: '2026-01-08 - Facture OVH - FCI.pdf', bien: 'fci' }, texte).echeancier, undefined);
});

test('échéance exacte : au centime, dans la fenêtre « prélèvement » de sa date, une seule fois', () => {
  const e = lireEcheancier('12/03/2026 190,00 €');
  const reg = registrePieces();
  assert.equal(echeanceExacte(e, { date: '2026-03-12', montant: 190.01 }, 'p', reg), null, '1 centime');
  assert.equal(echeanceExacte(e, { date: '2026-04-20', montant: 190 }, 'p', reg), null, '39 jours après : hors fenêtre');
  assert.equal(echeanceExacte(e, { date: '2026-03-08', montant: 190 }, 'p', reg), null, '4 jours avant : hors fenêtre');
  assert.deepEqual(echeanceExacte(e, { date: '2026-03-12', montant: 190 }, 'p', reg), { cle: 'p#0', date: '2026-03-12', centimes: 19000 });
  assert.equal(echeanceExacte(e, { date: '2026-03-13', montant: 190 }, 'p', reg), null, 'échéance déjà prise');
});

test('attestation d’artisan : plusieurs virements seulement si leur somme est exacte ; sinon question avec les montants', () => {
  const att = (m) => [`LMNP26/Arles/2026-02-01 - Attestation Bidjad Bendjeddou - ${m} - Arles.pdf`];
  const v = (date, montant) => op('bunq Arles', date, montant, 'VIR SEPA POUR: BIDJAD BENDJEDDOU');
  let r = pointer([v('2026-02-10', 100), v('2026-03-01', 70)], att('170,00 €'), {});
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié'], '100 + 70 = 170 au centime');
  assert.deepEqual(r[0].plusieursDebits, r[1].plusieursDebits);
  // 3e virement : la somme 100 + 70 vaut l'attestation, le 3e reste une question (plus jamais « dans la limite du total »)
  r = pointer([v('2026-02-10', 100), v('2026-03-01', 70), v('2026-03-15', 30)], att('170,00 €'), {});
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié', 'à justifier']);
  assert.match(r[2].question, /pas la somme exacte/);
  // somme différente d'un centime : rien de justifié
  r = pointer([v('2026-02-10', 100), v('2026-03-01', 69.99)], att('170,00 €'), {});
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier']);
  assert.match(r[0].question, /ces 2 virements font 169,99 €/);
  // attestation sans montant dans son nom : question, jamais justifiée
  r = pointer([v('2026-02-10', 100), v('2026-03-01', 70)], ['LMNP26/Arles/2026-02-01 - Attestation Bidjad Bendjeddou - Arles.pdf'], {});
  assert.ok(r.every((x) => x.statut === 'à justifier' && /sans montant/.test(x.question)), JSON.stringify(r));
  // relecture du 07/12 (M1) : plusieurs groupes tombent juste (100 + 70 ou 70 + 100 sur 3 virements) : question, on ne choisit pas
  r = pointer([v('2026-02-10', 100), v('2026-03-01', 70), v('2026-03-15', 100)], att('170,00 €'), {});
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier', 'à justifier']);
  assert.match(r[0].question, /plusieurs groupes/);
  // chaque virement va au papier de l'artisan dont la date est la plus proche, pas au premier trouvé
  // (relecture F-1 : un papier daté compte à 150 jours au plus ; celui de 2025-11 est hors fenêtre, celui sans date passe après)
  const deux = ['LMNP26/Arles/2025-11-01 - Attestation Bidjad Bendjeddou - 100,00 € - Arles.pdf', 'LMNP26/Arles/Attestation Bidjad Bendjeddou - 300,00 € - Arles.pdf', 'LMNP26/Arles/2026-06-01 - Attestation Bidjad Bendjeddou - 250,00 € - Arles.pdf'];
  r = pointer([v('2026-05-20', 150), v('2026-06-03', 100)], deux, {});
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié'], JSON.stringify(r));
  assert.ok(r.every((x) => x.justif === deux[2]));
  // relecture du 07/12 (F-1) : virement dans la fenêtre de deux papiers datés du même artisan : question
  r = pointer([v('2026-05-20', 150)], ['LMNP26/Arles/2026-02-01 - Attestation Bidjad Bendjeddou - 400,00 € - Arles.pdf', 'LMNP26/Arles/2026-06-01 - Attestation Bidjad Bendjeddou - 250,00 € - Arles.pdf'], {});
  assert.equal(r[0].statut, 'à justifier');
  assert.match(r[0].question, /fenêtre de 2 papiers/);
  // papier daté à 151 jours : hors fenêtre (151 n'est qu'une clé de tri des papiers sans date)
  r = pointer([v('2026-07-01', 150)], ['LMNP26/Arles/2026-01-31 - Attestation Bidjad Bendjeddou - 300,00 € - Arles.pdf'], {});
  assert.equal(r[0].candidat, undefined, JSON.stringify(r));
});

test('relecture du 07/12 (M-A) : paiement en plusieurs fois jamais vert sur un nombre mal lu', () => {
  const v = (date, montant) => op('bunq Arles', date, montant, 'MARTIN RENOV / FR76');
  // échéancier de 3 × 500 € aux 15/01, 15/02, 15/03 ; virements des 01/01 et 08/01 : hors de la fenêtre de leurs échéances
  const ech = 'LMNP26/Arles/2026-01-01 - Martin Renov - Echeancier - 1 500,00 € - Arles.pdf';
  let r = pointer([v('2026-01-01', 500), v('2026-01-08', 500)], [ech], {}, { echeanciers: { [ech]: lireEcheancier('15/01/2026 500,00 €\n15/02/2026 500,00 €\n15/03/2026 500,00 €') } });
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier'], JSON.stringify(r));
  assert.match(r[0].question, /paiement en plusieurs fois/);
  // aux bonnes dates (15/01 et 16/02) : 2/3 justifié, chaque débit sur son échéance
  r = pointer([v('2026-01-15', 500), v('2026-02-16', 500)], [ech], {}, { echeanciers: { [ech]: lireEcheancier('15/01/2026 500,00 €\n15/02/2026 500,00 €\n15/03/2026 500,00 €') } });
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié'], JSON.stringify(r));
  // « garantie pendant les 12 mensualités suivant la réception » ne dit pas un paiement en 12 fois
  const ctr = 'LMNP26/Arles/2026-01-01 - Contrat Martin Renov - 1 200,00 € - Arles.pdf';
  const texte = 'Contrat de travaux\nGarantie pendant les 12 mensualités suivant la réception';
  assert.equal(lireEcheancier(texte).nombre, null);
  r = pointer([v('2026-01-05', 100), v('2026-02-05', 100)], [ctr], {}, { echeanciers: { [ctr]: lireEcheancier(texte) } });
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier'], JSON.stringify(r));
  // « 12 mensualités de 100,00 € » : nombre lu pour CE montant ; « 12 mensualités de 90,00 € » : non
  assert.deepEqual(lireEcheancier('12 mensualités de 100,00 €').nombreDe, { n: 12, centimes: 10000 });
  r = pointer([v('2026-01-05', 100), v('2026-02-05', 100)], [ctr], {}, { echeanciers: { [ctr]: lireEcheancier('12 mensualités de 100,00 €') } });
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié'], JSON.stringify(r));
  r = pointer([v('2026-01-05', 100), v('2026-02-05', 100)], [ctr], {}, { echeanciers: { [ctr]: lireEcheancier('12 mensualités de 90,00 €') } });
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'à justifier']);
});

test('relecture du 07/12 (F-4) : texte d’un PDF lu sur un nombre de pages borné, sans OCR', async () => {
  const fs = await import('node:fs');
  const { textePDFPages, PAGES_MAX } = await import('../api/_echeanciers.js');
  const buf = fs.readFileSync(new URL('./donnees/factures/facture-facturx.pdf', import.meta.url));
  const t = await textePDFPages(buf);
  assert.ok(t && t.length > 40, String(t));
  assert.equal(await textePDFPages(buf, 0), null, '0 page lue : rien');
  assert.equal(PAGES_MAX, 6);
  assert.equal(await textePDFPages(Buffer.from('pas un pdf')), null);
});

test('relecture du 07/12 (F-2) : avoir, montant négatif et date jj.mm.aa ne donnent pas d’échéance', () => {
  assert.deepEqual(lireEcheancier('05/03/2026 Avoir -54,00 €').echeances, []);
  assert.deepEqual(lireEcheancier('05/03/2026 -54,00 €').echeances, [], 'montant précédé d’un « - »');
  assert.deepEqual(lireEcheancier('05.03.26').echeances, [], '« 05.03 » n’est pas un montant');
  assert.deepEqual(lireEcheancier('05.03.26 54,00 €').echeances, [{ date: '2026-03-05', mois: '2026-03', centimes: 5400 }]);
});

test('relecture du 07/12 (M2) : lecture d’échéancier : montant collé au mot-clé, jamais sur une ligne de total, de contrat, de TVA ; dates retirées', () => {
  let e = lireEcheancier('Nombre de mensualités : 10, soit un total de 540,00 €');
  assert.equal(e.mensualite, null, 'le total n’est pas une mensualité');
  assert.equal(e.nombre, 10);
  assert.deepEqual(e.echeances, []);
  e = lireEcheancier('Contrat n° 1234.56 du 01.03.2026');
  assert.deepEqual([e.echeances, e.mensualite], [[], null], 'un numéro de contrat n’est pas un montant');
  e = lireEcheancier('du 01.03.2026 au 31.03.2026 45,00 €');
  assert.deepEqual(e.echeances, [{ date: '2026-03-01', mois: '2026-03', centimes: 4500 }], 'les dates retirées, le montant est 45,00 €');
  e = lireEcheancier('Mensualité 20,00 %\n05/03/2026 TVA 20,00 %\n05/04/2026 20,00 %');
  assert.deepEqual([e.echeances, e.mensualite], [[], null], 'un pourcentage n’est jamais un montant');
  assert.equal(lireEcheancier('Mensualité de 54,00 €').mensualite, 5400);
  assert.equal(lireEcheancier('Mensualité : 54,00 €').mensualite, 5400);
  assert.equal(lireEcheancier('Mensualité (voir conditions page 3) 54,00 €').mensualite, null, 'montant pas collé au mot-clé');
  assert.equal(lireEcheancier('Montant annuel 648,00 € soit mensualité 54,00 €').mensualite, null, 'ligne d’un montant annuel');
  assert.equal(lireEcheancier('Facture payable en 3 fois sans frais').nombre, 3);
});

test('relecture du 07/12 (M3) : échéanciers lus 3 à la fois au plus, budget min(15 s, reste des 60 s de la requête)', async () => {
  const { budgetLecture } = await import('../api/_echeanciers.js');
  assert.equal(budgetLecture(1000, 1000), 15000);
  assert.equal(budgetLecture(0, 50000), 5000, '60 s - 5 s de marge - 50 s écoulées');
  assert.equal(budgetLecture(0, 58000), 0);
  const fichiers = Array.from({ length: 7 }, (_, i) => ({ nom: `2026-0${i + 1}-05 - EDF echeancier - Arles.pdf`, dossier: 'LMNP/LMNP26/Arles' }));
  let enCours = 0, pic = 0;
  const lire = async () => { enCours++; pic = Math.max(pic, enCours); await new Promise((r) => setTimeout(r, 5)); enCours--; return { texte: '05/01/2026 190,00 €' }; };
  const r = await echeanciersLus(fichiers, (f) => f.nom, lire, { an: 2026 });
  assert.equal(r.lus, 7);
  assert.equal(pic, 3);
  // requête commencée il y a 56 s : plus de budget, rien n'est lu ni inventé
  const tard = await echeanciersLus(fichiers, (f) => f.nom, () => new Promise(() => {}), { an: 2026, debut: Date.now() - 56000 });
  assert.deepEqual(tard.echeanciers, {});
});

test('plus aucun « approx » dans les résultats du pointage, des sociétés et des notes de frais', () => {
  const lmnp = pointer([
    op('Crédit Agricole', '2026-03-12', 190, 'Prlv Electricité De France'), op('Crédit Agricole', '2026-03-02', 450, 'CHEQUE 1234567'),
    op('Crédit Agricole', '2026-04-01', 45.3, 'CARTE BOULANGER ARLES'), op('Société Générale', '2026-03-10', 20, 'CARTE X2204 BRICORAMA COURBE')
  ], ['LMNP26/Arles/2026-03-19 - EDF facture electricite - 227,41 EUR - Arles.pdf', 'LMNP26/Arles/2026-03-01 - Durand - 450,00 € - Arles.pdf',
    'LMNP26/Arles/Boulanger Arles - Chargeur - 45,30 € - Arles.pdf', 'LMNP26/Courbevoie/2026-03-09 - Bricorama - 3 tickets pince - 33,13 € - Courbevoie.pdf'], {});
  assert.ok(lmnp.every((l) => !('approx' in l)), JSON.stringify(lmnp));
  assert.ok(lmnp.every((l) => l.statut !== 'justifié'), 'aucun de ces cas n’est exact');
  assert.equal(lmnp.find((l) => l.montant === 20).candidat, 'LMNP26/Courbevoie/2026-03-09 - Bricorama - 3 tickets pince - 33,13 € - Courbevoie.pdf', 'ticket groupé plus grand : question');
  const soc = jugerDebitsSociete({ operations: [op('512001', '2026-11-20', 30, 'Prlv Sfr'), op('512001', '2026-01-12', 1000, 'Chèque 1')], fichiers: [{ nom: '2026-11 - Facture SFR.pdf' }, { nom: '2026-01-10 - Reçu - 1000,00 €.pdf' }] });
  assert.ok(soc.lignes.every((l) => !('approx' in l) && l.statut === 'à justifier' && l.candidat), JSON.stringify(soc.lignes));
  const dep = ventiler([op('FCI', '2026-11-03', 65.97, 'PRLV FREE TELECOM')], [], { FCI: { comptes: /^FCI/, justifs: ['FCI/1126/2026-11-02 - Free - Box - FCI.pdf'] }, Chelsy: { comptes: /^Chelsy/, justifs: [] } });
  assert.ok(dep.every((l) => !('approx' in l)), JSON.stringify(dep));
});
