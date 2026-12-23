// 07/12 (COL12, fin côté code) : l'historique annuel des versements d'une plateforme est RELU (api/_historique_versements.js) :
// une entrée bancaire n'est classée que par un versement de l'historique (même montant au centime, date à ±5 jours, appariement
// sans départage, jamais ambigu) ; entrée sans versement = question obligatoire ; compte à plusieurs biens : entrée rattachée au bien ;
// total ≠ entrées reçues = écart bloquant ; fichier illisible = « non lu », bloquant, jamais classé. Pièces attendues listées une
// à une (nom, dossier, date limite) dans l'état et à l'écran LMNP. 1re relecture du 07/12 : un test par cas relevé.
// Aucun historique réel dans tests/donnees : fichiers écrits ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { lireHistoriqueVersements, montantVerse, pairesSures } from '../api/_historique_versements.js';
import { jugerEntreesLMNP as jugerBrut, entreesDuPointage, dossiersDuCompte, texteHistorique } from '../api/_lmnp_entrees.js';
import { jugerAvecTotaux as jugerEntreesLMNP, avecTotal, avecTotalAttendu } from './historiques-aide.js'; // 5e relecture : historiques texte avec leur total

const e = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'credit' });
const SM = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
const CSV = 'LMNP26/Arles/Airbnb - transactions 2026 - Arles.csv';
const H = 'Historique des versements, édité le 31/12/2026\n'; // une date dont le jour > 12 : jj/mm prouvé
const booking = (texte, entrees, auj = '2026-12-06') => jugerEntreesLMNP({ entrees, recettes: [], versements: [SM], historiques: { [SM]: texte }, auj });
const bk = (date, montant) => e('BRED', date, montant, 'VIR BOOKING.COM BV');

test('lecteur : CSV Airbnb en français : seules les lignes « Versement » comptent, colonne « Versé »', () => {
  const r = lireHistoriqueVersements('Date;Type;Code de confirmation;Montant;Versé\n06/03/2026;Versement;;;1100,00\n13/03/2026;Réservation;HM123;1 200,00;\n06/08/2026;Versement;;;"640,50"\n');
  assert.deepEqual(r.versements, [{ date: '2026-03-06', centimes: 110000 }, { date: '2026-08-06', centimes: 64050 }]);
  assert.equal(r.total, 174050);
});

test('lecteur (relecture 1) : texte : réservation et frais (même entre parenthèses) jamais des versements ; ligne datée sans mot = non lu', () => {
  const r = lireHistoriqueVersements(H + '15/03/2026 Réservation 120,00 €\n16/03/2026 Frais de service (18,00)\nVersement du 20/03/2026 102,00 €\nTotal : 102,00 €');
  assert.deepEqual(r.versements, [{ date: '2026-03-20', centimes: 10200 }]);
  assert.match(lireHistoriqueVersements(H + '15/03/2026 Opération 120,00 €\nVersement du 20/03/2026 102,00 €').erreur, /ligne 2 : opération datée qu'on ne sait pas classer/);
  assert.match(lireHistoriqueVersements(H + 'Versement du 20/03/2026 (102,00)').erreur, /négatif ou de signe incertain/);
  assert.match(lireHistoriqueVersements(H + 'Versement du 20/03/2026 -102,00').erreur, /négatif ou de signe incertain/);
  assert.match(lireHistoriqueVersements(H + 'Versement après frais du 20/03/2026 102,00').erreur, /versement et frais sur la même ligne/);
  assert.equal(montantVerse('(18,00)'), -1800);
});

test('lecteur (relecture 2) : « Montant total versé au 31/12/2026 : 450,00 » = total annoncé, jamais un versement', () => {
  const ok = lireHistoriqueVersements('Historique\nVersement du 20/03/2026 450,00 €\nMontant total versé au 31/12/2026 : 450,00');
  assert.deepEqual(ok.versements, [{ date: '2026-03-20', centimes: 45000 }]);
  assert.equal(ok.totalAnnonce, 45000);
  assert.match(lireHistoriqueVersements('Historique\nVersement du 20/03/2026 400,00 €\nMontant total versé au 31/12/2026 : 450,00').erreur, /total annoncé \(450\.00 €\) différent/);
});

test('lecteur (relecture 3) : CSV : jj/mm seulement sur preuve du fichier (jour > 12 ou ISO) ; sans preuve = non lu, même en-têtes français', () => {
  assert.match(lireHistoriqueVersements('Date;Type;Versé\n06/03/2026;Versement;100,00\n04/02/2026;Versement;50,00\n').erreur, /aucune date du fichier ne permet de trancher/);
  assert.deepEqual(lireHistoriqueVersements('Date;Type;Versé\n06/03/2026;Versement;100,00\n14/02/2026;Réservation;\n').versements, [{ date: '2026-03-06', centimes: 10000 }]);
  assert.deepEqual(lireHistoriqueVersements('Date;Type;Versé\n2026-03-06;Versement;100,00\n').versements, [{ date: '2026-03-06', centimes: 10000 }]);
  assert.deepEqual(lireHistoriqueVersements('Date,Type,Confirmation Code,Amount,Paid Out\n03/15/2026,Payout,,,"1,100.00"\n04/02/2026,Payout,,,640.50\n').versements, [{ date: '2026-03-15', centimes: 110000 }, { date: '2026-04-02', centimes: 64050 }]);
  assert.match(lireHistoriqueVersements('Date,Type,Paid Out\n03/15/2026,Payout,1.00\n15/03/2026,Payout,2.00\n').erreur, /trancher/, 'preuves contraires = non lu');
});

test('lecteur (relecture 7) : montant entier « 450 » lu ; montant à deviner ou opération illisible = non lu ; devise autre que l’euro = non lu', () => {
  assert.deepEqual(lireHistoriqueVersements(H + 'Versement du 20/03/2026 450 €\nTotal : 450,00 €').versements, [{ date: '2026-03-20', centimes: 45000 }]);
  assert.deepEqual(lireHistoriqueVersements('Date;Type;Versé\n2026-03-20;Versement;450\n').versements, [{ date: '2026-03-20', centimes: 45000 }]);
  assert.equal(montantVerse('1,234'), null);
  assert.equal(montantVerse('1 234,56 €'), 123456);
  assert.match(lireHistoriqueVersements(H + 'Versement du 20/03/2026 1,234').erreur, /sans montant strict lisible/);
  assert.match(lireHistoriqueVersements('Date;Type;Versé\n2026-03-20;Ajustement;12,00\n2026-03-21;Bonus;5,00\n').erreur, /type « Bonus » inconnu/);
  assert.match(lireHistoriqueVersements('Date;Type;Devise;Versé\n2026-03-20;Versement;USD;450\n').erreur, /devise « USD »/);
  assert.match(lireHistoriqueVersements(H + 'Versement du 20/03/2026 450,00 USD').erreur, /autre devise/);
  assert.match(lireHistoriqueVersements(H + '06/03/2026 Brut 1 302,40 Net 1 100,00').erreur, /ne sait pas classer/);
  assert.match(lireHistoriqueVersements(H + 'Versement du 06/03/2026 brut 1 302,40 net 1 100,00').erreur, /milliers par espace.*range le CSV de la plateforme/);
  assert.match(lireHistoriqueVersements(H + 'Versement du 06/03/2026 : 302,40 € 100,00 €').erreur, /plusieurs dates ou montants/);
  assert.match(lireHistoriqueVersements('').erreur, /vide/);
});

test('lecteur : PDF (texte par pages) : en-tête et date « 6 août 2026 » lus, total annoncé vérifié', () => {
  const r = lireHistoriqueVersements('=== Page 1 ===\nHistorique des versements Booking 2026\nVersement du 13/03/2026 1.100,00 €\nVersement du 6 août 2026 640,50 €\nTotal : 1.740,50 €');
  assert.deepEqual(r.versements, [{ date: '2026-03-13', centimes: 110000 }, { date: '2026-08-06', centimes: 64050 }]);
});

test('entrée = versement de l’historique relu : même montant au centime et date à ±5 jours = classée ; 6 jours ou 1 centime d’écart = question', () => {
  const texte = H + 'Versement du 01/03/2026 1 100,00 €\nVersement du 01/08/2026 640,51 €';
  const r = booking(texte, [bk('2026-03-06', 1100), bk('2026-08-01', 640.5)]);
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.lignes[0].lib, /versement Booking du 01\/03\/2026 \(1100,00 €\) lu dans l'historique 2026/);
  assert.equal(r.lignes[1].statut, 'question');
  assert.match(r.questions[0].question, /aucun versement Booking de ce montant à ±5 jours dans l'historique 2026 relu.*c'est quoi \?/);
  assert.equal(booking(texte, [bk('2026-03-07', 1100)]).lignes[0].statut, 'question', '6 jours : trop loin');
});

test('un versement ne sert qu’une fois (relecture 3) : deux entrées pour un seul versement = jamais « la plus proche » : les deux en question', () => {
  const r = booking(H + 'Versement du 06/03/2026 500,00 €', [bk('2026-03-06', 500), bk('2026-03-08', 500)]);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['question', 'question']);
  assert.ok(r.questions.every((q) => /plusieurs versements Booking.*lequel est-ce \?/.test(q.question)));
});

test('appariement (relecture 3) : aucun départage au plus petit écart ; un versement à 2 entrées possibles = tout le groupe en question', () => {
  // A (06/03) peut aller avec X (06/03) ou Y (10/03) ; B (01/03) seulement avec X, mais X a 2 entrées possibles : les deux en question
  const r = booking(H + 'Versement du 06/03/2026 500,00 €\nVersement du 10/03/2026 500,00 €', [bk('2026-03-06', 500), bk('2026-03-01', 500)]);
  assert.deepEqual(r.lignes.map((l) => l.statut), ['question', 'question']);
  assert.deepEqual([...pairesSures([6, 1], [6, 10]).ambigues].sort(), [0, 1]);
  assert.deepEqual([...pairesSures([1, 2], [4, 5]).ambigues], [0, 1], 'appariement croisé : les deux entrées ambiguës');
  assert.deepEqual([...pairesSures([1, 20], [2, 22]).sures], [[0, 0], [1, 1]], 'paires seules dans leur fenêtre : sûres');
  const amb = booking(H + 'Versement du 04/03/2026 500,00 €\nVersement du 08/03/2026 500,00 €', [bk('2026-03-06', 500)]);
  assert.equal(amb.lignes[0].statut, 'question');
  assert.match(amb.questions[0].question, /plusieurs versements Booking.*lequel est-ce \?/);
});

test('compte qui paie plusieurs biens (relecture 5) : entrée non rattachée = « quel bien ? » ; total comparé aux seules entrées du bien', () => {
  const v = [CSV], historiques = { [CSV]: 'Date;Type;Versé\n18/11/2026;Versement;5000,00\n' };
  const sans = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-11-20', 5000, 'VIR AIRBNB PAYMENTS')], recettes: [], versements: v, historiques, auj: '2026-12-06' });
  assert.equal(sans.lignes[0].statut, 'question');
  assert.match(sans.questions[0].question, /paie plusieurs biens \(.*Arles.*\).*quel bien \?/);
  const r = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-11-20', 5000, 'VIR AIRBNB ARLES'), e('Crédit Agricole', '2026-10-02', 900, 'VIR AIRBNB COURBEVOIE')], recettes: [], versements: v, historiques, auj: '2026-12-06' });
  assert.equal(r.lignes.find((l) => l.montant === 5000).statut, 'classée');
  assert.notEqual(r.lignes.find((l) => l.montant === 900).statut, 'classée', 'Courbevoie : pas classée sur l’historique d’Arles');
  assert.ok(!r.questions.some((q) => /quel bien/.test(q.question)), 'rattachée à Courbevoie : pas de « quel bien ? »');
  assert.deepEqual(r.ecarts, [], 'l’Airbnb de Courbevoie ne fait pas d’écart sur l’historique d’Arles');
  assert.equal(r.historiques[0].recu, 500000);
});

test('écart de total (relecture 6) : signalé et bloquant ; égal = aucun écart', () => {
  const egal = booking(H + 'Versement du 06/03/2026 500,00 €', [bk('2026-03-06', 500)]);
  assert.deepEqual(egal.ecarts, []);
  assert.equal(egal.bloquant, false);
  const manque = booking(H + 'Versement du 06/03/2026 500,00 €\nVersement du 06/09/2026 300,00 €', [bk('2026-03-06', 500)]);
  assert.match(manque.ecarts[0], /800,00 € versés selon le fichier, 500,00 € reçus pour Saint-Maurice sur BRED : écart de 300,00 € \(versements pas reçus\)/);
  assert.equal(manque.questions.length, 0);
  assert.equal(manque.bloquant, true);
});

test('historique illisible (relecture 6) : « non lu », ne classe rien, banque bloquante', () => {
  const r = booking(H + '06/03/2026 Brut 1 302,40 Net 1 100,00', [bk('2026-03-06', 1100)], '2026-04-01');
  assert.equal(r.lignes[0].statut, 'pièce attendue');
  assert.match(r.piecesAttendues[0].raison, /historique rangé mais non lu : .*Saint-Maurice\.pdf/);
  assert.match(r.historiquesNonLus[0], /non lu \(ligne 2 : opération datée/);
  assert.equal(r.bloquant, true);
  assert.equal(booking(undefined, [bk('2026-03-06', 1100)], '2026-06-01').classees, 0);
});

test('versement de décembre N-1 reçu en janvier N : rapproché à ±5 jours à cheval sur l’année, compté pour l’historique N-1', () => {
  const H25 = 'LMNP26/Saint-Maurice/2025 - Booking - Historique des versements - Saint-Maurice.pdf';
  const r = jugerEntreesLMNP({ entrees: [bk('2026-01-03', 300)], recettes: [], versements: [H25], historiques: { [H25]: 'Historique, édité le 31/12/2025\nVersement du 30/12/2025 300,00 €' }, auj: '2026-01-10' });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.deepEqual(r.ecarts, []);
});

test('historique relu sans le versement, mais virement de Franck vers lui-même (« entre tes comptes ») : virement interne', () => {
  const r = booking(H + 'Versement du 06/01/2026 10,00 €', [e('BRED', '2026-03-06', 120, 'VIR SEPA FRANCK CHELLI REMB BOOKING')]);
  assert.equal(r.lignes[0].sorte, 'virement interne');
});

test('entreesDuPointage : lire.texte appelé pour l’historique ; lecture en panne = non lu ; texteHistorique passe la date de modification', async () => {
  const p = { entrees: [e('Crédit Agricole', '2026-11-20', 5000, 'VIR AIRBNB ARLES')], versements: [CSV] };
  const lus = [];
  const base = { registre: async () => ({ recettes: [], charges: [] }), decisions: async () => ({}) };
  const ok = await entreesDuPointage(p, { ...base, texte: async (c) => { lus.push(c); return 'Date;Type;Versé\n18/11/2026;Versement;5000,00\n'; } });
  assert.deepEqual(lus, [CSV]);
  assert.equal(ok.classees, 1);
  const panne = await entreesDuPointage(p, { ...base, texte: async () => { throw new Error('OneDrive a répondu 503'); } });
  assert.equal(panne.classees, 0);
  assert.equal(panne.bloquant, true);
  assert.match(panne.consigne, /historiquesNonLus/);
  const vus = [];
  const t = await texteHistorique('RACINE', CSV, { meta: async (c) => (vus.push(c), { lastModifiedDateTime: '2026-12-01T10:00:00Z' }), texteDe: async (f) => JSON.stringify(f) });
  assert.deepEqual(JSON.parse(t), { dossier: 'RACINE/LMNP26/Arles', nom: 'Airbnb - transactions 2026 - Arles.csv', modifie: '2026-12-01T10:00:00Z', colonnes: false });
  await assert.rejects(texteHistorique('RACINE', CSV, { meta: async () => null, texteDe: async () => 'x' }), /introuvable/);
});

test('pièces attendues listées une à une : nom exact à donner, dossier(s) du bien payé par le compte, date limite', () => {
  const r = jugerEntreesLMNP({ entrees: [bk('2026-11-06', 1100), e('Compte inconnu', '2026-11-07', 80, 'VIR AIRBNB PAYMENTS')], recettes: [], auj: '2026-12-06' });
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
  const r = jugerEntreesLMNP({ entrees: [bk('2026-11-06', 1100)], recettes: [], auj: '2026-12-06' });
  const html = window.LMNPPiecesAttendues({ ...r, ecarts: ['historique 2026 : écart de 300,00 €'], historiquesNonLus: ['x.pdf : non lu (vide)'] }, { esc });
  assert.match(html, /Pièces de plateforme attendues \(1\)/);
  assert.match(html, /Range « 2026-11-06 - Booking - Relevé de versement - 1100,00 €\.pdf »/);
  assert.match(html, /dans 01 - Immobilier\/11\.LMNP\/113-Saint-Maurice - Résidence principale/);
  assert.match(html, /avant le 15\/01\/2027/);
  assert.match(html, /Écarts des historiques de plateforme \(1\)/);
  assert.match(html, /non lus \(1\).*ne classe aucune entrée/);
  assert.equal(window.LMNPPiecesAttendues({ piecesAttendues: [], ecarts: [], historiquesNonLus: [] }, { esc }), '');
  new Function('window', fs.readFileSync(new URL('../public/lmnp-jeu.js', import.meta.url), 'utf8'))(window);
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
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/reglages.js', import.meta.url), 'utf8'), ctx); vm.runInContext(fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), ctx);
  await new Promise((r) => setTimeout(r, 100));
  const i = app.innerHTML.indexOf('<span class="arr-nom">FCI</span>'), l = app.innerHTML.slice(i, app.innerHTML.indexOf('</a>', i));
  assert.match(l, /banque : 1 historique de plateforme à revoir \(écart ou non lu\)/);
  assert.match(l, /Pas prête/);
});

// ---------- 2e relecture du 07/12 ----------
const T = (texte) => lireHistoriqueVersements(avecTotal(texte));
const V = (texte) => (T(texte).versements || []).map((v) => [v.date, v.centimes]);

test('relecture 2.1 : ligne datée de versement au montant non reconnu = non lu (plus de ligne sautée) ; « 2000 » sans € = non lu ; « 300,00EUR », « EUR450.00 » lus', () => {
  assert.match(T('2026-04-15 Versement 2000\n').erreur, /sans montant strict lisible/, 'entier sans € ni décimales : pas un montant strict');
  assert.deepEqual(V('2026-04-15 Versement 300,00EUR\nTotal : 300,00 €\n'), [['2026-04-15', 30000]]);
  assert.deepEqual(V('2026-04-15 Versement EUR450.00\nTotal : 450,00 €\n'), [['2026-04-15', 45000]]);
  assert.match(T('2026-03-15 Versement 450,00 €\n2026-04-15 Versement x450,00\n').erreur, /ligne 2 : versement sans montant strict lisible/);
  assert.match(T('2026-03-15 Versement 450,00 €\n2026-04-15 Versement du jour\n').erreur, /ligne 2 : versement daté sans montant lisible/);
  assert.match(T('2026-04-15 Versement 2026\n').erreur, /sans montant strict lisible/, 'année sans € : jamais prise pour un montant');
});

test('relecture 2.2 : appariement en temps quasi linéaire : 1000 versements de même montant en moins d’une seconde', () => {
  const dv = [...Array(1000)].map((_, j) => j * 11), t = Date.now(), r = pairesSures(dv.map((d) => d + 1), dv);
  assert.ok(Date.now() - t < 1000, `${Date.now() - t} ms`);
  assert.equal(r.sures.size, 1000);
  // de bout en bout : 1000 entrées d'un historique de 1000 versements
  const jours = [...Array(1000)].map((_, j) => new Date(Date.UTC(2026, 0, 1 + Math.floor(j / 3))).toISOString().slice(0, 10));
  const texte = H + jours.map((d, j) => `Versement du ${d} ${100 + (j % 7)},00 €`).join('\n');
  const t2 = Date.now(), r2 = booking(texte, jours.map((d, j) => bk(d, 100 + (j % 7))));
  assert.ok(Date.now() - t2 < 3000, `${Date.now() - t2} ms`);
  assert.equal(r2.historiques[0].lu, true);
});

test('relecture 2.3 : négatifs « –450,00 », « 450,00- », « €-450,00 » = non lu ; « CR » / « DB » (signe incertain) = non lu', () => {
  for (const x of ['–450,00 €', '450,00- €', '€-450,00', '450,00 CR', '450,00 € –']) assert.match(T(`2026-03-15 Versement ${x}\n`).erreur, /négatif ou de signe incertain/, x);
  assert.equal(montantVerse('–450,00'), -45000);
  assert.equal(montantVerse('450,00-'), -45000);
  assert.equal(montantVerse('450,00 DB'), null);
  assert.match(T('Date;Versé\n2026-03-15;450,00-\n').erreur, /négatif/);
});

test('relecture 2.4 : versement annulé, annulation, refund, remboursé = jamais un versement', () => {
  assert.deepEqual(V('2026-03-15 Versement annulé 450,00\n2026-03-16 Versement 100,00\nTotal : 100,00 €\n'), [['2026-03-16', 10000]]);
  assert.deepEqual(V('Date;Type;Versé\n2026-03-15;Annulation versement;450,00\n2026-03-16;Payout refund;12,00\n2026-03-17;Versement;100,00\n'), [['2026-03-17', 10000]]);
  assert.match(T('2026-03-15 Versement remboursé 450,00\n').erreur, /aucun versement/);
});

test('relecture 2.5 : CSV sans colonne Type : la description décide ; sans type ni description, la colonne Versé suffit', () => {
  assert.deepEqual(V('Date;Versé;Description\n2026-03-15;450,00;Virement vers votre compte\n2026-03-16;13,00;Frais de service\n2026-03-17;20,00;Remboursement voyageur\n'), [['2026-03-15', 45000]]);
  assert.deepEqual(V('Date;Versé\n2026-03-15;450,00\n'), [['2026-03-15', 45000]]);
});

test('relecture 2.6 : rattachement au bien par mot entier : « CHARLES » ne nomme pas Arles', () => {
  const CA = 'LMNP26/Arles/2026 - Airbnb - Historique des versements.csv';
  const r = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-03-20', 450, 'VIR AIRBNB CHARLES')], recettes: [], versements: [CA], historiques: { [CA]: 'Date;Type;Versé\n2026-03-20;Versement;450,00\n' }, auj: '2026-12-06' });
  assert.match(r.questions[0].question, /quel bien \?/);
});

test('relecture 2.7 (revue en 4) : « 12 versements », « Total (12 versements) », « Mar 15, 2026 », « 15/03/26 », heure, n°3, 3 nuits, 3 %, date sur la ligne au-dessus : lus sans deviner', () => {
  assert.deepEqual(V('Historique 2026\n12 versements\n2026-03-15 Versement 450,00 €\nTotal (12 versements) : 450,00\n'), [['2026-03-15', 45000]]);
  assert.equal(T('2026-03-15 Versement 450,00 €\nTotal (12 versements) : 450,00\n').totalAnnonce, 45000);
  assert.deepEqual(V('Mar 15, 2026 Payout 450.00 €\nTotal : 450,00 €\n'), [['2026-03-15', 45000]]);
  assert.match(T('Mar 15, 2026 Payout 450.00\n').erreur, /sans montant strict/, 'forme anglaise sans € : pas strict');
  assert.deepEqual(V('15/03/26 Versement 450,00\nTotal : 450,00 €\n'), [['2026-03-15', 45000]]);
  assert.deepEqual(V('2026-03-15 10:32 Versement n°3 : 450,00 €\n'), [['2026-03-15', 45000]], 'heure et n° : neutres');
  assert.match(T('2026-03-15 Versement n°3 : 3 nuits 450,00 € 3%\n').erreur, /sans montant strict/, '4e relecture : « 3 nuits », « 3 % » hors liste blanche');
  assert.deepEqual(V('2026-03-15\nVersement 450,00\nTotal : 450,00 €\n'), [['2026-03-15', 45000]]);
  assert.match(T('Versement 450,00\n2026-03-15 Versement 450,00\n').erreur, /versement sans date/, 'pas de date au-dessus : non lu');
});

test('relecture 2.8 : historique Cleerz rangé dans Arles : le chemin désigne Arles seul (le gestionnaire ne rend pas le bien ambigu)', () => {
  const CL = 'LMNP26/115-Arles/2026 - Cleerz - Historique des versements.pdf';
  const r = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-03-20', 450, 'VIR CLEERZ ARLES')], recettes: [], versements: [CL], historiques: { [CL]: 'Versement du 20/03/2026 450,00 €\n' }, auj: '2026-12-06' });
  assert.equal(r.historiques[0].bien, 'Arles');
  assert.equal(r.lignes[0].statut, 'classée');
});

test('relecture 2.9 (revue en 3) : CSV : « Total » dans une autre colonne de texte = ligne ambiguë, non lu ; « total » en 1re cellule = total', () => {
  assert.match(T('Date;Type;Logement;Versé\n2026-03-15;Versement;Studio Total Confort;450,00\n').erreur, /hors des colonnes de type : ligne ambiguë/);
  assert.equal(T('Payout date;Paid out\n2026-03-15;450.00\nTotal;450.00\n').totalAnnonce, 45000);
});

test('relecture 2.10 : année close : écarts et historiques non lus ne bloquent ni ne s’affichent (gardés pour mémoire)', async () => {
  const p = { entrees: [bk('2026-03-06', 500)], versements: [SM] };
  const lire = { registre: async () => ({ recettes: [], charges: [] }), decisions: async () => ({}), texte: async () => avecTotal(H + 'Versement du 06/03/2026 500,00 €\nVersement du 06/09/2026 300,00 €') };
  const ouverte = await entreesDuPointage(p, lire);
  assert.equal(ouverte.ecarts.length, 1);
  assert.equal(ouverte.bloquant, true);
  const close = await entreesDuPointage(p, lire, { close: true });
  assert.deepEqual(close.ecarts, []);
  assert.equal(close.bloquant, false);
  assert.equal(close.anneeClose.ecarts.length, 1);
});

// ---------- 3e relecture du 07/12 : règles de principe, un test par cas relevé ----------
// montant strict = groupes de 3 chiffres (espace, insécable, point) et virgule + 2 décimales, ou € / EUR attaché ; rien d'autre n'est un montant.
// ligne à mot de versement = versement complet, total / solde / cumul, ou non lu ; montant orphelin = non lu ; prévu / à venir = pas versé.
const B = '25/04/2026 Versement 300,00 €\n';
const NON = (re) => ({ erreur: re });
const LUS = (...v) => ({ versements: v });
const CAS = [
  ['A en-tête « du … » puis montant sur la ligne suivante', 'Versement du 21/04/2026 au compte joint\n450,00 €\n' + B, NON(/ligne 1 : versement daté sans montant lisible/)],
  ['B IBAN masqué, montant en lettres', B + '21/04/2026 Virement vers FR76 3000 6000 0112 3456 7890 189 cinq cents euros', NON(/ligne 2 : versement sans montant strict/)],
  ['B2 IBAN seul : jamais un montant', B + '21/04/2026 Virement vers FR76 3000 6000 0112 3456 7890 189', NON(/ligne 2 : versement daté sans montant lisible/)],
  ['C CSV : « Total versé » en description = total annoncé', 'Date;Description;Versé\n21/04/2026;Versement;450,00\n31/12/2026;Total versé;450,00', { versements: [['2026-04-21', 45000]], totalAnnonce: 45000 }],
  ['C2 CSV : « Solde » en description = jamais un versement', 'Date;Description;Versé\n21/04/2026;Versement;450,00\n31/12/2026;Solde;450,00', { versements: [['2026-04-21', 45000]], totalAnnonce: null }],
  ['D texte : « Cumul des versements » = jamais un versement', '21/04/2026 Versement 450,00 €\n30/06/2026 Cumul des versements 450,00 €', LUS(['2026-04-21', 45000])],
  ['E « Versement prévu » = pas versé', '21/04/2026 Versement 450,00 €\n30/12/2026 Versement prévu 300,00 €', LUS(['2026-04-21', 45000])],
  ['E2 « à venir », « en attente » = pas versés', '21/04/2026 Versement 450,00 €\n30/12/2026 Versement à venir 300,00 €\n31/12/2026 Versement en attente 10,00 €', LUS(['2026-04-21', 45000])],
  ['F espace fine insécable dans les milliers : ambigu, non lu (6e relecture)', '21/04/2026 Versement 1\u202f234,56 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['G montant orphelin sous une ligne de versement', '21/04/2026 Versement exporté vers votre banque\n450,00 €\n' + B, NON(/ligne 2 : montant orphelin/)],
  ['H CSV mm/jj prouvé par la date 04/21', 'Date,Type,Paid Out,Currency\n04/21/2026,Payout,450.00,EUR\n04/05/2026,Payout,300.00,EUR', LUS(['2026-04-21', 45000], ['2026-04-05', 30000])],
  ['I montant en lettres = non lu', '21/04/2026 Versement de quatre cent cinquante euros\n' + B, NON(/ligne 1 : versement sans montant strict/)],
  ['J « voir page 2 » : jamais un montant', B + 'Versement période du 21/04/2026 : voir page 2', NON(/ligne 2 : versement sans montant strict/)],
  ['K versement sans date', B + 'Versement 450,00 €', NON(/ligne 2 : versement sans date/)],
  ['L date, mot, montant sur trois lignes : montant orphelin', '21/04/2026\nVersement\n450,00 €', NON(/ligne 3 : montant orphelin/)],
  ['M référence « G-4512 » : un code, pas un montant', '21/04/2026 Versement G-4512 450,00 €', LUS(['2026-04-21', 45000])],
  ['N « 0,45 k€ » = non lu', '21/04/2026 Versement 0,45 k€', NON(/sans montant strict/)],
  ['O « 450 € » : € attaché = strict', '21/04/2026 Versement 450 €', LUS(['2026-04-21', 45000])],
  ['P « 2026 » seul = non lu', '21/04/2026 Versement 2026', NON(/sans montant strict/)],
  ['Q « 450.5 » = non lu', '21/04/2026 Versement 450.5', NON(/sans montant strict/)],
  ['R « 450,00CR » = signe incertain', '21/04/2026 Versement 450,00CR', NON(/négatif ou de signe incertain/)],
  ['S « + 450,00 EUR » : « + » accepté, positif (5e relecture)', '21/04/2026 Versement + 450,00 EUR', LUS(['2026-04-21', 45000])],
  ['T « ( 450,00 ) » : parenthèses espacées = négatif', '21/04/2026 Versement ( 450,00 )', NON(/négatif ou de signe incertain/)],
  ['U date à 2 chiffres d’année', '21/04/26 Versement 450,00', LUS(['2026-04-21', 45000])],
  ['V code « HM4501 » : pas un montant', '21/04/2026 Versement HM4501 450,00', LUS(['2026-04-21', 45000])],
  ['W « 3 nuits » sur une ligne de versement : hors liste blanche = non lu', '21/04/2026 Versement 3 nuits 450,00', NON(/« 3 »/)],
  ['X CSV : ligne de total sans type = non lu', 'Date,Type,Paid Out\n04/21/2026,Payout,450.00\n,,450.00', NON(/ligne 3 : type vide avec un montant versé/)],
  ['page : « page 2 » sur une ligne de versement = non lu', B + 'Versements (suite) 21/04/2026 page 2', NON(/ligne 2 : versement sans montant strict/)],
  ['page2 : titre « Historique … Page 1 sur 3 » = en-tête (4e relecture), ignoré', B + 'Historique des versements — 21/04/2026 — Page 1 sur 3', LUS(['2026-04-25', 30000])],
  ['« ( 450,00 € ) » = négatif', '21/04/2026 Versement ( 450,00 € )', NON(/négatif ou de signe incertain/)],
  ['« (450,00 €) » = négatif', '21/04/2026 Versement (450,00 €)', NON(/négatif ou de signe incertain/)],
  ['« € (450,00) » = négatif', '21/04/2026 Versement € (450,00)', NON(/négatif ou de signe incertain/)],
  ['« € - 450,00 » = négatif', '21/04/2026 Versement € - 450,00', NON(/négatif ou de signe incertain : « - »/)],
  ['« EUR - 450,00 » = négatif', '21/04/2026 Versement EUR - 450,00', NON(/négatif ou de signe incertain/)],
  ['« 450,00 € – » (moins en fin) = négatif', '21/04/2026 Versement 450,00 € –', NON(/négatif ou de signe incertain/)],
  ['« 450,00 DB » = signe incertain', '21/04/2026 Versement 450,00 DB', NON(/négatif ou de signe incertain/)],
  ['« Versement débité » = non lu', '21/04/2026 Versement débité 450,00 €', NON(/débité/)],
  ['« lot 7 » : jamais un montant', B + '21/04/2026 Versement lot 7', NON(/ligne 2 : versement sans montant strict/)],
  ['« n°3 » seul : jamais un montant', B + '21/04/2026 Versement n°3', NON(/ligne 2 : versement daté sans montant lisible/)],
  ['étape « 2/3 » : « / » hors liste blanche = non lu', B + '21/04/2026 Versement 2/3 450,00', NON(/caractère « \/ » après le nombre/)],
  ['heure « 9 h 30 » : pas un montant', B + '21/04/2026 9 h 30 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-04-21', 45000])],
  ['jour de semaine « Lundi 21 avril 2026 »', B + 'Lundi 21 avril 2026 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-04-21', 45000])],
  ['« 1er avril 2026 »', B + '1er avril 2026 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-04-01', 45000])],
  ['mois abrégé « 21 avr. 2026 »', B + '21 avr. 2026 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-04-21', 45000])],
  ['mois abrégé « 21 sept. 2026 »', B + '21 sept. 2026 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-09-21', 45000])],
  ['ISO avec heure « 2026-04-21T10:00:00 »', B + '2026-04-21T10:00:00 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-04-21', 45000])],
  ['ISO à barres « 2026/04/21 »', B + '2026/04/21 Versement 450,00', LUS(['2026-04-25', 30000], ['2026-04-21', 45000])],
  ['anglais « 21 Apr 2026 Payout €450.00 »', B + '21 Apr 2026 Payout €450.00', LUS(['2026-04-25', 30000], ['2026-04-21', 45000])],
  ['« Studio 2 450,00 » : 2 450 ou 450 ? ambigu = non lu', B + '21/04/2026 Versement Studio 2 450,00', NON(/ligne 2 : « 2 450,00 » : milliers par espace/)],
  ['« appartement 12 450,00 » : ambigu = non lu', B + '21/04/2026 Versement appartement 12 450,00', NON(/« 12 450,00 » : milliers par espace/)],
  ['« TOTAL: 450,00 » collé = total annoncé', '21/04/2026 Versement 450,00\nTOTAL: 450,00', { versements: [['2026-04-21', 45000]], totalAnnonce: 45000 }],
  ['« Totaux 900,00 » différent des versements = non lu', '21/04/2026 Versement 450,00\nTotaux 900,00', NON(/total annoncé \(900\.00 €\) différent/)],
  ['« Somme des versements 900,00 » différente = non lu', '21/04/2026 Versement 450,00\nSomme des versements 900,00', NON(/total annoncé \(900\.00 €\) différent/)],
  ['« 1 740,50 € » (espace ordinaire) : ambigu, non lu (6e relecture)', '21/04/2026 1 740,50 € Versement\nTotal 1 740,50 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« Total : 1.740,50 € » : total annoncé', '21/04/2026 1.740,50 € Versement\nTotal : 1.740,50 €', { versements: [['2026-04-21', 174050]], totalAnnonce: 174050 }],
  ['deux montants stricts sur une ligne = non lu', '21/04/2026 Versement 450,00 € 12,00 €', NON(/plusieurs dates ou montants/)],
  ['« 15/04/2026 Versement du jour » daté sans montant = non lu', B + '2026-04-15 Versement du jour', NON(/ligne 2 : versement daté sans montant lisible/)],
];
for (const [nom, texte, attendu] of CAS) {
  test(`relecture 3 : ${nom}`, () => {
    const t = avecTotalAttendu(texte, attendu.versements), r = lireHistoriqueVersements(t);
    if (attendu.erreur) return assert.match(r.erreur || `lu : ${JSON.stringify(r)}`, attendu.erreur);
    assert.equal(r.erreur, undefined, r.erreur);
    assert.deepEqual((r.versements || []).map((v) => [v.date, v.centimes]), attendu.versements);
    if ('totalAnnonce' in attendu) assert.equal(r.totalAnnonce, attendu.totalAnnonce);
  });
}

// appariement : une entrée n'est sûre que si elle a UN versement possible et que ce versement n'a qu'ELLE comme entrée possible
const naif = (jE, jV, m = 5) => {
  const c = (x, y) => Math.abs(x - y) <= m, sures = new Map(), ambigues = new Set();
  jE.forEach((x, i) => {
    const vs = jV.map((y, j) => (c(x, y) ? j : -1)).filter((j) => j >= 0);
    if (!vs.length) return;
    if (vs.length === 1 && jE.filter((z) => c(z, jV[vs[0]])).length === 1) sures.set(i, vs[0]); else ambigues.add(i);
  });
  return { sures, ambigues };
};
const tri = (m) => JSON.stringify([...m].sort());

test('relecture 3 (t3) : entrées aux jours 0 et 4 pour un versement au jour 1 : les deux en question, aucun départage', () => {
  const r = pairesSures([0, 4], [1]);
  assert.equal(r.sures.size, 0);
  assert.deepEqual([...r.ambigues].sort(), [0, 1]);
});

test('relecture 3 (t3) : 20 000 tirages au hasard : même réponse que la règle écrite naïvement', () => {
  let graine = 7;
  const hasard = (n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine % n; };
  for (let k = 0; k < 20000; k++) {
    const R = 1 + hasard(20), jE = Array.from({ length: 1 + hasard(5) }, () => hasard(R)), jV = Array.from({ length: hasard(5) }, () => hasard(R));
    const a = pairesSures(jE, jV), b = naif(jE, jV);
    assert.equal(tri(a.sures), tri(b.sures), JSON.stringify([jE, jV]));
    assert.equal(tri(a.ambigues), tri(b.ambigues), JSON.stringify([jE, jV]));
  }
});

test('relecture 3 (t4) : rythmes hebdomadaire, quotidien, deux par jour : rapides ; versements trop rapprochés = questions', () => {
  for (const [n, pas, decal] of [[52, 7, 2], [365, 1, 1], [730, 0.5, 1]]) {
    const jV = Array.from({ length: n }, (_, i) => Math.floor(i * pas)), t = Date.now(), r = pairesSures(jV.map((j) => j + decal), jV);
    assert.ok(Date.now() - t < 1000, `${n} : ${Date.now() - t} ms`);
    assert.equal(r.sures.size + r.ambigues.size, n);
    assert.equal(r.sures.size, 0, 'à ±5 jours, deux versements du même montant à moins de 11 jours : aucun n’est sûr');
  }
  const espaces = Array.from({ length: 30 }, (_, i) => i * 12);
  assert.equal(pairesSures(espaces.map((j) => j + 2), espaces).sures.size, 30, 'espacés de 12 jours : tous sûrs');
});

test('relecture 3 (t5) : 1000 entrées × 1000 versements en moins d’une seconde (même montant, même jour, ou étalés)', () => {
  for (const [nE, nV, etendue] of [[500, 500, 365], [1000, 1000, 1000], [1000, 1000, 2000], [300, 1000, 365], [1000, 1000, 1]]) {
    const jE = Array.from({ length: nE }, (_, i) => Math.floor((i * etendue) / nE) + 1), jV = Array.from({ length: nV }, (_, i) => Math.floor((i * etendue) / nV));
    const t = Date.now(), r = pairesSures(jE, jV);
    assert.ok(Date.now() - t < 1000, `${nE}×${nV} : ${Date.now() - t} ms`);
    assert.equal(r.sures.size + r.ambigues.size, nE);
  }
  const t = Date.now(), r = pairesSures(Array(1000).fill(5), Array(1000).fill(5));
  assert.ok(Date.now() - t < 1000);
  assert.equal(r.ambigues.size, 1000, 'tous candidats les uns des autres : tout le groupe en question');
});
