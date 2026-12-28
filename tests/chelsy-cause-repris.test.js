// Lot chelsy-cause-repris-1 : cause écrite d'une case en écart dont une ligne de comparaison est « repris-n-1 » (écriture reprise des
// comptes N-1 approuvés : à-nouveau ou son extourne) ; fiche docs/lancements/LOT-chelsy-cause-repris-1.json, avis avant code MOYEN 1 à 3.
// Journal, grand livre et plaquette inventés (montants inventés, en centimes) ; aucune règle propre à une entité.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { comparer } from '../compta/faits/journal-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const RP = 'repris-n-1';
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const CAUSES = { '518000': { cause: 'explique', article: 'texte inventé § 1', od: 'courus-n1-' }, '768000': { cause: 'explique', article: 'même cause que 518000 (contrepartie)', od: 'courus-n1-' } };
const CFG = (/** @type {any} */ o = {}) => ({ comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, correspondance: { '518800': '518000' }, causes: CAUSES, ...o });
// autre entité : mêmes règles, autre banque et autre correspondance de nom (aucune branche par entité)
const CFG_AUTRE = (/** @type {any} */ o = {}) => ({ ...CFG(o), comptes: { 'banque-y': '512000' }, entite: 'AUTRE' });
const OD = (/** @type {any} */ o = {}) => ({ source: 'courus-n1-epargne', origine: 'od', lignes: [{ compte: '518800', debit: 100, credit: 0, statut: 'prouve' }, { compte: '768000', debit: 0, credit: 100, statut: 'prouve' }], ...o });
// appli : extourne N-1 de 4 € au débit du 768000 (égale des deux côtés, statut repris-n-1) + intérêts courus de 1 € (OD prouvée)
const BAL = { '101300': b(0, 100000), '512000': b(243000, 30000), '706000': b(0, 90000), '613200': b(30000, 0), '761000': b(0, 50000), '768000': b(400, 3500, RP), '518800': b(100, 0) }; // inventé
const GL = { '101300': [0, 100000], '512000': [243000, 30000], '706000': [0, 90000], '613200': [30000, 0], '761000': [0, 50000], '768000': [400, 3400] }; // inventé
const gl = (/** @type {any} */ g = GL) => ({ totaux: Object.fromEntries(Object.entries(g).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c }])) });
function journal(/** @type {any} */ o = {}) {
  const j = { balance: { ...BAL, ...(o.balance || {}) }, ecritures: o.ecritures || [OD()], auxiliaires: {}, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: o.banque || 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
  return { ...j, comparaison: comparer(j, gl(o.gl), o.cfgCmp || CFG()) };
}
function plaquette(/** @type {Record<string, number>} */ v) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
const PL = { '2033-B|280': 530 }; // inventé
const run = (/** @type {any} */ j = journal(), cfg = CFG()) => casesEntite({ an: AN, cfg, journal: j, liasse: plaquette(PL), regles: LIASSE_IS });
const ligne = (/** @type {any} */ j, /** @type {string} */ g) => j.comparaison.lignes.find((/** @type {any} */ l) => l.gl === g);
const avec = (/** @type {any} */ r, id = '2033-B|280') => { assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, 'ecarts-des-comptes', id); };
const sans = (/** @type {any} */ r, id = '2033-B|280') => { assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, null, id); assert.match(r.cases[id].raison, /écart sans cause écrite/); };
const TEXTE = 'compte 768000 : écriture reprise des comptes N-1 approuvés (à-nouveau ou son extourne), jamais prouvée';

test('cr-0 : version 25 ; le jeu inventé a bien une ligne repris-n-1 à écart, cause « explique », mouvements hors OD égaux', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-31');
  const l = ligne(journal(), '768000');
  assert.equal(l.statut, RP); assert.equal(l.cause, 'explique');
  assert.equal(l.appli_debit, l.gl_debit); assert.equal(l.appli_credit - 100, l.gl_credit); // inventé
});

test('cr-1 : cas réel : ligne repris-n-1, OD courus prouvée égale à tout l\'écart → cause écrite, raison qui dit la part reprise jamais prouvée ; montants inchangés', () => {
  const r = run();
  avec(r);
  const x = r.cases['2033-B|280'];
  assert.equal(x.appli, 531); assert.equal(x.imprime, 530); // inventé
  assert.ok(x.raison.includes(TEXTE), x.raison);
  assert.match(x.raison, /compte 768000 : écart expliqué par les écritures courus-n1-\*/);
  assert.equal(r.compteur.sans_cause, Object.values(r.cases).filter((/** @type {any} */ c) => c.statut === 'ecart' && !c.cause).length);
});

test('cr-2 : piège : ligne repris-n-1 à écart dont la cause n\'a pas d\'od → aucune cause', () => {
  const c = { ...CAUSES, '768000': { cause: 'explique', article: 'x inventé, assez long', garde_exacte: true } };
  // lecture du notaire prouvée dont la garde vaut l'écart de la ligne (gl − appli = 1 €) : seul le refus « reprise sans od » rejette le jeu
  const j = journal(); j.statuts = [{ quoi: 'frais du notaire', statut: 'prouve', raison: null, garde: 100, solde_imprime: -200 }]; // inventé
  sans(run(j, CFG({ causes: c })));
});

test('cr-3 : piège : OD prouvée qui ne couvre qu\'une partie de l\'écart → aucune cause', () => {
  const j = journal(); j.ecritures = [OD({ lignes: [{ compte: '518800', debit: 90, credit: 0, statut: 'prouve' }, { compte: '768000', debit: 0, credit: 90, statut: 'prouve' }] })]; // inventé
  sans(run(j));
});

test('cr-4 : piège : une ligne de l\'OD de la cause « a-prouver » → aucune cause, comme pour une ligne prouvée', () => {
  const j = journal(); j.ecritures = [OD({ lignes: [{ compte: '518800', debit: 100, credit: 0, statut: 'a-prouver' }, { compte: '768000', debit: 0, credit: 100, statut: 'prouve' }] })];
  sans(run(j));
});

test('cr-5 : piège : ligne « a-prouver » avec la même OD prouvée qui couvre l\'écart → toujours aucune cause', () => {
  const j = journal(); j.comparaison = { ...j.comparaison, lignes: j.comparaison.lignes.map((/** @type {any} */ l) => l.gl === '768000' ? { ...l, statut: 'a-prouver' } : l) };
  sans(run(j));
});

test('cr-6 : piège (MOYEN 1) : même solde après OD mais débit et crédit différents du grand livre → aucune cause', () => {
  // appli 768000 : 5 € au débit, 36 € au crédit ; grand livre 4 € / 34 € : même écart de 1 € après OD, mouvements différents
  sans(run(journal({ balance: { '768000': b(500, 3600, RP) } }))); // inventé
  // débit égal, crédit égal après OD, mais une jambe de l'OD au débit du compte : appli_debit − débit OD doit valoir gl_debit
  const od = OD({ lignes: [{ compte: '518800', debit: 100, credit: 0, statut: 'prouve' }, { compte: '768000', debit: 50, credit: 150, statut: 'prouve' }] }); // inventé
  sans(run(journal({ ecritures: [od], balance: { '768000': b(400, 3500, RP) } }))); // inventé
});

test('cr-7 : ligne repris-n-1 sans écart dans une case dont l\'écart vient d\'une autre ligne prouvée et expliquée → cause, ce compte cité comme repris', () => {
  const bal = { '761000': b(0, 50000, RP), '768000': b(0, 3100) }; // inventé
  const g = { ...GL, '768000': [0, 3000] }; // inventé
  const j = journal({ balance: bal, gl: g });
  assert.equal(ligne(j, '761000').statut, RP);
  const r = run(j);
  avec(r);
  assert.ok(r.cases['2033-B|280'].raison.includes('compte 761000 : écriture reprise des comptes N-1 approuvés (à-nouveau ou son extourne), jamais prouvée'));
  assert.ok(!r.cases['2033-B|280'].raison.includes('compte 768000 : écriture reprise'));
});

test('cr-8 : même jeu passé avec la config d\'une autre entité → même résultat (aucune règle propre à une entité)', () => {
  const a = run(), z = run(journal({ cfgCmp: CFG_AUTRE(), banque: 'banque-y' }), CFG_AUTRE());
  avec(z);
  assert.equal(z.cases['2033-B|280'].raison, a.cases['2033-B|280'].raison);
  sans(run(journal({ cfgCmp: CFG_AUTRE(), banque: 'banque-y', balance: { '768000': b(500, 3600, RP) } }), CFG_AUTRE())); // inventé
});

test('cr-9 : statut de ligne inconnu ou absent → aucune cause, jamais d\'exception', () => {
  for (const st of ['inconnu', undefined, null, 'repris-cabinet']) {
    const j = journal(); j.comparaison = { ...j.comparaison, lignes: j.comparaison.lignes.map((/** @type {any} */ l) => l.gl === '768000' ? { ...l, statut: st } : l) };
    sans(run(j));
  }
});

test('cr-10 : calcul relancé deux fois sur le même journal → même cause, même raison, même empreinte', () => {
  const j = journal();
  const a = run(j), z = run(j);
  assert.deepEqual(z.cases['2033-B|280'], a.cases['2033-B|280']);
  assert.equal(JSON.stringify(z), JSON.stringify(a));
});
