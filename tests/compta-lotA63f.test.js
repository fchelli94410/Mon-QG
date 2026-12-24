// Lot A63f (action 63, 24/12/2026) : ventes que le cabinet inscrit en une seule ligne nette, l'appli vente par vente avec sa commission.
// Écrit avant le code. Cas : docs/lancements/LOT-A63f.json. Montants, dates et comptes de biens inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerFec, VERSION_FEC_COMPTES } from '../compta/preuves/fec-comptes.js';

const CFG = { comptes: { A: '512010' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
const V = '706910', W = '706920', T = '622910', P = '467910';
/** écriture de l'appli : [source, date, ...[compte, montant signé]] */
const E = (/** @type {any[]} */ [source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m, statut = 'reliee']) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut })) });
const JR = (/** @type {any[]} */ es) => {
  const ecritures = es.map(E), /** @type {any} */ balance = {};
  for (const l of ecritures.flatMap((e) => e.lignes)) { const b = (balance[l.compte] ??= { debit: 0, credit: 0, solde: 0 }); b.debit += l.debit; b.credit += l.credit; b.solde += l.debit - l.credit; }
  return { ecritures, balance, prets: [], raisons: [], statut: 'brouillon' };
};
const F = (/** @type {any[]} */ es) => es.flatMap(([ecriture, date, ...j]) => j.map((/** @type {any} */ [compte, m], /** @type {number} */ i) => ({ cle: `${ecriture}-${i}`, journal: 'VE', ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
/** vente de l'appli : brut, commission */
const S = (/** @type {string} */ n, /** @type {string} */ jour, /** @type {number} */ brut, com = 0, c = V) => [`vente|${n}`, `2031-${jour}`, [c, -brut], ...(com ? [[T, com]] : []), [P, brut - com]];
/** ligne nette du cabinet */
const K = (/** @type {string} */ n, /** @type {string} */ jour, /** @type {number} */ m, c = V) => [n, `2031-${jour}`, [c, -m], ['108000', m]];
/** compare avec et sans les causes calculées : seuls les causes et ce qui en découle changent */
function R(/** @type {any[]} */ app, /** @type {any[]} */ cab, o = {}) {
  const e = { an: 2031, cfg: CFG, journal: JR(app), fec: F(cab), biensQuotePart: [], dotationsEcartees: [], ...o }, r = comparerFec(/** @type {any} */ ({ ...e, calculees: true })), nu = comparerFec(/** @type {any} */ ({ ...e, calculees: false })); assert.equal(r.erreur, undefined);
  const fixe = (/** @type {any} */ x) => [x.comptes.map((/** @type {any} */ c) => [c.compte, c.etat, c.ecart, c.appli, c.cabinet]), x.resultat.appli, x.resultat.cabinet, x.compteurs.egaux, x.compteurs.prouves]; assert.deepEqual(fixe(r), fixe(nu));
  for (const k of r.resultat.passage) assert.equal(k.statut, 'a-prouver');
  const seules = (/** @type {string} */ c) => (r.comptes.find((/** @type {any} */ x) => x.compte === c) || { sans_cause: { nombre: 0 } }).sans_cause.nombre;
  return { r, types: r.resultat.passage.map((/** @type {any} */ k) => k.type), seules, raison: (/** @type {string} */ c) => (r.causes_non_calculees.find((/** @type {any} */ x) => x.compte === c) || {}).raison };
}
const BN = 'brut-ou-net', RG = 'regroupement', RESTE = 'lignes restées seules après les causes calculées';
const MOIS = [S('a', '05-03', 900, 100), S('b', '05-20', 700, 90), S('c', '05-31', 400)]; // net 1810
const non = (/** @type {any[]} */ app, /** @type {any[]} */ cab, c = V) => { const x = R(app, cab); assert.deepEqual(x.types, []); assert.ok(x.seules(c) > 0); assert.equal(x.raison(c), RESTE); return x; };

test('conciergerie : une ligne nette du mois au cabinet, ventes brutes et commissions dans l\'appli = une cause, lignes citées en entier', () => {
  for (const jour of ['05-31', '06-01', '07-15']) { const x = R(MOIS, [K('1', jour, 1810)]); assert.deepEqual(x.types, [BN], jour); assert.equal(x.seules(V), 0); assert.equal(x.seules(T), 0); assert.equal(x.r.resultat.passage[0].effet, 0); }
  assert.equal(VERSION_FEC_COMPTES, 'fec-comptes-4');
});

test('deux mois, deux lignes : une cause par mois ; ordre des entrées sans effet', () => {
  const app = [...MOIS, S('d', '06-10', 500, 60)], cab = [K('1', '06-01', 1810), K('2', '07-01', 440)], x = R(app, cab), y = R([...app].reverse(), [...cab].reverse());
  assert.deepEqual(x.types, [BN, BN]); assert.equal(x.seules(V), 0); assert.deepEqual(y.r.comptes, x.r.comptes); assert.deepEqual(y.r.causes_calculees, x.r.causes_calculees);
});

test('conciergerie annuelle : une ligne pour l\'année ; le séjour déjà rapproché n\'est pas cité', () => {
  const x = R([S('a', '02-03', 900, 100), S('b', '07-20', 700, 90), S('c', '03-01', 333, 33)], [['1', '2031-12-31', [V, -1410], ['108000', 1410]], ['2', '2031-03-01', [V, -333], [T, 33], ['108000', 300]]]);
  assert.deepEqual(x.types, [BN]); assert.equal(x.seules(V), 0); assert.equal(x.seules(T), 0); assert.ok(!JSON.stringify(x.r.causes_calculees).includes('vente|c'));
});

test('gérant : loyer et complément du mois en deux lignes, une au cabinet, sans commission = regroupement', () => {
  const x = R([S('a', '03-31', 700), S('b', '03-31', 95)], [K('1', '03-31', 795)]); assert.deepEqual(x.types, [RG]); assert.equal(x.seules(V), 0);
});

test('deux loyers au même compte, douze encaissements égaux chacun : une cause par montant, jamais mélangés', () => {
  const mm = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')), app = mm.flatMap((m) => [S(`x${m}`, `${m}-05`, 80), S(`y${m}`, `${m}-06`, 25)]);
  const x = R(app, [K('1', '12-31', 960), K('2', '12-31', 300)]); assert.deepEqual(x.types, [RG, RG]); assert.equal(x.seules(V), 0);
  const tout = R(app, [K('1', '12-31', 1260)]); assert.deepEqual(tout.types, [RG]);
});

test('net différent, même d\'un centime ; vente oubliée ou remboursement du mois : aucune cause', () => {
  for (const m of [1809, 1811]) non(MOIS, [K('1', '06-01', m)]);
  non([...MOIS, S('z', '05-12', 50, 5)], [K('1', '06-01', 1810)]); // vente que le cabinet n'a pas
  non([...MOIS, ['rembourse', '2031-05-25', [V, 60], [P, -60]]], [K('1', '06-01', 1810)]); non([...MOIS, ['rembourse', '2031-05-25', [V, 60], [P, -60]]], [K('1', '06-01', 1750)]);
});

test('ligne du cabinet annulée, ou deux lignes du même net possibles : aucune cause ; hors du délai du mois, l\'autre ne gêne pas', () => {
  non(MOIS, [K('1', '06-01', 1810), ['2', '2031-06-01', [V, 1810], ['108000', -1810]]]); non(MOIS, [K('1', '06-01', 1810), ['2', '2031-06-01', [V, 1810], ['108000', -1810]], K('3', '06-02', 1810)]);
  non(MOIS, [K('1', '06-01', 1810), K('2', '06-20', 1810)]);
  assert.deepEqual(R([...MOIS, S('d', '11-10', 500, 60)], [K('1', '06-01', 1810), K('2', '12-20', 1810)]).types, [BN]);
});

test('une vente du mois déjà rapprochée ailleurs : le mois n\'est plus entier, aucune cause', () => {
  const x = R([...MOIS, S('d', '08-10', 500, 60)], [K('1', '06-01', 910), K('2', '05-03', 900)]); // net des deux autres = 1010 - 100
  assert.deepEqual(x.types, []);
  assert.deepEqual(R([...MOIS, S('d', '08-10', 500, 60)], [K('1', '06-01', 1010), K('2', '05-03', 900)]).types, []);
});

test('deux ventes dans une écriture, avoir de commission, à-nouveau : aucune cause', () => {
  non([['double', '2031-05-03', [V, -900], [V, -300], [T, 100], [P, 1100]]], [K('1', '06-01', 1100)]); non([['double', '2031-05-03', [V, -900], [W, -300], [T, 100], [P, 1100]]], [K('1', '06-01', 800)]);
  non([S('a', '05-03', 900, 100), ['avoir', '2031-05-09', [V, -700], [T, -90], [P, 790]]], [K('1', '06-01', 1590)]);
  non([['ouverture-1', '2031-01-01', [V, -900], [T, 100], [P, 800]]], [K('1', '01-31', 800)]);
});

test('ligne du cabinet au compte d\'un autre bien, avant la dernière vente ou hors du délai : aucune cause, pour les trois groupes', () => {
  non(MOIS, [K('1', '06-01', 1810, W)]); non(MOIS, [K('1', '05-30', 1810)]);
  non([...MOIS, S('d', '01-10', 500, 60)], [K('1', '07-16', 1810)]); assert.deepEqual(R([...MOIS, S('d', '01-10', 500, 60)], [K('1', '07-15', 1810)]).types, [BN]);
  non([S('a', '01-05', 80), S('b', '11-05', 80)], [K('1', '04-30', 160)]); // même montant
  non([S('a', '02-03', 900, 100), S('b', '07-20', 700, 90)], [K('1', '07-19', 1410)]); // année
  const fev = [S('a', '02-03', 900, 100), S('b', '09-20', 700, 90)]; non(fev, [K('1', '04-15', 800)]); assert.deepEqual(R(fev, [K('1', '04-14', 800)]).types, [BN]); // vraie fin de février
});

test('même montant avec commission, ou séjour isolé d\'un mois incomplet : jamais par le groupe « même montant »', () => {
  non([S('a', '02-05', 900, 100), S('b', '02-06', 50, 5), S('c', '08-05', 900, 100), S('d', '08-06', 60, 5)], [K('1', '12-31', 1600)]);
  non([S('a', '02-05', 900, 100), S('b', '02-06', 50, 5)], [K('1', '03-01', 800)]); non([S('a', '02-05', 900), S('b', '02-06', 50)], [K('1', '12-31', 900), K('2', '12-31', 60)].slice(1));
});

test('deux groupes qui se partagent une ligne : aucun ; groupes identiques : une seule cause', () => {
  non([S('a', '05-03', 80), S('b', '05-04', 80), S('c', '09-04', 80)], [K('1', '06-01', 160), K('2', '12-31', 240)]);
  const x = R([S('a', '05-03', 80), S('b', '05-04', 80)], [K('1', '06-01', 160)]); assert.deepEqual(x.types, [RG]);
});

test('vente sur un compte absent du cabinet ; aucune vente, aucune commission : aucune cause, aucune erreur', () => {
  non([S('a', '12-30', 900, 100, W)], [K('1', '12-31', 800)], W); assert.deepEqual(R([['x', '2031-05-01', ['606100', 50], ['512010', -50]]], [['1', '2031-05-01', ['606100', 60], ['108000', -60]]]).types, []);
});

test('commission déjà rapprochée au cabinet, ligne déjà citée par une cause écrite : cause calculée refusée, et c\'est dit', () => {
  const app = MOIS, cab = [K('1', '06-01', 1810), ['2', '2031-05-20', [T, 90], ['108000', -90]]], x = R(app, cab); // 90 citée : la ligne du cabinet reste seule
  assert.deepEqual(x.types, []); assert.ok(x.r.causes_non_calculees.some((/** @type {any} */ y) => y.compte === V && /laisse seule/.test(y.raison)));
  const e = { an: 2031, cfg: CFG, journal: JR(MOIS), fec: F([K('1', '06-01', 1810)]), calculees: true, dotationsEcartees: [], causes: [{ id: 'k', type: 'a-prouver', motif: 'écart lu par une personne', lignes: ['cabinet:1-0', 'cabinet:1-1'] }] };
  const r = comparerFec(/** @type {any} */ (e)); assert.deepEqual(r.resultat.passage.map((/** @type {any} */ k) => k.id), ['k']);
});
