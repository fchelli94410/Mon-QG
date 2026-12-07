// V5 (06/12/2026, DC19) : rapprochement relevé ↔ pièce strict, règles écrites une fois dans api/_rapprochement.js et utilisées
// partout (rien en trop, débits des sociétés, pointage LMNP, notes de frais, versements LMNP).
// Critère : un écart d'un centime en euros n'est pas rapproché ; une pièce déjà utilisée ne justifie pas une 2e ligne.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as RP from '../api/_rapprochement.js';
import { rienEnTrop } from '../api/_rien_en_trop.js';
import { jugerDebitsSociete, fichierBanque } from '../api/_banque_societe.js';
import { pointer } from '../robots/pointage.mjs';

const AUJ = '2026-12-06';
const fiche = (id, o) => ({ id, nom: `${id}.pdf`, dossier: 'FCI/214 - Factures fournisseurs et frais/FRAIS 2026', bien: 'fci:frais', type_doc: 'note', confiance: 0.9, erreur: null, ...o });
const deb = (compte, date, montant, libelle) => ({ cle: `${compte}|${date}|${montant.toFixed(2)}`, compte, date, montant, libelle, sens: 'debit', statut: 'à justifier' });
const pointage = (lignes) => ({ lignes: [...lignes, deb('FCI', '2026-11-30', 1, 'frais')], depenses: { lignes: [] } });
const soc = (operations, noms) => jugerDebitsSociete({ operations, fichiers: noms.map((nom) => ({ nom })), maintenant: Date.parse('2026-12-06T12:00:00Z') });
const opS = (date, montant, libelle = 'Prlv Ovh Sas') => ({ compte: '512001', date, libelle, montant, sens: 'debit' });

test('critère : un écart d’un centime en euros n’est pas rapproché (règle, rien en trop, sociétés, pointage LMNP)', () => {
  assert.equal(RP.montantRapproche({ euros: 123.45 }, 123.45).ok, true);
  assert.equal(RP.montantRapproche({ euros: 123.45 }, 123.44).ok, false);
  assert.equal(RP.montantRapproche({ euros: 123.45 }, 123.46).ok, false);
  assert.equal(RP.montantRapproche({ centimes: 12345 }, 123.46).ok, false);
  assert.equal(RP.montantRapproche({ euros: 0.1 + 0.2 }, 0.3).ok, true, 'centimes entiers : pas d’erreur de virgule flottante');
  assert.equal(RP.TOLERANCE_EUROS_CENTIMES, 0);
  // rien en trop : facture OVH 12,99 €, débit OVH 12,98 € = pas son paiement
  const f = fiche('C1', { nom: '2026-06-01 Facture OVH 12,99 €.pdf', fournisseur: 'OVH', montant_centimes: 1299 });
  const r = rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-06-02', 12.98, 'PRLV SEPA OVH SAS')]), an: 2026, aujourdhui: AUJ });
  assert.notEqual(r.verdicts[0].statut, 'débit');
  assert.equal(rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-06-02', 12.99, 'PRLV SEPA OVH SAS')]), an: 2026, aujourdhui: AUJ }).verdicts[0].statut, 'débit');
  // sociétés : fichier « 23,00 € », débit 23,01 €
  assert.equal(soc([opS('2026-05-02', 23.01)], ['2026-05-01 - Facture OVH - 23,00 €.pdf']).lignes[0].statut, 'à justifier');
  assert.equal(soc([opS('2026-05-02', 23)], ['2026-05-01 - Facture OVH - 23,00 €.pdf']).lignes[0].statut, 'justifié');
  // pointage LMNP
  const j = ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur - 9,99 € - Arles.pdf'];
  assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: 9.98, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], j, {})[0].statut, 'à justifier');
  assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: 9.99, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], j, {})[0].statut, 'justifié');
});

test('critère : une pièce déjà utilisée ne justifie pas une 2e ligne', () => {
  const reg = RP.registrePieces();
  const piece = { cle: 'P1', date: '2026-05-01', fournisseur: 'OVH', euros: 23 };
  assert.equal(RP.verifierRapprochement(piece, { date: '2026-05-02', montant: 23, libelle: 'PRLV OVH' }, reg).ok, true);
  assert.equal(reg.prendre('P1'), true);
  const v = RP.verifierRapprochement(piece, { date: '2026-05-03', montant: 23, libelle: 'PRLV OVH' }, reg);
  assert.equal(v.ok, false);
  assert.deepEqual(v.raisons, ['pièce déjà utilisée pour une autre ligne']);
  assert.equal(reg.prendre('P1'), false);
  // sociétés : deux débits de 23 € pour un seul fichier
  assert.deepEqual(soc([opS('2026-05-02', 23), opS('2026-05-03', 23)], ['2026-05-01 - Facture OVH - 23,00 €.pdf']).lignes.map((l) => l.statut), ['justifié', 'à justifier']);
  // rien en trop : un débit ne paie qu'une facture (deux factures Free du même montant, un seul débit)
  const fs = [fiche('A', { nom: '2026-02-10 Facture Free 29,99 €.pdf', fournisseur: 'Free', montant_centimes: 2999 }), fiche('B', { nom: '2026-02-11 Facture Free bis 29,99 €.pdf', fournisseur: 'Free', montant_centimes: 2999 })];
  const r = rienEnTrop({ fiches: fs, pointage: pointage([deb('FCI', '2026-02-12', 29.99, 'PRLV FREE MOBILE')]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts.filter((x) => x.statut === 'débit').length, 1);
  // pointage LMNP : référence de facture et mensualité : le même papier ne sert plus une 2e fois
  const ref = ['LMNP26/Arles/2026-03-01 - Facture R123456789 - Arles.pdf'];
  const ops = ['2026-03-05', '2026-03-06'].map((date) => ({ compte: 'bunq Arles', date, montant: 40, sens: 'debit', libelle: 'PRLV SEPA X R123456789' }));
  assert.deepEqual(pointer(ops, ref, {}).map((x) => x.statut), ['justifié', 'à justifier']);
});

test('pièce en devise : elle garde sa devise et son montant, rapprochée à ±3 % (COL21)', () => {
  const usd = { devise: { montant: 20, devise: 'USD', annee: 2024 } };
  assert.equal(RP.montantRapproche(usd, 18.40).ok, true, '20 $ ↔ 18,40 €');
  assert.equal(RP.montantRapproche(usd, 17.20).ok, false, '-7 % : non');
  assert.equal(usd.devise.montant, 20, 'montant d’origine inchangé');
  const f = fiche('D1', { nom: '2024-05-02 Invoice Anthropic.pdf', fournisseur: 'Anthropic', montant_centimes: null, facture: { devise: 'USD', ttc: 20, date: '2024-05-02' } });
  const r = rienEnTrop({ fiches: [f], pointage: { lignes: [deb('FCI', '2024-05-03', 18.4, 'CB CLAUDE.AI SUBSCRIPTION'), deb('FCI', '2024-11-30', 1, 'frais')], depenses: { lignes: [] } }, an: 2024, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'débit');
});

test('le tiers doit correspondre', () => {
  assert.equal(RP.tiersConcorde('OVH SAS', 'PRLV SEPA OVH SAS'), true);
  assert.equal(RP.tiersConcorde('OVH SAS', 'PRLV SEPA FREE MOBILE'), false);
  assert.equal(RP.tiersConcorde(RP.tiersDuNom('FCI/2026-05-01 - Facture OVH - 23,00 €.pdf'), 'Prlv Ovh Sas'), true);
  // même montant, même jour, autre tiers : rien (sociétés et pointage LMNP)
  assert.equal(soc([opS('2026-05-02', 23, 'Carte Boulanger')], ['2026-05-01 - Facture OVH - 23,00 €.pdf']).lignes[0].statut, 'à justifier');
  assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: 9.99, sens: 'debit', libelle: 'CARTE DARTY ARLES' }], ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur - 9,99 € - Arles.pdf'], {})[0].statut, 'à justifier');
  const v = RP.verifierRapprochement({ cle: 'x', date: '2026-05-01', nom: '2026-05-01 - Facture OVH - 23,00 €.pdf', euros: 23 }, { date: '2026-05-02', montant: 23, libelle: 'CB DARTY' });
  assert.deepEqual(v.raisons, ['tiers différent']);
});

test('fenêtre de date écrite par type de pièce (facture, loyer, prélèvement, payée le)', () => {
  assert.equal(RP.typePiece('2026-05-01 - Facture OVH.pdf', 'CB OVH'), 'facture');
  assert.equal(RP.typePiece('2026-05-01 - Quittance de loyer mai.pdf'), 'loyer');
  assert.equal(RP.typePiece('2026-05-01 - Facture EDF.pdf', 'PRLV SEPA EDF'), 'prelevement');
  assert.equal(RP.typePiece('2026-05-01 - Facture X PAYEE 27-10-2026.pdf'), 'paye');
  assert.equal(RP.typePiece('2026-01-08 - Lumiere Copro - Appel de fonds travaux - 1 250,00 €.pdf'), 'travaux');
  for (const t of ['facture', 'loyer', 'prelevement']) assert.ok(RP.FENETRES[t].avant >= 0 && RP.FENETRES[t].apres > 0, t);
  // facture : 7 jours avant, 45 jours après
  assert.equal(RP.dansFenetre('facture', '2026-05-10', '2026-05-03'), true);
  assert.equal(RP.dansFenetre('facture', '2026-05-10', '2026-05-02'), false);
  assert.equal(RP.dansFenetre('facture', '2026-05-10', '2026-06-24'), true);
  assert.equal(RP.dansFenetre('facture', '2026-05-10', '2026-06-25'), false);
  // prélèvement : 3 jours avant au plus
  assert.equal(RP.dansFenetre('prelevement', '2026-05-10', '2026-05-06'), false);
  // pièce sur un mois : du 1er au dernier jour
  assert.equal(RP.dansFenetre('loyer', { du: '2026-05-01', au: '2026-05-31' }, '2026-07-05'), true);
  assert.equal(RP.dansFenetre('loyer', { du: '2026-05-01', au: '2026-05-31' }, '2026-07-06'), false);
  assert.equal(RP.dansFenetre('facture', null, '2026-05-01'), false, 'pièce sans date : jamais rapprochée');
  assert.throws(() => RP.dansFenetre('inconnu', '2026-05-01', '2026-05-01'));
  // sociétés : facture payée 8 jours avant sa date = hors fenêtre
  assert.equal(soc([opS('2026-04-23', 23, 'Carte Ovh')], ['2026-05-01 - Facture OVH - 23,00 €.pdf']).lignes[0].statut, 'à justifier');
  assert.equal(soc([opS('2026-04-24', 23, 'Carte Ovh')], ['2026-05-01 - Facture OVH - 23,00 €.pdf']).lignes[0].statut, 'justifié');
});

test('plusieurs pièces pour une ligne, ou l’inverse : seulement si la somme est exacte au centime', () => {
  assert.equal(RP.sommeExacte([50, 25.5], 75.5), true);
  assert.equal(RP.sommeExacte([50, 25.49], 75.5), false);
  assert.equal(RP.sommeExacte([], 0), false);
  assert.equal(RP.sommeExacteCentimes([6000, 4000], 10000), true);
  assert.equal(RP.sommeExacteCentimes([6000, 3999], 10000), false);
  const d = { compte: '512001', date: '2026-06-10', libelle: 'Carte Amazon Payments', montant: 75.5, sens: 'debit' };
  assert.equal(soc([d], ['2026-06-08 - Amazon - 50,00 €.pdf', '2026-06-09 - Amazon - 25,50 €.pdf']).lignes[0].statut, 'justifié');
  assert.equal(soc([{ ...d, montant: 75.51 }], ['2026-06-08 - Amazon - 50,00 €.pdf', '2026-06-09 - Amazon - 25,50 €.pdf']).lignes[0].statut, 'à justifier');
  assert.deepEqual(soc([opS('2026-05-02', 60), opS('2026-05-10', 40.01)], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).lignes.map((l) => l.statut), ['à justifier', 'à justifier']);
  assert.deepEqual(soc([opS('2026-05-02', 60), opS('2026-05-10', 40)], ['2026-05-01 - Facture OVH - 100,00 €.pdf']).lignes.map((l) => l.statut), ['justifié', 'justifié']);
});

test('chèque : le relevé ne dit pas le tiers, justifié seulement « approx » (à confirmer)', () => {
  const l = soc([{ compte: '512001', date: '2026-01-12', libelle: 'Chèque 3728878', montant: 1000, sens: 'debit' }], ['2025-12-23 - Reçu fiscal don 1000 € association Saint-Amour.pdf']).lignes[0];
  assert.equal(l.statut, 'justifié');
  assert.equal(l.approx, true);
});

// Mesure du 06/12 (V5) : chaque appel des tests à ces règles (rien en trop, sociétés, pointage LMNP, notes de frais, PayPal,
// versements LMNP : 221 appels) rejoué dans l'ancienne version (avant V5) et la nouvelle : 146 rapprochements avant, 143 après ;
// les 3 perdus sont les refus voulus de ce fichier (autre tiers, payé 8 jours avant la facture, référence déjà utilisée).
// Aucun rapprochement des tests existants perdu, aucun gagné. Garde-fous ci-dessous : un bon rapprochement n'est jamais perdu.
test('aucun bon rapprochement perdu : même montant au centime, quel que soit le montant (pas d’erreur de virgule)', () => {
  for (let c = 1; c <= 500000; c++) {
    const e = c / 100;
    if (!RP.montantRapproche({ euros: e }, e).ok || !RP.montantRapproche({ centimes: c }, -e).ok) assert.fail(`${e} € perdu`);
    if (!RP.sommeExacte([e, 0.01], (c + 1) / 100)) assert.fail(`somme ${e} + 0,01 perdue`);
  }
  // montants « pièges » des nombres à virgule, écrits dans le nom du papier : rapprochés par les sociétés et le pointage LMNP
  for (const [txt, e] of [['0,29', 0.29], ['1,15', 1.15], ['4,35', 4.35], ['19,99', 19.99], ['70,07', 70.07], ['1 234,56', 1234.56], ['10 000,10', 10000.1]]) {
    assert.equal(soc([opS('2026-05-02', e)], [`2026-05-01 - Facture OVH - ${txt} €.pdf`]).lignes[0].statut, 'justifié', `sociétés ${txt}`);
    const j = [`LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur - ${txt} € - Arles.pdf`];
    assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: e, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], j, {})[0].statut, 'justifié', `pointage ${txt}`);
    const f = fiche('E' + txt, { nom: `2026-06-01 Facture OVH ${txt} €.pdf`, fournisseur: 'OVH', montant_centimes: RP.centimes(e) });
    assert.equal(rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-06-02', e, 'PRLV SEPA OVH SAS')]), an: 2026, aujourdhui: AUJ }).verdicts[0].statut, 'débit', `rien en trop ${txt}`);
  }
});

test('pièce en devise : jamais lue comme des euros, rapprochée de son montant converti seulement', () => {
  // 20 $ en 2026 (taux 0,86) = 17,20 € : un débit de 20,00 € n'est pas son paiement ; 17,20 € oui ; +3,02 % non
  const usd = (montant) => ({ devise: { montant, devise: 'USD', annee: 2026 } });
  assert.equal(RP.montantRapproche(usd(20), 20).ok, false, '20 $ n’est pas 20 €');
  assert.equal(RP.montantRapproche(usd(20), 17.2).ok, true);
  assert.equal(RP.montantRapproche(usd(20), 17.72).ok, false);
  assert.equal(RP.montantRapproche({ euros: 20, devise: { montant: 20, devise: 'EUR' } }, 20).ok, true, 'devise EUR = euros au centime');
  const f = (n) => fiche('U' + n, { nom: '2026-05-02 Invoice GitHub.pdf', fournisseur: 'GitHub, Inc.', montant_centimes: null, facture: { devise: 'USD', ttc: 20, date: '2026-05-02' } });
  const rt = (m) => rienEnTrop({ fiches: [f(m)], pointage: pointage([deb('FCI', '2026-05-03', m, 'CB GITHUB.COM')]), an: 2026, aujourdhui: AUJ }).verdicts[0].statut;
  assert.equal(rt(17.2), 'débit');
  assert.notEqual(rt(20), 'débit');
  // un papier « 20,00 USD » n'a pas de montant en euros : jamais rapproché au montant d'un débit de 20,00 €
  const l = soc([opS('2026-05-02', 20, 'CB GITHUB')], ['2026-05-01 - Invoice GitHub - 20,00 USD.pdf']).lignes[0];
  assert.ok(l.statut !== 'justifié' || l.approx, 'au plus « approx » (par le nom, à confirmer), jamais sûr');
  const p = pointer([{ compte: 'Crédit Agricole', date: '2026-05-02', montant: 20, sens: 'debit', libelle: 'CARTE GITHUB' }], ['LMNP26/Arles/2026-05-01 - GitHub - 20,00 USD - Arles.pdf'], {})[0];
  assert.ok(p.statut !== 'justifié' || p.approx, 'pointage : au plus « approx »');
});

// Relecture V5 (06/12) : mêmes dates de pièce partout (date « PAYEE », mois entier), exception écrite des papiers qui couvrent
// plusieurs prélèvements, facture en devise rapprochée du débit le plus proche du montant converti.
test('date de la pièce : « PAYEE jj-mm-aaaa » fait foi, un papier daté du mois seul couvre tout le mois', () => {
  const paye = 'LMNP26/Arles/2026-08-01 - Durand plomberie facture - 450,00 EUR - PAYEE 27-10-2026 - Arles.pdf';
  assert.equal(RP.periodePiece(paye), '2026-10-27');
  assert.equal(RP.nomDansFenetre(paye, 'VIR SEPA DURAND PLOMBERIE', '2026-10-27'), true);
  assert.equal(RP.nomDansFenetre(paye, 'VIR SEPA DURAND PLOMBERIE', '2026-11-08'), false, '12 jours après le paiement écrit : non');
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  assert.equal(pointer([op('2026-10-27', 450, 'VIR SEPA DURAND PLOMBERIE')], [paye], {})[0].statut, 'justifié', 'payée le jour écrit dans le nom');
  const mois = 'LMNP26/Arles/2026-03 - Bouygues facture box - 29,99 EUR - Arles.pdf';
  assert.deepEqual(RP.periodePiece(mois), { du: '2026-03-01', au: '2026-03-31' });
  assert.equal(RP.ecartJours(RP.periodePiece(mois), '2026-03-04'), 0);
  assert.equal(pointer([op('2026-03-04', 29.99, 'PRLV SEPA BOUYGUES TELECOM')], [mois], {})[0].statut, 'justifié', 'prélevé le 4 du mois de la facture');
  assert.equal(pointer([op('2026-05-10', 29.99, 'PRLV SEPA BOUYGUES TELECOM')], [mois], {})[0].statut, 'à justifier', 'hors du mois + 35 jours');
  assert.equal(RP.periodePiece('LMNP26/Arles/Facture sans date - 10,00 EUR.pdf'), null, 'sans date : jamais rapprochée');
  // même règle pour les sociétés (api/_banque_societe.js) : même réponse pour le même papier
  assert.equal(soc([opS('2026-03-04', 29.99, 'PRLV SEPA BOUYGUES TELECOM')], ['2026-03 - Bouygues facture box - 29,99 EUR.pdf']).lignes[0].statut, 'justifié');
  assert.equal(soc([opS('2026-10-27', 450, 'VIR SEPA DURAND PLOMBERIE')], ['2026-08-01 - Durand plomberie facture - 450,00 EUR - PAYEE 27-10-2026.pdf']).lignes[0].statut, 'justifié');
});

test('exception écrite : contrat, échéancier ou mensualisation couvre plusieurs prélèvements ; ailleurs 1 papier = 1 ligne', () => {
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  const pno = ['LMNP26/Arles/2026-03-01 - Pacifica contrat assurance pno - Arles.pdf'];
  const r = pointer(['2026-03-05', '2026-04-05', '2026-05-05'].map((d) => op(d, 30, 'PRLV SEPA PACIFICA')), pno, {});
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié', 'justifié'], 'contrat PNO : chaque mensualité');
  assert.ok(r.every((x) => x.approx), 'toujours « approx » (à confirmer)');
  assert.match(r[1].raison, /couvre plusieurs prélèvements/);
  const edf = ['LMNP26/Arles/2026-03-19 - EDF facture electricite - 227,41 EUR - Arles.pdf'];
  const ech = ['LMNP26/Arles/2026-03-19 - EDF echeancier mensualisation - Arles.pdf'];
  assert.deepEqual(pointer([op('2026-03-12', 190, 'Prlv Electricité De France'), op('2026-04-12', 190, 'Prlv Electricité De France')], ech, {}).map((x) => x.statut), ['justifié', 'justifié'], 'échéancier de mensualisation EDF');
  // fournisseur sans l'exception (Canal+) : le même papier ne sert qu'une fois
  const canal = ['LMNP26/Arles/2026-03-01 - Canal abonnement - Arles.pdf'];
  assert.deepEqual(pointer([op('2026-03-05', 25, 'PRLV CANAL+'), op('2026-04-05', 25, 'PRLV CANAL+')], canal, {}).map((x) => x.statut), ['justifié', 'à justifier']);
  // papier libre d'abord : la facture EDF de mai sert au débit de mai, celle de mars n'est pas reprise
  const deux = [...edf, 'LMNP26/Arles/2026-05-19 - EDF facture electricite - 231,00 EUR - Arles.pdf'];
  const r2 = pointer([op('2026-03-12', 190, 'Prlv Electricité De France'), op('2026-05-12', 190, 'Prlv Electricité De France')], deux, {});
  assert.deepEqual(r2.map((x) => x.justif), deux);
});

test('facture en devise : le débit le plus proche du montant converti, pas le premier venu', () => {
  // 100 $ en 2026 (taux 0,86) = 86,00 € : 88,50 € (+2,9 %) est dans les 3 % mais 86,10 € est plus proche
  const f = fiche('G100', { nom: '2026-05-02 Invoice GitHub.pdf', fournisseur: 'GitHub, Inc.', montant_centimes: null, facture: { devise: 'USD', ttc: 100, date: '2026-05-02' } });
  const r = rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-05-02', 88.5, 'CB GITHUB.COM'), deb('FCI', '2026-05-09', 86.1, 'CB GITHUB.COM')]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'débit');
  assert.equal(r.verdicts[0].preuve.montant, 86.1);
});

// Relecture de la relecture V5 (06/12, docs : revue du 06/12) : un seul lecteur de date (api/_rapprochement.js › dateDuNom),
// papier sans date gardé dans le pointage LMNP, exception « papier couvrant » limitée aux contrats, échéanciers et
// mensualisations, papier nommé par sa nature, référence réservée à son débit.
test('date lue pareil partout : n’importe où dans le nom, avec -, _, . ou rien ; jamais le début d’un montant', () => {
  for (const nom of ['FCI/214 - Factures/Facture OVH 2026-06-08 12,00 €.pdf', 'FCI/x/2026_06_08 OVH 12,00 €.pdf', 'FCI/x/OVH 2026.06.08 12,00 €.pdf', 'FCI/x/OVH 20260608 12,00 €.pdf']) {
    assert.equal(RP.periodePiece(nom), '2026-06-08', nom);
    assert.deepEqual(RP.dateDuNom(nom), { date: '2026-06-08', jourConnu: true, paye: null }, nom);
  }
  // mois seul suivi d'un montant : juin entier, pas le 12 (sociétés comprises)
  assert.deepEqual(RP.periodePiece('x/2026-06 12,50 €.pdf'), { du: '2026-06-01', au: '2026-06-30' });
  assert.deepEqual(RP.dateDuNom('x/2026-06 12,50 €.pdf'), { date: '2026-06-15', jourConnu: false, paye: null });
  assert.equal(RP.dateDuNom('x/Facture 2026.12 €.pdf').date, null, 'un montant n’est pas une date');
  assert.equal(RP.dateDuNom('LMNP26/Arles/2026-03/Facture plombier.pdf').date, '2026-03-15', 'date du dossier si le nom n’en a pas');
  // même papier, même réponse : pointage LMNP, sociétés et notes de frais
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  assert.equal(pointer([op('2026-06-09', 12, 'CARTE BOULANGER ARLES')], ['LMNP26/Arles/Facture Boulanger 2026_06_08 12,00 € Arles.pdf'], {})[0].statut, 'justifié');
  assert.equal(soc([opS('2026-06-09', 12)], ['Facture OVH 2026_06_08 12,00 €.pdf']).lignes[0].statut, 'justifié');
  const f = fichierBanque({ nom: 'x/2026-06 12,50 €.pdf' });
  assert.equal(f.jourConnu, false, 'sociétés : mois seul, pas le 12');
});

test('pointage LMNP : un papier sans date lisible n’est pas écarté (écart de 50 jours, « approx »)', () => {
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  const r = pointer([op('2026-04-01', 45.3, 'CARTE BOULANGER ARLES')], ['LMNP26/Arles/Boulanger Arles - Chargeur - 45,30 € - Arles.pdf'], {})[0];
  assert.equal(r.statut, 'justifié');
  assert.equal(r.approx, true);
  // reçu PayPal : toujours une date (10 jours autour du paiement)
  assert.equal(pointer([op('2026-04-01', 45.3, 'PAYPAL BOULANGER')], ['LMNP26/Arles/Boulanger Arles - Chargeur - 45,30 € - Arles.pdf'], {})[0].statut, 'à justifier');
});

test('exception « papier couvrant » : contrat, échéancier ou mensualisation seulement, jamais une simple facture', () => {
  assert.equal(RP.papierCouvrant('LMNP26/Nice/2026-03-02 EDF echeancier.pdf'), true);
  assert.equal(RP.papierCouvrant('LMNP26/Nice/2026-03-02 AXA contrat PNO.pdf'), true);
  assert.equal(RP.papierCouvrant('LMNP26/Nice/2026-03-02 EDF facture de mensualisation.pdf'), true);
  assert.equal(RP.papierCouvrant('LMNP26/Nice/2026-03-02 EDF facture.pdf'), false);
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  const r = pointer([op('2026-03-05', 60, 'PRLV SEPA EDF'), op('2026-04-05', 60, 'PRLV SEPA EDF')], ['LMNP26/Arles/2026-03-02 EDF facture - Arles.pdf'], {});
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'à justifier'], 'facture ordinaire : un seul prélèvement');
});

test('papier nommé par sa nature : rapproché « approx » ; papier d’un autre fournisseur connu : refusé', () => {
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  const r = pointer([op('2026-03-12', 45.3, 'PRLV SEPA EDF')], ['LMNP26/Arles/2026-03-12 Electricité 45,30 € - Arles.pdf'], {})[0];
  assert.equal(r.statut, 'justifié');
  assert.equal(r.approx, true, 'à confirmer : le nom ne cite pas le fournisseur');
  assert.equal(pointer([op('2026-03-12', 45.3, 'PRLV SEPA EDF')], ['LMNP26/Arles/2026-03-12 Orange box 45,30 € - Arles.pdf'], {})[0].statut, 'à justifier');
  // tiers retrouvé : sûr, pas « approx »
  assert.equal(pointer([op('2026-03-12', 45.3, 'PRLV SEPA EDF')], ['LMNP26/Arles/2026-03-12 EDF electricite 45,30 € - Arles.pdf'], {})[0].approx, undefined);
});

test('référence « R123456789 » : le papier reste à son débit, même si un débit plus ancien du même fournisseur passe avant', () => {
  const op = (date, montant, libelle) => ({ compte: 'Crédit Agricole', date, montant, sens: 'debit', libelle });
  const papier = 'LMNP26/Arles/2026-03-19 - EDF facture R123456789 - Arles.pdf';
  const r = pointer([op('2026-03-12', 190, 'Prlv Electricité De France'), op('2026-03-20', 80, 'Prlv Electricité De France R123456789')], [papier], {});
  assert.deepEqual(r.map((x) => x.statut), ['à justifier', 'justifié']);
  assert.equal(r[1].justif, papier);
  assert.equal(r[1].approx, undefined);
});

test('nom du bien à la fin du vrai nom de pièce (« … - Arles.pdf ») : jamais un tiers commun (3e relecture V4)', () => {
  assert.equal(RP.tiersConcorde('Plomberie Arles', 'CARTE 11/05 CASTORAMA ARLES'), false);
  assert.equal(RP.tiersConcorde('Castorama', 'CARTE 11/05 CASTORAMA ARLES'), true);
  assert.equal(RP.tiersConcorde('Cleerz', 'PRLV SEPA CLEERZ'), true, 'un fournisseur cité dans « reconnaitre » d’un bien reste un tiers');
  const piece = '113-Arles/Factures 2026/2026-05-10 - Castorama - 80,00 € - Arles.pdf';
  const op = (libelle) => ({ compte: 'bunq Arles', date: '2026-05-11', montant: 80, libelle, sens: 'debit' });
  assert.equal(pointer([op('CARTE 11/05 PLOMBERIE ARLES')], [piece], {})[0].statut, 'à justifier');
  assert.equal(pointer([op('CARTE 11/05 CASTORAMA ARLES')], [piece], {})[0].statut, 'justifié');
});
