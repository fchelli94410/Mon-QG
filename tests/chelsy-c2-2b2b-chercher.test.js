// Lot C2-2b2b-1 : chercher_base, table liasse, domaine = entité : cases du jeu « liasse-appli-<e> » (plan-c2-2b2b-1.md v2 relu « pro »).
// Jeux inventés ; tous les appels passent par chercherBase.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { chercherBase } from '../api/_compta_base.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';

const AN = 2025, N = LIASSE_CASES.cases.length;
const ids = LIASSE_CASES.cases.map((c) => `${c.formulaire}|${c.case}`);
const NONMONTANT = LIASSE_CASES.cases.find((c) => c.type && c.type !== 'montant');
const RJ = 'accusé de dépôt de la liasse non lu : la plaquette du cabinet reste un juge « à vérifier »';
/** contenu inventé du jeu liasse-appli : 084 juste, 218 écart, le reste à prouver */
function contenu(/** @type {string} */ kj, /** @type {string} */ kl, o = /** @type {{ version?: string, sans?: string, hors?: string }} */ ({})) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const id of ids) if (id !== o.sans) cases[id] = { appli: null, imprime: 0, statut: 'a-prouver', raison: 'x', cause: null, juge: 'a-verifier', raison_juge: RJ };
  cases['2033-A|084'] = { appli: 1600, imprime: 1600, statut: 'juste', raison: null, cause: null, juge: 'a-verifier', raison_juge: RJ }; // inventé
  cases['2033-B|218'] = { appli: 900, imprime: 901, statut: 'ecart', raison: 'écart sans cause écrite', cause: null, juge: 'a-verifier', raison_juge: RJ };
  if (o.hors) cases[o.hors] = { appli: 0, imprime: 0, statut: 'juste', raison: null, cause: null, juge: 'a-verifier', raison_juge: RJ };
  return { regle: 'r', version_code: o.version || VERSION_LIASSE_ENTITE, entite: 'CHELSY', sources: { journal: kj, liasse: kl }, controles: { equilibre: true }, causes_globales: [], cases,
    compteur: { justes: 1, total: N, par_statut: { juste: 1, 'a-prouver': N - 2, ecart: 1, 'erreur-cabinet': 0, illisible: 0 }, sans_cause: 1 }, a_prouver_plaquette: [] };
}
async function base(o = /** @type {{ appli?: boolean, version?: string, sans?: string, hors?: string, journalChange?: boolean, plaquetteChange?: boolean }} */ ({ appli: true })) {
  const faits = creerFaits(stockageMemoire());
  /** @type {[string, any][]} */ const p = [];
  const jeu = (/** @type {string} */ mot, /** @type {any} */ c, /** @type {string} */ t) => { const k = cleJeu(mot, AN, c); p.push([k, c], [cleFin(mot, AN, new Date(t)), { jeu: k }]); return k; };
  const kj = jeu('journal-chelsy', { v: 1 }, '2026-01-02T00:00:00Z'), kl = jeu('liasse-chelsy', { v: 1 }, '2026-01-02T00:00:00Z');
  if (o.appli) jeu('liasse-appli-chelsy', contenu(kj, kl, o), '2026-01-03T00:00:00Z');
  if (o.journalChange) jeu('journal-chelsy', { v: 2 }, '2026-01-04T00:00:00Z');
  if (o.plaquetteChange) jeu('liasse-chelsy', { v: 2 }, '2026-01-04T00:00:00Z');
  await faits.ajouter(p);
  return faits;
}
const depot = { etat: new Map() };
const ch = (/** @type {any} */ a, /** @type {any} */ faits) => chercherBase({ table: 'liasse', an: AN, domaine: 'chelsy', ...a }, { depot: /** @type {any} */ (depot), faits });

test('C2-2b2b-1 : lignes dans l\'ordre de la liste, champs exacts, aucune somme ; coupe sans « somme »', async () => {
  const faits = await base();
  const r = await ch({ max: N }, faits);
  assert.equal(r.nombre, N); assert.equal(r.lignes.length, N); assert.equal(r.coupe, undefined);
  assert.deepEqual(r.lignes.map((/** @type {any} */ x) => x.case), ids);
  const l = r.lignes.find((/** @type {any} */ x) => x.case === '2033-A|084');
  assert.deepEqual(Object.keys(l).sort(), ['appli', 'cabinet', 'case', 'cause', 'code', 'formulaire', 'juge', 'libelle', 'raison', 'statut', 'type_valeur', 'unite'].sort());
  assert.deepEqual([l.appli, l.cabinet, l.statut, l.type_valeur, l.unite, l.formulaire, l.code], [1600, 1600, 'juste', 'montant', 'euros arrondis', '2033-A', '084']); // inventé
  if (NONMONTANT) { const n = r.lignes.find((/** @type {any} */ x) => x.case === `${NONMONTANT.formulaire}|${NONMONTANT.case}`); assert.equal(n.type_valeur, NONMONTANT.type); assert.equal(n.unite, NONMONTANT.type); }
  assert.ok(r.lignes.every((/** @type {any} */ x) => !('montant' in x)));
  for (const k of ['somme', 'somme_centimes', 'somme_non_verifiee', 'somme_non_verifiee_centimes', 'nombre_non_verifie']) assert.equal(r[k], null, k);
  assert.match(r.montants, /euros arrondis/); assert.match(r.montants, /aucune somme/);
  assert.equal(r.a_jour, true); assert.equal(r.raison_juge, RJ); assert.deepEqual(r.ordre_statuts, ['juste', 'repris-n-1', 'a-prouver', 'ecart', 'erreur-cabinet', 'illisible']);
  const c = await ch({}, faits);
  assert.equal(c.lignes.length, 200); assert.equal(c.nombre, N); assert.ok(c.coupe && !/somme/.test(c.coupe), c.coupe);
});

test('C2-2b2b-2 : filtres statut, theme, type, q ; erreurs ; filtres ignorés', async () => {
  const faits = await base();
  assert.deepEqual((await ch({ statut: 'juste', max: N }, faits)).lignes.map((/** @type {any} */ x) => x.case), ['2033-A|084']);
  assert.deepEqual((await ch({ statut: 'ecart' }, faits)).lignes.map((/** @type {any} */ x) => x.case), ['2033-B|218']);
  assert.equal((await ch({ statut: 'a-prouver', max: N }, faits)).nombre, N - 2);
  assert.ok((await ch({ theme: '2033-B', max: N }, faits)).lignes.every((/** @type {any} */ x) => x.formulaire === '2033-B'));
  assert.deepEqual((await ch({ theme: '2033-A|084' }, faits)).lignes.map((/** @type {any} */ x) => x.case), ['2033-A|084']);
  assert.ok((await ch({ type: '2065', max: N }, faits)).lignes.every((/** @type {any} */ x) => x.formulaire === '2065'));
  assert.match((await ch({ type: 'montant' }, faits)).erreur, /formulaire/);
  assert.match((await ch({ statut: 'prouvee' }, faits)).erreur, /statut inconnu/);
  assert.ok((await ch({ q: 'écart sans cause', max: N }, faits)).lignes.some((/** @type {any} */ x) => x.case === '2033-B|218'));
  assert.deepEqual((await ch({ bien: 'x', mois: '2025-03', max: N }, faits)).filtres_ignores.sort(), ['bien', 'mois']);
});

test('C2-2b2b-3 : jeu absent, faits absents, domaine fci : rien inventé', async () => {
  const vide = await ch({}, await base({}));
  assert.equal(vide.nombre, 0); assert.match(vide.note, /aucun passage/); assert.equal(vide.somme, null); assert.equal(vide.somme_centimes, null);
  assert.match((await ch({}, null)).erreur, /pas branchée/);
  const fci = await chercherBase({ table: 'liasse', an: AN, domaine: 'fci' }, { depot: /** @type {any} */ (depot), faits: await base({ appli: true }) });
  assert.equal(fci.nombre, 0); assert.match(fci.note, /aucun passage/); assert.equal(fci.somme, null);
});

test('C2-2b2b-4 : jeu périmé (journal, plaquette, version) = a_jour false et lignes « perime »', async () => {
  for (const o of [{ appli: true, journalChange: true }, { appli: true, plaquetteChange: true }, { appli: true, version: 'liasse-entite-0' }]) {
    const r = await ch({ max: N }, await base(o));
    assert.equal(r.a_jour, false, JSON.stringify(o)); assert.match(r.note, /relancer le robot/);
    assert.ok(r.lignes.every((/** @type {any} */ x) => x.perime === true));
  }
});

test('C2-2b2b-5 : case de la liste absente du jeu ; case du jeu hors liste', async () => {
  const r = await ch({ max: N }, await base({ appli: true, sans: '2033-A|010', hors: '2033-A|999' }));
  const l = r.lignes.find((/** @type {any} */ x) => x.case === '2033-A|010');
  assert.equal(l.statut, null); assert.match(l.raison, /absente du jeu/); assert.equal(l.appli, null);
  assert.deepEqual(r.hors_liste, ['2033-A|999']);
});

test('C2-2b2b-6 : lmnp, perso et sans domaine : branche 2033-B ; statut « juste » refusé hors entité ; taille', async () => {
  for (const domaine of [undefined, 'lmnp', 'perso']) {
    const r = await chercherBase({ table: 'liasse', an: AN, ...(domaine ? { domaine } : {}), statut: 'juste' }, { depot: /** @type {any} */ (depot) });
    assert.match(r.erreur, /statut inconnu/, String(domaine));
    const s = await chercherBase({ table: 'liasse', an: AN, ...(domaine ? { domaine } : {}) }, { depot: /** @type {any} */ ({ etatLire: async () => null, etat: new Map() }) });
    assert.match(String(s.erreur), /liasse pas encore calculée/, String(domaine));
  }
  assert.ok(readFileSync(new URL('../api/_compta_base.js', import.meta.url), 'utf8').split('\n').length <= 700);
});

test('C2-2b2b-7 (relecture code) : q = tous les mots, dans n\'importe quel ordre, comme les autres tables', async () => {
  const faits = await base();
  const lib = LIASSE_CASES.cases.find((c) => `${c.formulaire}|${c.case}` === '2033-A|084').libelle;
  const mots = String(lib).split(/\s+/).filter((m) => m.length > 2);
  const a = (await ch({ q: mots.join(' '), max: N }, faits)).lignes.map((/** @type {any} */ x) => x.case);
  const b2 = (await ch({ q: [...mots].reverse().join(' '), max: N }, faits)).lignes.map((/** @type {any} */ x) => x.case);
  assert.ok(a.includes('2033-A|084')); assert.deepEqual(b2, a);
  assert.ok((await ch({ q: '2033-a 084' }, faits)).lignes.some((/** @type {any} */ x) => x.case === '2033-A|084'));
  assert.ok((await ch({ q: '2033-a|084' }, faits)).lignes.some((/** @type {any} */ x) => x.case === '2033-A|084'));
  assert.equal((await ch({ q: '2033-a motinexistant' }, faits)).nombre, 0);
});
