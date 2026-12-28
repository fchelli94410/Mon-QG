// Lot C2-2b3a : lignes des corrections fiscales des SCI (2033-B 330 / 350), plan refaire-zero/chelsy/plan-c2-2b3a.md v2 relu « pro ».
// Données inventées (SIREN, montants, ids).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { rangerLiasseEntite, chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { LIASSE_IS } from '../api/_config.js';

const DEP = createRequire(import.meta.url)('../config/liasse-dependances.json');
const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, od: { sci: { produit: '761000', charge: '655000', liste: [{ id: 'a', compte_courant: '455010' }, { id: 'b', compte_courant: '455020' }] } } };
const lu = (/** @type {any} */ o = {}) => ({ id: 'a', exercice: `${AN}-12-31`, ir: true, parts: 1, parts_total: 4, resultat_n: 40000, resultat_n1: 80000, affectation_lue: true, rf_associe: 100, raison_rf: null, ...o }); // rf_associe : ligne 28 en euros (lot rf28)
const SCI = { sci: [lu(), lu({ id: 'b', resultat_n: -20000, resultat_n1: -40000, rf_associe: -50 })], a_prouver: [] };
const od = (/** @type {string} */ id, /** @type {string} */ c, /** @type {number} */ m) => ({ source: `qp-${id}`, lignes: c === '761000' ? [{ compte: '455010', debit: m, credit: 0, raison: 'rattachement à prouver' }, { compte: c, debit: 0, credit: m, raison: 'rattachement à prouver' }] : [{ compte: c, debit: m, credit: 0, raison: 'rattachement à prouver' }, { compte: '455020', debit: 0, credit: m, raison: 'rattachement à prouver' }] });
const J = (/** @type {any} */ o = {}) => ({ sources: { sci: 'cle-sci' }, ecritures: [od('a', '761000', 20000), od('b', '655000', 10000)], statuts: [], ...o });
const run = (/** @type {any} */ o = {}) => correctionsFiscales({ an: AN, cfg: CFG, journal: J(), sci: SCI, sciCle: 'cle-sci', ...o }).lignes;
const de = (/** @type {any[]} */ ls, /** @type {string} */ sci, /** @type {string} */ motif) => ls.filter((l) => l.sci === sci && l.motif === motif);

test('C2-2b3a-1 : sens des lignes : N bénéfice 330, N perte 350, N-1 produit 350, N-1 charge 330 ; montants des pièces', () => {
  const ls = run();
  assert.deepEqual(de(ls, 'a', 'sci-n').map((l) => [l.case, l.centimes]), [['330', 10000]]);
  assert.deepEqual(de(ls, 'b', 'sci-n').map((l) => [l.case, l.centimes]), [['350', 5000]]);
  assert.deepEqual(de(ls, 'a', 'sci-n1').map((l) => [l.case, l.centimes]), [['350', 20000]]);
  assert.deepEqual(de(ls, 'b', 'sci-n1').map((l) => [l.case, l.centimes]), [['330', 10000]]);
  assert.match(de(ls, 'a', 'sci-n')[0].raison, /238 bis K-I/); assert.match(de(ls, 'a', 'sci-n1')[0].raison, /rattachement à prouver ; imposition en N-1 non contrôlée/); assert.match(de(ls, 'a', 'sci-n1')[0].raison, /PV de l'AG/);
  // tous les motifs produits sont permis par la config pour leur case
  for (const l of ls) if (l.case) assert.ok(DEP.corrections[`2033-B|${l.case}`].includes(l.motif), l.motif);
});

test('C2-2b3a-2 : quote-part N nulle = ligne 0 sans case ; résultat N-1 nul = aucune ligne N-1 (même journal absent)', () => {
  const sci = { sci: [lu({ resultat_n: 0, resultat_n1: 0, rf_associe: 0 }), lu({ id: 'b' })], a_prouver: [] };
  const ls = run({ sci, journal: null });
  assert.deepEqual(de(ls, 'a', 'sci-n').map((l) => [l.case, l.centimes]), [[null, 0]]);
  assert.equal(de(ls, 'a', 'sci-n1').length, 0);
  assert.deepEqual(de(ls, 'b', 'sci-n1').map((l) => [l.centimes, l.raison]), [[null, 'journal de l\'exercice absent']]);
  assert.equal(de(ls, 'b', 'sci-n')[0].centimes, 10000, 'journal absent : les lignes N restent chiffrées');
});

test('C2-2b3a-3 : null raisonné : SCI non IR, non lue, jeu absent, journal sur un autre jeu sci, OD absente (raison du journal), entité sans SCI', () => {
  const ls = run({ sci: { sci: [lu({ ir: false })], a_prouver: ['SCI b : n° SIRET imprimé différent'] } });
  assert.deepEqual(de(ls, 'a', 'sci-n').map((l) => [l.case, l.centimes]), [[null, null]]); assert.match(de(ls, 'a', 'sci-n')[0].raison, /2072/);
  assert.match(de(ls, 'b', 'sci-n')[0].raison, /SIRET/);
  assert.ok(run({ sci: null }).filter((l) => l.motif === 'sci-n').every((l) => l.centimes === null && /non rangés/.test(l.raison)));
  assert.ok(run({ sciCle: 'autre' }).filter((l) => l.motif === 'sci-n1').every((l) => l.centimes === null && /autre jeu sci/.test(l.raison)));
  const sans = run({ journal: J({ ecritures: [], statuts: [{ quoi: 'quote-part SCI a', statut: 'a-prouver', raison: 'affectation non lue' }] }) });
  assert.deepEqual(de(sans, 'a', 'sci-n1').map((l) => [l.centimes, l.raison]), [[null, 'affectation non lue']]);
  assert.match(de(sans, 'b', 'sci-n1')[0].raison, /non calculée/);
  assert.equal(run({ journal: J({ ecritures: [od('a', '761000', 1), od('a', '761000', 2)] }) }).filter((l) => l.sci === 'a' && l.motif === 'sci-n1')[0].centimes, null);
  assert.deepEqual(correctionsFiscales({ an: AN, cfg: { ...CFG, od: {} }, journal: J(), sci: SCI, sciCle: 'cle-sci' }).lignes, []);
});

test('C2-2b3a-3 bis : comptes d\'un autre exercice de la SCI, ou sans 2072 : aucun montant en 330 ni en 350', () => {
  for (const o of [{ exercice: `${AN - 1}-12-31` }, { ir: false }]) {
    const ls = de(run({ sci: { sci: [lu(o)], a_prouver: [] } }), 'a', 'sci-n');
    assert.deepEqual(ls.map((l) => [l.case, l.centimes]), [[null, null]], JSON.stringify(o));
  }
});

const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const JOURNAL = { balance: { '101300': b(0, 100000), '512000': b(100000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };

test('C2-2b3a-4 : cases 330 / 350 : toujours à prouver, raisons des lignes, montant = somme (2b3b-2) ; sans corrections = inchangé', () => {
  const corr = { lignes: run() };
  const r = casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: null, regles: LIASSE_IS, corrections: corr });
  for (const [id, v] of [['2033-B|330', 200], ['2033-B|350', 250]]) { const c = r.cases[id]; assert.equal(c.statut, 'a-prouver'); assert.equal(c.appli, v, id); assert.match(c.raison, /somme des lignes connues.*plaquette non comparée/); } // 2b3b-2 : lignes toutes chiffrées
  assert.match(r.cases['2033-B|330'].raison, /sci-n a :/); assert.doesNotMatch(r.cases['2033-B|330'].raison, /sci-n b :/);
  assert.deepEqual(r.corrections, corr.lignes);
  const s = casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: null, regles: LIASSE_IS });
  assert.ok(!('corrections' in s)); assert.match(s.cases['2033-B|330'].raison, /corrections fiscales \(lot 2b3\)/);
  // lot rf-lignes-1 : sans corrections, les cases du cadre B gardent leur raison hors calcul ; avec, seules les cases du cadre B changent (et le cadre C de la 2065, qui les reprend : is-cadre-c-1)
  for (const id of Object.keys(s.cases)) if (!(id in DEP.corrections) && !(id in DEP.resultat_fiscal_classement) && !id.startsWith('2065|C')) assert.deepEqual(r.cases[id], s.cases[id], id);
});

test('C2-2b3a-5 : serveur : lignes rangées dans le jeu, rendues par la recherche, périmées si le jeu sci change ; réponse du robot sans montant', async () => {
  const faits = creerFaits(stockageMemoire()), m = new Date('2026-01-02T00:00:00Z');
  const ksci = cleJeu('sci-chelsy', AN, SCI), jr = { ...JOURNAL, ...J({ sources: { sci: ksci } }) }, kj = cleJeu('journal-chelsy', AN, jr);
  await faits.ajouter([[ksci, SCI], [cleFin('sci-chelsy', AN, m), { jeu: ksci }], [kj, jr], [cleFin('journal-chelsy', AN, m), { jeu: kj }]]);
  const r = await rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') });
  assert.equal(r.ok, true); assert.ok(!JSON.stringify(r).includes('corrections'));
  const jeu = await faits.jeuActif('liasse-appli-chelsy', AN);
  assert.ok(jeu); assert.equal(jeu.valeur.sources.sci, ksci); assert.equal(jeu.valeur.corrections.filter((/** @type {any} */ l) => l.sci).length, 4); // lot rf-lignes-1 : plus les lignes du cadre B
  const c = await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits);
  assert.equal(c.enPlus.a_jour, true);
  assert.deepEqual(c.enPlus.corrections.filter((/** @type {any} */ l) => l.sci).map((/** @type {any} */ l) => [l.sci, l.motif, l.case, l.appli]), [['a', 'sci-n', '330', 100], ['a', 'sci-n1', '350', 200], ['b', 'sci-n', '350', 50], ['b', 'sci-n1', '330', 100]]);
  const S2 = { ...SCI, a_prouver: ['x'] }, k2 = cleJeu('sci-chelsy', AN, S2);
  await faits.ajouter([[k2, S2], [cleFin('sci-chelsy', AN, new Date('2026-01-04T00:00:00Z')), { jeu: k2 }]]);
  const c2 = await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits);
  assert.equal(c2.enPlus.a_jour, false); assert.ok(c2.enPlus.raisons_perime.some((/** @type {string} */ x) => /SCI/.test(x))); assert.ok(c2.enPlus.corrections.every((/** @type {any} */ l) => l.perime));
});
