// Point 19 (L17, DC23) : compteur de nuits par bien et par mois, sur les vrais fichiers de Franck (exports du 08/12/2026,
// noms et téléphones des voyageurs retirés) et sur des cas construits pour chaque règle du cahier.
import test from 'node:test';
import { donneeBrute, nomsDonnees, testDonnees } from './donnees-lues.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sejoursAirbnb, sejoursBooking, sejoursConciergerie, compterBien, moisCouvert, nuitsLMNP, dateExportDuNom, lireCSV, ecartJours, anneeDuReleve } from '../api/_lmnp_nuits.js';
import { LMNP } from '../api/_config.js';

const lire = (n) => donneeBrute('nuits/' + n);
const testD = testDonnees(...nomsDonnees('nuits/').map((n) => 'nuits/' + n));
const AIRBNB = 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', AVENIR = 'Airbnb - À venir (export 2026-12-08).csv', BOOKING = 'Booking - Relevé de versements 2026 (export 2026-12-08).csv';
const vrais = () => nomsDonnees('nuits/').map((n, i) => ({ id: String(i), nom: n.endsWith('.txt') ? `${n.slice(7, 14)} Rapport gestion Cleerz Courbevoie (${n.slice(15, 21)}).pdf` : n, fichier: n, modifie: '2026-12-08T10:00:00Z' }));
const lancer = (o = {}) => nuitsLMNP(null, { an: 2026, lister: async () => ({ fichiers: o.fichiers || vrais(), erreurs: [] }), telecharger: async (f) => lire(f.fichier), textePdf: async (b) => [b.toString('utf8')], ...o });

testD('L17 vrais fichiers : Saint-Maurice 2026 = 115 nuits de janvier à octobre, novembre et décembre incomplets', async () => {
  const r = await lancer();
  const sm = r.biens.find((b) => b.id === 'saintmaurice');
  assert.deepEqual(sm.mois.map((m) => m.nuits), [4, 0, 12, 8, 16, 10, 13, 15, 14, 23, 0, 0]);
  assert.equal(sm.total, 115);
  assert.deepEqual(sm.mois.map((m) => m.etat), [...Array(10).fill('a-verifier'), 'incomplet', 'incomplet'], 'pas d’Abritel ni de direct (Franck, 08/12) ; export Airbnb recoupé en janvier seulement ; novembre attend les départs de décembre (relevé Booking)');
  assert.equal(sm.complet, false); assert.equal(sm.auMoins, true); assert.equal(sm.rouge, false);
  assert.deepEqual(sm.alertes, []);
  assert.equal(sm.mois[11].nuitsMoyenneDuree, 30, 'HMNTAH3WDR (62 nuits dès le 02/12) : moyenne durée, hors compteur');
  assert.match(sm.mois[10].aFournir.join(), /relevé de versements Booking/);
  assert.match(sm.aVerifier.join(), /recoupé seulement en janvier/); assert.deepEqual(sm.manque, []);
  assert.match((await lancer()).biens.find((b) => b.id === 'courbevoie').aVerifier.join(), /non recoupé/, 'Courbevoie : export Airbnb à recouper (séjour manquant vu en avril 2026)');
  assert.deepEqual(r.erreursLecture, []);
});

testD('L17 vrais fichiers : janvier Saint-Maurice = Airbnb HMTQPSF5Q5 (3) + Booking 5271456969 (1) ; annulation 5530501469 = 0', async () => {
  const sm = (await lancer()).biens.find((b) => b.id === 'saintmaurice');
  assert.deepEqual(sm.mois[0].reservations.map((x) => `${x.plateforme} ${x.code} ${x.nuits}`).sort(), ['airbnb HMTQPSF5Q5 3', 'booking 5271456969 1']);
  assert.ok(!sm.mois.flatMap((m) => m.reservations).some((x) => x.code === '5530501469'));
  const mars = sm.mois[2].reservations.find((x) => x.code === '6818562041');
  assert.deepEqual([mars.arrivee, mars.depart, mars.nuits], ['2026-03-29', '2026-04-02', 4], 'séjour à cheval : 3 nuits en mars, 1 en avril');
});

testD('L17 vrais fichiers : la conciergerie (rapport de mars) et Airbnb donnent le même séjour : compté une fois', async () => {
  const cb = (await lancer()).biens.find((b) => b.id === 'courbevoie');
  const fev = cb.mois[1].reservations.filter((x) => x.code === 'HM4XDQMQH4');
  assert.equal(fev.length, 1); assert.equal(fev[0].sources.length, 2);
  assert.ok(cb.mois[2].reservations.some((x) => x.code === 'HMDWSCRXBD'), 'code coupé dans le PDF (« HMDWSCRXB D ») recollé');
  assert.equal(cb.mois[2].etat, 'incomplet', 'rapport d’avril absent du jeu de test : mars pas couvert');
});

testD('L17 Airbnb : dates mois/jour/année, Payout et régularisations ignorés', () => {
  const { sejours, erreurs } = sejoursAirbnb(lire(AIRBNB).toString('utf8'), AIRBNB);
  assert.deepEqual(erreurs, []);
  assert.equal(sejours.length, 147);
  const h = sejours.find((s) => s.code === 'HMNTAH3WDR');
  assert.deepEqual([h.arrivee, h.depart, h.nuitsLues], ['2026-12-02', '2027-02-02', 62]);
  assert.equal(sejours.filter((s) => s.etat === 'annulee').length, 3);
  assert.equal(sejoursAirbnb(lire(AVENIR).toString('utf8')).sejours[0].code, 'HMNTAH3WDR');
});

testD('L17 Booking : séjours, annulations, dépôts de garantie ignorés, fréquence de versement par établissement', () => {
  const { sejours, erreurs, frequences } = sejoursBooking(lire(BOOKING).toString('utf8'), BOOKING);
  assert.deepEqual(erreurs, []);
  assert.equal(sejours.filter((s) => s.etablissement === '6526564' && s.etat === 'ok').length, 41);
  assert.equal(sejours.filter((s) => s.code === '5597708802').length, 1, 'le dépôt de garantie n’est pas un séjour');
  assert.equal(frequences['6526564'].frequence, 'mensuel'); assert.equal(frequences['6144915'].frequence, 'hebdomadaire');
});

testD('L17 conciergerie : période, propriété, séjour par mois de départ', () => {
  const r = sejoursConciergerie(lire('cleerz-2026-03-fiche1.txt').toString('utf8'), 'mars');
  assert.equal(r.periode, '2026-03'); assert.equal(r.propriete, 'PRS - T1 Paix - Chelli');
  assert.deepEqual(r.sejours.map((s) => [s.code, s.arrivee, s.depart, s.nuitsLues, s.etat]), [['HM4XDQMQH4', '2026-02-27', '2026-03-02', 3, 'ok']]);
  assert.equal(r.genereLe, '2026-10-23'); assert.deepEqual(r.erreurs, []);
  assert.equal(sejoursConciergerie('rien', 'x').erreurs.length, 4, 'période, propriété, date et nombre illisibles : dit, jamais muet');
});

// ---------- Règles du cahier, cas construits ----------
const src = [{ type: 'airbnb', nom: 'export', exportLe: '2027-01-15', aFournir: 'export plus récent' }];
const s = (code, arrivee, depart, x = {}) => ({ plateforme: 'airbnb', code, arrivee, depart, etat: 'ok', source: 'test', ...x });

test('L17 règles : arrivée incluse, départ exclu ; annulation = 0 ; plus de 30 nuits hors compteur', () => {
  const r = compterBien({ sejours: [s('A', '2026-01-30', '2026-02-02'), s('B', '2026-03-01', '2026-03-05', { etat: 'annulee' }), s('C', '2026-05-01', '2026-06-01'), s('D', '2026-07-01', '2026-08-01')], sources: src }, 2026);
  assert.equal(r.mois[0].nuits, 2); assert.equal(r.mois[1].nuits, 1);
  assert.equal(r.mois[2].nuits, 0);
  assert.equal(r.mois[4].nuits, 0, '31 nuits > 30 : moyenne durée'); assert.equal(r.total, 3);
});

test('L17 règles : séjour de 31 nuits = moyenne durée, 30 nuits = courte durée', () => {
  const r = compterBien({ sejours: [s('C', '2026-05-01', '2026-06-01'), s('E', '2026-09-01', '2026-10-01')], sources: src }, 2026);
  assert.equal(r.mois[4].nuits, 0); assert.equal(r.mois[4].nuitsMoyenneDuree, 31);
  assert.equal(r.mois[8].nuits, 30); assert.equal(r.total, 30);
});

test('L17 contrôle du calendrier : deux réservations la même nuit = rouge ; dates écrites ≠ dates = alerte', () => {
  const r = compterBien({ sejours: [s('A', '2026-04-10', '2026-04-13'), s('B', '2026-04-12', '2026-04-14', { plateforme: 'booking', nuitsLues: 5 })], sources: src }, 2026);
  assert.equal(r.mois[3].etat, 'rouge'); assert.equal(r.rouge, true);
  assert.ok(r.alertes.some((a) => a.code === 'chevauchement' && /2026-04-12/.test(a.detail)));
  assert.ok(r.alertes.some((a) => a.code === 'nuits_differentes'));
  const bout = compterBien({ sejours: [s('A', '2026-04-10', '2026-04-12'), s('B', '2026-04-12', '2026-04-14')], sources: src }, 2026);
  assert.equal(bout.rouge, false, 'départ et arrivée le même jour : pas un chevauchement');
});

test('L17 même réservation, dates différentes selon la source : à vérifier, jamais comptée en sûr', () => {
  const r = compterBien({ sejours: [s('A', '2026-06-01', '2026-06-04', { source: 'export' }), s('A', '2026-06-01', '2026-06-05', { source: 'rapport' })], sources: src }, 2026);
  assert.equal(r.mois[5].nuits, 0); assert.equal(r.mois[5].aVerifier, 4, 'toutes les nuits des deux versions'); assert.equal(r.mois[5].etat, 'a-verifier');
  assert.ok(r.alertes.some((a) => a.code === 'sources_differentes'));
  const ecran = fs.readFileSync(new URL('../public/lmnp-nuits.js', import.meta.url), 'utf8');
  assert.match(ecran, /m\.aVerifier \? `<small>\+\$\{m\.aVerifier\} à vérifier/, 'la tuile montre les nuits à vérifier (jamais un faux 0)');
});

test('L17 mois sans source = incomplet, jamais 0 en vert ; bien sans aucune source = tout incomplet', () => {
  const r = compterBien({ sejours: [], sources: [{ type: 'airbnb', nom: 'export', exportLe: '2026-06-10', aFournir: 'export plus récent' }] }, 2026);
  assert.deepEqual(r.mois.map((m) => m.etat), [...Array(5).fill('ok'), ...Array(7).fill('incomplet')]);
  assert.deepEqual(r.mois[5].aFournir, ['export plus récent'], 'ce qu’il faut fournir est dit');
  assert.ok(compterBien({ sejours: [], sources: [] }, 2026).mois.every((m) => m.etat === 'incomplet'));
});

const rel = (annee, exportLe, x = {}) => ({ annee, exportLe, ...x });
test('L17 couverture Booking : départs jusqu’à 30 jours après le mois versés, relevé de chaque année concernée', () => {
  const b = { type: 'booking', frequence: 'mensuel', releves: [rel(2026, '2026-12-08')] };
  assert.equal(moisCouvert(b, 2026, 10), true); assert.equal(moisCouvert(b, 2026, 11), false);
  assert.equal(moisCouvert({ ...b, frequence: 'hebdomadaire' }, 2026, 10), false, 'hebdomadaire : départs jusqu’au 30/11 versés au plus tard le 08/12, export du jour même : marge');
  assert.equal(moisCouvert({ ...b, frequence: 'hebdomadaire' }, 2026, 9), true);
  assert.equal(moisCouvert({ ...b, frequence: null }, 2026, 1), false, 'fréquence inconnue : jamais couvert');
  assert.equal(moisCouvert({ ...b, releves: [rel(2026, '2027-02-15')] }, 2026, 12), false, 'relevé 2026 réexporté en 2027 : les versements de janvier 2027 n’y sont pas');
  assert.equal(moisCouvert({ ...b, releves: [rel(2026, '2027-02-15'), rel(2027, '2027-02-15')] }, 2026, 12), true);
  assert.equal(moisCouvert({ ...b, releves: [rel(2026, '2026-12-08', { erreur: true })] }, 2026, 1), false, 'relevé illisible : ne couvre rien');
  assert.equal(moisCouvert({ ...b, releves: [rel(2026, null)] }, 2026, 1), false, 'sans date d’export dans le nom : ne couvre rien');
  assert.equal(moisCouvert({ ...b, releves: [rel(2026, '2026-03-01')] }, 2026, 1), false, 'séjour de 30 nuits du 31/01 au 02/03 : versé le 01/04');
});
testD('L17 couverture Airbnb et conciergerie', () => {
  const a = { type: 'airbnb', exportLe: '2026-12-08', marge: 6 };
  assert.equal(moisCouvert(a, 2026, 11), true); assert.equal(moisCouvert(a, 2026, 12), false);
  assert.equal(moisCouvert({ ...a, exportLe: '2026-12-05' }, 2026, 11), false, 'versement jusqu’à 5 jours après l’arrivée (lu dans l’export) : marge de 6 jours');
  assert.equal(sejoursAirbnb(lire(AIRBNB).toString('utf8')).margeVersement, 6, 'plus grand écart arrivée → versement lu : 5 jours (HMDRWFMDCE)');
  assert.equal(moisCouvert({ ...a, erreur: true }, 2026, 1), false); assert.equal(moisCouvert({ ...a, exportLe: null }, 2026, 1), false);
  const r = (genereLe) => ({ genereLe });
  const c = { type: 'conciergerie', annonces: ['A', 'B'], rapports: { A: { '2026-03': r('2026-04-02'), '2026-04': r('2026-05-02') }, B: { '2026-03': r('2026-04-02'), '2026-04': r('2026-05-02') } } };
  assert.equal(moisCouvert(c, 2026, 3), true); assert.equal(moisCouvert(c, 2026, 4), false);
  assert.equal(moisCouvert({ ...c, rapports: { A: c.rapports.A } }, 2026, 3), false, 'les rapports de CHAQUE annonce sont exigés');
  assert.equal(moisCouvert({ ...c, rapports: { A: c.rapports.A, B: { '2026-03': r('2026-04-02'), '2026-04': r('2026-04-20') } } }, 2026, 3), false, 'rapport généré avant la fin de son mois : partiel');
  assert.equal(dateExportDuNom(AIRBNB), '2026-12-08'); assert.equal(dateExportDuNom('Booking.csv'), null);
  assert.equal(anneeDuReleve(BOOKING), 2026); assert.equal(ecartJours('2026-02-27', '2026-03-02'), 3);
});

const remplacer = (n, f) => ({ telecharger: async (x) => (x.fichier === n ? Buffer.from(f(lire(n).toString('utf8'))) : lire(x.fichier)) });
testD('L17 relecture : export « À venir » seul ne couvre pas le passé ; nom sans date d’export ne couvre rien', async () => {
  const sm = (await lancer({ fichiers: vrais().filter((f) => !/Montant/.test(f.nom)) })).biens.find((b) => b.id === 'saintmaurice');
  assert.ok(sm.mois.every((m) => m.incomplet)); assert.match(sm.aFournir.join(), /Montant payé/);
  const sans = vrais().map((f) => (/^Booking/.test(f.nom) ? { ...f, nom: 'Booking - Relevé de versements 2026.csv', modifie: '2027-03-01T10:00:00Z' } : f));
  assert.ok((await lancer({ fichiers: sans })).biens.find((b) => b.id === 'saintmaurice').mois.every((m) => m.incomplet), 'date de modification jamais prise pour une date d’export');
});
testD('L17 relecture : colonne renommée, CSV en « ; » ou ligne illisible = erreur et source non couvrante, jamais un faux 0', async () => {
  for (const f of [(t) => t.replace('Type/Type de transaction', 'Kind'), (t) => t.replace(/,/g, ';')]) {
    const r = await lancer(remplacer(BOOKING, f)), sm = r.biens.find((b) => b.id === 'saintmaurice');
    assert.ok(r.erreursLecture.length > 0); assert.ok(sm.mois.every((m) => m.incomplet));
  }
  const r = await lancer(remplacer(AIRBNB, (t) => t.replace('01/01/2026,01/04/2026', '2026-01-01,01/04/2026'))), sm = r.biens.find((b) => b.id === 'saintmaurice');
  assert.match(r.erreursLecture.join(), /illisible/); assert.ok(sm.mois.every((m) => m.incomplet), 'une ligne perdue : l’export ne couvre plus rien');
});
testD('L17 relecture : annonce non rattachée, statut inconnu, réservation de conciergerie non lue = à vérifier ou erreur', async () => {
  const r = await lancer(remplacer(AIRBNB, (t) => t.replace('3,(retiré),,3,0,0,Cosy / Porte De Paris / Parc Floral / Parking,,,EUR,359.98', '3,(retiré),,3,0,0,Cosy renommé,,,EUR,359.98')));
  const sm = r.biens.find((b) => b.id === 'saintmaurice');
  assert.match(sm.aVerifier.join(), /Cosy renommé.*non rattachée/); assert.equal(sm.mois[0].nuits, 1);
  const st = compterBien({ sejours: [s('A', '2026-06-01', '2026-06-04', { etat: 'inconnu', statut: 'No-show' })], sources: src }, 2026);
  assert.equal(st.mois[5].nuits, 0); assert.equal(st.mois[5].aVerifier, 3); assert.ok(st.alertes.some((a) => a.code === 'statut_inconnu'));
  const t = lire('cleerz-2026-03-fiche1.txt').toString('utf8');
  assert.match(sejoursConciergerie(t.replace('HM4XDQMQH4   airbnb', 'HM4XDQMQH4   leboncoin'), 'x').erreurs.join(), /1 réservation\(s\) annoncée\(s\), 0 lue/);
  assert.equal(sejoursConciergerie(t.replace('HM4XDQMQH4   airbnb   Active', 'HA-1234567   booking.com   Confirmée'), 'x').sejours[0].etat, 'inconnu');
  assert.equal(sejoursConciergerie(t.replace('HM4XDQMQH4   airbnb   Active', 'HM4XDQMQH4   airbnb   Annulée'), 'x').sejours[0].etat, 'annulee');
});

testD('L17 fichier illisible ou absent : lecture incomplète dite, source jamais couverte', async () => {
  const sans = vrais().filter((f) => !/^Booking/.test(f.nom));
  const sm = (await lancer({ fichiers: sans })).biens.find((b) => b.id === 'saintmaurice');
  assert.ok(sm.mois.every((m) => m.etat === 'incomplet'), 'aucun relevé Booking trouvé : aucun mois complet');
  const r = await lancer({ telecharger: async (f) => { if (/^Booking/.test(f.nom)) throw new Error('OneDrive a répondu 500'); return lire(f.fichier); } });
  assert.match(r.erreursLecture.join(), /OneDrive a répondu 500/);
});

test('L17 CSV : guillemets, virgules dans un champ, BOM', () => {
  assert.deepEqual([...lireCSV('﻿a,b\n"x, y","z ""q"""\n')], [{ a: 'x, y', b: 'z "q"' }]);
});

test('L17 rien de propre à Franck dans le code : annonces, établissements et fichiers dans config/lmnp.json', () => {
  const code = fs.readFileSync(new URL('../api/_lmnp_nuits.js', import.meta.url), 'utf8');
  for (const v of ['6526564', '6144915', '16012647', 'Cosy', 'Charmant', 'PRS', 'Saint-Maurice', 'Courbevoie', 'Arles']) assert.ok(!code.includes(v), v);
  assert.ok(LMNP.nuits && LMNP.nuits.airbnb instanceof RegExp && LMNP.nuits.booking instanceof RegExp);
  assert.deepEqual(LMNP.biens.filter((b) => b.nuits).map((b) => b.id).sort(), ['arles', 'courbevoie', 'saintmaurice']);
});

test('L17 écran : vue « Nuits » branchée depuis « Chiffres » (route vue=nuits, script chargé avant lmnp.js, 4 onglets gardés)', () => {
  const home = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8'), page = fs.readFileSync(new URL('../public/lmnp.html', import.meta.url), 'utf8'), js = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  assert.match(home, /vue'\) === 'nuits'/); assert.match(page, /lmnp-nuits\.js[^]*lmnp\.js\?/); assert.match(js, /lien-reglages" data-o="nuits"/); assert.match(js, /onglet === 'nuits' \? chargerNuits\(\)/); assert.match(js, /LMNPNuitsCharger/);
});

testD('L17 2e relecture : carte jamais « sûre » si un mois est à vérifier ; versions aux dates différentes ; statuts et types inconnus', () => {
  const r = compterBien({ sejours: [], sources: src, raisons: ['annonce X non rattachée'] }, 2026);
  assert.equal(r.complet, true); assert.equal(r.auMoins, true, 'raison à vérifier : total « au moins »');
  const v = compterBien({ sejours: [s('A', '2026-06-28', '2026-06-30', { source: 'export' }), s('A', '2026-06-28', '2026-07-03', { source: 'rapport' })], sources: src }, 2026);
  assert.equal(v.mois[5].aVerifier, 3); assert.equal(v.mois[6].aVerifier, 2, 'nuits de juillet de la 2e version aussi à vérifier'); assert.equal(v.mois[6].etat, 'a-verifier');
  const d = compterBien({ sejours: [s('A', '2026-05-10', '2026-05-10'), s('B', '2026-08-01', '2026-08-03', { nuitsLues: 9 })], sources: src }, 2026);
  assert.equal(d.mois[4].etat, 'a-verifier', 'dates impossibles'); assert.equal(d.mois[7].etat, 'a-verifier', 'nuits écrites ≠ dates'); assert.equal(d.mois[7].nuits, 0);
  const t = lire(AIRBNB).toString('utf8');
  assert.equal(sejoursAirbnb(t.replace('HMTQPSF5Q5,Ancien voyageur', 'HMTQPSF5Q5,Refusée')).sejours.find((x) => x.code === 'HMTQPSF5Q5').etat, 'inconnu');
  assert.match(sejoursAirbnb(t.replace(',Payout,', ',Réservation modifiée,')).erreurs.join(), /type de ligne inconnu/);
  assert.match(sejoursAirbnb(t.replace(/^\uFEFF?Date,/, 'Jour,')).erreurs.join(), /Date/, 'sans colonne « Date » : marge non lue, fichier refusé');
  assert.match(sejoursBooking(lire(BOOKING).toString('utf8').replace('Dépôt de garantie,', 'Caution,')).erreurs.join(), /type de ligne inconnu/);
});
