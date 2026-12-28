// Lot chelsy-cause-case : cause écrite d'une case de solde en écart (fiche docs/lancements/LOT-chelsy-cause-case.json).
// Journal, grand livre et plaquette inventés (montants inventés, en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, causeEcartCase, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { comparer } from '../compta/faits/journal-entite.js';
import { centimesIS } from '../api/_liasse_is.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const CAUSES = { '518000': { cause: 'explique', article: 'texte inventé § 1', od: 'courus-n1-' }, '768000': { cause: 'explique', article: 'même cause que 518000 (contrepartie)', od: 'courus-n1-' } };
const CFG = (/** @type {any} */ o = {}) => ({ comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, correspondance: { '518800': '518000' }, causes: CAUSES, ...o });
const OD = (/** @type {any} */ o = {}) => ({ source: 'courus-n1-epargne', origine: 'od', lignes: [{ compte: '518800', debit: 100, credit: 0, statut: 'prouve' }, { compte: '768000', debit: 0, credit: 100, statut: 'prouve' }], ...o });
/** journal inventé : appli = grand livre + intérêts courus de 1 € (518800 / 768000) */
const BAL = { '101300': b(0, 100000), '512000': b(243000, 30000), '706000': b(0, 90000), '613200': b(30000, 0), '761000': b(0, 50000), '768000': b(0, 3100), '518800': b(100, 0) };
const GL = { '101300': [0, 100000], '512000': [243000, 30000], '706000': [0, 90000], '613200': [30000, 0], '761000': [0, 50000], '768000': [0, 3000] };
const gl = (/** @type {any} */ g = GL) => ({ totaux: Object.fromEntries(Object.entries(g).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c }])) });
function journal(/** @type {any} */ o = {}) {
  const j = { balance: { ...BAL, ...(o.balance || {}) }, ecritures: o.ecritures || [OD()], auxiliaires: {}, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
  return { ...j, comparaison: o.comparaison || comparer(j, gl(o.gl), o.cfgCmp || CFG()) };
}
function plaquette(/** @type {Record<string, number>} */ v) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
// plaquette = grand livre du cabinet (inventé)
const PL = { '2033-A|084': 2130, '2033-A|120': 1000, '2033-A|136': 1130, '2033-A|142': 2130, '2033-A|096': 2130, '2033-A|110': 2130, '2033-A|180': 2130, '2033-B|218': 900, '2033-B|242': 300, '2033-B|232': 900, '2033-B|264': 300, '2033-B|270': 600, '2033-B|280': 530, '2033-B|310': 1130 };
const run = (/** @type {any} */ j = journal(), cfg = CFG(), pl = PL) => casesEntite({ an: AN, cfg, journal: j, liasse: plaquette(pl), regles: LIASSE_IS });

test('cause-case-1 : écart du seul compte d\'intérêts expliqué et revérifié → cause écrite sur 280 (et 084) ; totaux sans cause ; version 21', () => {
  const r = run();
  assert.equal(r.version, VERSION_LIASSE_ENTITE); assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-38');
  const x = r.cases['2033-B|280'];
  // lot liasse-ecarts-2 : cause « ecarts-des-comptes », lignes toutes « prouve » : juste par le document, avec avertissement (choix liasse-ecart-document-gagne)
  assert.equal(x.statut, 'juste'); assert.match(x.avertissement, /^écart avec la liasse du cabinet/); assert.ok(r.compteur.avertissements.includes('2033-B|280')); assert.equal(x.appli, 531); // inventé
  assert.equal(x.cause, 'ecarts-des-comptes');
  assert.match(x.raison, /compte 768000/); assert.match(x.raison, /texte inventé § 1/); assert.match(x.raison, /au centime/);
  assert.equal(r.cases['2033-A|084'].cause, 'ecarts-des-comptes');
  for (const id of ['2033-B|310', '2033-A|136', '2033-A|142']) assert.equal(r.cases[id].cause, null, id);
  assert.equal(r.compteur.sans_cause, Object.values(r.cases).filter((c) => c.statut === 'ecart' && !c.cause).length);
  assert.equal(r.cases['2033-B|218'].cause, null);
});

const sans = (/** @type {any} */ r, id = '2033-B|280') => { assert.equal(r.cases[id].statut, 'ecart'); assert.equal(r.cases[id].cause, null); assert.match(r.cases[id].raison, /écart sans cause écrite/); };

test('cause-case-2 : cause sans od, od faux, article vide, cause rangée non « explique » → aucune cause', () => {
  sans(run(journal(), CFG({ causes: { ...CAUSES, '768000': { cause: 'explique', article: 'x inventé, assez long' } } })));
  sans(run(journal(), CFG({ causes: { ...CAUSES, '768000': { ...CAUSES['768000'], od: 'autre-' } } })));
  sans(run(journal(), CFG({ causes: { ...CAUSES, '768000': { ...CAUSES['768000'], article: ' ' } } })));
  // config du jour avec od, mais journal rangé avec une cause non vérifiée (od ajouté après) : ligne rangée sans « explique »
  const j = journal({ cfgCmp: CFG({ causes: {} }) });
  assert.equal(j.comparaison.lignes.find((/** @type {any} */ l) => l.gl === '768000').cause, null);
  sans(run(j));
});

test('cause-case-3 : OD absentes, non prouvées, ou somme différente de l\'écart → aucune cause', () => {
  const sansOd = journal(); sansOd.ecritures = []; sans(run(sansOd));
  const np = journal(); np.ecritures = [OD({ lignes: [{ compte: '518800', debit: 100, credit: 0, statut: 'a-prouver' }, { compte: '768000', debit: 0, credit: 100, statut: 'prouve' }] })]; sans(run(np));
  const faux = journal(); faux.ecritures = [OD({ lignes: [{ compte: '518800', debit: 90, credit: 0, statut: 'prouve' }, { compte: '768000', debit: 0, credit: 90, statut: 'prouve' }] })]; sans(run(faux));
  const pasEntier = journal(); pasEntier.ecritures = [OD({ lignes: [{ compte: '518800', debit: 100.5, credit: 0, statut: 'prouve' }, { compte: '768000', debit: 0, credit: 100, statut: 'prouve' }] })]; sans(run(pasEntier));
});

test('cause-case-4 : ligne de la case « a-prouver », comparaison périmée, gl_solde incohérent → aucune cause', () => {
  const ap = journal(); ap.comparaison = { ...ap.comparaison, lignes: ap.comparaison.lignes.map((/** @type {any} */ l) => l.gl === '761000' ? { ...l, statut: 'a-prouver' } : l) }; sans(run(ap));
  const per = journal(); per.comparaison = { ...per.comparaison, lignes: per.comparaison.lignes.map((/** @type {any} */ l) => l.gl === '768000' ? { ...l, appli_credit: 3200, appli_solde: -3200 } : l) }; sans(run(per)); // inventé
  const inc = journal(); inc.comparaison = { ...inc.comparaison, lignes: inc.comparaison.lignes.map((/** @type {any} */ l) => l.gl === '761000' ? { ...l, gl_solde: l.gl_solde + 1 } : l) }; sans(run(inc));
});

test('cause-case-5 : plaquette différente du grand livre recalculé → aucune cause', () => {
  sans(run(journal(), CFG(), { ...PL, '2033-B|280': 529 })); // inventé
});

test('cause-case-6 : deux comptes en écart dont un non expliqué (même s\'ils se compensent), compte présent au seul grand livre → aucune cause', () => {
  // 761000 en écart sans cause, compensé par 768000
  const g = { ...GL, '761000': [0, 50100], '512000': [243100, 30000] };
  const j = journal({ gl: g }); sans(run(j, CFG(), { ...PL, '2033-B|280': 532, '2033-A|084': 2131 })); // inventé
  // compte au seul grand livre classé dans 280
  const g2 = { ...GL, '764000': [0, 200], '512000': [243200, 30000] };
  sans(run(journal({ gl: g2 }), CFG(), { ...PL, '2033-B|280': 532, '2033-A|084': 2132 })); // inventé
});

test('cause-case-7 : compte mêlé (correspondance vers une autre case) et lignes à écart nul à cheval qui se compensent → aucune cause', () => {
  // 518800 (appli, 084) rattaché à 503000 au grand livre (080) : la ligne est à cheval, 084 sans cause
  const cfg = CFG({ correspondance: { '518800': '503000' }, causes: { ...CAUSES, '503000': CAUSES['518000'] } });
  const r = run(journal({ cfgCmp: cfg, gl: { ...GL, '503000': [100, 0], '512000': [242900, 30000] } }), cfg, { ...PL, '2033-A|084': 2129 }); // inventé
  sans(r, '2033-A|084');
  // deux lignes à écart nul à cheval sur 280 et 242 qui se compensent : 280 sans cause
  const cfg2 = CFG({ correspondance: { '518800': '518000', '761100': '613300', '613400': '761200' } });
  const j2 = journal({ balance: { '761100': b(0, 500), '613400': b(500, 0) }, gl: { ...GL, '613300': [0, 500], '761200': [500, 0] }, cfgCmp: cfg2 });
  sans(run(j2, cfg2, { ...PL }));
});

test('cause-case-8 : grand livre déséquilibré, compte non classé ou hors classes 1-7, comparaison absente ou illisible, config absente → aucune cause, aucune exception', () => {
  sans(run(journal({ gl: { ...GL, '512000': [243001, 30000] } }), CFG(), { ...PL }));
  sans(run(journal({ gl: { ...GL, '890000': [100, 0], '512000': [243000, 30100] } })));
  sans(run(journal({ gl: { ...GL, '180000': [100, 0], '512000': [243000, 30100] } }))); // compte non classé, inventé
  const a = journal(); a.comparaison = { lignes: [], absent: true }; sans(run(a));
  const n = journal(); n.comparaison = { lignes: 'x' }; sans(run(n));
  const s = journal(); s.comparaison = { ...s.comparaison, lignes: s.comparaison.lignes.map((/** @type {any} */ l) => l.gl === '761000' ? { ...l, appli: '761000' } : l) }; sans(run(s));
  const e = journal(); delete e.ecritures; sans(run(e));
  sans(run(journal(), CFG({ causes: undefined })));
  sans(run(journal(), CFG({ correspondance: undefined })));
});

test('cause-case-9 : fonction pure sur cases interdites (total, dont, annexe, 2065) et case juste inchangée', () => {
  const j = journal(); const comptes = Object.fromEntries(Object.entries(j.balance).map(([n, x]) => [n, { lib: '', debit: x.debit, credit: x.credit }]));
  const c = centimesIS(comptes, LIASSE_IS);
  for (const id of ['2033-B|310', '2033-C|490', '2065|C1-deficit', '2033-E|125']) assert.equal(causeEcartCase({ id, imprime: 1, journal: j, cfg: CFG(), regles: LIASSE_IS, c }), null, id);
  const dont = (LIASSE_IS.dont || [])[0]; if (dont) assert.equal(causeEcartCase({ id: `2033-A|${dont.case}`, imprime: 1, journal: j, cfg: CFG(), regles: LIASSE_IS, c }), null);
  assert.equal(causeEcartCase({ id: '2033-B|280', imprime: 530, journal: j, cfg: CFG(), regles: LIASSE_IS, c })?.cause, 'ecarts-des-comptes');
  assert.equal(causeEcartCase({ id: '2033-B|280', imprime: 530, journal: null, cfg: CFG(), regles: LIASSE_IS, c }), null);
  const r = run(); assert.equal(r.cases['2033-B|218'].statut, 'juste'); assert.equal(r.cases['2033-B|218'].cause, null);
});

test('cause-case-10 : balance changée après la comparaison (périmée), config du jour « a-prouver » sur une ligne rangée « explique », nombres non entiers → aucune cause', () => {
  const per = journal(); per.balance = { ...per.balance, '768000': b(0, 3200), '761000': b(0, 49900) }; // inventé
  sans(run(per, CFG(), { ...PL }));
  const p2 = journal(); p2.balance = { ...p2.balance, '768000': b(0, 3200), '512000': b(243100, 30000) }; // inventé
  const c2 = centimesIS(Object.fromEntries(Object.entries(p2.balance).map(([n, x]) => [n, { lib: '', debit: x.debit, credit: x.credit }])), LIASSE_IS);
  assert.equal(causeEcartCase({ id: '2033-B|280', imprime: 530, journal: p2, cfg: CFG(), regles: LIASSE_IS, c: c2 }), null);
  sans(run(journal(), CFG({ causes: { ...CAUSES, '768000': { ...CAUSES['768000'], cause: 'a-prouver' } } })));
  const l = journal(); l.comparaison = { ...l.comparaison, lignes: l.comparaison.lignes.map((/** @type {any} */ x) => x.gl === '101300' ? { ...x, gl_credit: 100000.5 } : x) }; sans(run(l)); // inventé
  const l2 = journal(); l2.comparaison = { ...l2.comparaison, lignes: l2.comparaison.lignes.map((/** @type {any} */ x) => x.gl === '101300' ? { ...x, appli_debit: 0.5 } : x) }; sans(run(l2)); // inventé
  for (const k of ['credit', 'solde']) { const bk = journal(); const ck = centimesIS(Object.fromEntries(Object.entries(bk.balance).map(([n, x]) => [n, { lib: '', debit: x.debit, credit: x.credit }])), LIASSE_IS); bk.balance = { ...bk.balance, '706000': { ...bk.balance['706000'], [k]: bk.balance['706000'][k] + 0.5 } }; assert.equal(causeEcartCase({ id: '2033-B|280', imprime: 530, journal: bk, cfg: CFG(), regles: LIASSE_IS, c: ck }), null, k); } // inventé
  const bl = journal(); const c = centimesIS(Object.fromEntries(Object.entries(bl.balance).map(([n, x]) => [n, { lib: '', debit: x.debit, credit: x.credit }])), LIASSE_IS);
  assert.equal(causeEcartCase({ id: '2033-B|280', imprime: 530, journal: bl, cfg: CFG(), regles: LIASSE_IS, c })?.cause, 'ecarts-des-comptes');
  bl.balance = { ...bl.balance, '706000': { ...bl.balance['706000'], debit: 0.5 } }; // inventé
  assert.equal(causeEcartCase({ id: '2033-B|280', imprime: 530, journal: bl, cfg: CFG(), regles: LIASSE_IS, c }), null);
});

test('cause-case-11 : lignes d\'auxiliaires non numériques (collectif et tiers) : la cause reste écrite ; causes rangées non « explique » sur une ligne à écart → aucune cause', () => {
  const aux = journal({ balance: { '401000': b(100, 100) } });
  aux.comparaison = { ...aux.comparaison, lignes: [...aux.comparaison.lignes, { gl: 'FTIERS', appli: ['401000/FTIERS'], gl_debit: 100, gl_credit: 100, gl_solde: 0, appli_debit: 100, appli_credit: 100, appli_solde: 0, egal: true, cause: null, statut: 'a-prouver' }] };
  assert.equal(run(aux).cases['2033-B|280'].cause, 'ecarts-des-comptes');
  // ligne d'auxiliaire du grand livre seule, non soldée (hors du collectif reconstruit) : la cause reste écrite
  const aux2 = journal(); aux2.comparaison = { ...aux2.comparaison, lignes: [...aux2.comparaison.lignes, { gl: 'FTIERS', appli: [], gl_debit: 100, gl_credit: 0, gl_solde: 100, appli_debit: 0, appli_credit: 0, appli_solde: 0, egal: false, cause: null, statut: 'prouve' }] }; // inventé
  assert.equal(run(aux2).cases['2033-B|280'].cause, 'ecarts-des-comptes');
  for (const cause of ['a-prouver', 'repris-cabinet', 'solde-egal', 'an-solde-nul', 'renvoye-c2', null]) {
    const j = journal(); j.comparaison = { ...j.comparaison, lignes: j.comparaison.lignes.map((/** @type {any} */ x) => x.gl === '768000' ? { ...x, cause } : x) };
    sans(run(j));
  }
});
