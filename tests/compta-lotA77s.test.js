// Lot A77s (étape 77, b9) : versements des plateformes datés après le 31/12, contrôlés dans la banque de l'année suivante
// (cas de docs/lancements/LOT-A77s.json). Contrôle seul, aucune écriture nouvelle. Montants, n° et libellés INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sejoursARecevoir, VERSION_SEJOURS_A_RECEVOIR } from '../compta/preuves/sejours-a-recevoir.js';

const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const SHA = 'b'.repeat(64);
let pos = 0;
const cle = (type = 'airbnb') => `fait:${type}:${SHA}:o${(pos += 1)}:${type}-v2`;
const versement = (date, rs, p = {}) => [[cle(), { date, devise: 'EUR', reference: null, champs: { type: 'Payout', verse: rs.reduce((t, r) => t + r[1].champs.montant_ligne, 0), ...p } }], ...rs.map((r) => [cle(), { ...r[1], date }])];
const resa = (code, debut, fin, brut = 30000, frais = 6000, c = {}) => [cle(), { devise: 'EUR', reference: code, champs: { type: 'Réservation', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - frais, ...c } }]; // inventé
const S = (code, arrivee, depart, plateforme = 'airbnb') => ({ plateforme, code, arrivee, depart, douteux: false, sources: [`fait:${plateforme}:${SHA}:o1:${plateforme}-v2`] });
const bien = (id, resas, plateformes = ['airbnb']) => ({ bien: id, plateformes, nuits_a_prouver: 0, preuves_annuelles: plateformes.map((p) => ({ plateforme: p, prouvee: true })), mois: [{ reservations: resas }] });
const nuits = (biens) => ({ biens, a_prouver: [], couverture: { airbnb: { export_le: '2026-12-08', marge: 6 }, abritel: { paiement_max: '2026-02-01' } } });
const calcul = (biens, airbnb, e = {}) => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: nuits(biens), faits: { airbnb: [airbnb], abritel: [] }, lignes: [], banqueComplete: true, ...e });
const L = (montant, date = '2026-01-02', libelle = 'VIR AIRBNB PAYMENTS', id = `${montant}-${date}`, compte = 'BQ') => ({ id, compte, montant, date, libelle }); // inventé
const H1 = S('H1', '2025-12-30', '2026-01-01');
const un = (suivantes, v = versement('2026-01-01', [resa('H1', H1.arrivee, H1.depart)]), e = {}) => calcul([bien('bx', [H1])], v, { suivantes, ...e });
const dit = (r, re) => r.causes.filter((x) => re.test(x.cause));
const prouve = (r, id) => { assert.deepEqual([r.sejours[0].statut, r.sejours[0].banque, r.sejours[0].cause], ['prouve', id, null]); assert.ok(r.od[0].lignes.every((l) => l.statut === 'prouve')); };
const garde = (r) => { assert.deepEqual([r.sejours[0].statut, r.sejours[0].banque], ['a-prouver', null]); assert.match(r.sejours[0].cause, /pas encore contrôlé en banque/); };

test('A77s : versement seul après le 31/12 retrouvé en banque N+1 (montant, libellé, délai) : séjour prouvé, ligne citée ; module toujours à prouver', () => {
  const r = un([L(24000)]);
  prouve(r, '24000-2026-01-02'); assert.equal(r.statut, 'a-prouver'); assert.equal(r.total_lu, 24000); assert.equal(VERSION_SEJOURS_A_RECEVOIR, 'sejours-a-recevoir-4');
});

test('A77s : banque N+1 non lue (null) : comportement d’avant ; lue sans la ligne : raison gardée et date de la dernière ligne lue', () => {
  garde(un(null)); garde(un(undefined));
  const r = un([L(5000, '2026-03-31', 'AUTRE')]); garde(r);
  assert.equal(dit(r, /non trouvé dans la banque lue jusqu’au 31\/03\/2026/).length, 1); assert.equal(r.complet, true);
  assert.equal(dit(un([]), /aucune ligne lue/).length, 1);
});

test('A77s : autre libellé, un centime d’écart, avant le versement ou après le délai : jamais relié', () => {
  for (const l of [L(24000, '2026-01-02', 'VIR PAYPAL VRBO'), L(23999), L(24001), L(24000, '2025-12-31'), L(24000, '2026-01-07')]) garde(un([l]));
  prouve(un([L(24000, '2026-01-06')]), '24000-2026-01-06'); // versement + 5 jours (config airbnb)
});

test('A77s : versement groupé : recherche au montant du versement, jamais à celui du séjour', () => {
  const v = versement('2026-01-05', [resa('H1', H1.arrivee, H1.depart), resa('H9', '2026-01-02', '2026-01-04', 20000, 4000)]); // inventé
  garde(un([L(24000, '2026-01-06')], v)); // autre versement seul au montant du séjour : non pris
  prouve(un([L(24000, '2026-01-06'), L(40000, '2026-01-06')], v), '40000-2026-01-06');
});

test('A77s : somme des lignes ≠ « verse » (ordre de l’export faux) : raison gardée', () => {
  garde(un([L(24000), L(25000)], versement('2026-01-01', [resa('H1', H1.arrivee, H1.depart)], { verse: 25000 })));
  garde(un([L(24000)], versement('2026-01-01', [resa('H1', H1.arrivee, H1.depart)], { verse: null })));
});

test('A77s : ligne du même code hors séjour après le 31/12, de tout signe : jamais prouvé', () => {
  for (const m of [-3000, 3000]) {
    const v = [...versement('2026-01-01', [resa('H1', H1.arrivee, H1.depart)]), ...versement('2026-01-10', [resa('H1', H1.arrivee, H1.depart, m, null, { type: 'Ajustement', montant_ligne: m })])];
    const r = un([L(24000), L(m, '2026-01-11')], v); garde(r); assert.equal(dit(r, /ajustement du séjour après le 31\/12/).length, 1);
  }
});

test('A77s : deux versements au même montant, une ligne : le premier par date ; deux lignes identiques (relevés qui se chevauchent) : ambiguïté', () => {
  const H2 = S('H2', '2025-12-29', '2026-01-01');
  const v = [...versement('2026-01-03', [resa('H2', H2.arrivee, H2.depart)]), ...versement('2026-01-01', [resa('H1', H1.arrivee, H1.depart)])];
  const r = calcul([bien('bx', [H1, H2])], v, { suivantes: [L(24000, '2026-01-04')] });
  const st = Object.fromEntries(r.sejours.map((s) => [s.code, [s.statut, s.banque]]));
  assert.deepEqual(st, { H1: ['prouve', '24000-2026-01-04'], H2: ['a-prouver', null] });
  garde(un([L(24000, '2026-01-02', 'VIR AIRBNB', 'x1'), L(24000, '2026-01-02', 'VIR AIRBNB', 'x2')]));
  prouve(un([L(24000, '2026-01-02', 'VIR AIRBNB', 'x1'), L(24000, '2026-01-02', 'VIR AIRBNB', 'x2', 'AUTRE')]), 'x1');
});

test('A77s : en transit au 31/12 retrouvé en banque N+1 : transit prouvé, ligne citée, hors total ; une ligne ne sert qu’une fois', () => {
  const T = S('T1', '2025-12-26', '2025-12-28'), v = versement('2025-12-29', [resa('T1', T.arrivee, T.depart)]);
  const r = calcul([bien('bx', [T])], v, { suivantes: [L(24000, '2026-01-02')] });
  assert.deepEqual([r.en_transit.length, r.en_transit[0].statut, r.en_transit[0].banque, r.total_lu], [1, 'prouve', '24000-2026-01-02', 0]);
  assert.equal(dit(r, /en transit/).length, 0);
  const sans = calcul([bien('bx', [T])], v, { suivantes: [] });
  assert.deepEqual([sans.en_transit[0].statut, sans.en_transit[0].banque, dit(sans, /en transit/).length, sans.b9.transit[0].code], ['a-prouver', null, 0, 'transit-a-prouver']); // lot b9-transit-avance-1 : hors des causes
  const deux = calcul([bien('bx', [T, H1])], [...v, ...versement('2026-01-01', [resa('H1', H1.arrivee, H1.depart)])], { suivantes: [L(24000, '2026-01-02')] });
  assert.equal(deux.sejours[0].statut, 'prouve'); assert.equal(deux.en_transit[0].statut, 'a-prouver');
  const nonPr = calcul([bien('bx', [T])], v, { suivantes: [L(24000, '2026-01-02')], banqueComplete: false });
  assert.equal(nonPr.en_transit.length, 0);
});

test('A77s : Abritel : la ligne de paiement elle-même est cherchée en banque (motif de la config)', () => {
  const f = (date) => [cle('abritel'), { date, reference: 'HA-1', devise: 'EUR', champs: { propriete: '1', arrivee: '30 décembre 2025', depart: '1 janvier 2026', brut: 20000, deductions: 1600, paiement: 18400 } }]; // inventé
  const b = [bien('bx', [S('HA-1', '2025-12-30', '2026-01-01', 'abritel')], ['abritel'])];
  const r = (l) => calcul(b, [], { faits: { airbnb: [], abritel: [[f('2026-01-04')]] }, suivantes: l });
  assert.deepEqual([r([L(18400, '2026-01-05', 'VIR ABRITEL')]).sejours[0].statut, r([L(18400, '2026-01-05', 'VIR PAYPAL VRBO')]).sejours[0].statut], ['prouve', 'a-prouver']);
});

test('A77s : autre année (2030) : banque N+1 = 2031, même règle', () => {
  const s = S('H1', '2030-12-30', '2031-01-01');
  const r = sejoursARecevoir({ an: 2030, fec: FEC.map((x) => ({ ...x, date: '2030-06-01' })), journauxOuverture: ['AN'], nuits: { ...nuits([bien('bx', [s])]), couverture: { airbnb: { export_le: '2031-12-08', marge: 6 } } },
    faits: { airbnb: [versement('2031-01-01', [resa('H1', s.arrivee, s.depart)])], abritel: [] }, lignes: [], banqueComplete: true, suivantes: [L(24000, '2031-01-02')] });
  assert.equal(r.sejours[0].statut, 'prouve');
});
