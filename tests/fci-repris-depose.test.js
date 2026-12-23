// Lot FCI-repris-depose-1 : avec le réglage liasse_repris, chaque case de la liasse porte à part (repris_depose) le montant imprimé de
// la plaquette du cabinet (dépôt non prouvé, jamais une preuve) ; statuts, raisons et compteur des justes inchangés. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, SOURCE_REPRIS_DEPOSE, PHRASE_REPRIS_DEPOSE, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const BASE = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
function journal(/** @type {any[]} */ ecritures, ok = true) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; if (l.statut !== 'prouve') x.statut = l.statut; }
  return { ecritures, balance, statuts: [], controles: { ok, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] };
const IMPRIME = { '2033-A|040': 70000, '2033-A|044': 70000, '2033-C|480': 70000, '2033-C|486': 70000, '2033-C|490': 70000, '2033-C|496': 70000 };
function plaquette(/** @type {Record<string, any>} */ change = {}) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = { etat: 'imprime', centimes: /** @type {any} */ (IMPRIME)[id] || 0 }; }
  for (const [id, v] of Object.entries(change)) { if (v === null) delete cases[id]; else cases[id] = v; }
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ cfg, /** @type {any} */ j, /** @type {any} */ liasse, /** @type {any} */ raisonPlaquette = null) => casesEntite({ an: AN, cfg, journal: j, liasse, regles: LIASSE_IS, raisonPlaquette });
const avec = { ...BASE, liasse_repris: true };
const sansCh = (/** @type {any} */ x) => { const { repris_depose, ...r } = x; return r; };

test('repris-0 : version de la liasse changée', () => assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-20'));

test('repris-1 : statuts, raisons, montants et compteur des justes identiques avec et sans le réglage', () => {
  for (const j of [journal([OUV]), journal([OUV], false)]) {
    const a = run(BASE, j, plaquette()), b = run(avec, j, plaquette());
    assert.equal(a.compteur.justes, b.compteur.justes);
    assert.deepEqual(a.compteur.par_statut, b.compteur.par_statut);
    for (const id of Object.keys(a.cases)) assert.deepEqual(sansCh(b.cases[id]), a.cases[id], id);
    assert.equal(Object.values(a.cases).some((x) => 'repris_depose' in x), false, 'sans réglage : aucun champ');
    assert.equal('repris_depose' in a.compteur, false);
  }
});

test('repris-2 : case à prouver (contrôles faux), juste, négatif, zéro imprimé, vide-ancre : montant lu repris, source « dépôt non prouvé »', () => {
  const liasse = plaquette({ '2033-A|040': { etat: 'imprime', centimes: 70000 }, '2033-B|310': { etat: 'imprime', centimes: -123400 }, '2033-A|050': { etat: 'vide-ancre', centimes: 0 } });
  const r = run(avec, journal([OUV], false), liasse);
  const x = r.cases['2033-A|040'];
  assert.equal(x.statut, 'a-prouver');
  assert.deepEqual(x.repris_depose, { euros: 700, source: SOURCE_REPRIS_DEPOSE, lu: 'montant imprimé' });
  assert.equal(r.cases['2033-B|310'].repris_depose.euros, -1234);
  assert.deepEqual(r.cases['2033-A|050'].repris_depose, { euros: 0, source: SOURCE_REPRIS_DEPOSE, lu: 'case vide, lue 0' });
  assert.match(SOURCE_REPRIS_DEPOSE, /dépôt non prouvé ; jamais une preuve/);
  const ok = run(avec, journal([OUV]), plaquette());
  const juste = Object.values(ok.cases).find((/** @type {any} */ c) => c.statut === 'juste' && c.imprime === 700);
  assert.ok(juste, 'une case juste existe');
  assert.equal(/** @type {any} */ (juste).repris_depose.euros, 700);
  assert.ok(Number.isInteger(ok.compteur.repris_depose) && ok.compteur.repris_depose > 0);
});

test('repris-3 : case illisible, absente, centimes non ronds, non monétaire : null avec raison, jamais 0', () => {
  const r = run(avec, journal([OUV]), plaquette({ '2033-A|040': { etat: 'illisible' }, '2033-A|044': null, '2033-A|050': { etat: 'imprime', centimes: 12345 } }));
  assert.deepEqual(r.cases['2033-A|040'].repris_depose, { euros: null, repris_raison: 'case de la plaquette illisible : non reprise' });
  assert.deepEqual(r.cases['2033-A|044'].repris_depose, { euros: null, repris_raison: 'case absente de la plaquette lue' });
  assert.equal(r.cases['2033-A|050'].repris_depose.euros, null);
  const nm = LIASSE_CASES.cases.find((c) => c.type && c.type !== 'montant');
  assert.ok(nm);
  assert.deepEqual(r.cases[`${nm.formulaire}|${nm.case}`].repris_depose, { euros: null, repris_raison: 'case non monétaire : pas de reprise' });
});

test('repris-4 : plaquette absente ou deux plaquettes : raison transmise, « plaquette non lue » par défaut', () => {
  const a = run(avec, journal([OUV]), null, ['deux plaquettes rangées pour l\'exercice']);
  assert.ok(Object.values(a.cases).every((/** @type {any} */ c) => c.repris_depose.euros === null));
  assert.equal(a.cases['2033-A|040'].repris_depose.repris_raison, 'deux plaquettes rangées pour l\'exercice');
  assert.equal(a.compteur.repris_depose, 0);
  assert.equal(run(avec, journal([OUV]), null).cases['2033-A|040'].repris_depose.repris_raison, 'plaquette non lue');
});

test('repris-5 : case hors du périmètre calculé (appli null) : reprise posée, statut inchangé', () => {
  const r = run(avec, journal([OUV]), plaquette());
  const hors = Object.entries(r.cases).find(([id, c]) => c.appli === null && c.statut === 'a-prouver' && (LIASSE_CASES.cases.find((x) => `${x.formulaire}|${x.case}` === id) || {}).type === undefined);
  assert.ok(hors, 'une case hors périmètre existe');
  assert.equal(/** @type {any} */ (hors)[1].repris_depose.source, SOURCE_REPRIS_DEPOSE);
});

function faitsDe(/** @type {any} */ valeur) {
  return { jeuActif: async (/** @type {string} */ mot) => mot.startsWith('liasse-appli-') ? { cle: 'jeu:x', valeur } : null };
}

test('repris-6 : chercher : phrase et champ seulement avec le réglage ; jeu périmé, champ absent : null avec raison', async () => {
  const r = run(avec, journal([OUV]), plaquette());
  const v = { version_code: VERSION_LIASSE_ENTITE, sources: { journal: null, liasse: null }, cases: r.cases, compteur: r.compteur };
  const sans = await chercherLiasseEntite(AN, 'ZZ', { statut: 'juste' }, '', /** @type {any} */ (faitsDe(v)), BASE);
  assert.equal('reprise' in sans.enPlus, false);
  assert.ok(sans.lignes.every((l) => !('repris_depose' in l)));
  const ok = await chercherLiasseEntite(AN, 'ZZ', { statut: 'juste' }, '', /** @type {any} */ (faitsDe(v)), avec);
  assert.equal(ok.enPlus.reprise.phrase, PHRASE_REPRIS_DEPOSE);
  assert.equal(ok.enPlus.reprise.cases_reprises, r.compteur.repris_depose);
  assert.ok(ok.lignes.length && ok.lignes.every((l) => l.repris_depose && l.repris_depose.euros !== undefined));
  const vieux = await chercherLiasseEntite(AN, 'ZZ', {}, '', /** @type {any} */ (faitsDe({ ...v, version_code: 'liasse-entite-17' })), avec);
  assert.ok(vieux.lignes.every((l) => l.repris_depose.euros === null && /jeu périmé/.test(l.repris_depose.repris_raison)));
  assert.equal(vieux.enPlus.reprise.cases_reprises, null);
  const cases = Object.fromEntries(Object.entries(r.cases).map(([id, c]) => [id, sansCh(c)]));
  const absent = await chercherLiasseEntite(AN, 'ZZ', {}, '', /** @type {any} */ (faitsDe({ ...v, cases })), avec);
  assert.ok(absent.lignes.every((l) => l.repris_depose.euros === null && /champ absent/.test(l.repris_depose.repris_raison)));
});

test('repris-7 : rangerLiasseEntite transmet la raison de la plaquette non lue (deux plaquettes)', async () => {
  const j = journal([OUV]);
  /** @type {any[]} */ let ecrit = [];
  const faits = { jeuActif: async (/** @type {string} */ mot) => mot === 'journal-zz' ? { cle: 'jeu:j', valeur: j } : mot === 'liasse-zz' ? { cle: 'jeu:l', valeur: { docs: ['a', 'b'], cases: plaquette().cases, a_prouver: ['deux plaquettes rangées pour l\'exercice'] } } : null,
    ajouter: async (/** @type {any[]} */ l) => { ecrit = l; return { ecrites: l.length }; } };
  const { rangerLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const r = await rangerLiasseEntite(AN, 'ZZ', { cfg: avec, faits: /** @type {any} */ (faits), maintenant: new Date('2030-01-01T00:00:00Z') });
  assert.equal(r.ok, true);
  const c = ecrit[0][1].cases['2033-A|040'];
  assert.deepEqual(c.repris_depose, { euros: null, repris_raison: 'deux plaquettes rangées pour l\'exercice' });
});
