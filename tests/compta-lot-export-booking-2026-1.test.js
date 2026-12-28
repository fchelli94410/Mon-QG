// Lot export-booking-2026-1 (27/12/2026) : export de l'année de Booking, un fichier pour plusieurs biens.
// Un test au moins par cas de docs/lancements/LOT-export-booking-2026-1.json. Établissements, numéros et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { configTaxeTva, LECTEUR_TAXE, rangerTaxeTva } from '../api/_compta_faits_taxe.js';
import { avecAnnee } from '../api/_compta_pieces_nuits.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { faitsExportBooking, versementsDesExports } from '../compta/faits/export-booking.js';
import { jeuTaxeTva } from '../compta/faits/taxe-tva.js';
import { groupesBooking, paiementsBooking } from '../compta/preuves/versements-abritel-booking.js';

const req = createRequire(import.meta.url), AN = 2026, BOOKING = req('../config/taxe-tva.json').taxeSejour.plateformes.booking;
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
const TOUT = [S1, P1, S2, P2];
const developper = (/** @type {any[]} */ pieces) => versementsDesExports(pieces, BIENS), par = (/** @type {any[]} */ l, /** @type {string} */ bien) => l.find((p) => p.bien === bien);
const credit = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ bien) => ({ id: `X|${id}#0`, compte: 'X', date, montant, regle: BOOKING.reglesBanque[0], type: 'intermediaire', pcg: null, bien, statut: 'classee', journal_ok: true });
const E = (/** @type {string[][]} */ l, /** @type {any[]} */ classement) => ({ an: AN, pieces: developper([piece(l)]), devise: 'EUR', classement, banque: [], motif: /rejet/ });
const F1 = { bien: 'b1', periode: '2026-05', brut: 10000, frais: 1600 }; // inventé

test('trois établissements : chaque séjour à son bien, forme d\'un récapitulatif mensuel, rien de personnel gardé', () => {
  const S3 = sejour('V3', '333', '2026-06-04', '9003', '2026-05-30', '2026-06-01', [5000, 0, -700, -50]), l = developper([piece([...TOUT, S3, payout('V3', '333', '2026-06-04', 4250)])]); // inventé
  assert.deepEqual(l.map((p) => [p.sorte, p.bien, p.faits.map((/** @type {any} */ [, v]) => v.reference), p.hors]), [['versements-booking', 'b1', ['9001'], []], ['versements-booking', 'b2', ['9002'], []], ['versements-booking', 'b3', ['9003'], []]]);
  const v = l[0].faits[0][1], a = BOOKING.attendu; assert.deepEqual([v.montant, v.date, v.devise, v.champs.taxe, v.champs.commission, v.champs.frais, v.champs.net, v.champs.versement], [11000, '2026-05-14', 'EUR', -1000, -1500, -100, 8400, 'V1']); // inventé
  assert.deepEqual([v.champs.type, v.champs.statut, v.champs.statut_paiement], [a.type, a.statut, a.statut_paiement]);
  assert.doesNotMatch(JSON.stringify(lire(TOUT)), /inventé/); assert.equal(lire(TOUT).faits.length, 2, '« (Payout) » jamais compté comme un séjour');
});

test('séjours égaux à la facture, versement égal à un crédit : facture prouvée, commission aussi, lettrage sans raison ; sans crédit : à prouver', () => {
  const e = E(TOUT, [credit('1', '2026-05-15', 8400, 'b1')]); // inventé
  assert.deepEqual(paiementsBooking(e)(F1), { raison: null, commission: null, cheval: false }); assert.match(String(paiementsBooking({ ...e, classement: [] })(F1).raison), /./);
  const g = groupesBooking({ ...e, factures: [{ doc: 'F', bien: 'b1', periode: '2026-05', ventes: 10000, commission: 1600 }] }); assert.deepEqual(g.find((x) => x.lignes.includes('F')).raison, null); // inventé
});

test('dépôt de garantie au même numéro qu\'un séjour : dans le versement, jamais un loyer ; séjours du versement à prouver', () => {
  const l = [S1, depot('V1', '111', '2026-05-14', '9001', 5000), payout('V1', '111', '2026-05-14', 13400)], e = E(l, [credit('1', '2026-05-15', 13400, 'b1')]), p = e.pieces[0]; // inventé
  assert.deepEqual(p.faits.map((/** @type {any} */ [, v]) => v.montant), [11000]); assert.deepEqual(p.hors, [{ type: 'Dépôt de garantie', versement: 'V1', date: '2026-05-14', net: 5000 }]); // inventé
  assert.match(String(paiementsBooking(e)(F1).raison), /dépôt de garantie/);
  assert.match(String(groupesBooking({ ...e, factures: [{ doc: 'F', bien: 'b1', periode: '2026-05', ventes: 10000, commission: 1600 }] })[0].raison), /dépôt de garantie/); // inventé
});

test('ajustement sans date ni statut, seul dans son versement : jamais un loyer, jamais lettré ; l\'autre versement du bien reste prouvé', () => {
  const e = E([S1, P1, ajustement('V9', '111', '2026-05-28', '8001', 300), payout('V9', '111', '2026-05-28', 300)], [credit('1', '2026-05-15', 8400, 'b1'), credit('2', '2026-05-29', 300, 'b1')]); // inventé
  assert.equal(e.pieces[0].faits.length, 1); assert.equal(paiementsBooking(e)(F1).raison, null);
  const g = groupesBooking({ ...e, factures: [{ doc: 'F', bien: 'b1', periode: '2026-05', ventes: 10000, commission: 1600 }] }); assert.deepEqual(g.map((x) => [x.lignes, x.raison && /ajustement/.test(x.raison)]).sort(), [[['F'], null], [[], true]].sort()); // inventé
  const seul = developper([piece([S2, P2, ajustement('V9', '111', '2026-05-28', '8001', 300), payout('V9', '111', '2026-05-28', 300)])]); assert.match(String(paiementsBooking({ ...e, pieces: seul })(F1).raison), /illisible ou vide/); // inventé
});

test('réservation annulée payée, taxe « - » : lues, à prouver ; la taxe absente reste vide, jamais 0', () => {
  const annulee = sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100], { 'Statut de la réservation': 'Annulée' }), sans = sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [10000, null, -1500, -100]); // inventé
  assert.match(String(paiementsBooking(E([annulee, P1], [credit('1', '2026-05-15', 8400, 'b1')]))(F1).raison), /hors de la liste/); // inventé
  const e = E([sans, P1], [credit('1', '2026-05-15', 8400, 'b1')]); assert.equal(e.pieces[0].faits[0][1].champs.taxe, null); assert.match(String(paiementsBooking(e)(F1).raison), /taxe de séjour absente/); // inventé
});

test('établissement inconnu ou de deux biens, deux exports sans rien de commun, export illisible : toutes les pièces illisibles, raison dite ; même fichier copié = un seul', () => {
  const inconnu = piece([S1, P1, sejour('V7', '777', '2026-05-14', '9007', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100]), payout('V7', '777', '2026-05-14', 8400)]); // inventé
  for (const [pieces, raison] of /** @type {[any[], RegExp][]} */ ([[[inconnu], /aucun bien/], [[piece([S2, P2]), piece([S1, P1], 'd2')], /plusieurs exports/], [[piece(TOUT), { sorte: 'export-booking', id: 'z', doc: null, illisible: 'coupé', faits: [] }], /^coupé ; un autre export/], [[{ sorte: 'export-booking', id: 'z', doc: null, illisible: 'coupé', faits: [] }], /^coupé$/]])) {
    const l = developper(pieces); assert.deepEqual(l.map((p) => [p.bien, p.faits.length, p.doc]), [['b1', 0, null], ['b2', 0, null], ['b3', 0, null]]); for (const p of l) assert.match(p.illisible, raison);
    assert.match(String(paiementsBooking({ an: AN, pieces: l, devise: 'EUR', classement: [], banque: [], motif: /rejet/ })(F1).raison), /illisible ou vide/);
  }
  assert.match(versementsDesExports([piece(TOUT)], [...BIENS, { id: 'b5', nuits: { booking: ['111'] } }])[0].illisible, /deux biens/);
  assert.equal(developper([piece(TOUT), { ...piece(TOUT), id: 'copie' }]).length, 2);
});

test('bien sans ligne : aucune pièce, donc à prouver, rien de déduit ; les autres sortes ne bougent pas', () => {
  const autre = { sorte: 'taxe-abritel', bien: 'b1', doc: 't', faits: [] }, l = developper([autre, piece(TOUT)]); assert.equal(l[0], autre); assert.equal(par(l, 'b3'), undefined);
  assert.match(String(paiementsBooking({ an: AN, pieces: l, devise: 'EUR', classement: [], banque: [], motif: /rejet/ })({ ...F1, bien: 'b3' }).raison), /aucun récapitulatif/);
  const sans = [autre]; assert.equal(developper(sans), sans, 'sans export : la même liste');
});

test('colonnes : les deux apostrophes admises, absente ou en double refusée', () => {
  const change = (/** @type {(x: string) => string} */ f) => TETE.map(f); assert.equal(lire(TOUT, change((x) => x.replaceAll('’', "'"))).faits.length, 2); assert.equal(lire(TOUT, change((x) => x.replaceAll("'", '’'))).faits.length, 2);
  assert.throws(() => lire(TOUT, change((x) => (x === 'Commission' ? 'Comm.' : x))), /colonnes absentes/); assert.throws(() => lire(TOUT, change((x) => (x === 'Pays' ? 'Commission' : x))), /en double/); assert.throws(() => lire(TOUT, change((x) => (x === 'Pays' ? "Identifiant de l'établissement" : x))), /en double/);
});

test('versement : somme fausse, sans « (Payout) », en double, sans ligne, deux dates, deux établissements ; ligne qui ne tombe pas juste : fichier refusé', () => {
  for (const [l, raison] of /** @type {[string[][], RegExp][]} */ ([[[S1, payout('V1', '111', '2026-05-14', 8401)], /somme de ses lignes/], [[S1], /sans sa ligne/], [[S1, P1, P1], /versement en double/], [[S1, P1, P2], /somme de ses lignes/], [[S1, payout('V1', '111', '2026-05-15', 8400)], /deux dates/], [[S1, payout('V1', '222', '2026-05-14', 8400)], /deux établissements/], [[], /aucune ligne/], // inventé
    [[sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100], { 'Montant payable': '84.01' }), P1], /différents du montant payable/]])) assert.throws(() => lire(l), raison); // inventé
});

test('TVA, devise, taux, type, date, montant, numéro, ligne coupée : fichier refusé, raison sans valeur personnelle', () => {
  const s = (/** @type {Record<string, string>} */ x) => [sejour('V1', '111', '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100], x), P1]; // inventé
  for (const [x, raison] of /** @type {[Record<string, string>, RegExp][]} */ ([[{ TVA: '1.00' }, /TVA ou taxes/], [{ Taxes: '1.00' }, /TVA ou taxes/], [{ 'Devise de la transaction': 'USD' }, /euro/], [{ 'Devise de versement': 'USD' }, /euro/], [{ 'Taux de change': '1.10' }, /taux/], [{ 'Type/Type de transaction': 'Pénalité' }, /type de ligne inconnu/],
    [{ 'Date de départ': '2026-02-30' }, /départ illisible/], [{ "Date d'arrivée": '-' }, /arrivée illisible/], [{ 'Montant brut': 'abc' }, /montant brut illisible/], [{ Commission: '-' }, /commission ou frais/], [{ 'Numéro de référence': '-' }, /réservation illisible/], [{ 'Libellé de relevé': '-' }, /identifiant du versement/], [{ 'Identifiant de l’établissement': '-' }, /établissement illisible/]])) assert.throws(() => lire(s(x)), raison);
  assert.throws(() => lire([S1.slice(0, -1), P1]), /coupée ou décalée/); assert.throws(() => lire([P1.slice(0, -1), S1]), /coupée ou décalée/);
});

// ---------- branchement, vraie configuration ----------
const CFG = (/** @type {number} */ an) => configTaxeTva(undefined, undefined, undefined, undefined, an);
test('vraie configuration : source de l\'export absente avant 2026 et sans année, reste identique ; nom du fichier reconnu, récapitulatif mensuel non', () => {
  const export26 = CFG(2026).pieces.sources.filter((/** @type {any} */ s) => s.sorte === 'export-booking'); assert.equal(export26.length, 1); assert.ok(LECTEUR_TAXE.sortes.includes('export-booking')); assert.equal(LECTEUR_TAXE.versionDe('export-booking'), 'export-booking-v1');
  const sans = CFG(2026); sans.pieces = { sources: sans.pieces.sources.filter((/** @type {any} */ s) => s !== export26[0]) }; 
  // séjours directs : une liste par année, contrôlés à part (lot nuits-directes-2026-1)
  const horsDirects = (/** @type {any} */ c) => ({ ...c, biens: c.biens.map((/** @type {any} */ b) => { const { directs: _d, ...n } = b.nuits || {}; return { ...b, nuits: n }; }) });
  for (const c of [CFG(2025), CFG(2024), configTaxeTva()]) assert.deepEqual(horsDirects(c), horsDirects(sans));
  const re = new RegExp(avecAnnee(export26[0].motif, 2026)); for (const n of ['Booking - Relevé de versements 2026 (export 2026-12-08).csv', 'Booking - Relevé de versements 2026.csv', 'Booking - Relevé de versements 2026 (1).csv']) assert.ok(re.test(n), n);
  for (const n of ['Booking - Relevé de versements 2025 (export 2026-12-08).csv', '2026-05 - Booking - Récapitulatif des versements - x.csv', 'Booking - Relevé de versements 2026.pdf']) assert.ok(!re.test(n), n);
});

test('robot : 2026 lit l\'export une fois, le jeu le garde tel quel ; 2025 ne le liste pas, même jeu avec ou sans lui ; OneDrive en panne = rien d\'écrit', async () => {
  const etabs = CFG(2026).biens.map((/** @type {any} */ b) => String(((b.nuits || {}).booking || [])[0] || '')).filter(Boolean), octets = csv([sejour('V1', etabs[0], '2026-05-14', '9001', '2026-05-01', '2026-05-03', [11000, -1000, -1500, -100]), payout('V1', etabs[0], '2026-05-14', 8400)]); // inventé
  const NOM = 'Booking - Relevé de versements 2026 (export 2026-12-08).csv', passage = async (/** @type {number} */ an, /** @type {boolean} */ present, faits = creerFaits(stockageMemoire())) => {
    let lus = 0; const r = await rangerTaxeTva(an, { faits, at: 'j', maintenant: new Date('2026-12-26T00:00:00Z'), lister: async (/** @type {string} */ _a, /** @type {string} */ d) => (present && /LMNP26\/Saint-Maurice$/.test(d) ? [{ id: 'X', nom: NOM, modifie: 'm' }] : []), telecharger: async () => { lus += 1; return octets; } });
    return { r, lus, faits, jeu: await faits.jeuActif('taxe-tva', an) };
  };
  const a = await passage(2026, true); assert.equal(a.r.ok, true); assert.equal(a.lus, 1); assert.deepEqual(a.jeu.valeur.entrees.pieces.map((/** @type {any} */ p) => [p.sorte, p.illisible, p.version]), [['export-booking', null, 'export-booking-v1']]);
  const b = await passage(2026, true, a.faits); assert.equal(b.lus, 0); assert.equal(b.r.deja, true);
  const avec = await passage(2025, true), sans = await passage(2025, false); assert.equal(avec.lus, 0); assert.equal(avec.jeu.cle, sans.jeu.cle); assert.equal(JSON.stringify(avec.jeu.valeur), JSON.stringify(sans.jeu.valeur));
  const f = creerFaits(stockageMemoire()); await assert.rejects(() => rangerTaxeTva(2026, { faits: f, at: 'j', lister: async () => { throw new Error('saturé'); } }), /saturé/); assert.equal(await f.jeuActif('taxe-tva', 2026), null);
});

test('jeu « taxe-tva » : la raison d\'un export illisible est dite pour chaque bien ; rien n\'est pris', () => {
  const config = CFG(2026), jeu = jeuTaxeTva(2026, { pieces: [{ source: 'export-booking', sorte: 'export-booking', plateforme: 'booking', id: 'x', doc: null, illisible: 'coupé', version: 'v', faits: [] }], nuits: { jeu: 'n', pieces: [] } }, config, new Date('2026-12-26T00:00:00Z')).jeu[1];
  assert.deepEqual(jeu.entrees.pieces.map((/** @type {any} */ p) => p.sorte), ['export-booking']); assert.ok(jeu.taxe_sejour.filter((/** @type {any} */ x) => x.plateforme === 'booking').every((/** @type {any} */ x) => x.statut === 'a-prouver'));
});
