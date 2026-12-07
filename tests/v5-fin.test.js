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
