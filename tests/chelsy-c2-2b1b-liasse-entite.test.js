// Lot C2-2b1b : statuts R1 des cases de la liasse calculées depuis le journal de l'appli (plan-c2-2b1b.md v2 relu « pro »).
// Journal et plaquette inventés (montants inventés, en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { casesEntite, VERSION_LIASSE_ENTITE, STATUTS_R1, ATTEND_IS } from '../compta/faits/liasse-entite.js';
import { centimesIS } from '../api/_liasse_is.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const req = createRequire(import.meta.url);
const DEP = req('../config/liasse-dependances.json');
const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
/** journal inventé : capital 1 000, prestations 900, loyer 300, banque 1 600 (euros) */
const journal = (/** @type {any} */ o = {}) => ({
  balance: { '101300': b(0, 100000), '512000': b(190000, 30000), '706000': b(0, 90000), '613200': b(30000, 0), ...(o.balance || {}) },
  statuts: o.statuts || [],
  controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }], ...(o.controles || {}) },
});
/** plaquette inventée : valeurs (euros) imprimées, toute autre case vide ancrée */
function plaquette(/** @type {Record<string, number>} */ v, /** @type {Record<string, any>} */ autre = {}) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases: { ...cases, ...autre }, a_prouver: [] };
}
const BON = { '2033-A|084': 1600, '2033-A|120': 1000, '2033-B|218': 900, '2033-B|242': 300, '2033-B|232': 900, '2033-B|264': 300, '2033-B|270': 600 }; // inventé
const run = (/** @type {any} */ j = journal(), /** @type {any} */ l = plaquette(BON), cfg = CFG) => casesEntite({ an: AN, cfg, journal: j, liasse: l, regles: LIASSE_IS });

test('C2-2b1b-1 : tout prouvé et égal = juste ; case sans compte imprimée 0 = juste à 0 ; liste fermée ; juge à vérifier', () => {
  const r = run();
  assert.equal(r.version, VERSION_LIASSE_ENTITE);
  assert.equal(Object.keys(r.cases).length, LIASSE_CASES.cases.length);
  for (const id of Object.keys(BON)) assert.equal(r.cases[id].statut, 'juste', id);
  assert.equal(r.cases['2033-A|084'].appli, 1600); // inventé
  assert.equal(r.cases['2033-A|010'].statut, 'juste'); assert.equal(r.cases['2033-A|010'].appli, 0);
  assert.ok(Object.values(r.cases).every((c) => STATUTS_R1.includes(c.statut)));
  assert.ok(Object.values(r.cases).every((c) => c.juge === 'a-verifier' && /accusé/.test(c.raison_juge)));
  assert.ok(Object.values(r.cases).every((c) => c.statut === 'juste' || (c.raison && c.raison.trim())));
  assert.equal(r.compteur.justes, Object.values(r.cases).filter((c) => c.statut === 'juste').length);
  assert.deepEqual(r.compteur.hors_liste, []);
});

test('C2-2b1b-2 : cases qui attendent l\'IS toujours à prouver ; cases sans règle, cadre B, C, D, E, 2065 à prouver sans valeur', () => {
  const r = run();
  for (const id of ATTEND_IS) { assert.equal(r.cases[id].statut, 'a-prouver', id); assert.match(r.cases[id].raison, /IS/); }
  for (const id of ['2033-A|131', '2033-B|312', // 2033-B 209, 2033-A 094 : zéro prouvé (lot C2-2c3)
     '2033-C|490', '2033-D|870', '2033-E|376', '2065|C1-deficit']) {
    const c = r.cases[id]; if (!c) continue;
    assert.equal(c.statut, 'a-prouver', id); assert.equal(c.appli, null, id);
  }
});

test('C2-2b1b-3 : compte à prouver (même soldé) → sa case et ses totaux ; statut du journal sur un compte absent → sa case', () => {
  const r = run(journal({ balance: { '613200': b(30000, 0, 'a-prouver') } }));
  assert.equal(r.cases['2033-B|242'].statut, 'a-prouver');
  assert.equal(r.cases['2033-B|264'].statut, 'a-prouver');
  assert.equal(r.cases['2033-B|270'].statut, 'a-prouver');
  assert.equal(r.cases['2033-B|218'].statut, 'juste');
  const nul = run(journal({ balance: { '401000': b(5000, 5000, 'a-prouver') } }));
  assert.equal(nul.cases['2033-A|072'].statut, 'a-prouver');
  assert.equal(nul.cases['2033-A|166'].statut, 'a-prouver');
  assert.equal(nul.cases['2033-A|084'].statut, 'juste');
  const sci = run(journal({ statuts: [{ quoi: 'quote-part', statut: 'a-prouver', raison: 'PV absent', comptes: ['761000'] }] }));
  assert.equal(sci.cases['2033-B|280'].statut, 'a-prouver');
  assert.match(sci.cases['2033-B|280'].raison, /PV absent/);
  assert.equal(sci.cases['2033-B|280'].appli, null);
  const ligne = run(journal({ controles: { a_prouver: [{ compte: '706000' }] } }));
  assert.equal(ligne.cases['2033-B|218'].statut, 'a-prouver');
});

test('C2-2b1b-4 : tout à prouver : statut sans comptes ou vide, contrôles faux, solde de banque manquant, compte d\'attente, compte sans case, journal absent', () => {
  const tout = (/** @type {any} */ r) => Object.values(r.cases).filter((c) => c.appli !== null || c.statut === 'juste').every((c) => c.statut === 'a-prouver');
  assert.ok(tout(run(journal({ statuts: [{ quoi: 'courus', statut: 'a-prouver', raison: 'x' }] }))));
  assert.ok(tout(run(journal({ statuts: [{ quoi: 'courus', statut: 'a-prouver', raison: 'x', comptes: [] }] }))));
  assert.ok(tout(run(journal({ controles: { ok: false } }))));
  assert.ok(tout(run(journal({ controles: { soldes_banque: [] } }))));
  assert.ok(tout(run(journal({ controles: { soldes_banque: [{ compte: 'banque-x', date: `${AN}-06-30`, egal: true }] } }))));
  assert.ok(tout(run(journal({ balance: { '471000': b(1000, 0), '512000': b(190000, 31000) } }))));
  assert.ok(tout(run(journal({ balance: { '471000': b(1000, 1000, 'a-prouver') } }))));
  assert.ok(tout(run(journal({ balance: { '109999': b(0, 1000), '512000': b(191000, 30000) } }))));
  assert.ok(tout(run(journal({ balance: { '512000': b(190000, 29000) } })))); // déséquilibrée
  const sans = casesEntite({ an: AN, cfg: CFG, journal: null, liasse: plaquette(BON), regles: LIASSE_IS });
  assert.ok(Object.values(sans.cases).every((c) => c.statut !== 'juste'));
  assert.equal(run(journal({ statuts: [{ quoi: 'courus', statut: 'a-prouver', raison: 'x' }] })).compteur.justes, 0);
});

test('C2-2b1b-5 : classement incertain : compte et alternatives contaminés ; sans alternative = tout', () => {
  const cfg = { ...CFG, comptes_a_prouver: { '455001': 'convention non rangée' }, alternatives: { '455001': ['267000'] } };
  const r = run(journal({ balance: { '455001': b(10000, 0, 'a-prouver'), '101300': b(0, 110000) } }), plaquette(BON), cfg);
  for (const id of ['2033-A|072', '2033-A|199', '2033-A|040', '2033-A|044']) assert.equal(r.cases[id].statut, 'a-prouver', id);
  const absent = run(journal(), plaquette(BON), cfg);
  for (const id of ['2033-A|173', '2033-A|040']) assert.equal(absent.cases[id].statut, 'a-prouver', id);
  assert.equal(absent.cases['2033-A|084'].statut, 'juste');
  const sansAlt = run(journal(), plaquette(BON), { ...cfg, alternatives: {} });
  assert.equal(sansAlt.cases['2033-A|084'].statut, 'a-prouver');
});

test('C2-2b1b-6 : plaquette : illisible, absente, non multiple de 100 = illisible ; écart = ecart sans cause ; a_prouver recopié', () => {
  const ill = run(journal(), plaquette(BON, { '2033-A|084': { etat: 'illisible', raison: 'x' } }));
  assert.equal(ill.cases['2033-A|084'].statut, 'illisible'); assert.equal(ill.cases['2033-A|084'].appli, 1600); // inventé
  const frac = run(journal(), plaquette(BON, { '2033-A|084': { etat: 'imprime', centimes: 160050 } })); // inventé
  assert.equal(frac.cases['2033-A|084'].statut, 'illisible');
  const abs = casesEntite({ an: AN, cfg: CFG, journal: journal(), liasse: null, regles: LIASSE_IS });
  assert.equal(abs.cases['2033-A|084'].statut, 'illisible');
  const ec = run(journal(), plaquette({ ...BON, '2033-A|084': 1601 })); // inventé
  assert.equal(ec.cases['2033-A|084'].statut, 'ecart');
  assert.match(ec.cases['2033-A|084'].raison, /1600.*1601|1601.*1600/);
  assert.equal(ec.cases['2033-A|084'].cause, null);
  // lot C2-2d1 : les cases 2033-E de la valeur ajoutée (charges du journal inventé, plaquette à 0) sont aussi des écarts sans cause
  assert.equal(ec.compteur.sans_cause, Object.values(ec.cases).filter((x) => x.statut === 'ecart').length);
  assert.deepEqual(Object.keys(ec.cases).filter((k) => ec.cases[k].statut === 'ecart' && !k.startsWith('2033-E|')), ['2033-A|084']);
  const ap = run(journal(), { ...plaquette(BON), a_prouver: ['formulaire 2065 : page introuvable'] });
  assert.deepEqual(ap.a_prouver_plaquette, ['formulaire 2065 : page introuvable']);
});

test('C2-2b1b-7 : graphe des dépendances = formules de centimesIS ; demi-euro arrondi loin de zéro', () => {
  /** @type {Record<string, any>} */ const comptes = {};
  let n = 0;
  for (const r of [...LIASSE_IS.bilan, ...LIASSE_IS.resultat]) { n += 1; comptes[`${r.p[0]}${String(n).padStart(4, '0')}`.slice(0, 8)] = { lib: '', debit: r.sens === 'P' ? 0 : 1000 + n, credit: r.sens === 'P' ? 1000 + n : 0 }; }
  const c = centimesIS(comptes, LIASSE_IS);
  const val = (/** @type {string} */ id) => { const [f, k] = id.split('|'); return (f === '2033-A' ? c.A[k] : c.B[k]) || 0; };
  for (const [id, d] of Object.entries(DEP.totaux)) {
    const d2 = /** @type {any} */ (d);
    let s = (d2.plus || []).reduce((t, /** @type {string} */ x) => t + val(x), 0) - (d2.moins || []).reduce((t, /** @type {string} */ x) => t + val(x), 0);
    if (d2.comptes) s += c.bilan[id.split('|')[1]] || 0;
    assert.equal(val(id), s, id);
  }
  const neg = run(journal({ balance: { '706000': b(0, 90050), '512000': b(190050, 30000) } }), plaquette({ ...BON, '2033-B|218': 901, '2033-A|084': 1601, '2033-B|232': 901, '2033-B|270': 601 })); // inventé
  assert.equal(neg.cases['2033-B|218'].appli, 901);
  assert.equal(neg.cases['2033-B|218'].statut, 'juste');
});

test('C2-2b1b-8 (relecture plan, FAIBLE) : compte incertain sans alternative → tout à prouver ; avec alternative absente de la balance → ses cases', () => {
  const sans = run(journal(), plaquette(BON), { ...CFG, comptes_a_prouver: { '613200': 'nature à prouver' }, alternatives: {} });
  assert.equal(sans.cases['2033-B|218'].statut, 'a-prouver'); assert.match(sans.cases['2033-B|218'].raison, /sans alternative/);
  const avec = run(journal(), plaquette(BON), { ...CFG, comptes_a_prouver: { '455001': 'nature à prouver' }, alternatives: { '455001': ['267000'] } });
  assert.equal(avec.cases['2033-A|040'].statut, 'a-prouver'); // case de l'alternative
  assert.equal(avec.cases['2033-A|040'].appli, null); // aucun compte ne contribue
  assert.equal(avec.cases['2033-A|072'].statut, 'a-prouver'); // case du compte lui-même, absent de la balance
  assert.equal(avec.cases['2033-B|218'].statut, 'juste');
});

test('C2-2b1b-9 (relecture plan, FAIBLE) : réserves de la plaquette recopiées ; écart sans cause compté ; journal absent sans plantage', () => {
  const l = plaquette({ ...BON, '2033-B|218': 901 }); l.a_prouver = ['2065 : valeur non sourcée'];
  const r = run(journal(), l);
  assert.deepEqual(r.a_prouver_plaquette, ['2065 : valeur non sourcée']);
  assert.equal(r.cases['2033-B|218'].statut, 'ecart'); assert.equal(r.cases['2033-B|218'].cause, null);
  assert.ok(r.compteur.sans_cause >= 1);
  const vide = run(null);
  assert.ok(Object.values(vide.cases).every((c) => c.statut === 'a-prouver'));
  assert.ok(vide.causes_globales.some((x) => /journal/.test(x)));
});

test('C2-2b1b-10 (relecture code) : chaque cause globale est écrite ; solde au 31/12 non égal ; liste des cases d\'IS fixée par le test', () => {
  const cause = (/** @type {any} */ r, /** @type {RegExp} */ re) => assert.ok(r.causes_globales.some((/** @type {string} */ x) => re.test(x)), `${re} dans ${JSON.stringify(r.causes_globales)}`);
  assert.deepEqual(run().causes_globales, []);
  cause(run(journal({ controles: { soldes_banque: [{ compte: 'banque-x', date: `${AN}-12-31`, egal: false }] } })), /banque-x.*31\/12/);
  cause(run(journal({ controles: { ok: false } })), /contrôles du journal faux/);
  const deseq = run(journal({ balance: { '512000': b(190000, 29000) } }));
  cause(deseq, /déséquilibrée/); cause(deseq, /110 − 112 − 180/);
  cause(run(journal({ balance: { '649999': b(1000, 0), '512000': b(190000, 31000) } })), /compte sans case/);
  cause(run(journal({ balance: { '890000': b(1000, 1000) } })), /hors des classes 1 à 7/);
  cause(run(journal({ balance: { '471000': b(1000, 1000, 'a-prouver') } })), /attente 471000/);
  cause(run(journal({ statuts: [{ quoi: 'courus', statut: 'a-prouver', raison: 'x' }] })), /courus.*aucun compte cité/);
  cause(run(journal({ statuts: [{ quoi: 'hors', statut: 'a-prouver', raison: 'x', comptes: ['890000'] }] })), /hors.*comptes cités sans case/);
  cause(run(journal(), plaquette(BON), { ...CFG, comptes: {} }), /aucun compte de banque/);
  const IS = ['2033-B|306', '2033-B|310', '2033-A|136', '2033-A|142', '2033-A|180', '2033-A|072', '2033-A|096', '2033-A|110', '2033-A|172', '2033-A|176'];
  const r = run();
  for (const id of IS) assert.equal(r.cases[id].statut, 'a-prouver', id);
});

test('C2-2b1b-11 (relecture code, GRAVE) : jamais un 0 par défaut sur un total : journal absent ou composante inconnue = null', () => {
  const vide = run(null);
  for (const id of Object.keys(DEP.totaux)) if (vide.cases[id]) assert.equal(vide.cases[id].appli, null, id);
  const alt = run(journal(), plaquette(BON), { ...CFG, comptes_a_prouver: { '455001': 'x' }, alternatives: { '455001': ['267000'] } });
  assert.equal(alt.cases['2033-A|040'].appli, null);
  assert.equal(alt.cases['2033-A|044'].appli, null);
  assert.equal(alt.cases['2033-A|044'].statut, 'a-prouver');
  assert.equal(run().cases['2033-A|044'].appli, 0); // total prouvé sans compte : 0 lu, pas par défaut
});

test('C2-2b1b-12 (relecture code 2) : total qui lit une case sans règle = à prouver sans valeur ; demi-euro négatif arrondi loin de zéro ; compte à prouver sans case', () => {
  const r = run();
  // 2033-A 066, 086, 094 : zéro prouvé seulement avec des à-nouveaux (lot C2-2c3 ; ce journal n'en a pas) ; 152 de la 2033-E lit 128, jamais calculée
  for (const id of ['2033-A|066', '2033-A|086', '2033-A|094']) { assert.equal(r.cases[id].statut, 'a-prouver', id); assert.match(r.cases[id].raison, /à-nouveaux absents/, id); }
  for (const id of ['2033-A|098', '2033-A|112', '2033-E|152']) { assert.equal(r.cases[id].statut, 'a-prouver', id); assert.equal(r.cases[id].appli, null, id); assert.match(r.cases[id].raison, /dépend de/); }
  // charge 1 200,50 contre produit 900 : résultat −300,50 → −301 (Math.round donnerait −300) // inventé
  const neg = run(journal({ balance: { '613200': b(120050, 0), '512000': b(190000, 120050) } }), plaquette({ ...BON, '2033-B|270': -301 }));
  assert.equal(neg.cases['2033-B|270'].appli, -301); // inventé
  assert.equal(neg.cases['2033-B|270'].statut, 'juste');
  const r2 = run(journal({ balance: { '109000': b(1000, 1000, 'a-prouver') } }));
  assert.ok(r2.causes_globales.some((/** @type {string} */ x) => /109000.*sans case/.test(x)));
});

test('chelsy-rf-formules : casesEntite calcule le résultat fiscal (352 à prouver, raison qui nomme son entrée, null si une entrée l\'est)', () => {
  const r = run();
  const c = r.cases['2033-B|352'];
  assert.equal(c.statut, 'a-prouver'); assert.equal(c.appli, null);
  assert.match(c.raison, /dépend de 2033-B\|312 à prouver/);
  assert.match(r.cases['2033-B|312'].raison, /dépend de 2033-B\|310 à prouver/);
});
