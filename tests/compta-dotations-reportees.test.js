// Lot dotations-report-1 : dotations N des lignes du tableau de début N repris (tableau-reporte.js), sans fichier du cabinet.
// Tests écrits AVANT le code. Données inventées (aucun montant réel) ; numéros de compte du plan comptable déjà au dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tableauReporte } from '../compta/preuves/tableau-reporte.js';
import { dotationsReportees, VERSION_DOTATIONS_REPORTEES } from '../compta/preuves/dotations-reportees.js';
import { dotationTheorique } from '../api/_compta_plan_amortissement.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json').dotations_reportees;
/** ligne du tableau N-1 (euros) */
const L = (/** @type {any} */ x) => ({ numero: 'A1', compte: '218400', bien: 'b1', debut: '2020-01-01', designation: 'Zorglub', valeur: 1000, duree: 10, amortDebut: 500, dotation: 100, amortFin: 600, ...x });
/** tableau repris pour 2026 (ou an + 1) à partir de lignes N-1 ; ouverture calculée sur les mêmes lignes (données inventées) */
const T = (/** @type {any[]} */ lignes, an = 2026, sorties = /** @type {any} */ ([])) => {
  /** @type {Map<string, number>} */ const s = new Map();
  const add = (/** @type {string} */ c, /** @type {number} */ v) => s.set(c, (s.get(c) || 0) + v);
  const amort = (/** @type {string} */ c) => ({ 218400: '281840', 218120: '281812', 213000: '281300' })[c];
  for (const l of lignes) { add(l.compte, Math.round(l.valeur * 100)); add(/** @type {string} */ (amort(l.compte)), -Math.round(l.amortFin * 100)); }
  add('211000', 70000);
  const ouv = { exercice_clos: an - 1, date: `${an}-01-01`, statut: 'egal-depose', lignes: [...s].map(([compte, v]) => ({ compte, debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0 })) };
  return tableauReporte({ an, immos: { au: `${an - 1}-12-31`, lignes, terrains: [{ compte: '211000', bien: 'b1', valeur: 700 }] }, ouverture: ouv, sorties });
};
const d = (/** @type {any} */ t, an = 2026) => dotationsReportees({ an, tableau: t });
const un = (/** @type {any} */ x) => x.lignes[0];

test('DR1-1 : bien ancien, année pleine : valeur / durée en jours réels, à prouver « base-reprise-n-1 », jamais prouvé', () => {
  const x = d(T([L({})]));
  assert.equal(x.version, VERSION_DOTATIONS_REPORTEES); assert.equal(x.an, 2026); assert.deepEqual(x.raisons, []);
  assert.equal(un(x).dotation, 10000); assert.equal(un(x).dotation, dotationTheorique({ valeur: 1000, duree: 10, debut: '2020-01-01' }, 2026, { joursReels: true }));
  assert.equal(un(x).amort_fin_centimes, 70000); assert.equal(un(x).statut, 'a-prouver'); assert.deepEqual(un(x).raisons, ['base-reprise-n-1']);
  assert.deepEqual(x.sommes, { prouve: 0, a_prouver: 10000, total: 10000 });
  assert.deepEqual([...new Set(x.lignes.map((/** @type {any} */ l) => l.statut))], ['a-prouver']); assert.ok(!/egal-cabinet|"statut":"prouvee"/.test(JSON.stringify(x)));
  for (const c of ['sortie-dans-l-exercice-non-traitee', 'achats-n-non-compris', 'part-privee-non-repartie', 'prouvee-n-1-redevenue-a-prouver', 'dotation-comptable-seulement']) assert.ok(x.limites.includes(c), c);
});

test('DR1-2 : entièrement amortie = 0 comptée ; deuxième année ; dernière année = reste exact', () => {
  const x = d(T([L({ amortDebut: 1000, dotation: 0, amortFin: 1000 }), L({ numero: 'N1', debut: '2025-07-24', valeur: 500, duree: 5, amortDebut: 0, dotation: 44.79, amortFin: 44.79 }), L({ numero: 'F1', debut: '2021-04-23', valeur: 1000, duree: 5, amortDebut: 750, dotation: 200, amortFin: 950 })]));
  assert.deepEqual(x.lignes.map((/** @type {any} */ l) => l.dotation), [0, 10000, 5000]);
  assert.equal(x.lignes[2].amort_fin_centimes, 100000); assert.equal(x.sommes.total, 15000); assert.equal(x.sommes.a_prouver, 15000);
});

test('DR1-3 : bissextile avec fin de durée dans l’année : 366 jours, plafonnée au reste exact', () => {
  const x = d(T([L({ debut: '2023-03-01', valeur: 1200, duree: 5, amortDebut: 0, dotation: 1100, amortFin: 1100 })], 2028), 2028);
  assert.equal(un(x).dotation, 10000);
  const y = d(T([L({ debut: '2023-03-01', valeur: 1000, duree: 10, amortDebut: 0, dotation: 400, amortFin: 400 })], 2028), 2028);
  assert.equal(un(y).dotation, dotationTheorique({ valeur: 1000, duree: 10, debut: '2023-03-01' }, 2028, { joursReels: true })); assert.equal(un(y).dotation, 10000);
});

test('DR1-4 : durée dépassée avec un reste : dotation null, raison nommée, total null (jamais une annuité de plus)', () => {
  const x = d(T([L({}), L({ numero: 'V1', debut: '2019-01-01', valeur: 1000, duree: 5, amortDebut: 990, dotation: 0, amortFin: 990 })]));
  assert.equal(x.lignes[1].dotation, null); assert.deepEqual(x.lignes[1].raisons, ['duree-depassee-reste-non-nul']);
  assert.equal(x.sommes.total, null); assert.equal(x.sommes.a_prouver, null);
  assert.equal(x.lignes[0].dotation, 10000); // les autres gardées
});

test('DR1-5 : sorties N-1 : limites recopiées, aucune ligne retirée', () => {
  const x = d(T([L({})], 2026, [{ bien: 'b1', date: '2025-03-05', statut: 'a-prouver' }]));
  assert.ok(x.limites.includes('sorties-n-1-non-deduites')); assert.equal(x.lignes.length, 1);
  assert.ok(d(T([L({})], 2026, null)).limites.includes('sorties-n-1-non-lues'));
  assert.ok(!d(T([L({})])).limites.some((/** @type {string} */ c) => c.startsWith('sorties')));
});

test('DR1-6 : tableau refusé, absent, autre version, sans sources ou d’un autre exercice : aucune dotation', () => {
  const t = T([L({})]);
  for (const [tab, code] of /** @type {[any, string][]} */ ([[null, 'tableau-non-repris'], [{ ...t, statut: 'refuse' }, 'tableau-non-repris'], [{ ...t, version: 'x' }, 'tableau-non-repris'], [{ ...t, sources: undefined }, 'tableau-non-repris'], [T([L({ valeur: 0 })]), 'tableau-non-repris']])) {
    const x = d(tab); assert.deepEqual(x.raisons, [code]); assert.deepEqual(x.lignes, []); assert.equal(x.sommes.total, null);
  }
  assert.deepEqual(d(t, 2027).raisons, ['tableau-autre-exercice']);
});

test('DR1-7 : ligne illisible dans le tableau repris : null pour la ligne, total null', () => {
  const t = T([L({}), L({ numero: 'A2' })]);
  for (const bad of [{ duree: 0 }, { duree: Infinity }, { valeur_centimes: 1.5 }, { amort_debut_centimes: -1 }, { amort_debut_centimes: 200000 }, { debut: '2020-02-30' }, { debut: '2026-01-01' }]) {
    const x = d({ ...t, lignes: [t.lignes[0], { ...t.lignes[1], ...bad }] });
    assert.equal(x.lignes[1].dotation, null, JSON.stringify(bad)); assert.deepEqual(x.lignes[1].raisons, ['ligne-illisible']); assert.equal(x.sommes.total, null);
  }
});

test('DR1-8 : terrains jamais amortis, hors du total ; entrées non modifiées ; liste fermée config ↔ code', () => {
  const t = T([L({})]), avant = JSON.stringify(t), x = d(t);
  assert.deepEqual(x.terrains, [{ compte: '211000', bien: 'b1', dotation: 0 }]); assert.equal(x.sommes.total, 10000); assert.equal(JSON.stringify(t), avant);
  const src = fs.readFileSync(new URL('../compta/preuves/dotations-reportees.js', import.meta.url), 'utf8');
  assert.deepEqual([...new Set([...src.matchAll(/R\('([a-z0-9-]+)'\)/g)].map((m) => m[1]))].sort(), Object.keys(CFG.raisons).sort());
  assert.deepEqual([...new Set([...src.matchAll(/LIM\('([a-z0-9-]+)'\)/g)].map((m) => m[1]))].sort(), Object.keys(CFG.limites).sort());
  assert.equal(CFG.version, VERSION_DOTATIONS_REPORTEES);
  assert.doesNotThrow(() => dotationsReportees(/** @type {any} */ ({ an: 2026 })));
});

test('DR1-9 (relecture) : durée non entière = ligne illisible (jamais une annuité en silence) ; an non entier ; contrôle par compte recopié', () => {
  const t = T([L({}), L({ numero: 'D1', debut: '2020-01-01', valeur: 1000, duree: 10, amortDebut: 990, dotation: 0, amortFin: 990 })]);
  for (const duree of [2.5, 1e-9, 10.5]) {
    const x = d({ ...t, lignes: [t.lignes[0], { ...t.lignes[1], duree }] });
    assert.equal(x.lignes[1].dotation, null, String(duree)); assert.deepEqual(x.lignes[1].raisons, ['ligne-illisible']); assert.equal(x.sommes.total, null);
  }
  for (const an of /** @type {any[]} */ (['2026', null, 2026.5])) { const x = dotationsReportees({ an, tableau: { ...t, an } }); assert.deepEqual(x.raisons, ['an-illisible']); assert.equal(x.sommes.total, null); assert.deepEqual(x.lignes, []); }
  assert.ok(d(t).limites.includes('controle-par-compte'));
});

test('DR1-10 : année bissextile : un bien entré avant N a la même dotation pleine qu’une année de 365 jours (366/366 = 365/365)', () => {
  const l = L({ debut: '2023-03-01', valeur: 1000, duree: 10, amortDebut: 0, dotation: 400, amortFin: 400 });
  assert.equal(un(d(T([l], 2028), 2028)).dotation, un(d(T([l], 2027), 2027)).dotation);
});

test('DR1-11 (2e relecture) : fin de durée le 01/01/N+1 : dernière annuité = reste exact (arrondis), cumul = valeur ; écart trop fort = null nommé', () => {
  const x = d(T([L({ debut: '2024-01-01', valeur: 1000, duree: 3, amortDebut: 333.33, dotation: 333.33, amortFin: 666.66 })]));
  assert.equal(un(x).dotation, 33334); assert.equal(un(x).amort_fin_centimes, 100000); assert.deepEqual(un(x).raisons, ['base-reprise-n-1']);
  const y = d(T([L({ debut: '2024-01-01', valeur: 1000, duree: 3, amortDebut: 300, dotation: 300, amortFin: 600 })]));
  assert.equal(un(y).dotation, null); assert.deepEqual(un(y).raisons, ['reste-superieur-derniere-annuite']); assert.equal(y.sommes.total, null);
  const z = d(T([L({ debut: '2021-04-23', valeur: 1000, duree: 5, amortDebut: 500, dotation: 200, amortFin: 700 })]));
  assert.equal(un(z).dotation, null); assert.deepEqual(un(z).raisons, ['reste-superieur-derniere-annuite']); // fin dans N, reste 300 > annuité 200
  assert.equal(un(d(T([L({ debut: '2020-01-01', valeur: 1000, duree: 9000, amortDebut: 1, dotation: 0, amortFin: 1 })]))).dotation, 11); // durée très longue : jamais « dépassée » par comparaison de textes
});
