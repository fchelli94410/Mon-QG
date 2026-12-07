// 07/12 (COL12, fin côté code) : l'historique annuel des versements d'une plateforme est RELU (api/_historique_versements.js) :
// une entrée bancaire n'est classée que par un versement de l'historique (même montant au centime, date à ±5 jours, un versement
// sert une fois) ; entrée sans versement = question obligatoire ; total ≠ entrées reçues = écart signalé ; fichier illisible =
// « non lu », jamais classé. Pièces attendues listées une à une (nom, dossier, date limite) dans l'état et à l'écran LMNP.
// Aucun historique réel dans tests/donnees : fichiers écrits ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { lireHistoriqueVersements, montantVerse } from '../api/_historique_versements.js';
import { jugerEntreesLMNP, entreesDuPointage, dossiersDuCompte } from '../api/_lmnp_entrees.js';

const e = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'credit' });
const SM = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
const CSV = 'LMNP26/Arles/Airbnb - transactions 2026 - Arles.csv';
const booking = (texte, entrees, auj = '2026-12-06') => jugerEntreesLMNP({ entrees, recettes: [], versements: [SM], historiques: { [SM]: texte }, auj });

test('lecteur : CSV Airbnb en français : seules les lignes « Versement » comptent, colonne « Versé »', () => {
  const r = lireHistoriqueVersements('Date;Type;Code de confirmation;Montant;Versé\n06/03/2026;Versement;;;1100,00\n01/03/2026;Réservation;HM123;1 200,00;\n06/08/2026;Versement;;;"640,50"\n');
  assert.deepEqual(r.versements, [{ date: '2026-03-06', centimes: 110000 }, { date: '2026-08-06', centimes: 64050 }]);
  assert.equal(r.total, 174050);
});

test('lecteur : CSV anglais : mm/jj reconnu par un jour > 12 ; toutes les dates ambiguës = non lu (jamais deviné)', () => {
  assert.deepEqual(lireHistoriqueVersements('Date,Type,Confirmation Code,Amount,Paid Out\n03/15/2026,Payout,,,"1,100.00"\n04/02/2026,Payout,,,640.50\n').versements, [{ date: '2026-03-15', centimes: 110000 }, { date: '2026-04-02', centimes: 64050 }]);
  assert.match(lireHistoriqueVersements('Date,Type,Paid Out\n03/05/2026,Payout,100.00\n04/02/2026,Payout,640.50\n').erreur, /ambiguës/);
});

test('lecteur : montant illisible ou à deviner (« 1,234 », plusieurs montants sur la ligne, total annoncé différent, fichier vide) = non lu', () => {
  assert.equal(montantVerse('1,234'), null);
  assert.equal(montantVerse('1.234'), null);
  assert.equal(montantVerse('1 234,56 €'), 123456);
  assert.equal(montantVerse('1,234.56'), 123456);
  assert.match(lireHistoriqueVersements('Date;Type;Versé\n06/03/2026;Versement;1,234\n').erreur, /ligne 2 : montant/);
  assert.match(lireHistoriqueVersements('Historique des versements\n06/03/2026 Brut 1 302,40 Commission 202,40 Net 1 100,00').erreur, /plusieurs dates ou montants/);
  assert.match(lireHistoriqueVersements('Historique des versements\nVersement du 06/03/2026 1 100,00 €\nTotal 1 000,00 €').erreur, /total annoncé/);
  assert.match(lireHistoriqueVersements('').erreur, /vide/);
  assert.match(lireHistoriqueVersements(null).erreur, /non lu/);
});

test('lecteur : PDF (texte par pages) : une date et un montant par ligne, total annoncé vérifié', () => {
  const r = lireHistoriqueVersements('=== Page 1 ===\nHistorique des versements Booking 2026\nVersement du 06/03/2026 1 100,00 €\nVersement du 6 août 2026 640,50 €\nTotal 1 740,50 €');
  assert.deepEqual(r.versements, [{ date: '2026-03-06', centimes: 110000 }, { date: '2026-08-06', centimes: 64050 }]);
  assert.equal(r.totalAnnonce, 174050);
});

test('entrée = versement de l’historique relu : même montant au centime et date à ±5 jours = classée ; à 6 jours ou 1 centime d’écart = question obligatoire', () => {
  const texte = 'Historique des versements\nVersement du 01/03/2026 1 100,00 €\nVersement du 01/08/2026 640,51 €';
  const r = booking(texte, [e('BRED', '2026-03-06', 1100, 'VIR BOOKING.COM BV'), e('BRED', '2026-08-01', 640.5, 'VIR BOOKING.COM BV')]);
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.lignes[0].lib, /versement Booking du 01\/03\/2026 \(1100,00 €\) lu dans l'historique 2026/);
  assert.equal(r.lignes[1].statut, 'question', '1 centime d’écart : pas ce versement');
  assert.match(r.questions[0].question, /aucun versement Booking de ce montant à ±5 jours dans l'historique 2026 relu.*c'est quoi \?/);
  assert.equal(r.bloquant, true);
  const loin = booking(texte, [e('BRED', '2026-03-07', 1100, 'VIR BOOKING.COM BV')]);
  assert.equal(loin.lignes[0].statut, 'question', '6 jours : trop loin');
});

test('un versement de l’historique ne sert qu’une fois : deux entrées identiques, un seul versement = une classée, une question', () => {
  const r = booking('Historique des versements\nVersement du 06/03/2026 500,00 €', [e('BRED', '2026-03-06', 500, 'VIR BOOKING.COM BV'), e('BRED', '2026-03-08', 500, 'VIR BOOKING.COM BV')]);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['classée', 'question']);
});

test('total de l’historique comparé aux entrées reçues de l’année : différent = écart signalé ; égal = aucun écart', () => {
  const egal = booking('Historique des versements\nVersement du 06/03/2026 500,00 €', [e('BRED', '2026-03-06', 500, 'VIR BOOKING.COM BV')]);
  assert.deepEqual(egal.ecarts, []);
  assert.equal(egal.historiques[0].totalHistorique, 50000);
  const manque = booking('Historique des versements\nVersement du 06/03/2026 500,00 €\nVersement du 06/09/2026 300,00 €', [e('BRED', '2026-03-06', 500, 'VIR BOOKING.COM BV')]);
  assert.equal(manque.ecarts.length, 1);
  assert.match(manque.ecarts[0], /800,00 € versés selon le fichier, 500,00 € reçus sur BRED : écart de 300,00 € \(versements pas reçus\)/);
});

test('historique illisible : « non lu », il ne classe rien (pièce attendue puis question après la date limite)', () => {
  const r = booking('Historique des versements\n06/03/2026 Brut 1 302,40 Net 1 100,00', [e('BRED', '2026-03-06', 1100, 'VIR BOOKING.COM BV')], '2026-04-01');
  assert.equal(r.lignes[0].statut, 'pièce attendue');
  assert.match(r.piecesAttendues[0].raison, /historique rangé mais non lu : .*Historique des versements - Saint-Maurice\.pdf/);
  assert.match(r.historiquesNonLus[0], /non lu \(ligne 2 : plusieurs dates ou montants/);
  assert.equal(r.historiques[0].lu, false);
  const absent = booking(undefined, [e('BRED', '2026-03-06', 1100, 'VIR BOOKING.COM BV')], '2026-06-01');
  assert.equal(absent.lignes[0].statut, 'question');
  assert.equal(absent.classees, 0);
});

test('historique relu sans le versement, mais virement de Franck vers lui-même (règle « entre tes comptes ») : classé virement interne, pas de question', () => {
  const r = booking('Historique des versements\nVersement du 06/01/2026 10,00 €', [e('BRED', '2026-03-06', 120, 'VIR SEPA FRANCK CHELLI REMB BOOKING')]);
  assert.equal(r.lignes[0].statut, 'classée');
  assert.equal(r.lignes[0].sorte, 'virement interne');
});

test('CSV d’historique relu avec entreesDuPointage : lire.texte appelé pour l’historique ; lecture en panne = non lu', async () => {
  const p = { entrees: [e('Crédit Agricole', '2026-11-20', 5000, 'VIR AIRBNB PAYMENTS')], versements: [CSV] };
  const lus = [];
  const ok = await entreesDuPointage(p, { registre: async () => ({ recettes: [], charges: [] }), decisions: async () => ({}), texte: async (c) => { lus.push(c); return 'Date;Type;Versé\n18/11/2026;Versement;5000,00\n'; } });
  assert.deepEqual(lus, [CSV]);
  assert.equal(ok.classees, 1);
  const panne = await entreesDuPointage(p, { registre: async () => ({ recettes: [], charges: [] }), decisions: async () => ({}), texte: async () => { throw new Error('OneDrive a répondu 503'); } });
  assert.equal(panne.classees, 0);
  assert.equal(panne.historiquesNonLus.length, 1);
  assert.match(panne.consigne, /historiquesNonLus/);
});

test('pièces attendues listées une à une : nom exact à donner, dossier(s) du bien payé par le compte, date limite', () => {
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-11-06', 1100, 'VIR BOOKING.COM BV'), e('Compte inconnu', '2026-11-07', 80, 'VIR AIRBNB PAYMENTS')], recettes: [], auj: '2026-12-06' });
  const [bred, libre] = r.piecesAttendues;
  assert.equal(bred.nom, '2026-11-06 - Booking - Relevé de versement - 1100,00 €.pdf');
  assert.equal(bred.nomHistorique, '2026 - Booking - Historique des versements.pdf');
  assert.deepEqual(bred.dossiers, ['01 - Immobilier/11.LMNP/113-Saint-Maurice - Résidence principale']);
  assert.equal(bred.limite, '2027-01-15');
  assert.deepEqual(libre.dossiers, []);
  assert.equal(dossiersDuCompte('Crédit Agricole').length, 3, 'Crédit Agricole paie Courbevoie, Arles et Saint-Maurice');
});

test('écran LMNP : chaque pièce attendue affichée (nom, dossier, date limite), écarts et historiques non lus aussi ; fichier chargé avant lmnp-afaire.js', () => {
  const window = /** @type {any} */ ({});
  new Function('window', fs.readFileSync(new URL('../public/lmnp-pieces-attendues.js', import.meta.url), 'utf8'))(window);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-11-06', 1100, 'VIR BOOKING.COM BV')], recettes: [], auj: '2026-12-06' });
  const html = window.LMNPPiecesAttendues({ ...r, ecarts: ['historique 2026 : écart de 300,00 €'], historiquesNonLus: ['x.pdf : non lu (vide)'] }, { esc });
  assert.match(html, /Pièces de plateforme attendues \(1\)/);
  assert.match(html, /Range « 2026-11-06 - Booking - Relevé de versement - 1100,00 €\.pdf »/);
  assert.match(html, /dans 01 - Immobilier\/11\.LMNP\/113-Saint-Maurice - Résidence principale/);
  assert.match(html, /avant le 15\/01\/2027/);
  assert.match(html, /Écarts des historiques de plateforme \(1\)/);
  assert.match(html, /non lus \(1\).*ne classe aucune entrée/);
  assert.equal(window.LMNPPiecesAttendues({ piecesAttendues: [], ecarts: [], historiquesNonLus: [] }, { esc }), '');
  // onglet « À faire » : la liste y est rendue
  new Function('window', fs.readFileSync(new URL('../public/lmnp-afaire.js', import.meta.url), 'utf8'))(window);
  const d = { total: { ok: 1 }, biens: [], pointage: { aJustifier: [], juge: { entrees: r } } };
  const vue = window.LMNPAFaire.vue(d, { esc, aRecuperer: () => '', aClasser: () => '', paiements: () => '', carteBien: () => '', legende: '', nJeu: 0, ligneClose: '' });
  assert.match(vue, /Pièces de plateforme attendues \(1\)/);
  const page = fs.readFileSync(new URL('../public/lmnp.html', import.meta.url), 'utf8');
  assert.ok(page.indexOf('lmnp-pieces-attendues.js') > 0 && page.indexOf('lmnp-pieces-attendues.js') < page.indexOf('lmnp-afaire.js'));
});

test('ligne d’arrivée : historique de plateforme en écart ou non lu compté (jamais 100 %)', async () => {
  const AN = new Date().getFullYear();
  const app = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  const banque = { bloquant: false, bloquantDebits: false, entrees: { questions: [], piecesAttendues: [], ecarts: ['écart'], historiquesNonLus: [] } };
  const rep = (u) => (u === `/api/gestion?s=fci&an=${AN}` ? { groupes: [{ docs: [{ cases: [{ etat: 'ok' }] }] }], banque } : { erreur: 'x' });
  const ctx = { document: { getElementById: () => app }, window: { QG_lisible: (m) => m }, fetch: async (u) => ({ status: 200, ok: true, json: async () => rep(u) }), console, Date, URL, setTimeout };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), ctx);
  await new Promise((r) => setTimeout(r, 100));
  const i = app.innerHTML.indexOf('<span class="arr-nom">FCI</span>'), l = app.innerHTML.slice(i, app.innerHTML.indexOf('</a>', i));
  assert.match(l, /banque : 1 historique de plateforme à revoir \(écart ou non lu\)/);
  assert.match(l, /99 %/);
});
