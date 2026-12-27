// Lot export-booking-2026-2 (27/12/2026) : plusieurs exports Booking de la même année, le plus complet est retenu, ou aucun.
// Un test au moins par cas de docs/lancements/LOT-export-booking-2026-2.json. Établissements, numéros et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { configTaxeTva, rangerTaxeTva } from '../api/_compta_faits_taxe.js';
import { faitsExportBooking, versementsDesExports } from '../compta/faits/export-booking.js';

const TETE = ['Type/Type de transaction', 'Libellé de relevé', 'Numéro de référence', "Date d'arrivée", 'Date de départ', "Date d'émission", 'Statut de la réservation', 'Hébergements', 'Nuitées', 'Identifiant de l’établissement', "Nom de l'établissement", 'Identifiant juridique', 'Dénomination sociale', 'Pays', 'Type de versement', 'Montant brut', 'Taxe de séjour', 'Commission', '% de commission', 'Frais de service de paiement', 'Frais de service de paiement (%)', 'TVA', 'Taxes', 'Montant de la transaction', 'Devise de la transaction', 'Taux de change', 'Montant payable', 'Montant du versement', 'Devise de versement', 'Date du versement', 'Fréquence de versement', 'Compte bancaire', 'Prestataire de paiement'];
const eur = (/** @type {number | null} */ c) => (c === null ? '-' : (c / 100).toFixed(2));
/** ligne imprimée ; x = colonnes changées @param {Record<string, any>} v @param {Record<string, string>} [x] */
const ligne = (v, x = {}) => TETE.map((t) => ({ 'Statut de la réservation': '-', 'Nom de l\'établissement': 'Gîte, inventé', TVA: '0.00', Taxes: '0.00', 'Devise de la transaction': 'EUR', 'Taux de change': '1.00', 'Devise de versement': 'EUR', 'Prestataire de paiement': 'Booking.com B.V.', ...v, ...x }[t] ?? '-'));
const payout = (/** @type {string} */ vers, /** @type {string} */ etab, /** @type {string} */ date, /** @type {number} */ m, x = {}) => ligne({ 'Type/Type de transaction': '(Payout)', 'Libellé de relevé': vers, 'Identifiant de l’établissement': etab, TVA: '-', Taxes: '-', 'Devise de la transaction': '-', 'Taux de change': '-', 'Montant payable': eur(m), 'Montant du versement': eur(m), 'Date du versement': date }, x);
const sejour = (/** @type {string} */ vers, /** @type {string} */ etab, /** @type {string} */ date, /** @type {string} */ num, /** @type {string} */ du, /** @type {string} */ au, /** @type {[number, number | null, number, number]} */ [brut, taxe, com, frais], x = {}) => ligne({ 'Type/Type de transaction': 'Réservation', 'Libellé de relevé': vers, 'Numéro de référence': num, "Date d'arrivée": du, 'Date de départ': au, 'Statut de la réservation': 'OK', 'Identifiant de l’établissement': etab, 'Montant brut': eur(brut), 'Taxe de séjour': eur(taxe), Commission: eur(com), 'Frais de service de paiement': eur(frais), 'Montant payable': eur(brut + (taxe || 0) + com + frais), 'Date du versement': date }, x);
const depot = (/** @type {string} */ vers, /** @type {string} */ etab, /** @type {string} */ date, /** @type {string} */ num, /** @type {number} */ m) => ligne({ 'Type/Type de transaction': 'Dépôt de garantie', 'Libellé de relevé': vers, 'Numéro de référence': num, "Date d'arrivée": '2026-05-10', 'Date de départ': '2026-05-12', 'Statut de la réservation': 'OK', 'Identifiant de l’établissement': etab, 'Montant brut': eur(m), 'Montant payable': eur(m), 'Date du versement': date });
const ajustement = (/** @type {string} */ vers, /** @type {string} */ etab, /** @type {string} */ date, /** @type {string} */ num, /** @type {number} */ m) => ligne({ 'Type/Type de transaction': 'Ajustement de la commission', 'Libellé de relevé': vers, 'Numéro de référence': num, 'Identifiant de l’établissement': etab, TVA: '-', Taxes: '-', 'Montant brut': eur(m), 'Montant payable': eur(m), 'Date du versement': date });
const csv = (/** @type {string[][]} */ lignes, tete = TETE) => Buffer.from(`\uFEFF${[tete, ...lignes].map((l) => l.map((c) => (/[",]/.test(c) ? `"${c}"` : c)).join(',')).join('\n')}\n`);
const lire = (/** @type {string[][]} */ l, tete = TETE) => faitsExportBooking({ octets: csv(l, tete), nom: 'Booking - Relevé de versements 2026.csv', id: 'x' });
const piece = (/** @type {string[][]} */ l, doc = 'd1') => ({ source: 'export-booking', sorte: 'export-booking', plateforme: 'booking', id: doc, doc, illisible: null, faits: lire(l).faits });
const BIENS = [{ id: 'b1', nuits: { booking: ['111'] } }, { id: 'b2', nuits: { booking: [222] } }, { id: 'b3', nuits: { booking: ['333'] } }, { id: 'b4' }];
const S1 = sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100]), P1 = payout('V1', '111', '2026-05-14', 8400); // inventé
const S2 = sejour('V2', '222', '2026-05-21', '9002', '2026-05-15', '2026-05-18', [21000, -1000, -3000, -200]), P2 = payout('V2', '222', '2026-05-21', 16800); // inventé
const S3 = sejour('V3', '111', '2026-12-10', '9003', '2026-12-01', '2026-12-04', [31000, -1000, -4500, -500]), P3 = payout('V3', '111', '2026-12-10', 25000); // inventé
const TOT = [S1, P1, S2, P2], TARD = [...TOT, S3, P3];
const developper = (/** @type {any[]} */ pieces) => versementsDesExports(pieces, BIENS);
/** toutes les pièces illisibles, aucun séjour pris, chaque bien dit @param {any[]} pieces @param {RegExp} raison */
const refuse = (pieces, raison) => { for (const l of [developper(pieces), developper([...pieces].reverse())]) { assert.deepEqual(l.map((p) => [p.bien, p.faits.length, p.doc, p.hors]), ['b1', 'b2', 'b3'].map((b) => [b, 0, null, undefined])); for (const p of l) assert.match(p.illisible, raison); } };
const CONTREDIT = /aucun ne contient tous les versements des autres/;

test('second export qui contient tous les versements du premier et de nouveaux : lui seul, dans les deux ordres, rien compté deux fois', () => {
  const tot = piece(TOT, 'd2'), tard = piece(TARD, 'd1'), attendu = developper([tard]);
  assert.deepEqual(developper([tot, tard]), attendu); assert.deepEqual(developper([tard, tot]), attendu);
  assert.deepEqual(developper([piece(TOT, 'd1'), piece(TARD, 'd2')]), developper([piece(TARD, 'd2')]), 'le nom du document ne décide pas');
  assert.deepEqual(attendu.map((p) => [p.bien, p.doc, p.faits.map((/** @type {any} */ [, v]) => v.reference)]), [['b1', 'd1', ['9001', '9003']], ['b2', 'd1', ['9002']]]);
});

test('versement déjà imprimé qui a changé (montant, statut, date, taxe) : aucun retenu', () => {
  const change = (/** @type {string[][]} */ v1) => refuse([piece(TOT, 'd1'), piece([...v1, S2, P2, S3, P3], 'd2')], CONTREDIT);
  change([sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [12000, -1000, -1500, -100]), payout('V1', '111', '2026-05-14', 9400)]); // inventé
  change([sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100], { 'Statut de la réservation': 'CANCELLED' }), P1]); // inventé
  change([sejour('V1', '111', '2026-05-15', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100]), payout('V1', '111', '2026-05-15', 8400)]); // inventé
  change([sejour('V1', '111', '2026-05-14', '9001', '2026-04-30', '2026-05-03', [11000, -1000, -1500, -100]), P1]); // inventé
  change([sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-06-03', [11000, -1000, -1500, -100]), P1]); // inventé
  change([sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100], { 'Prestataire de paiement': 'Autre' }), P1]); // inventé
  change([sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -900, -1600, -100]), P1]); // inventé
});

test('versement connu qui gagne ou perd une ligne, dépôt ou ajustement compris, même à somme égale : aucun retenu', () => {
  const autre = sejour('V1', '111', '2026-05-14', '9004', '2026-05-04', '2026-05-06', [1000, 0, 0, 0]); // inventé
  for (const [plus, m] of /** @type {[string[][], number][]} */ ([[[autre], 9400], [[depot('V1', '111', '2026-05-14', '9001', 5000)], 13400], [[ajustement('V1', '111', '2026-05-14', '9001', 300)], 8700], // inventé
    [[ajustement('V1', '111', '2026-05-14', '9001', 300), ajustement('V1', '111', '2026-05-14', '9001', -300)], 8400]])) { // inventé
    const avec = [S1, ...plus, payout('V1', '111', '2026-05-14', m), S2, P2];
    refuse([piece(TOT, 'd1'), piece([...avec, S3, P3], 'd2')], CONTREDIT); refuse([piece(avec, 'd1'), piece(TARD, 'd2')], CONTREDIT);
  }
  const V = (/** @type {typeof depot} */ f) => [...TOT, f('V9', '111', '2026-05-28', '8001', 300), payout('V9', '111', '2026-05-28', 300)]; refuse([piece(V(depot), 'd1'), piece(V(ajustement), 'd2')], CONTREDIT); // inventé
  const deux = (/** @type {number} */ n, /** @type {number} */ m) => [...TOT, ...Array(n).fill(ajustement('V9', '111', '2026-05-28', '8001', 300)), payout('V9', '111', '2026-05-28', m)]; // inventé
  refuse([piece(deux(1, 300), 'd1'), piece(deux(2, 600), 'd2')], CONTREDIT); // inventé
});

test('deux périodes différentes de la même année, même avec un versement commun : jamais réunies, aucun retenu', () => {
  refuse([piece([S1, P1], 'd1'), piece([S3, P3], 'd2')], CONTREDIT); refuse([piece([S1, P1, S2, P2], 'd1'), piece([S2, P2, S3, P3], 'd2')], CONTREDIT);
});

test('même contenu sous deux noms, lignes dans un autre ordre : un seul, toujours le même', () => {
  const x = sejour('V1', '111', '2026-05-14', '9004', '2026-05-04', '2026-05-06', [1000, 0, 0, 0]), p = payout('V1', '111', '2026-05-14', 9400), u = piece([S1, x, p], 'd1'), w = piece([x, S1, p], 'd2'); // inventé
  assert.deepEqual(developper([u, w]), developper([u])); assert.deepEqual(developper([w, u]), developper([u]));
  // relu de la base, l'ordre des champs peut changer
  const relu = { ...w, faits: w.faits.map(([k, v]) => [k, { ...v, champs: Object.fromEntries(Object.entries(v.champs).reverse()) }]) }; assert.deepEqual(developper([u, relu]), developper([u]));
  const a = piece(TOT, 'd1'), b = piece([S2, P2, S1, P1], 'd2');
  assert.deepEqual(developper([a, b]), developper([a])); assert.deepEqual(developper([b, a]), developper([a]));
});

test('trois exports emboîtés : le plus complet dans tous les ordres ; un quatrième qui contredit : aucun', () => {
  const l = [piece([S1, P1], 'd3'), piece(TOT, 'd1'), piece(TARD, 'd2')], attendu = developper([l[2]]);
  for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) assert.deepEqual(developper(o.map((i) => l[i])), attendu);
  refuse([...l, piece([sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [12000, -1000, -1500, -100]), payout('V1', '111', '2026-05-14', 9400)], 'd4')], CONTREDIT); // inventé
});

test('un fichier illisible ou sans ligne à côté d\'un bon : aucun retenu, sa raison et l\'autre fichier dits', () => {
  refuse([piece(TARD), { sorte: 'export-booking', id: 'z', doc: null, illisible: 'fichier coupé', faits: [] }], /^fichier coupé ; un autre export de l'année est aussi dans le dossier$/);
  refuse([piece(TARD), { sorte: 'export-booking', id: 'z', doc: 'dz', illisible: null, faits: [] }], /sans ligne ; un autre export/);
  const abime = (/** @type {string} */ id, /** @type {string} */ r) => ({ sorte: 'export-booking', id, doc: null, illisible: r, faits: [] }); refuse([abime('y', 'somme fausse'), abime('z', 'fichier coupé')], /^fichier coupé ; somme fausse ; un autre export/);
  refuse([{ sorte: 'export-booking', id: 'z', doc: null, illisible: 'fichier coupé', faits: [] }], /^fichier coupé$/);
});

test('le plus complet porte un établissement d\'aucun bien : tout illisible, raison dite, comme avec un seul fichier', () => {
  const inconnu = piece([...TOT, sejour('V7', '777', '2026-12-10', '9007', '2026-12-01', '2026-12-04', [31000, -1000, -4500, -500]), payout('V7', '777', '2026-12-10', 25000)], 'd2'); // inventé
  refuse([piece(TOT), inconnu], /d'aucun bien de la configuration/); refuse([inconnu], /d'aucun bien de la configuration/);
});

test('robot : un second export déposé dans l\'année est lu, le jeu est refait et garde les séjours du plus complet ; relancé sans rien de neuf, rien refait', async () => {
  const st = stockageMemoire(), faits = creerFaits(st), AN = 2026, config = configTaxeTva(undefined, undefined, undefined, undefined, AN), fichiers = new Map([['x1', TOT]]);
  assert.ok(config.pieces);
  const lister = async (/** @type {any} */ _at, /** @type {string} */ dossier) => (/LMNP26\/Saint-Maurice$/.test(dossier) ? [...fichiers.keys()].map((id) => ({ id, nom: id === 'x1' ? 'Booking - Relevé de versements 2026.csv' : 'Booking - Relevé de versements 2026 (2).csv', modifie: 'm' })) : []);
  let heure = 10; const passer = () => rangerTaxeTva(AN, { faits, config, at: 'essai', maintenant: new Date(`2026-12-26T${heure++}:00:00Z`), lister, telecharger: async (/** @type {any} */ _at, /** @type {any} */ x) => csv(/** @type {string[][]} */ (fichiers.get(typeof x === 'string' ? x : x.id))) });
  const r1 = await passer(); fichiers.set('x2', TARD); const r2 = await passer(), r3 = await passer();
  assert.deepEqual([!!r1.deja, !!r2.deja, !!r3.deja], [false, false, true]);
  const jeu = await faits.jeuActif('taxe-tva', AN), pieces = [];
  for (const p of jeu.valeur.entrees.pieces.filter((/** @type {any} */ x) => x.sorte === 'export-booking')) pieces.push({ ...p, faits: await faits.faitsDuDoc('export-booking', p.doc) });
  assert.equal(pieces.length, 2); assert.deepEqual(developper(pieces).flatMap((p) => p.faits.map((/** @type {any} */ [, v]) => v.reference)).sort(), ['9001', '9002', '9003']);
});
