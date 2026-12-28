// Lot C2-2b3b-2 : montant des cases 2033-B 330 / 350 = somme des lignes des corrections fiscales (plan
// refaire-zero/chelsy/plan-c2-2b3b2.md v2 relu « pro »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { rangerLiasseEntite, chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { LIASSE_IS } from '../api/_config.js';

const AN = 2029;
const SCIC = { produit: '761000', charge: '655000', liste: [{ id: 'a', compte_courant: '455010' }] };
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, od: { sci: SCIC } };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const JOURNAL = { balance: { '101300': b(0, 100000), '512000': b(100000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
const L = (/** @type {string} */ motif, /** @type {any} */ k, /** @type {any} */ c) => ({ motif, case: k, centimes: c, raison: 'r' });
const cases = (/** @type {any[]} */ lignes, /** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: null, regles: LIASSE_IS, corrections: { lignes }, ...o }).cases;
// plaquette inventée : cases imprimées
const plaq = (/** @type {Record<string, any>} */ v) => ({ cases: Object.fromEntries(Object.entries(v).map(([k, c]) => [`2033-B|${k}`, { etat: 'imprime', centimes: c }])), a_prouver: [] });

test('C2-2b3b2-1 : lignes chiffrées : appli = somme arrondie une fois, a-prouver ; comparaison égal / écart / non comparée (à comparer)', () => {
  const ls = [L('sci-n', '330', 10050), L('don', '330', 10000), L('sci-n1', '350', 30000)];
  const c = cases(ls);
  assert.equal(c['2033-B|330'].appli, 201); assert.equal(c['2033-B|350'].appli, 300);
  for (const id of ['2033-B|330', '2033-B|350']) { assert.equal(c[id].statut, 'a-prouver'); assert.match(c[id].raison, /arrondie à l'euro une fois.*non recherchées.*plaquette non comparée/); }
  assert.match(c['2033-B|350'].raison, /698/);
  const ca = casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: plaq({ 330: 20100, 350: 29900 }), regles: LIASSE_IS, corrections: { lignes: ls } }).cases;
  assert.match(ca['2033-B|330'].raison, /égal à la plaquette \(à comparer, ne prouve rien\)/); assert.equal(ca['2033-B|330'].statut, 'a-prouver');
  assert.match(ca['2033-B|350'].raison, /appli 300 €, plaquette 299 € : écart \(à comparer\)/); assert.equal(ca['2033-B|350'].statut, 'a-prouver');
  const nm = casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: plaq({ 330: 20150 }), regles: LIASSE_IS, corrections: { lignes: ls } }).cases;
  assert.match(nm['2033-B|330'].raison, /plaquette non comparée/);
});

test('C2-2b3b2-2 : sans montant (jamais 0) : aucune ligne, ligne null, négative, de case inconnue, motif non permis ; ligne 0 sans case neutre', () => {
  const sans = (/** @type {any[]} */ ls, /** @type {string} */ id, /** @type {RegExp} */ re) => { const x = cases(ls)[id]; assert.equal(x.appli, null, id); assert.match(x.raison, re); };
  sans([L('don', '330', 100)], '2033-B|350', /aucune ligne pour la case/);
  sans([L('don', '330', null)], '2033-B|330', /ligne sans montant ou montant négatif/);
  sans([L('don', '330', -100)], '2033-B|330', /ligne sans montant ou montant négatif/);
  sans([L('don', '330', 100), L('sci-n', null, null)], '2033-B|330', /ligne de case inconnue/);
  sans([L('sci-n1', '350', 100), L('journal', null, null)], '2033-B|350', /ligne de case inconnue/);
  sans([L('autre', '330', 100), L('don', '330', 100)], '2033-B|330', /motif non permis/);
  assert.equal(cases([L('don', '330', 100), L('sci-n', null, 0)])['2033-B|330'].appli, 1);
  const g = casesEntite({ an: AN, cfg: CFG, journal: { ...JOURNAL, controles: { ...JOURNAL.controles, ok: false } }, liasse: null, regles: LIASSE_IS, corrections: { lignes: [L('don', '330', 100)] } }).cases['2033-B|330'];
  assert.equal(g.appli, 1); assert.equal(g.statut, 'a-prouver'); assert.match(g.raison, /contrôles du journal faux/);
});

test('C2-2b3b2-3 : garde du journal : journal absent ou sur un autre jeu sci (même N-1 nul) → ligne journal, cases sans montant', () => {
  const sci = { sci: [{ id: 'a', exercice: `${AN}-12-31`, ir: true, parts: 1, parts_total: 4, resultat_n: 40000, resultat_n1: 0, affectation_lue: true, rf_associe: 100, raison_rf: null }], a_prouver: [] }; // rf_associe : ligne 28 en euros (lot rf28)
  const run = (/** @type {any} */ journal, /** @type {any} */ sciCle) => correctionsFiscales({ an: AN, cfg: CFG, journal, sci, sciCle }).lignes;
  for (const [j, k, re] of [[null, 'k', /absent/], [{ sources: { sci: 'x' }, ecritures: [], statuts: [] }, 'k', /autre jeu sci/], [{ ecritures: [], statuts: [] }, 'k', /autre jeu sci/]]) {
    const ls = run(j, k);
    assert.deepEqual(ls.filter((l) => l.motif === 'journal').map((l) => [l.case, l.centimes]), [[null, null]]); assert.match(ls.find((l) => l.motif === 'journal').raison, re);
    assert.equal(cases(ls)['2033-B|330'].appli, null);
  }
  const ok = run({ sources: { sci: 'k' }, ecritures: [], statuts: [] }, 'k');
  assert.equal(ok.filter((l) => l.motif === 'journal').length, 0); assert.equal(cases(ok)['2033-B|330'].appli, 100);
  assert.deepEqual(correctionsFiscales({ an: AN, cfg: { ...CFG, od: {} }, journal: null, sci, sciCle: 'k' }).lignes, []);
  assert.equal(correctionsFiscales({ an: AN, cfg: { ...CFG, od: { don: { charge: '623800' } } }, journal: null, sci: null, sciCle: null }).lignes.filter((l) => l.motif === 'journal').length, 1);
});

test('C2-2b3b2-4 : serveur : chercher_base rend le montant de la case puis la marque périmée si le jeu sci change', async () => {
  const faits = creerFaits(stockageMemoire()), m = new Date('2026-01-02T00:00:00Z');
  const sci = { sci: [{ id: 'a', exercice: `${AN}-12-31`, ir: true, parts: 1, parts_total: 4, resultat_n: 40000, resultat_n1: 0, affectation_lue: true, rf_associe: 100, raison_rf: null }], a_prouver: [] }; // rf_associe : ligne 28 en euros (lot rf28)
  const ksci = cleJeu('sci-chelsy', AN, sci), jr = { ...JOURNAL, sources: { sci: ksci }, ecritures: [], comparaison: { lignes: [{ gl: '1013', gl_debit: 0, gl_credit: 1 }] } }, kj = cleJeu('journal-chelsy', AN, jr);
  await faits.ajouter([[ksci, sci], [cleFin('sci-chelsy', AN, m), { jeu: ksci }], [kj, jr], [cleFin('journal-chelsy', AN, m), { jeu: kj }]]);
  assert.equal((await rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') })).ok, true);
  const c = await chercherLiasseEntite(AN, 'CHELSY', {}, '330', faits);
  assert.equal(c.enPlus.a_jour, true); assert.deepEqual(c.lignes.filter((/** @type {any} */ l) => l.case === '2033-B|330').map((/** @type {any} */ l) => l.appli), [null]); // lot rf-lignes-2 : 330 porte toujours la ligne « dépenses somptuaires » sans montant
  assert.ok(c.enPlus.corrections.some((/** @type {any} */ l) => l.case === '330' && l.appli === 100)); // la ligne de la SCI garde son montant
  const sci2 = { ...sci, a_prouver: ['x'] }, k2 = cleJeu('sci-chelsy', AN, sci2);
  await faits.ajouter([[k2, sci2], [cleFin('sci-chelsy', AN, new Date('2026-01-04T00:00:00Z')), { jeu: k2 }]]);
  assert.equal((await chercherLiasseEntite(AN, 'CHELSY', {}, '330', faits)).enPlus.a_jour, false);
});
