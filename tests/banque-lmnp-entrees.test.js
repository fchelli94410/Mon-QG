// 06/12 (COL12, banque LMNP) : le pointage LMNP ne gardait que les débits. Les entrées d'argent des comptes des biens
// (loyers virés en direct, cautions, remboursements, versements des plateformes) sont jugées avec les règles des sociétés
// (api/_banque_entrees.js) : reconnue comme recette du registre LMNP (onglet Recettes, même montant à ±3 jours) = classée ;
// sinon question « c'est quoi ? » ; réponse par decider_lmnp, clé banque|compte|date|montant|c, libellé gardé (libelle|…).
// Les entrées des plateformes (Airbnb, Booking, Abritel) sont rapprochées de leurs versements (ligne de versements du
// registre, total du mois, ou relevé de versement rangé). Onglet Recettes = le vrai registre 2026 (tests/aide-registre.js) ;
// aucun relevé LMNP réel dans tests/donnees : les entrées sont écrites ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { entreesDuPointage, deciderEntreeLMNP, deciderEmetteurLMNP, emetteurEntree } from '../api/_lmnp_entrees.js';
import { fusionnerReglesAnterieures } from '../api/_marchands.js';
import { jugerAvecTotaux as jugerEntreesLMNP } from './historiques-aide.js'; // 5e relecture : historiques texte avec leur total
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';

const j = registreEssai();
const [tete, ...rangs] = j.Recettes;
const recettes = rangs.map((r) => Object.fromEntries(tete.map((c, i) => [c, r[i]])));
const [teteC, ...rangsC] = j.Charges;
const charges = rangsC.map((r) => Object.fromEntries(teteC.map((c, i) => [c, r[i]])));
const e = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'credit' });
const ligne = (r, date, montant) => r.lignes.find((l) => l.date === date && l.montant === montant);

essaiVraiRegistre()('loyer viré en direct reconnu dans le registre (même montant, même mois à ±3 jours) = classé ; une recette ne sert qu’une fois', () => {
  const r = jugerEntreesLMNP({ entrees: [e('bunq Montevrain', '2026-02-03', 691.47, 'VIR IMMO BALTARD CRG'), e('bunq Montevrain', '2026-02-10', 691.47, 'VIR IMMO BALTARD CRG')], recettes });
  assert.equal(ligne(r, '2026-02-03', 691.47).statut, 'classée');
  assert.match(ligne(r, '2026-02-03', 691.47).lib, /Immo Baltard, Loyer studio, février/);
  assert.equal(ligne(r, '2026-02-10', 691.47).statut, 'question', 'la recette de février a déjà servi');
  assert.equal(r.questions[0].cle, 'banque|bunq Montevrain|2026-02-10|691.47|c');
});

essaiVraiRegistre()('recette « Compté : Non » : même montant à ±3 jours ne prouve pas que c’est elle : question obligatoire qui cite la ligne, jamais classée d’office', () => {
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-03-10', 3700, 'VIR SEPA GERVAIS LOCATION')], recettes });
  assert.equal(r.lignes[0].statut, 'question');
  assert.equal(r.questions[0].cle, 'banque|BRED|2026-03-10|3700.00|c');
  assert.equal(r.questions[0].nonComptee, true);
  assert.match(r.questions[0].question, /Gervais.*Compté : Non.*hors recettes.*ou une recette à compter/);
  assert.equal(r.bloquant, true);
  assert.equal(r.horsRecettes, undefined);
  assert.equal(r.lignes.filter((l) => l.statut === 'à vérifier').length, 0);
  // réponse de Franck : décidée
  const d = jugerEntreesLMNP({ entrees: [e('BRED', '2026-03-10', 3700, 'VIR SEPA GERVAIS LOCATION')], recettes, decisions: { 'banque|BRED|2026-03-10|3700.00|c': 'caution, hors recettes', 'libelle|banque|BRED|2026-03-10|3700.00|c': 'VIR SEPA GERVAIS LOCATION' } });
  assert.equal(d.lignes[0].statut, 'décidée');
  assert.equal(d.bloquant, false);
});

test('relecture du 06/12 : un loyer du même montant qu’une ligne « Compté : Non » n’est jamais passé hors recettes en silence', () => {
  const ligneNon = { Date: '10/03/2026', Bien: 'Saint-Maurice', Source: 'Dupont', Objet: 'Caution', Montant: '800', 'Compté': 'Non' };
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-03-12', 800, 'VIR DUPONT LOYER')], recettes: [ligneNon] });
  assert.equal(r.lignes[0].statut, 'question');
  assert.match(r.questions[0].question, /800,00 €.*Dupont, Caution.*Compté : Non/);
  // la ligne ne sert qu'une fois : la 2e entrée de 800 € est une question « c'est quoi ? » ordinaire
  const r2 = jugerEntreesLMNP({ entrees: [e('BRED', '2026-03-10', 800, 'VIR DUPONT'), e('BRED', '2026-03-11', 800, 'VIR DUPONT')], recettes: [ligneNon] });
  assert.deepEqual(r2.questions.map((q) => !!q.nonComptee), [true, false]);
});

essaiVraiRegistre()('« 7 x 799 » au registre : 7 loyers de 799 € classés, le 8e (hors période) est une question', () => {
  const loyers = ['01', '02', '03', '04', '05', '06', '07', '08'].map((m) => e('BRED', `2026-${m}-05`, 799, 'VIR FCI LOYER BUREAU'));
  const r = jugerEntreesLMNP({ entrees: loyers, recettes });
  assert.equal(r.lignes.filter((l) => l.statut === 'classée').length, 7);
  assert.equal(ligne(r, '2026-08-05', 799).statut, 'question');
});

essaiVraiRegistre()('plateformes : rapprochées de leurs versements (ligne du registre, total du mois, relevé de versement), jamais d’une recette directe ; sinon pièce attendue nommée, puis question après le 15 du mois M+2', () => {
  const entrees = [
    e('Crédit Agricole', '2026-02-06', 500, 'VIR AIRBNB PAYMENTS'), e('Crédit Agricole', '2026-02-20', 412.6, 'VIR AIRBNB PAYMENTS'), // février : 912,60 au registre (Arles)
    e('Crédit Agricole', '2026-03-17', 726.69, 'VIR AIRBNB PAYMENTS'), // mars : 726,69
    e('BRED', '2026-03-06', 1100, 'VIR BOOKING.COM BV'), // brut des nuitées au registre (1 302,40) : pas le versement
    e('BRED', '2026-04-06', 950, 'VIR BOOKING.COM BV'), // relevé de versement rangé
    e('BRED', '2026-05-06', 820, 'VIR BOOKING.COM BV'), // relevé rangé dans le dossier d'Arles : pas un bien payé par la BRED
    e('Crédit Agricole', '2026-05-07', 691.47, 'VIR AIRBNB PAYMENTS') // même montant qu'un loyer Baltard : pas un versement Airbnb
  ];
  const versements = ['LMNP26/Saint-Maurice/2026-04-05 - Booking - Relevé de versement - 950,00 € - Saint-Maurice.pdf', 'LMNP26/Arles/2026-05-05 - Booking - Relevé de versement - 820,00 € - Arles.pdf'];
  const r = jugerEntreesLMNP({ entrees, recettes, charges, versements, auj: '2026-05-15' });
  assert.deepEqual(entrees.map((x) => ligne(r, x.date, x.montant).statut), ['classée', 'classée', 'classée', 'pièce attendue', 'classée', 'pièce attendue', 'pièce attendue']);
  assert.match(ligne(r, '2026-02-06', 500).lib, /total des versements du mois/);
  assert.match(ligne(r, '2026-04-06', 950).lib, /Relevé de versement/);
  const booking = r.piecesAttendues.find((q) => q.montant === 1100);
  assert.match(booking.raison, /versement Booking pas rapproché/);
  assert.match(booking.piece, /relevé de versement Booking de 03\/2026 .*2026-03-06 - Booking - Relevé de versement - 1100,00 €.*historique 2026 des versements Booking.*BRED/);
  assert.equal(booking.limite, '2026-05-15');
  assert.equal(r.questions.length, 0);
  assert.equal(r.bloquant, false);
  // le 16/05, la pièce de mars n'est toujours pas là : question obligatoire qui nomme la pièce ; mai attend encore
  const tard = jugerEntreesLMNP({ entrees, recettes, charges, versements, auj: '2026-05-16' });
  assert.equal(ligne(tard, '2026-03-06', 1100).statut, 'question');
  assert.match(tard.questions[0].question, /attendu depuis le 15\/05\/2026 : relevé de versement Booking de 03\/2026.*c'est quoi \?$/);
  assert.equal(tard.questions[0].piece !== undefined, true);
  assert.equal(ligne(tard, '2026-05-06', 820).statut, 'pièce attendue');
  assert.equal(tard.bloquant, true);
  assert.equal([...r.lignes, ...tard.lignes].filter((l) => l.statut === 'à vérifier').length, 0, 'plus aucune case « à vérifier »');
});

test('historique annuel des versements d’une plateforme rangé dans le bien du compte et relu : couvre ses versements de l’année ; autre année ou autre bien : non', () => {
  const entrees = [e('BRED', '2026-03-06', 1100, 'VIR BOOKING.COM BV'), e('BRED', '2026-08-06', 640.5, 'VIR BOOKING.COM BV'), e('BRED', '2025-12-06', 300, 'VIR BOOKING.COM BV')];
  const sm = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf', ar = 'LMNP26/Arles/2025 - Booking - Historique des versements - Arles.pdf';
  const historiques = { [sm]: 'Historique des versements, édité le 31/12/2026\nVersement du 05/03/2026 1 100,00 €\nVersement du 06/08/2026 640,50 €', [ar]: 'Historique des versements, édité le 31/12/2025\nVersement du 06/12/2025 300,00 €' };
  const r = jugerEntreesLMNP({ entrees, recettes, charges, versements: [sm, ar], historiques, auj: '2026-12-06' });
  assert.deepEqual(entrees.map((x) => ligne(r, x.date, x.montant).statut), ['classée', 'classée', 'question']);
  assert.match(ligne(r, '2026-08-06', 640.5).lib, /versement Booking du 06\/08\/2026 \(640,50 €\) lu dans l'historique 2026 rangé/);
});

test('relecture du 06/12 : relevé de versement du mois jamais pris pour l’historique de l’année ; compte sans bien attitré : l’historique ne couvre rien', () => {
  // relevé de mars sans montant dans le nom : pas un historique, l'Airbnb de novembre n'est pas couvert
  const faux = ['LMNP26/Arles/2026-03-15 - Airbnb - Relevé de versement.pdf', 'LMNP26/Arles/2026-03 - Airbnb - Historique.pdf', 'LMNP26/Arles/2026 - Airbnb - Relevé de versement annuel.pdf'];
  const texte = 'Versements\nVersement du 20/11/2026 5 000,00 €', textes = Object.fromEntries(faux.map((v) => [v, texte]));
  const mars = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-11-20', 5000, 'VIR AIRBNB PAYMENTS')], recettes: [], versements: faux, historiques: textes, auj: '2026-12-06' });
  assert.equal(mars.lignes[0].statut, 'pièce attendue');
  // compte sans bien attitré (biensCompte) : l'historique d'Arles ne couvre pas ses entrées
  const libre = jugerEntreesLMNP({ entrees: [e('Compte inconnu', '2026-11-06', 640.5, 'VIR BOOKING.COM BV')], recettes: [], versements: ['LMNP26/Arles/2026 - Booking - Historique des versements - Arles.pdf'], historiques: { 'LMNP26/Arles/2026 - Booking - Historique des versements - Arles.pdf': 'Versements\nVersement du 06/11/2026 640,50 €' }, auj: '2026-12-06' });
  assert.equal(libre.lignes[0].statut, 'pièce attendue');
  // vrai historique annuel, compte attitré : couvert
  const ok = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-11-20', 5000, 'VIR AIRBNB PAYMENTS ARLES')], recettes: [], versements: ['LMNP26/Arles/Airbnb - transactions 2026 - Arles.csv'], historiques: { 'LMNP26/Arles/Airbnb - transactions 2026 - Arles.csv': 'Date;Type;Montant;Versé\n18/11/2026;Versement;;5000,00\n' }, auj: '2026-12-06' });
  assert.equal(ok.lignes[0].statut, 'classée');
});

test('relecture du 06/12 : versement de plateforme en retard : les règles du relevé passent d’abord (virement entre tes comptes), sinon question qui nomme la pièce', () => {
  const r = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-03-06', 120, 'VIR AIRBNB PAYMENTS')], recettes: [], auj: '2026-06-01' });
  assert.equal(r.lignes[0].statut, 'question');
  assert.equal(r.questions[0].piece !== undefined, true);
  assert.match(r.questions[0].question, /attendu depuis le 15\/05\/2026 : relevé de versement Airbnb/);
  // libellé de plateforme mais virement de Franck vers lui-même (règle « entre tes comptes ») : classé, pas de question
  const v = jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-03-06', 120, 'VIR SEPA FRANCK CHELLI REMB AIRBNB')], recettes: [], auj: '2026-06-01' });
  assert.equal(v.lignes[0].statut, 'classée');
  assert.equal(v.lignes[0].sorte, 'virement interne');
  assert.equal(v.lignes[0].piece, undefined);
  // dans le délai : pièce attendue (pas encore de règle appliquée)
  assert.equal(jugerEntreesLMNP({ entrees: [e('Crédit Agricole', '2026-03-06', 120, 'VIR AIRBNB PAYMENTS')], recettes: [], auj: '2026-05-01' }).lignes[0].statut, 'pièce attendue');
});

test('relecture du 06/12 : ligne d’arrivée : pièces de plateforme attendues comptées à l’écran (pas seulement dans etat_lmnp)', async () => {
  const AN = new Date().getFullYear();
  const app = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  const banque = { bloquant: false, bloquantDebits: false, entrees: { questions: [], piecesAttendues: [{ cle: 'a' }, { cle: 'b' }] } };
  const rep = (u) => (u === `/api/gestion?s=fci&an=${AN}` ? { groupes: [{ docs: [{ cases: [{ etat: 'ok' }] }] }], banque } : { erreur: 'x' });
  const ctx = { document: { getElementById: () => app }, window: { QG_lisible: (m) => m }, fetch: async (u) => ({ status: 200, ok: true, json: async () => rep(u) }), console, Date, URL, setTimeout };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/reglages.js', import.meta.url), 'utf8'), ctx); vm.runInContext(fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), ctx);
  await new Promise((r) => setTimeout(r, 100));
  const i = app.innerHTML.indexOf('<span class="arr-nom">FCI</span>'), l = app.innerHTML.slice(i, app.innerHTML.indexOf('</a>', i));
  assert.match(l, /banque : 2 pièces de plateforme attendues/);
  assert.match(l, /Pas prête/);
});

test('limite de la pièce : 15 du mois M+2, passage d’année compris', async () => {
  const { limitePiece } = await import('../api/_lmnp_entrees.js');
  assert.equal(limitePiece('2026-03-06'), '2026-05-15');
  assert.equal(limitePiece('2026-11-30'), '2027-01-15');
  assert.equal(limitePiece('2026-12-01'), '2027-02-15');
});

essaiVraiRegistre()('plateformes : brut du mois moins commission du mois (Airbnb, Abritel) ; brut de l’année moins commissions par bien (Booking, Cleerz)', () => {
  const entrees = [
    e('BRED', '2026-01-20', 359.98, 'AIRBNB PAYMENTS'), // 439 − 79,02 de frais de service de janvier
    e('BRED', '2026-04-15', 1049.53, 'VIR ABRITEL HOMEAWAY'), // 1 166 − 116,47
    e('bunq Arles', '2026-03-02', 1000, 'BOOKING.COM BV'), e('bunq Arles', '2026-06-02', 1500, 'BOOKING.COM BV'), e('bunq Arles', '2026-09-30', 1655.07, 'BOOKING.COM BV'), // 5 092 − 936,93
    e('bunq Courbevoie', '2026-05-10', 6000, 'VIR CLEERZ'), e('bunq Courbevoie', '2026-10-10', 7241.47, 'VIR CLEERZ') // 21 393,37 − 8 151,90 (commissions, ménage, consommables ; pas l'exclu)
  ];
  const r = jugerEntreesLMNP({ entrees, recettes, charges, auj: '2026-12-06' });
  assert.deepEqual(r.lignes.map((l) => l.statut), entrees.map(() => 'classée'));
  assert.match(ligne(r, '2026-01-20', 359.98).lib, /moins commissions 79,02/);
  assert.match(ligne(r, '2026-03-02', 1000).lib, /de l'année \(Arles\)/);
  const ecart = jugerEntreesLMNP({ entrees: [e('bunq Courbevoie', '2026-05-10', 6000, 'VIR CLEERZ'), e('bunq Courbevoie', '2026-10-10', 7239, 'VIR CLEERZ')], recettes, charges, auj: '2026-12-06' });
  assert.deepEqual(ecart.lignes.map((l) => l.statut), ['question', 'pièce attendue'], 'plus d’1 € d’écart : pas classé ; mai attendu depuis le 15/07 = question, octobre attendu jusqu’au 15/12');
});

test('mesure sur le registre réel 2026 : versements nets inconnus = pièces attendues dans le délai, aucune question ; une fois le délai passé, chacun demande sa pièce', () => {
  const compteDe = { 'Saint-Maurice': 'BRED', Arles: 'bunq Arles', Courbevoie: 'bunq Courbevoie' };
  const pf = recettes.filter((x) => /airbnb|booking|abritel|cleerz/i.test(`${x.Source} ${x.Objet}`));
  assert.ok(pf.length >= 28, 'lignes des plateformes du registre réel');
  const entrees = pf.map((x) => e(compteDe[x.Bien], `${x.Date}-12`, Math.round(x.Montant * 83) / 100, `VIR ${x.Source.toUpperCase()} PAYMENTS`)); // net inconnu
  const r = jugerEntreesLMNP({ entrees, recettes, charges, auj: '2026-01-01' });
  assert.equal(r.total, pf.length);
  assert.equal(r.questions.length, 0);
  assert.equal(r.bloquant, false);
  assert.ok(r.piecesAttendues.every((p) => p.piece && p.limite), 'chaque versement non rapproché nomme sa pièce et sa date limite');
  const apres = jugerEntreesLMNP({ entrees, recettes, charges, auj: '2027-03-01' });
  assert.equal(apres.piecesAttendues.length, 0);
  assert.equal(apres.questions.length, r.piecesAttendues.length, 'délai passé : question obligatoire, jamais laissé à deviner');
});

test('entrée inconnue (caution, remboursement) = question « c’est quoi ? » ; mauvais bien = question', () => {
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-05-02', 800, 'VIR M DUPONT CAUTION'), e('bunq Arles', '2026-06-03', 694.13, 'VIR IMMO BALTARD')], recettes });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['question', 'question'], 'le loyer de Montévrain ne se pose pas sur le compte d’Arles');
  assert.equal(r.bloquant, true);
  assert.match(r.questions[0].question, /^Entrée de 800,00 € le 02\/05\/2026 sur le compte BRED \(« VIR M DUPONT CAUTION »\) : .*c'est quoi \?$/);
});

test('virement entre tes comptes = classé ; compte mixte : petite entrée sans piste LMNP = question avec réponse par émetteur (point 6, plus de « perso probable »), plus de 300 € = question ; sociétés jugées ailleurs', () => {
  const r = jugerEntreesLMNP({ entrees: [e('LCL', '2026-04-02', 1500, 'VIR SEPA FRANCK CHELLI'), e('N26', '2026-04-03', 45, 'REMBOURSEMENT RESTAURANT'), e('N26', '2026-04-04', 2500, 'VIR M DURAND'), e('Société Générale', '2026-04-04', 300.01, 'VIR X'), e('N26', '2026-04-05', 120, 'VIR AIRBNB PAYMENTS'), e('FCI', '2026-04-05', 30, 'Avoir')], recettes, charges });
  assert.equal(r.total, 5, 'les comptes des sociétés sont jugés par etat_gestion');
  assert.deepEqual(r.lignes.map((l) => l.statut), ['classée', 'question', 'question', 'question', 'question'], 'versement Airbnb d’avril sans pièce au 15/06 passé : question');
  assert.match(r.lignes[0].lib, /virement entre tes comptes/);
  assert.match(r.lignes[1].question, /compte mixte, aucun mot LMNP .*c'est quoi \?$/);
  assert.equal(r.questions.find((q) => q.cle === r.lignes[1].cle).cleEmetteur, undefined, '« remboursement » est générique : question à l’unité');
  assert.match(r.lignes[2].question, /compte mixte, plus de 300 €/);
});

test('réponse de Franck (decider_lmnp) : décidée si le libellé gardé est le même ; libellé changé = la question revient', () => {
  const cle = 'banque|BRED|2026-05-02|800.00|c';
  const ok = jugerEntreesLMNP({ entrees: [e('BRED', '2026-05-02', 800, 'VIR M DUPONT CAUTION')], recettes, decisions: { [cle]: 'caution du locataire Dupont (à rendre)', [`libelle|${cle}`]: 'VIR M DUPONT CAUTION' } });
  assert.equal(ok.lignes[0].statut, 'décidée');
  assert.equal(ok.bloquant, false);
  const change = jugerEntreesLMNP({ entrees: [e('BRED', '2026-05-02', 800, 'VIR M MARTIN')], recettes, decisions: { [cle]: 'caution', [`libelle|${cle}`]: 'VIR M DUPONT CAUTION' } });
  assert.equal(change.lignes[0].statut, 'question');
  assert.match(change.questions[0].question, /ne correspond plus/);
});

test('pointage déposé : entrées absentes (robot pas repassé) dites ; onglet Recettes illisible = non jugées, bloquant ; coupure = alerte', async () => {
  let lectures = 0;
  const registre = async () => { lectures++; return { recettes, charges }; };
  const absent = await entreesDuPointage({ lignes: [] }, { registre, decisions: async () => ({}) });
  assert.equal(absent.absent, true);
  assert.equal(absent.bloquant, false);
  const panne = await entreesDuPointage({ lignes: [], entrees: [e('BRED', '2026-05-02', 800, 'X')] }, { registre: async () => { throw new Error('OneDrive 503'); }, decisions: async () => ({}) });
  assert.equal(panne.bloquant, true);
  assert.match(panne.erreur, /OneDrive 503/);
  const coupe = await entreesDuPointage({ lignes: [], entrees: [], entreesCoupees: 12 }, { registre, decisions: async () => ({}) });
  assert.match(coupe.alerte, /entrées non jugées : 12/);
  assert.equal(coupe.bloquant, true);
  lectures = 0;
  const lu = await entreesDuPointage({ lignes: [], entrees: [e('BRED', '2026-05-02', 800, 'VIR M DUPONT CAUTION')] }, { registre, decisions: async () => null });
  assert.equal(lectures, 1, 'registre lu une seule fois par calcul');
  assert.equal(lu.questions.length, 1);
  assert.equal(lu.lignes, undefined, 'résumé : les questions, pas toutes les lignes');
  assert.match(lu.consigne, /decider_lmnp/);
});

test('decider_lmnp sur une entrée (faux OneDrive) : libellé obligatoire, décision et libellé gardés ensemble', async () => {
  const avant = globalThis.fetch, ecrit = [];
  globalThis.fetch = async (url, o = {}) => {
    if (o.method === 'PUT') { ecrit.push({ url: String(url), corps: JSON.parse(o.body) }); return new Response('{}', { status: 200 }); }
    return new Response(JSON.stringify({ 'banque|BRED|2026-01-02|1.00|c': 'ancienne' }), { status: 200 });
  };
  try {
    const cle = 'banque|BRED|2026-05-02|800.00|c';
    assert.match((await deciderEntreeLMNP('t', 2026, cle, 'caution du locataire Dupont', '')).erreur, /libellé/);
    assert.equal((await deciderEntreeLMNP('t', 2026, 'banque|BRED|2026-05-02|800,00', 'perso', 'X')).erreur, 'décision illisible');
    assert.equal((await deciderEntreeLMNP('t', 2026, cle, 'x', 'VIR M DUPONT CAUTION')).erreur, 'décision illisible');
    assert.equal(ecrit.length, 0);
    assert.deepEqual(await deciderEntreeLMNP('t', 2026, cle, 'caution du locataire Dupont', 'VIR M DUPONT CAUTION'), { ok: true });
    assert.equal(ecrit.length, 1);
    assert.match(decodeURIComponent(ecrit[0].url), /Pointage décisions\.json/);
    assert.equal(ecrit[0].corps[cle], 'caution du locataire Dupont');
    assert.equal(ecrit[0].corps[`libelle|${cle}`], 'VIR M DUPONT CAUTION');
    assert.equal(ecrit[0].corps['banque|BRED|2026-01-02|1.00|c'], 'ancienne', 'rien n’est effacé');
  } finally { globalThis.fetch = avant; }
});

test('decider_lmnp envoie les clés d’entrée (…|c) vers la décision d’entrée, avec le libellé', () => {
  const src = fs.readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  const i = src.indexOf("name: 'decider_lmnp'");
  const bloc = src.slice(i, src.indexOf("name: 'etat_lmnp'"));
  assert.match(bloc, /deciderEntreeLMNP/);
  assert.match(bloc, /libelle/);
});

test('le robot dépose les entrées et les relevés de versement des plateformes avec le pointage', () => {
  const run = fs.readFileSync(new URL('../robots/pointage-run.mjs', import.meta.url), 'utf8'), lmnp = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(run, /entrees/);
  assert.match(run, /versements/);
  assert.match(lmnp.slice(lmnp.indexOf('export async function deposerPointage'), lmnp.indexOf('export async function deposerPointage') + 900), /entreesCoupees: Math\.max\(0, data\.entrees\.length - 3000\)/);
});

test('point 6 : décision « perso » par émetteur classe ses petites entrées de compte mixte, jamais au-delà du seuil ni sans décision', () => {
  const ent = [e('N26', '2026-04-03', 45, 'VIR INST DE: JEAN MARTIN / REMB'), e('N26', '2026-05-03', 80, 'VIR INST DE: JEAN MARTIN / REMB'), e('N26', '2026-05-04', 1200, 'VIR INST DE: JEAN MARTIN / REMB'), e('N26', '2026-05-05', 30, 'VIR INST DE: PAUL DURAND')];
  const sans = jugerEntreesLMNP({ entrees: ent, recettes });
  assert.deepEqual(sans.lignes.map((l) => l.statut), ['question', 'question', 'question', 'question'], 'rien n’est deviné sans décision');
  const r = jugerEntreesLMNP({ entrees: ent, recettes, decisions: { 'emetteur|jean martin': 'perso|2026-12-07' } });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['classée', 'classée', 'question', 'question']);
  assert.equal(r.lignes[0].lib, 'perso (décidé pour les entrées de « jean martin » le 07/12/2026)');
  assert.match(r.lignes[2].question, /plus de 300 €/);
  assert.deepEqual(r.emetteursDecides, [{ cle: 'emetteur|jean martin', emetteur: 'jean martin', le: '2026-12-07', entrees: 2 }]);
  assert.match(sans.questions[0].question, /Si c'est perso, une seule réponse vaut pour toutes les entrées de « jean martin » de 300 € au plus \(cle emetteur\|jean martin\)\.$/);
  // annulée (« non|… ») : retour aux questions
  const an = jugerEntreesLMNP({ entrees: ent.slice(0, 1), recettes, decisions: { 'emetteur|jean martin': 'non|2026-12-08' } });
  assert.equal(an.lignes[0].statut, 'question');
  assert.deepEqual(an.emetteursDecides, []);
  // valeur mal formée : rien n’est classé
  const mal = jugerEntreesLMNP({ entrees: ent.slice(0, 1), recettes, decisions: { 'emetteur|jean martin': 'oui' } });
  assert.equal(mal.lignes[0].statut, 'question');
  // entrée sans émetteur lisible : question sans réponse groupée
  const x = jugerEntreesLMNP({ entrees: [e('N26', '2026-04-03', 20, 'VIR X')], recettes });
  assert.equal(x.lignes[0].statut, 'question');
  assert.equal(x.questions[0].cleEmetteur, undefined);
  assert.doesNotMatch(x.questions[0].question, /une seule réponse/);
});

test('point 6 : décision d’émetteur de l’an dernier reprise, celle de l’année gagne', () => {
  const f = fusionnerReglesAnterieures({ 'emetteur|a': 'perso|2027-01-05' }, { 'emetteur|a': 'perso|2026-03-01', 'emetteur|b': 'perso|2026-03-02', 'banque|N26|2026-01-01|1.00|c': 'x' });
  assert.deepEqual(f, { 'emetteur|a': 'perso|2027-01-05', 'emetteur|b': 'perso|2026-03-02' });
});

test('point 6 : émetteur générique ou d’un seul mot (PayPal, Lydia, remboursement) : jamais de décision groupée', () => {
  for (const lib of ['PAYPAL EUROPE', 'Lydia', 'REMBOURSEMENT RESTAURANT', 'CB REMB 12/03 SNCF', 'VIR X']) assert.equal(emetteurEntree(lib), null, lib);
  assert.equal(emetteurEntree('VIR INST DE: JEAN MARTIN / MOTIF'), 'jean martin');
  const r = jugerEntreesLMNP({ entrees: [e('N26', '2026-04-03', 45, 'PAYPAL EUROPE')], recettes, decisions: { 'emetteur|paypal europe': 'perso|2026-12-07' } });
  assert.equal(r.lignes[0].statut, 'question');
  assert.equal(r.questions[0].cleEmetteur, undefined);
});

test('point 6 : entrée avec un mot LMNP : jamais de réponse groupée par émetteur', () => {
  const r = jugerEntreesLMNP({ entrees: [e('N26', '2026-04-03', 45, 'VIR INST DE: JEAN MARTIN / LOYER')], recettes, decisions: { 'emetteur|jean martin': 'perso|2026-12-07' } });
  assert.equal(r.lignes[0].statut, 'question');
  assert.equal(r.questions[0].cleEmetteur, undefined);
});

test('point 6 : decider emetteur (faux OneDrive) : clé du moteur seulement, « perso » ou « annule », libellé gardé, rien effacé', async () => {
  const avant = globalThis.fetch, ecrit = [];
  globalThis.fetch = async (url, o = {}) => {
    if (o.method === 'PUT') { ecrit.push({ url: String(url), corps: JSON.parse(o.body) }); return new Response('{}', { status: 200 }); }
    return new Response(JSON.stringify({ 'banque|BRED|2026-01-02|1.00|c': 'ancienne' }), { status: 200 });
  };
  try {
    for (const [cle, d] of [['emetteur|jean martin', 'lmnp'], ['emetteur|', 'perso'], ['marchand|x', 'perso'], ['emetteur|Jean Martin', 'perso'], ['emetteur|paypal europe', 'perso'], ['emetteur|lydia', 'perso']]) assert.ok((await deciderEmetteurLMNP('t', 2026, cle, d)).erreur, cle);
    assert.equal(ecrit.length, 0);
    assert.deepEqual(await deciderEmetteurLMNP('t', 2026, 'emetteur|jean martin', 'perso', { libelle: 'VIR INST DE: JEAN MARTIN / REMB', jour: '2026-12-07' }), { ok: true });
    assert.equal(ecrit[0].corps['emetteur|jean martin'], 'perso|2026-12-07');
    assert.equal(ecrit[0].corps['libelle|emetteur|jean martin'], 'VIR INST DE: JEAN MARTIN / REMB');
    assert.equal(ecrit[0].corps['banque|BRED|2026-01-02|1.00|c'], 'ancienne');
    assert.deepEqual(await deciderEmetteurLMNP('t', 2026, 'emetteur|jean martin', 'annule', { jour: '2026-12-08' }), { ok: true });
    assert.equal(ecrit[1].corps['emetteur|jean martin'], 'non|2026-12-08');
  } finally { globalThis.fetch = avant; }
});

test('point 6 : decider_lmnp envoie les clés emetteur| vers la décision par émetteur ; l’état LMNP lit aussi les décisions de l’an dernier', () => {
  const src = fs.readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  const bloc = src.slice(src.indexOf("name: 'decider_lmnp'"), src.indexOf("name: 'etat_lmnp'"));
  assert.match(bloc, /\^emetteur\\\|\/\.test\(String\(a\.cle\)\)\) \{ const \{ deciderEmetteurLMNP \}/);
  const lmnp = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  const i = lmnp.indexOf('const LE = await import(\'./_lmnp_entrees.js\')');
  assert.match(lmnp.slice(i, i + 900), /decisionsChemin\(an - 1\)[\s\S]*fusionnerReglesAnterieures/);
});
