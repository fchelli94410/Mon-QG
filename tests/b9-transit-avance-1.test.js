// Lot b9-transit-avance-1 (27/12/2026, étape 77 b9) : contrôle, sans écriture, des produits constatés d'avance (487/4191) des plateformes
// et des versements en transit au 31/12 ; codes posés par compta/preuves/sejours-a-recevoir.js, familles de compta/preuves/journal-fin-annee.js.
// Un test au moins par cas de docs/lancements/LOT-b9-transit-avance-1.json. Montants, n°, biens et libellés INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sejoursARecevoir, VERSION_SEJOURS_A_RECEVOIR, CAUSES_418 } from '../compta/preuves/sejours-a-recevoir.js';
import { ecrituresFinAnnee, VERSION_FIN_ANNEE } from '../compta/preuves/journal-fin-annee.js';

const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const SHA = 'c'.repeat(64);
let pos = 0;
const cle = (type = 'airbnb') => `fait:${type}:${SHA}:o${(pos += 1)}:${type}-v2`;
const versement = (/** @type {string} */ date, /** @type {any[]} */ rs, p = {}) => [[cle(), { date, devise: 'EUR', reference: null, champs: { type: 'Payout', verse: rs.reduce((t, r) => t + r[1].champs.montant_ligne, 0), ...p } }], ...rs.map((r) => [cle(), { ...r[1], date }])];
const resa = (/** @type {string} */ code, /** @type {string} */ debut, /** @type {string} */ fin, brut = 30000, frais = 6000) => [cle(), { devise: 'EUR', reference: code, champs: { type: 'Réservation', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - frais } }]; // inventé
const S = (/** @type {string} */ code, /** @type {string} */ arrivee, /** @type {string} */ depart, plateforme = 'airbnb') => ({ plateforme, code, arrivee, depart, douteux: false, sources: [`fait:${plateforme}:${SHA}:o1:${plateforme}-v2`] });
const bien = (/** @type {string} */ id, /** @type {any[]} */ resas, plateformes = ['airbnb']) => ({ bien: id, plateformes, nuits_a_prouver: 0, preuves_annuelles: plateformes.map((p) => ({ plateforme: p, prouvee: true })), mois: [{ reservations: resas }] });
const nuits = (/** @type {any[]} */ biens) => ({ biens, a_prouver: [], couverture: { airbnb: { export_le: '2026-12-08', marge: 6 }, abritel: { paiement_max: '2026-02-01' } } });
const L = (/** @type {number} */ montant, date = '2026-01-02', libelle = 'VIR AIRBNB PAYMENTS', id = `${montant}-${date}`, compte = 'BQ') => ({ id, compte, montant, date, libelle }); // inventé
const calcul = (/** @type {any[]} */ biens, /** @type {any[]} */ airbnb, e = {}) => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: nuits(biens), faits: { airbnb: [airbnb], abritel: [] }, lignes: [], banqueComplete: true, suivantes: [], ...e });
const A = S('A1', '2025-06-10', '2025-06-12'), vA = versement('2025-06-11', [resa('A1', A.arrivee, A.depart)]), bA = L(24000, '2025-06-12');
/** séjour de juin versé en juin, vu en banque : base sans aucune cause ni avance */
const base = (e = {}) => calcul([bien('bx', [A])], vA, { lignes: [bA], ...e });
const codes = (/** @type {any} */ r) => r.causes.map((/** @type {any} */ c) => c.code);
const fam = (/** @type {any} */ r, /** @type {string} */ f) => { const l = r.familles.filter((/** @type {any} */ x) => x.famille === f); assert.equal(l.length, 1, f); return l[0]; };
const F = (/** @type {any} */ sejours, an = 2025) => ecrituresFinAnnee({ an, sejours, biensQuotePart: [], acquisitionsLues: true });
const deux = (/** @type {any} */ sejours) => { const r = F(sejours); return [fam(r, 'produits-constates-avance'), fam(r, 'versements-en-transit')]; };

test('versions montées ; base propre : aucune cause, aucune avance, aucun transit ; familles incomplètes par la seule limite permanente', () => {
  assert.equal(VERSION_SEJOURS_A_RECEVOIR, 'sejours-a-recevoir-3'); assert.equal(VERSION_FIN_ANNEE, 'journal-fin-annee-7');
  const r = base(); assert.deepEqual([codes(r), r.b9.avances, r.b9.transit], [[], [], []]);
  for (const f of deux(r)) { assert.equal(f.etat, 'incomplete'); assert.deepEqual(f.raisons, ['exports-non-cites-non-lus']); assert.equal(f.ecrit, 0); assert.equal(f.total, null); }
});

test('séjour à cheval versé avant le 31/12 : listé 487 par code, plus dans les causes du 418', () => {
  const C = S('C1', '2025-12-28', '2026-01-03'), r = calcul([bien('bx', [A, C])], [...vA, ...versement('2025-12-29', [resa('C1', C.arrivee, C.depart)])], { lignes: [bA, L(24000, '2025-12-30')] });
  assert.deepEqual(r.b9.avances.map((/** @type {any} */ x) => [x.code, x.codes]), [['sejour-a-cheval-verse-avant', ['C1']]]);
  assert.equal(r.causes.some((/** @type {any} */ c) => /487/.test(c.cause)), false);
  const [p, t] = deux(r); assert.ok(p.raisons.includes('sejour-a-cheval-verse-avant')); assert.ok(!t.raisons.includes('sejour-a-cheval-verse-avant'));
});

test('versé en 2025 pour un séjour de 2026, ou code absent du jeu « nuits » (acompte, paiement avant l\'arrivée) : à prouver, jamais un néant', () => {
  const r = calcul([bien('bx', [A])], [...vA, ...versement('2025-12-20', [resa('N1', '2026-02-01', '2026-02-05')])], { lignes: [bA, L(24000, '2025-12-21')] });
  assert.deepEqual(r.b9.avances.map((/** @type {any} */ x) => x.code), ['verse-avant-sejour-suivant']);
  const sansDebut = calcul([bien('bx', [A])], [...vA, ...versement('2025-11-20', [[cle(), { devise: 'EUR', reference: 'X9', champs: { type: 'Réservation', revenus_bruts: 100, frais_service: 10, montant_ligne: 90 } }]])], { lignes: [bA, L(90, '2025-11-21')] });
  assert.deepEqual(sansDebut.b9.avances.map((/** @type {any} */ x) => x.code), ['sejour-absent-des-nuits']);
  assert.ok(deux(r)[0].raisons.includes('verse-avant-sejour-suivant'));
});

test('annulation en janvier d\'un séjour de 2026 payé en 2025 : annulation-a-juger', () => {
  const v = [...vA, ...versement('2025-12-20', [resa('N2', '2026-02-01', '2026-02-05')]), ...versement('2026-01-10', [[cle(), { devise: 'EUR', reference: 'N2', champs: { type: 'Réservation', debut: '2026-02-01', fin: '2026-02-05', revenus_bruts: -30000, frais_service: -6000, montant_ligne: -24000 } }]])];
  const r = calcul([bien('bx', [A])], v, { lignes: [bA, L(24000, '2025-12-21')] });
  assert.deepEqual(r.b9.avances.map((/** @type {any} */ x) => x.code).sort(), ['annulation-a-juger', 'verse-avant-sejour-suivant']);
});

test('versé en plusieurs fois, avant et après le 31/12 : au 418 (cause) ET au 487', () => {
  const C = S('C2', '2025-12-28', '2026-01-03'), v = [...vA, ...versement('2025-12-29', [resa('C2', C.arrivee, C.depart, 10000, 2000)]), ...versement('2026-01-02', [resa('C2', C.arrivee, C.depart, 10000, 2000)])];
  const r = calcul([bien('bx', [A, C])], v, { lignes: [bA, L(8000, '2025-12-30')], suivantes: [L(8000, '2026-01-03')] });
  assert.ok(codes(r).includes('verse-en-plusieurs-fois')); assert.ok(r.b9.avances.some((/** @type {any} */ x) => x.code === 'verse-en-plusieurs-fois'));
  for (const f of deux(r)) assert.ok(f.raisons.includes('verse-en-plusieurs-fois'));
});

test('séjour versé seulement après le 31/12 : reste au 418, jamais en 487 ni en transit', () => {
  const H = S('H1', '2025-12-30', '2026-01-01'), r = calcul([bien('bx', [A, H])], [...vA, ...versement('2026-01-01', [resa('H1', H.arrivee, H.depart)])], { lignes: [bA], suivantes: [L(24000, '2026-01-02')] });
  assert.equal(r.sejours.length, 1); assert.deepEqual([r.b9.avances, r.b9.transit], [[], []]);
});

test('transit : versement de fin d\'année vu en janvier = prouvé ; absent = transit-a-prouver ; banque suivante non lue ; banque non complète', () => {
  const T = S('T1', '2025-12-26', '2025-12-28'), v = [...vA, ...versement('2025-12-29', [resa('T1', T.arrivee, T.depart)])], b = [bien('bx', [A, T])];
  const ok = calcul(b, v, { lignes: [bA], suivantes: [L(24000, '2026-01-02')] }); assert.deepEqual(ok.b9.transit.map((/** @type {any} */ x) => [x.statut, x.code]), [['prouve', null]]);
  assert.deepEqual(deux(ok)[1].non_comptes.map((/** @type {any} */ x) => [x.cle, x.montant, x.raison, x.incomplet]), [['airbnb T1', 24000, 'prouve-banque-suivante', false]], 'listé « prouve »');
  assert.ok(!deux(ok)[1].raisons.includes('transit-a-prouver'));
  const non = calcul(b, v, { lignes: [bA], suivantes: [] }); assert.deepEqual(non.b9.transit.map((/** @type {any} */ x) => x.code), ['transit-a-prouver']); assert.ok(deux(non)[1].raisons.includes('transit-a-prouver'));
  assert.equal(non.causes.some((/** @type {any} */ c) => /en transit/.test(c.cause)), false, 'texte sorti des causes du 418');
  const nul = calcul(b, v, { lignes: [bA], suivantes: null }); assert.deepEqual(nul.b9.transit.map((/** @type {any} */ x) => x.code), ['banque-suivante-non-lue']);
  const inc = calcul(b, v, { lignes: [bA], banqueComplete: false }); assert.ok(deux(inc)[1].raisons.includes('banque-non-complete'));
});

test('transit : versement de l\'année hors de la fenêtre de 5 jours, absent de la banque : cherché, jamais ignoré', () => {
  const r = calcul([bien('bx', [A])], vA, { lignes: [], suivantes: [] });
  assert.deepEqual(r.b9.transit.map((/** @type {any} */ x) => [x.verse_le, x.code]), [['2025-06-11', 'transit-a-prouver']]);
});

test('règle « ambigu » sur la banque de l\'exercice : deux lignes identiques = transit-a-prouver (ambigu), jamais prouvé', () => {
  const r = calcul([bien('bx', [A])], vA, { lignes: [L(24000, '2025-06-12', 'VIR AIRBNB PAYMENTS', 'a'), L(24000, '2025-06-12', 'VIR AIRBNB PAYMENTS', 'b')] });
  assert.deepEqual(r.b9.transit.map((/** @type {any} */ x) => [x.code, x.ambigu]), [['transit-a-prouver', true]]); assert.ok(deux(r)[1].raisons.includes('transit-a-prouver'));
});

test('toute cause hors de la liste fermée du 418 rend les DEUX familles incomplètes, avec son code (sans Booking)', () => {
  const cas = [
    ['nuits-absentes', () => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: null, faits: null, lignes: [], banqueComplete: true, suivantes: [] })],
    ['sejour-douteux', () => calcul([bien('bx', [A, { ...S('D1', '2025-07-01', '2025-07-03'), douteux: true }])], vA, { lignes: [bA] })],
    ['versement-non-lu', () => calcul([bien('bx', [A, S('V1', '2025-07-01', '2025-07-03')])], vA, { lignes: [bA] })],
    ['nuits-a-prouver', () => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: { ...nuits([bien('bx', [A])]), a_prouver: [{}] }, faits: { airbnb: [vA], abritel: [] }, lignes: [bA], banqueComplete: true, suivantes: [] })],
    ['export-date-non-lue', () => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: { ...nuits([bien('bx', [A])]), couverture: {} }, faits: { airbnb: [vA], abritel: [] }, lignes: [bA], banqueComplete: true, suivantes: [] })],
    ['versement-illisible', () => calcul([bien('bx', [A])], [...vA, ...versement('2025-12-29', [resa('T2', '2025-12-26', '2025-12-28')], { verse: null })], { lignes: [bA] })]];
  for (const [code, f] of cas) {
    const r = /** @type {() => any} */ (f)(); assert.ok(codes(r).includes(code) || r.b9.transit.some((/** @type {any} */ x) => x.code === code), `${code} posé`);
    for (const x of deux(r)) assert.ok(x.raisons.includes(code), `${x.famille} : ${code}`);
  }
});

test('liste fermée du 418 : ses causes ne touchent pas les deux familles ; elle n\'a ni « plusieurs fois » ni « long séjour »', () => {
  assert.ok(Array.isArray(CAUSES_418) && CAUSES_418.length === 7); assert.ok(!CAUSES_418.includes('verse-en-plusieurs-fois') && !CAUSES_418.includes('long-sejour'));
  const fx = { an: 2025, statut: 'a-prouver', complet: true, causes: [{ code: CAUSES_418[0], cause: 'x', incomplet: false }], b9: { avances: [], transit: [], limites: [] }, sejours: [], od: [], version: VERSION_SEJOURS_A_RECEVOIR };
  for (const f of deux(fx)) assert.deepEqual(f.raisons, ['exports-non-cites-non-lus']);
  const sans = { ...fx, causes: [{ cause: 'texte sans code', incomplet: true }] }; for (const f of deux(sans)) assert.ok(f.raisons.includes('cause-sans-code'));
});

test('chaque autre code de cause posé par le module rend les deux familles incomplètes ; liste illisible : familles refusées, jamais une exception', () => {
  const autres = ['versements-non-lus', 'reservation-absente-apres', 'regularisation-apres', 'versement-apres-non-trouve', 'banque-suivante-non-lue', 'long-sejour', 'plateformes-non-rangees', 'directes-a-prouver', 'directes-non-declarees', 'releve-annuel-incomplet', 'banque-non-complete', 'export-incomplet', 'nuits-a-prouver', 'verse-en-plusieurs-fois'];
  for (const code of autres) { const r = { ...base(), causes: [{ code, cause: 'x', incomplet: true }] }; for (const f of deux(r)) assert.ok(f.raisons.includes(code), `${f.famille} : ${code}`); }
  const r = calcul([bien('bx', [A], ['airbnb', 'gite'])], vA, { lignes: [bA] }); assert.ok(codes(r).includes('plateformes-non-rangees')); for (const f of deux(r)) assert.ok(f.raisons.includes('plateformes-non-rangees'));
  const d = calcul([{ ...bien('bx', [A]), nuits_a_prouver: 2 }], vA, { lignes: [bA] }); assert.ok(codes(d).includes('directes-a-prouver'));
  const p = calcul([{ ...bien('bx', [A]), preuves_annuelles: [] }], vA, { lignes: [bA] }); assert.ok(codes(p).includes('releve-annuel-incomplet'));
  for (const b9 of [{ avances: null, transit: [], limites: [] }, { avances: [], transit: {}, limites: [] }, { avances: [], transit: [] }]) {
    const x = F({ ...base(), b9 }); assert.ok(!x.erreur, 'jamais une exception'); for (const f of [fam(x, 'produits-constates-avance'), fam(x, 'versements-en-transit')]) assert.equal(f.etat, 'refusee');
  }
});

test('Booking et autres plateformes non lues séjour par séjour : plateforme-non-lue (avec le bien), jamais néant', () => {
  const r = calcul([bien('bx', [A], ['airbnb', 'booking'])], vA, { lignes: [bA] });
  for (const f of deux(r)) { assert.ok(f.raisons.includes('plateforme-non-lue')); assert.ok(f.non_comptes.some((/** @type {any} */ x) => x.cle === 'booking bx' && x.raison === 'plateforme-non-lue'), 'plateforme et bien'); }
});

test('export Airbnb fait avant le 31/12, ou Abritel sans versement après : export-incomplet sur les deux familles', () => {
  const tot = sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: { ...nuits([bien('bx', [A])]), couverture: { airbnb: { export_le: '2025-12-20', marge: 6 } } }, faits: { airbnb: [vA], abritel: [] }, lignes: [bA], banqueComplete: true, suivantes: [] });
  for (const f of deux(tot)) assert.ok(f.raisons.includes('export-incomplet'));
  const nA = nuits([bien('bx', [A], ['airbnb', 'abritel'])]), ab = sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: { ...nA, couverture: { ...nA.couverture, abritel: { paiement_max: '2025-11-01' } } }, faits: { airbnb: [vA], abritel: [] }, lignes: [bA], banqueComplete: true, suivantes: [] }); assert.ok(codes(ab).includes('export-incomplet')); for (const f of deux(ab)) assert.ok(f.raisons.includes('export-incomplet'));
});

test('résultat absent, en erreur, autre exercice, version d\'avant (sans b9) : familles fermées, jamais complètes', () => {
  for (const s of [null, { erreur: 'x' }, { ...base(), an: 2024 }, (({ b9, ...x }) => x)(base())]) for (const f of deux(s)) assert.notEqual(f.etat, 'complete');
});

test('aucune écriture : OD et extournes identiques ; textes de non_calculees à jour', () => {
  const r = F(base()), avant = F({ ...base(), b9: { avances: [{ code: 'sejour-a-cheval-verse-avant' }], transit: [{ statut: 'a-prouver', code: 'transit-a-prouver' }], limites: [] } });
  assert.deepEqual([r.od, r.extournes], [avant.od, avant.extournes]);
  assert.ok(!r.non_calculees.includes('produits constatés d\'avance (487)') && !r.non_calculees.includes('versements de plateformes en transit'));
  for (const t of ['produits constatés d\'avance des gérants (487)', 'extourne des produits constatés d\'avance d\'ouverture (487)', 'avances reçues sur locations directes (4191/487)']) assert.ok(r.non_calculees.includes(t), t);
});
