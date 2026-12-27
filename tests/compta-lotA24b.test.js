// Lot A24b (action 24) : produits à recevoir des plateformes au 31/12 (418), cas de docs/lancements/LOT-A24b.json. Montants et n° INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sejoursARecevoir, sejoursARecevoirSur, lireFaitsSejours } from '../compta/preuves/sejours-a-recevoir.js';
import { regularisationLmnp } from '../compta/preuves/regularisation.js';

const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const SHA = 'a'.repeat(64);
let pos = 0;
const cle = (type = 'airbnb') => `fait:${type}:${SHA}:o${(pos += 1)}:${type}-v2`;
/** versement Airbnb puis ses réservations @param {string} date @param {any[]} rs @param {any} [p] */
const versement = (date, rs, p = {}) => [[cle(), { date, devise: 'EUR', reference: null, champs: { type: 'Payout', verse: rs.reduce((t, r) => t + r[1].champs.montant_ligne, 0), ...p } }], ...rs.map((r) => [cle(), { ...r[1], date }])];
/** réservation Airbnb @param {string} code @param {string} debut @param {string} fin */
const resa = (code, debut, fin, brut = 30000, frais = 6000, c = {}, v = {}) => [cle(), { devise: 'EUR', reference: code, champs: { type: 'Réservation', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - frais, ...c }, ...v }]; // inventé
const S = (code, arrivee, depart, plateforme = 'airbnb', x = {}) => ({ plateforme, code, arrivee, depart, douteux: false, sources: [`fait:${plateforme}:${SHA}:o1:${plateforme}-v2`], ...x });
const bien = (id, resas, plateformes = ['airbnb'], x = {}) => ({ bien: id, plateformes, nuits_a_prouver: 0, preuves_annuelles: plateformes.map((p) => ({ plateforme: p, prouvee: true })), mois: [{ reservations: resas }], ...x });
const nuits = (biens, x = {}) => ({ biens, a_prouver: [], couverture: { airbnb: { export_le: '2026-12-08', marge: 6 }, abritel: { paiement_max: '2026-02-01' } }, ...x });
const calcul = (biens, airbnb, e = {}, n = {}) => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: nuits(biens, n), faits: { airbnb: [airbnb], abritel: [] }, lignes: [], banqueComplete: true, ...e });
const dit = (r, re) => r.causes.filter((x) => re.test(x.cause));
const un = (s, date, r = null, e = {}, n = {}) => calcul([bien('bx', [s])], versement(date, [r || resa(s.code, s.arrivee, s.depart)]), e, n);

test('A24b : fini le 01/01, versé après : net entier, « à prouver », produit au brut et commission en charge', () => {
  const r = un(S('H1', '2025-12-30', '2026-01-01'), '2026-01-01');
  assert.deepEqual([r.total_lu, r.complet, r.statut, r.fec, r.ecart], [24000, true, 'a-prouver', 0, 24000]);
  assert.deepEqual([r.sejours[0].montant, r.sejours[0].produit, r.sejours[0].commission, r.sejours[0].nuits_passees], [24000, 30000, 6000, 2]);
  assert.match(r.cause_ecart, /aucun produit à recevoir au FEC/); assert.match(r.sejours[0].cause, /pas encore contrôlé en banque/);
  assert.deepEqual(r.od[0].lignes.map((y) => [y.compte, y.debit, y.credit, y.statut]), [['418100', 24000, 0, 'a-prouver'], ['622000', 6000, 0, 'a-prouver'], ['706000', 0, 30000, 'a-prouver']]);
});

test('A24b : à cheval : nuits passées / nuits du séjour, un arrondi pour le net et un pour le brut ; écriture équilibrée', () => {
  const r = un(S('H1', '2025-12-30', '2026-01-02'), '2026-01-03', resa('H1', '2025-12-30', '2026-01-02', 10000, 1999)); // inventé
  const x = r.sejours[0];
  assert.deepEqual([x.nuits_passees, x.nuits_total, x.montant, x.produit, x.commission], [2, 3, 5334, 6667, 1333]); // 8001 × 2/3 ; 10000 × 2/3
  const l = r.od[0].lignes; assert.equal(l.reduce((t, y) => t + y.debit - y.credit, 0), 0);
});

test('A24b : versé avant le 31/12 : rien, sans cause ; commencé après le 31/12 : rien, sans cause ; arrivé l’année d’avant : rien', () => {
  for (const r of [un(S('H1', '2025-11-02', '2025-11-05'), '2025-11-03'), un(S('H1', '2024-12-30', '2025-01-03'), '2025-01-01'),
    calcul([bien('bx', [])], versement('2026-01-02', [resa('H9', '2026-01-01', '2026-01-04')]))]) assert.deepEqual([r.total_lu, r.complet, r.causes, r.en_transit], [0, true, [], []]);
});

test('A24b : versement groupé de fin d’année : montant entier cherché en banque, chaque crédit une seule fois', () => {
  const b = [bien('bx', [S('H1', '2025-12-26', '2025-12-29'), S('H2', '2025-12-26', '2025-12-28')])];
  const v = versement('2025-12-27', [resa('H1', '2025-12-26', '2025-12-29'), resa('H2', '2025-12-26', '2025-12-28', 20000, 4000)]); // inventé
  const L = (montant, date = '2025-12-30', libelle = 'VIR AIRBNB PAYMENTS') => ({ id: `${montant}${date}`, compte: 'BQ', montant, date, libelle });
  assert.deepEqual(calcul(b, v, { lignes: [L(40000)] }).causes, []);
  for (const l of [[], [L(24000), L(16000)], [L(40000, '2025-12-26')], [L(40000, '2025-12-30', 'VIR AUTRE')]]) {
    const r = calcul(b, v, { lignes: l });
    assert.equal(r.en_transit.length, 1); assert.deepEqual([r.en_transit[0].montant, r.en_transit[0].codes, r.total_lu, r.complet], [40000, ['H1', 'H2'], 0, true]);
    assert.deepEqual(r.b9.transit.map((x) => x.code), ['banque-suivante-non-lue']); // lot b9-transit-avance-1 : sorti des causes du 418
  }
  const deux = [...v, ...versement('2025-12-28', [resa('H3', '2025-12-27', '2025-12-29', 50000, 10000)])];
  assert.equal(calcul(b, deux, { lignes: [L(40000)] }).en_transit.length, 1);
  assert.equal(calcul(b, deux, { lignes: [L(40000), L(40000, '2025-12-31')] }).en_transit.length, 0);
  const ko = calcul(b, v, { banqueComplete: false });
  assert.equal(ko.en_transit.length, 0); assert.equal(dit(ko, /non contrôlé en banque/).length, 1);
});

test('A24b : versé avant, nuits après le 31/12 : cause 487 ; départ le 01/01 : aucune cause', () => {
  const l = [{ id: 'k', compte: 'BQ', montant: 24000, date: '2025-12-31', libelle: 'AIRBNB' }]; // inventé
  const r = un(S('H1', '2025-12-29', '2026-01-03'), '2025-12-30', null, { lignes: l });
  assert.equal(r.total_lu, 0); assert.deepEqual(r.b9.avances.map((x) => x.code), ['sejour-a-cheval-verse-avant']); // lot b9-transit-avance-1 : 487 listé hors des causes
  const fini = un(S('H1', '2025-12-29', '2026-01-01'), '2025-12-30', null, { lignes: l }); assert.deepEqual([fini.causes, fini.b9.avances], [[], []]); // lot b9-transit-avance-1 : ni cause ni avance
});

test('A24b : versé en plusieurs fois, dont après : cause, jamais de prorata ; résolution après le 31/12 : cause et montant ; avant : sans effet', () => {
  const s = S('H1', '2025-12-01', '2026-01-10'), b = [bien('bx', [s])], l = () => resa('H1', s.arrivee, s.depart);
  const r = calcul(b, [...versement('2025-12-02', [l()]), ...versement('2026-01-02', [l()])]);
  assert.deepEqual([r.total_lu, r.complet, r.sejours.length], [null, false, 0]); assert.equal(dit(r, /plusieurs fois/)[0].montant, 24000);
  const f = S('H2', '2025-11-02', '2025-11-05'), res = (code = 'H2', d = f.arrivee, a = f.depart) => resa(code, d, a, -7000, null, { type: 'Versement de résolution', montant_ligne: -7000 }); // inventé
  const paye = versement('2025-11-03', [resa('H2', f.arrivee, f.depart)]);
  const apres = calcul([bien('bx', [f])], [...paye, ...versement('2026-01-20', [res()])]);
  assert.deepEqual([dit(apres, /régularisation/)[0].montant, apres.total_lu, apres.complet], [-7000, null, false]);
  assert.deepEqual(calcul([bien('bx', [f])], [...paye, ...versement('2025-11-20', [res()])]).causes, []);
  assert.deepEqual(calcul([bien('bx', [f])], [...paye, ...versement('2026-02-20', [res('H7', '2026-02-01', '2026-02-03')])]).causes, []);
});

test('A24b : annulée sans versement ignorée ; annulation indemnisée versée après le 31/12 : cause et montant', () => {
  const v = (code, m) => versement('2026-01-05', [resa(code, '2025-12-20', '2025-12-24', m, 0)]);
  const r = calcul([bien('bx', [])], v('H5', 9000)); // inventé
  assert.deepEqual([dit(r, /absente des séjours/)[0].montant, r.total_lu, r.sejours.length], [9000, null, 0]);
  assert.deepEqual(calcul([bien('bx', [])], v('H5', 0)).causes, []);
});

test('A24b : douteux, même n° sur deux biens, versement non lu, devise, net nul, montants contradictoires : cause, aucun montant', () => {
  const s = S('H1', '2025-12-30', '2026-01-01'), l = (c = {}, v = {}, brut = 30000, frais = 6000) => resa('H1', s.arrivee, s.depart, brut, frais, c, v);
  const t = (r, re) => { assert.deepEqual([r.sejours.length, r.total_lu, r.complet], [0, null, false], String(re)); assert.equal(dit(r, re).length, 1, String(re)); };
  t(un({ ...s, douteux: true }, '2026-01-01'), /douteux/);
  t(calcul([bien('bx', [s]), bien('by', [s])], versement('2026-01-01', [l()])), /douteux/);
  t(calcul([bien('bx', [s])], []), /versement non lu/);
  t(un(s, null), /versement non lu/);
  t(un(s, '2026-01-01', l({}, { devise: 'USD' })), /devise/);
  t(un(s, '2026-01-01', l({}, {}, 6000, 6000)), /nul ou négatif/);
  t(un(s, '2026-01-01', l({ montant_ligne: 23000 })), /contradictoires/); // inventé
  t(un(s, '2026-01-01', l({ frais_service: null, montant_ligne: undefined })), /absents ou contradictoires/);
  assert.equal(un(s, '2026-01-01', l({ montant_ligne: undefined })).total_lu, 24000); // anciens faits : net = bruts − frais
});

test('A24b : Airbnb : long séjour (28 nuits ou plus), mensualités possibles : cause, aucun montant', () => {
  const s = S('H1', '2025-12-31', '2026-02-10', 'airbnb', { nuits: 41 });
  const r = un(s, '2026-01-01'); assert.deepEqual([r.total_lu, dit(r, /mensualités/).length], [null, 1]);
});

test('A24b : Abritel : dates longues, exports en double comptés une fois, relevé annuel, export arrêté avant la fin de l’année', () => {
  const f = (date) => [cle('abritel'), { date, reference: 'HA-1', devise: 'EUR', champs: { propriete: '1', arrivee: '30 décembre 2025', depart: '1 janvier 2026', brut: 20000, deductions: 1600, paiement: 18400 } }]; // inventé
  const s = S('HA-1', '2025-12-30', '2026-01-01', 'abritel'), b = (x = {}) => [bien('bx', [s], ['abritel'], x)];
  const r = calcul(b(), [], { faits: { airbnb: [], abritel: [[f('2026-01-04')], [f('2026-01-04')]] } });
  assert.deepEqual([r.total_lu, r.complet, r.sejours.length], [18400, true, 1]);
  // une ligne payée et une ligne pas encore payée (solde dû possible) : jamais un montant partiel ni un oubli en silence (2e relecture, GRAVE)
  for (const date of ['2025-12-30', '2026-01-04']) for (const abritel of [[[f(date), f(null)]], [[f(null)], [f(date)]]]) {
    const u = calcul(b(), [], { faits: { airbnb: [], abritel } });
    assert.deepEqual([u.total_lu, u.complet, dit(u, /versement non lu/).length], [null, false, 1]);
  }
  const p = calcul(b({ preuves_annuelles: [{ plateforme: 'abritel', prouvee: false, sejours_lus: 1, sejours_releves: 2 }] }), [], { faits: { airbnb: [], abritel: [[f('2026-01-04')]] } }, { couverture: { abritel: { paiement_max: '2025-09-20' } } });
  assert.equal(p.complet, false); assert.match(dit(p, /relevé annuel/)[0].cause, /1 séjour\(s\) lu\(s\), 2 au relevé/); assert.match(dit(p, /dernier versement/)[0].cause, /20\/09\/2025/);
  const w = calcul(b(), [], { faits: { airbnb: [], abritel: [[f('2025-12-29')]] }, lignes: [{ id: 'k', compte: 'BQ', montant: 18400, date: '2025-12-31', libelle: 'ABRITEL' }] }); // inventé
  assert.deepEqual([w.causes, w.en_transit], [[], []]);
  assert.equal(dit(calcul(b(), [], { faits: { airbnb: [], abritel: [[f(null)]] } }), /versement non lu/).length, 1);
});

test('A24b : Booking : départs de décembre dits avec leurs n°, départs d’avant : une cause générale ; autres plateformes et directs dits', () => {
  const s = (c, a, d) => S(c, a, d, 'booking');
  const r = calcul([bien('bx', [s('1', '2025-06-01', '2025-06-03'), s('2', '2025-07-01', '2025-07-03'), s('3', '2025-12-19', '2025-12-22'), s('4', '2025-12-30', '2026-01-02')], ['booking', 'conciergerie'], { nuits_a_prouver: 2 }), bien('by', [], ['booking'], { nuits_a_prouver: null })], []);
  assert.deepEqual(dit(r, /partis en décembre/)[0].codes, ['3', '4']); assert.equal(dit(r, /avant décembre/).length, 1);
  for (const re of [/non rangés en faits : conciergerie/, /2 nuit\(s\) en direct/, /directes de l’exercice non déclarées/]) assert.equal(dit(r, re).length, 1, String(re));
  assert.deepEqual([r.total_lu, r.ecart, r.complet], [null, null, false]);
});

test('A24b : export Airbnb trop ancien : seuil = 31/12 + marge mesurée', () => {
  const s = S('H1', '2025-12-30', '2026-01-01'), c = (airbnb) => un(s, '2026-01-01', null, {}, { couverture: { airbnb } });
  assert.match(dit(c({ export_le: '2026-01-05', marge: 6 }), /trop tôt/)[0].cause, /05\/01\/2026.*06\/01\/2026/);
  assert.equal(c({ export_le: '2026-01-06', marge: 6 }).complet, true);
  assert.equal(dit(c({ export_le: null, marge: 6 }), /date de l’export/).length, 1); assert.equal(dit(c({ export_le: '2026-02-01', marge: null }), /date de l’export/).length, 1);
});

test('A24b : FEC absent = non comparé ; 418 du cabinet comparé ; jeu « nuits » absent = total vide ; panne = erreur isolée', () => {
  const s = S('H1', '2025-12-30', '2026-01-01');
  const x = un(s, '2026-01-01', null, { fec: null }); assert.deepEqual([x.fec, x.ecart], [null, null]); assert.match(x.cause_ecart, /non comparés/);
  const y = un(s, '2026-01-01', null, { fec: [...FEC, { cle: 'p', journal: 'OD', date: '2025-12-31', compte: '418100', libelle: 'PAR', debit: 24000, credit: 0 }] }); // inventé
  assert.deepEqual([y.fec, y.ecart, y.statut], [24000, 0, 'a-prouver']);
  const n = sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: null, faits: null, lignes: null, banqueComplete: false });
  assert.deepEqual([n.total_lu, n.complet, n.ecart], [null, false, null]);
  assert.match(sejoursARecevoirSur({ an: 2025, nuits: { biens: 3 } }).erreur, /en panne/);
});

test('A24b : faits lus dans les seuls documents des séjours du jeu actif, une fois chacun', async () => {
  /** @type {string[]} */ const vus = [], fx = { faitsDuDoc: async (/** @type {string} */ t, /** @type {string} */ d) => { vus.push(`${t} ${d}`); return []; } };
  await lireFaitsSejours(fx, nuits([bien('bx', [S('H1', '2025-12-30', '2026-01-01'), S('H2', '2025-12-01', '2025-12-03')]), bien('by', [S('3', '2025-12-01', '2025-12-03', 'booking')])]));
  assert.deepEqual(vus, [`airbnb doc:${SHA}:airbnb-v2`]);
  assert.deepEqual(await lireFaitsSejours(fx, null), { airbnb: [], abritel: [] });
  assert.deepEqual(await lireFaitsSejours(fx, { biens: [{}] }), {}); // jeu mal formé : dit par le calcul, pas une base en panne
});

test('A24b : regularisation : à cheval sans jour d’arrivée = séjour non lu, jamais ignoré', () => {
  const s = { cle: 's', bien: 'bx', plateforme: 'p', fin: '2026-01-05', net: 10000, verse_le: '2026-01-06', lu: true }; // inventé
  const c = (/** @type {any} */ x) => regularisationLmnp({ an: 2025, fec: FEC, journauxOuverture: ['AN'], sejours: [{ ...s, ...x }], echeances: [], prets: [], biens: [{ id: 'bx' }], quotePart: [] }).comptes.find((y) => y.compte === '418');
  assert.ok(c({}).causes.some((/** @type {any} */ x) => x.raison === 'sejour-non-lu'));
  assert.equal(c({ debut: '2025-12-31' }).elements[0].montant, 2000);
  for (const x of [{ debut: '2026-01-05' }, { debut: '2025-12-31', brut: 9000 }, { debut: '2025-12-31', raisons: ['x'] }]) assert.ok(c(x).causes.some((/** @type {any} */ y) => y.raison === 'sejour-non-lu')); // inventé
});

test('A24b : fin d’année : résultat rangé dans fin_lmnp ; faits en panne = erreur isolée et empreinte « non-lu », le reste reste calculé', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const jeu = nuits([bien('bx', [S('H1', '2025-12-30', '2026-01-01')])]), faits = versement('2026-01-01', [resa('H1', '2025-12-30', '2026-01-01')]);
  const fx = (/** @type {any} */ lire) => ({ jeuActif: async (/** @type {string} */ r) => (r === 'nuits' ? { cle: 'jeu:nuits:2025:x', valeur: jeu } : null), faitsDuDoc: lire });
  const calculer = (/** @type {any} */ lire) => finLmnpBase({ fx: fx(lire), an: 2025, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: [], quotePartLmnp: [] });
  const ok = /** @type {any} */ (await calculer(async () => faits));
  assert.equal(ok.sejours_a_recevoir.total_lu, 24000); assert.equal(ok.sources.nuits_jeu, 'jeu:nuits:2025:x'); assert.ok(ok.sources.versions.includes(ok.sejours_a_recevoir.version));
  const ko = /** @type {any} */ (await calculer(async () => { throw new Error('base en panne'); }));
  assert.match(ko.sejours_a_recevoir.erreur, /non lus/); assert.equal(ko.sources.nuits_jeu, 'non-lu'); assert.ok(ko.ouverture && ko.impots); assert.ok(ko.erreurs.includes('versements des séjours non lus'));
});
