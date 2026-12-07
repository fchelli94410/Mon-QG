// 07/12 (COL12, 6e relecture) : relecture de l'historique annuel des versements d'une plateforme. Un test par cas relevé.
// GRAVE : en texte (PDF), un montant à milliers par espace (normal, insécable, fin) est TOUJOURS ambigu (colonne Nuits : « Versement
//   2 100,00 » + « 3 200,00 » = « Total 5 300,00 », le total additionne aussi les nuits) : non lu, range le CSV ; seuls ≤ 999,99 ou
//   milliers par point collés « 2.450,00 » ; le total reste contrôlé en plus ;
// MOYEN : CSV, Type / Statut / Description : échec ou attente (failed, returned, reversed, rejeté, échoué, retourné, on hold, in
//   transit, en cours, pending, en attente) = ligne ignorée avec mention ; Type hors liste blanche = pas versé, avec mention ;
// MINEURS : date seule sur sa ligne rattachée seulement si la mise en page le prouve ; date orpheline = non lu ; « Total <autre
//   bien> » = non lu ; ligne de total du CSV contrôlée ; un CSV sans versement de l'année n'écarte pas le PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireHistoriqueVersements as L } from '../api/_historique_versements.js';
import { jugerEntreesLMNP } from '../api/_lmnp_entrees.js';

const H = 'Historique des versements, édité le 31/12/2026\n';
const V = (r) => ('erreur' in r ? r.erreur : r.versements.map((v) => [v.date, v.centimes]));
const MIL = /milliers par espace.*range le CSV de la plateforme/;
const CSV = /range le CSV de la plateforme/;
const nonLu = (t, re, o) => { const r = L(t, o); assert.match(r.erreur || `lu : ${JSON.stringify(r)}`, re); };

// ---------- GRAVE : milliers par espace toujours ambigus en PDF ----------
const NUITS = 'Date Type Nuits Montant versé\n01/03/2026 Versement 2 100,00\n15/03/2026 Versement 3 200,00\n';
test('relecture 6 : colonne Nuits « 2 100,00 » + « 3 200,00 », « Total 5 300,00 » qui additionne les nuits = non lu', () => {
  nonLu(NUITS + 'Total 5 300,00', MIL);
});
test('relecture 6 : colonne Nuits avec total du mois « Total mars 2026 5 300,00 » = non lu', () => {
  nonLu(NUITS + 'Total mars 2026 5 300,00', MIL);
});
test('relecture 6 : colonne Nuits avec € collé « 2 100,00€ » = non lu', () => {
  nonLu('Date Type Nuits Versé\n02/03/2026 Versement 2 100,00€\n16/03/2026 Versement 3 200,00€\nTotal : 5 300,00€', MIL);
});
test('relecture 6 : milliers par espace insécable « 2\u00a0450,00 € » = non lu', () => {
  nonLu(H + 'Versement du 15/03/2026 2\u00a0450,00 €\nTotal : 2.450,00 €', MIL);
});
test('relecture 6 : milliers par espace fine insécable « 2\u202f450,00 € » = non lu', () => {
  nonLu(H + 'Versement du 15/03/2026 2\u202f450,00 €\nTotal : 2.450,00 €', MIL);
});
test('relecture 6 : total à milliers par espace « Total 1 450,00 » = non lu, même si les versements se lisent', () => {
  nonLu(H + 'Versement du 15/03/2026 700,00 €\nVersement du 20/03/2026 750,00 €\nTotal 1 450,00 €', MIL);
});
test('relecture 6 : milliers par point collés « 2.450,00 € » lus (total contrôlé)', () => {
  assert.deepEqual(V(L(H + 'Versement du 15/03/2026 2.450,00 €\nTotal : 2.450,00 €')), [['2026-03-15', 245000]]);
});
test('relecture 6 : montant sans milliers ≤ 999,99 lu (total contrôlé)', () => {
  assert.deepEqual(V(L(H + 'Versement du 15/03/2026 999,99 €\nTotal : 999,99 €')), [['2026-03-15', 99999]]);
});
test('relecture 6 : « 2.450,00 » sans total = toujours non lu (le total reste exigé)', () => {
  nonLu(H + 'Versement du 15/03/2026 2.450,00 €', /aucun total annoncé.*range le CSV/);
});
test('relecture 6 : de bout en bout, PDF à colonne Nuits : historique non lu, entrées en question, banque bloquante', () => {
  const bk = (date, montant) => ({ compte: 'BRED', date, montant, libelle: 'VIR BOOKING.COM BV', sens: 'credit' });
  const P = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
  const r = jugerEntreesLMNP({ entrees: [bk('2026-03-02', 100), bk('2026-03-16', 200)], recettes: [], versements: [P], historiques: { [P]: NUITS + 'Total 5 300,00' }, auj: '2026-12-01' });
  assert.equal(r.historiques[0].lu, false);
  assert.match(r.historiques[0].raison, MIL);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['question', 'question']);
  assert.equal(r.bloquant, true);
});
test('relecture 6 : le commentaire « le total tranche les milliers à espace » a disparu du lecteur', () => {
  const src = fs.readFileSync(new URL('../api/_historique_versements.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /ce contrôle qui tranche les milliers|ne passe pas ce contrôle/);
});

// ---------- MOYEN : CSV, échec ou attente = ligne ignorée avec mention ----------
for (const ty of ['Payout failed', 'Returned payout', 'Payout reversed', 'Versement rejeté', 'Versement échoué', 'Virement retourné', 'Payout on hold', 'Payout in transit', 'Versement en cours', 'Payout pending', 'Versement en attente', 'Versement partiel']) {
  test(`relecture 6 : CSV type « ${ty} » = pas versé, ligne ignorée avec mention`, () => {
    const r = L(`Date;Type;Versé\n15/03/2026;Versement;300,00\n18/03/2026;${ty};300,00`);
    assert.deepEqual(V(r), [['2026-03-15', 30000]]);
    assert.match(r.mentions.join('|'), new RegExp(`ligne 3 : « ${ty} ».*pas versé, ligne ignorée`));
  });
}
test('relecture 6 : CSV type hors liste blanche « Versement manuel » = pas versé, avec mention', () => {
  const r = L('Date;Type;Versé\n15/03/2026;Versement;300,00\n18/03/2026;Versement manuel;50,00');
  assert.deepEqual(V(r), [['2026-03-15', 30000]]);
  assert.match(r.mentions[0], /type « Versement manuel » hors de la liste des versements/);
});
test('relecture 6 : CSV statut « Échoué » seul = aucun versement, non lu avec la mention', () => {
  assert.match(L('Date;Type;Statut;Versé\n15/03/2026;Versement;Échoué;300,00').erreur, /aucun versement lu.*statut « Échoué » : pas versé/);
});
test('relecture 6 : CSV statut « In transit » à côté d’un versement payé : ignoré avec mention', () => {
  const r = L('Date;Type;Status;Paid out\n2026-03-15;Payout;Paid;300.00\n2026-03-18;Payout;In transit;200.00');
  assert.deepEqual(V(r), [['2026-03-15', 30000]]);
  assert.match(r.mentions[0], /statut « In transit »/);
});
test('relecture 6 : CSV sans Type, description « Versement échoué » = ignorée avec mention', () => {
  const r = L('Date;Description;Versé\n15/03/2026;Virement vers votre compte;300,00\n16/03/2026;Versement échoué;300,00');
  assert.deepEqual(V(r), [['2026-03-15', 30000]]);
  assert.match(r.mentions[0], /Versement échoué/);
});
test('relecture 6 : mentions recopiées dans l’historique jugé (etat_lmnp)', () => {
  const C = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.csv';
  const r = jugerEntreesLMNP({ entrees: [{ compte: 'BRED', date: '2026-03-16', montant: 300, libelle: 'VIR BOOKING.COM BV', sens: 'credit' }], recettes: [], versements: [C],
    historiques: { [C]: 'Date;Type;Versé\n15/03/2026;Versement;300,00\n18/03/2026;Payout failed;300,00\n' }, auj: '2026-12-01' });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.historiques[0].mentions[0], /Payout failed/);
});

// ---------- MINEURS ----------
test('relecture 6 : dates seules décalées (dernière date seule avant le total) = non lu', () => {
  nonLu('Historique des versements\n01/01/2026\nVersement 100,00 €\n05/03/2026\nVersement 200,00 €\n20/03/2026\nTotal : 300,00 €', /ligne 6 : date seule sur sa ligne sans versement juste après.*range le CSV/);
});
test('relecture 6 : date seule puis total = non lu', () => {
  nonLu('13/03/2026\nTotal : 100,00 €\n14/03/2026 Versement 100,00 €', /ligne 1 : date seule sur sa ligne sans versement/);
});
test('relecture 6 : date orpheline en fin de fichier = non lu', () => {
  nonLu(H + 'Versement du 01/03/2026 100,00 €\nTotal : 100,00 €\n05/03/2026', /date seule sur sa ligne sans versement juste après/);
});
test('relecture 6 : schéma mêlé (dates seules et versements datés sur leur ligne) = non lu', () => {
  nonLu(H + '01/03/2026\nVersement 100,00 €\nVersement du 05/03/2026 200,00 €\nTotal : 300,00 €', /dates tantôt seules sur leur ligne, tantôt sur la ligne du versement/);
});
test('relecture 6 : même schéma partout (chaque date seule suivie de son versement) = lu', () => {
  assert.deepEqual(V(L('Historique des versements\n01/03/2026\nVersement 100,00 €\n15/03/2026\nVersement 200,00 €\nTotal : 300,00 €')), [['2026-03-01', 10000], ['2026-03-15', 20000]]);
});
test('relecture 6 : « Total Studio Arles 300,00 » qui nomme un autre bien connu = non lu', () => {
  nonLu(H + 'Versement du 01/03/2026 100,00 €\nVersement du 15/03/2026 200,00 €\nTotal Studio Arles 300,00', /total qui nomme un autre bien.*range le CSV/, { neutres: ['Saint-Maurice'], autres: ['Arles'] });
});
test('relecture 6 : « Total Saint-Maurice 300,00 » (le bien du fichier) = total accepté', () => {
  assert.deepEqual(V(L(H + 'Versement du 01/03/2026 100,00 €\nVersement du 15/03/2026 200,00 €\nTotal Saint-Maurice 300,00', { neutres: ['Saint-Maurice'], autres: ['Arles'] })), [['2026-03-01', 10000], ['2026-03-15', 20000]]);
});
test('relecture 6 : de bout en bout, PDF de Saint-Maurice dont le total nomme Arles = non lu', () => {
  const P = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
  const r = jugerEntreesLMNP({ entrees: [], recettes: [], versements: [P], historiques: { [P]: H + 'Versement du 01/03/2026 100,00 €\nTotal Arles : 100,00 €' }, auj: '2026-12-01' });
  assert.match(r.historiques[0].raison, /total qui nomme un autre bien/);
});
test('relecture 6 : CSV avec ligne de total différente des versements = non lu', () => {
  assert.match(L('Date;Type;Versé\n15/03/2026;Versement;300,00\nTotal;;400,00').erreur, /total annoncé \(400\.00 €\) différent/);
});
test('relecture 6 : CSV avec ligne de total égale aux versements = lu, total annoncé gardé', () => {
  const r = L('Date;Type;Versé\n15/03/2026;Versement;300,00\nTotal;;300,00');
  assert.deepEqual(V(r), [['2026-03-15', 30000]]);
  assert.equal(r.totalAnnonce, 30000);
});
const bk = (date, montant) => ({ compte: 'BRED', date, montant, libelle: 'VIR BOOKING.COM BV', sens: 'credit' });
const P26 = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
const C26 = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.csv';
const CSV_2025 = 'Date;Type;Versé\n30/12/2025;Versement;50,00\n';
test('relecture 6 : CSV sans versement de l’année + PDF lu : le PDF compte (entrée classée par le PDF)', () => {
  const r = jugerEntreesLMNP({ entrees: [bk('2026-03-16', 300)], recettes: [], versements: [P26, C26], auj: '2026-12-01',
    historiques: { [P26]: H + 'Versement du 15/03/2026 300,00 €\nTotal : 300,00 €', [C26]: CSV_2025 } });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.lignes[0].lib, /Saint-Maurice\.pdf/);
  assert.equal(r.bloquant, false);
});
test('relecture 6 : CSV sans versement de l’année + PDF illisible : le PDF reste « non lu » (bloquant)', () => {
  const r = jugerEntreesLMNP({ entrees: [bk('2026-03-16', 300)], recettes: [], versements: [P26, C26], auj: '2026-12-01',
    historiques: { [P26]: H + 'Versement du 15/03/2026 300,00 €', [C26]: CSV_2025 } });
  assert.match(JSON.stringify(r.historiquesNonLus), CSV);
  assert.equal(r.bloquant, true);
});
