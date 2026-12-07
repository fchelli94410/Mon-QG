// Robot de rangement du PC (pc/ranger.mjs) : lecture des dates et des noms, sans fichier réel
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { dateDe, lireNom, dateRegle, bienDe } = await import('../pc/ranger.mjs');

// 26/11 : chercher partout (inventaire complet) avant de dire « tu ne l'as pas »
const { chercher, lireInventaire } = await import('../pc/chercher.mjs');
test('chercher : tous les mots, sans accents, dossier ou nom, doublons retirés', () => {
  const inv = lireInventaire('﻿"zone";"dossier";"fichier";"format";"taille_ko"\n"OneDrive";"01 - Immobilier\\115-Arles\\3 - Factures";"2026-04 - ARL Assurance AXA avis échéance.pdf";"pdf";"120"\n"PC";"PJ";"2026-04 - ARL Assurance AXA avis échéance.pdf";"pdf";"120"\n"OneDrive";"x";"2025 - Taxe foncière - Arles.pdf";"pdf";"9"');
  assert.equal(chercher(['axa', 'echeance', '2026'], inv).length, 1);
  assert.equal(chercher(['arles', 'fonciere'], inv).length, 1);
  assert.equal(chercher(['axa', '2025'], inv).length, 0);
});

// 26/11 : règles fournisseurs — la date est lue là où la règle le dit, jamais ailleurs
test('dateRegle : date de facture EDF, pas la période de consommation', () => {
  const r = { date: [String.raw`facture du (?<j>\d{2})/(?<m>\d{2})/(?<a>20\d\d)`] };
  const t = 'Abonnement du 19/01/25 au 18/03/25 ... Facture du 19/01/2025 N° 10 613';
  assert.deepEqual(dateRegle(r, t), { an: 2025, mois: 1, jour: 19 });
});
test('dateRegle : mois en lettres, année sur 2 chiffres, rien trouvé = null', () => {
  const r = { date: [String.raw`p[ée]riode : (?<mois>janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (?<a>20\d\d)`] };
  assert.deepEqual(dateRegle(r, 'Rapport de gestion mensuel Période : Octobre 2026'), { an: 2026, mois: 10, jour: 1, sansJour: true });
  assert.deepEqual(dateRegle({ date: [String.raw`date de facture : (?<j>\d{2})/(?<m>\d{2})/(?<a>\d{2})\b`] }, 'date de facture : 20/05/25'), { an: 2025, mois: 5, jour: 20 });
  assert.equal(dateRegle(r, 'reçu le 05/02/2026'), null);
});
test('bienDe : adresse cherchée seulement après le mot donné, liste propre à la règle', () => {
  const liste = [{ bien: 'Le Havre', motif: 'le havre' }, { bien: 'Arles', motif: 'arles' }];
  const t = 'SIP LE HAVRE ... CHELLI FRANCK ST MAURICE ... Commune d\'imposition : 351 ARLES';
  assert.equal(bienDe(t, 'commune d.imposition', liste), 'Arles');
  assert.equal(bienDe('rien ici', 'commune d.imposition', liste), null);
});

test('date : période « du … au … » (LCL, e-relevé CA)', () => {
  assert.deepEqual(dateDe('du 05.07.2025 au 05.08.2025 - N° 77', 'x.pdf'), { an: 2025, mois: 8, jour: 5 });
  assert.deepEqual(dateDe('Du 01.05.2025 au 31.05.2025', 'x.pdf'), { an: 2025, mois: 5, jour: 31 });
  assert.deepEqual(dateDe('n° 30003 du 23/01/2025 au 22/02/2025 envoi', 'x.pdf'), { an: 2025, mois: 2, jour: 22 });
});
test('date : relevé de gérance (période du mois)', () => {
  assert.deepEqual(dateDe('Période du 01/10/2025 au 31/10/2025 - Oct 2025', 'x.pdf'), { an: 2025, mois: 10, jour: 31 });
});
test('date : tirée du nom quand le texte ne la donne pas', () => {
  assert.deepEqual(dateDe('', 'Relev  n 004 du 30 04 2025.pdf'), { an: 2025, mois: 4, jour: 30 });
  assert.deepEqual(dateDe('', 'Relevé n°005 du 31-08-2025_CPTEXCPRO2.pdf'), { an: 2025, mois: 8, jour: 31 });
  assert.deepEqual(dateDe('', 'COMPTEDEDEPOTS_00518021110_20250704.pdf'), { an: 2025, mois: 7, jour: 4 });
  assert.equal(dateDe('', 'scan.pdf'), null);
});
test('nom : règle « AAAA-MM - Type - Entité »', () => {
  assert.deepEqual(lireNom('2025-07 - Poulet - Relevé de gérance - Le Havre.pdf'), { range: true, periode: '2025-07', type: 'Poulet - Relevé de gérance', entite: 'Le Havre' });
  assert.deepEqual(lireNom('2025 - Taxe foncière - Arles.pdf'), { range: true, periode: '2025', type: 'Taxe foncière', entite: 'Arles' });
  assert.equal(lireNom('Relev  n 001 du 31 01 2025.pdf').range, false);
});
