// Audit 10 du 05/12/2026 : la règle de période dépend de la SORTE de date, pas de l'endroit ni du séparateur (api/_lmnp_dates.js).
// L'audit 9 avait étendu « 7 derniers jours du mois = date d'arrêté » à toute date complète, y compris :
//  M1. la date de MODIFICATION : relevé Poulet (crg, jour 10, moisSuivant) rangé à la main le 26/11/2026 sans date dans le nom
//      → novembre (au lieu d'octobre) : novembre passait « reçu » au 05/12 alors que le vrai relevé de novembre est à venir ;
//      idem pour la tête « 2026-11-26 - » posée par les robots (repli sur le jour de réception, api/_boite.js dateDoc).
//  m3. toute date au milieu (« né le », « envoyée le », date nue) : « 2026 - Attestation - né le 12-03-2001 » → 2001,
//      « 2024 - Liasse FCI - envoyée le 25-11-2026 » → 2026, « 2024 - Liasse FCI 02.05.2026 » → 2026.
// Désormais : date de RÉCEPTION (modification, tête AAAA-MM-JJ) → moisSuivant : toujours le mois précédent ; date PROPRE (« du »,
// « au », « arrêté au », « daté du », « émis le », plage) → règle du jour d'émission / d'arrêté ; autre date au milieu → ignorée ;
// année seule en tête : gagne sauf date propre cohérente. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../api/_lmnp_dates.js');
const { periodeDuDocument, dateDuNom, anneeDuNom, dateModif, dateDuDocument, datePropre } = D;
const { cases } = await import('../api/_lmnp.js');

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  return periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
};
const SEPS = [' ', '-', '_', '.', '/'];
const crg = { freq: 'mois', moisSuivant: true, jour: 10 }, frais = { freq: 'mois', moisSuivant: true, jour: 28 };

test('M1 — date de modification (relevé rangé à la main le 26/11) : octobre, novembre reste à venir au 05/12', () => {
  for (const iso of ['2026-11-26T10:00:00Z', '2026-11-30T10:00:00Z', '2026-11-24T10:00:00Z'])
    assert.deepEqual(periodeDuDocument('Scan Poulet Le Havre.pdf', dateModif(iso), crg, 'modif'), { annee: 2026, mois: 10 }, iso);
  const doc = { id: 'crg', freq: 'mois', moisSuivant: true, jour: 10, mois: [10, 11], mots: /gérance/i };
  const c = cases(doc, [{ nom: 'Scan Poulet Le Havre.pdf', pour: 'crg', modifie: '2026-11-26T10:00:00Z', lien: 'x' }], 2026, '2026-12-05');
  assert.equal(c.find((x) => x.periode === '2026-10').etat, 'ok');
  assert.equal(c.find((x) => x.periode === '2026-11').etat, 'a_venir');
});

test('M1 — tête « AAAA-MM-JJ - » (date de réception), même du 24 au 31 : mois précédent', () => {
  for (const j of ['24', '26', '30']) assert.deepEqual(per(`2026-11-${j} - Poulet - Relevé de gérance - Le Havre.pdf`, crg), { annee: 2026, mois: 10 }, j);
  assert.deepEqual(per('2026-02-27 - E-relevé des frais bancaires.pdf', frais), { annee: 2026, mois: 1 });
  assert.equal(dateDuDocument('2026-11-26 - Poulet - Relevé de gérance.pdf').reception, true);
  // la période écrite dans le nom passe toujours avant
  assert.deepEqual(per('2026-11-26 - Relevé de gérance novembre 2026.pdf', crg), { annee: 2026, mois: 11 });
});

test('m3 — « né le », « envoyée le », date nue : pas la date du document, l’année seule en tête gagne', () => {
  assert.deepEqual(per('2026 - Attestation - né le 12-03-2001.pdf', { freq: 'an' }), { annee: 2026 });
  assert.deepEqual(per('2024 - Liasse FCI - envoyée le 25-11-2026.pdf', { freq: 'an-1' }), { annee: 2024 });
  assert.deepEqual(per('2024 - Liasse FCI 02.05.2026.pdf', { freq: 'an-1' }), { annee: 2024 });
  assert.deepEqual(per('2025 - IFU Chelsy Invest - édité le 15-02-2026.pdf', { freq: 'an' }), { annee: 2025 });
  assert.deepEqual(per('2025 - Attestation Urssaf FCI - délivrée le 10-01-2026.pdf', { freq: 'an' }), { annee: 2025 });
  // date propre incohérente avec l'année seule : l'année seule gagne (audit 6, A)
  assert.deepEqual(per('2024 - Liasse FCI du 02.05.2026.pdf', { freq: 'an-1' }), { annee: 2024 });
  assert.deepEqual(per('2025 - IFU Chelsy Invest du 28.02.2026.pdf', { freq: 'an' }), { annee: 2025 });
  assert.deepEqual(per('2025 - Relevé du 30/06/2025 - FCI.pdf', { freq: 'an-1' }), { annee: 2025 });
  // « payée le » : seule la date « du » compte
  assert.deepEqual(per('Facture du 15-12-2025 payée le 03-01-2026.pdf', { freq: 'mois', jour: 5 }), { annee: 2025, mois: 12 });
  assert.deepEqual(datePropre('Attestation - né le 12-03-2001.pdf'), null);
  assert.deepEqual(datePropre('Relevé arrêté au 31.12.2025.pdf'), { an: 2025, mois: 12, jour: 31 });
  assert.deepEqual(datePropre('Appel émis le 15/12/2025.pdf'), { an: 2025, mois: 12, jour: 15 });
});

test('Gardés — dates propres : arrêté en fin de mois, émission près du jour, Crédit Agricole, LCL', () => {
  for (const s of SEPS) for (const pre of ['', '2025 - ']) {
    assert.deepEqual(per(`${pre}Relevé de gérance Poulet du 30${s}11${s}2025.pdf`, crg), { annee: 2025, mois: 11 }, `${pre}${s}`);
    assert.deepEqual(per(`${pre}Relevé de gérance Poulet au 30${s}11${s}2025.pdf`, crg), { annee: 2025, mois: 11 }, `${pre}${s}`);
  }
  assert.deepEqual(per('E-relevé des frais bancaires du 27 02 2026.pdf', frais), { annee: 2026, mois: 1 });
  assert.deepEqual(per('Relev  n 004 du 30 04 2025.pdf', { freq: 'mois' }), { annee: 2025, mois: 4 });
  assert.deepEqual(per('LCL Relevé du 05 02 2026.pdf', { freq: 'mois', moisSuivant: true, couvrePrecedent: true, jour: 5 }), { annee: 2026, mois: 1 });
});

test('05/12 : « bail du », « prêt du », « contrat du » = date d’un autre acte, jamais la date propre du document', async () => {
  const { datePropre } = await import('../api/_lmnp_dates.js');
  for (const n of ['Relevé gérance Poulet - bail du 01-07-2019.pdf', 'Attestation intérêts - prêt du 05 06 2019.pdf', 'Quittance - contrat du 01.01.2020.pdf']) assert.equal(datePropre(n), null, n);
  assert.deepEqual(datePropre('Relevé de gérance Poulet du 30 11 2025.pdf'), { an: 2025, mois: 11, jour: 30 });
});
