// Lot A-5a-3 (22/12/2026) : branchement des acquisitions de l'exercice (action 23, compta/preuves/acquisitions.js) dans la fin
// d'année LMNP (compta/preuves/fin-lmnp.js › finLmnpBase, rangée dans base-liasse:<an> › fin_lmnp), au même endroit que l'ouverture,
// les cessions et la part privée. Rien n'est deviné : complétude du FEC, des relevés et des comptes rendus jamais reçue de l'appelant
// (aucune preuve dans le code : absentes, donc « à prouver ») ; contrôle bloquant controlerAcquisitions (recalcul depuis les mêmes
// entrées) : un manquement = aucun résultat rangé, erreur rendue au robot « Classement » qui compte un ÉCART bloquant.
// Données inventées (tests/aide-acquisitions.js) : aucun montant, nom ni compte réel (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { acquisitionsLmnp, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { fec, biens, lignes, pieces, liens, forcer } from './aide-acquisitions.js';

const req = createRequire(import.meta.url);
const AN = 2025;
const SOURCE_GERANT = req('../config/intermediaires.json').sources.filter((/** @type {any} */ s) => s.faits && s.faits.bien)[0].id;
const FAIT_G = { fait: 'kg1', bien: 'by', date: `${AN}-05-02`, classe: 'depense', sens: 'debit', libelle: 'MENAGE', montant: 4200, controlee: true }; // inventé
/** faits de la base : jeu actif du gérant (lignes inventées) ; autres robots : aucun jeu @param {any} [jeuG] */
const fxDe = (jeuG = { cle: 'jeu-g-a', valeur: { lignes: [FAIT_G], a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0 } }) => ({
  /** @param {string} robot @param {number} an */
  jeuActif: async (robot, an) => (robot === SOURCE_GERANT && an === AN ? jeuG : null),
  faitsDuDoc: async () => []
});
const base = { an: AN, fec, lignes, pieces, liens, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: biens, quotePartLmnp: [] };
/** mêmes entrées que le branchement : complétude absente, lignes des gérants du jeu actif @param {any} [plus] */
const direct = (plus = {}) => acquisitionsLmnp({ an: AN, fec, journauxOuverture: ['AN'], lignes, pieces, liens, lignesGerant: [FAIT_G], biens, quotePart: [], ...plus });

test('A5a3-1 : fin_lmnp porte les acquisitions = acquisitionsLmnp sur les mêmes entrées (une seule source), complétude absente = à prouver', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const f = /** @type {any} */ (await finLmnpBase({ fx: fxDe(), ...base }));
  assert.ok(f.acquisitions, 'acquisitions rangées dans fin_lmnp');
  assert.ok(!f.acquisitions.erreur, String(f.acquisitions.erreur));
  const { controle, ...r } = f.acquisitions;
  assert.deepEqual(controle, [], 'contrôle bloquant passé');
  assert.deepEqual(r, direct());
  assert.equal(r.version, VERSION_ACQUISITIONS);
  for (const x of ['fec-non-complet', 'releves-incomplets', 'comptes-rendus-incomplets']) assert.ok(r.raisons.includes(x), x);
  assert.equal(r.compte.prouvees, 0);
  assert.ok(r.acquisitions.length > 0 && r.acquisitions.every((/** @type {any} */ a) => a.statut === 'a-prouver'));
  // l'ouverture, les cessions et la part privée restent
  assert.ok(f.ouverture && f.cessions && f.part_privee);
});

test('A5a3-2 : la complétude et les faits des gérants ne sont jamais reçus de l\'appelant', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const f = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ fx: fxDe(), ...base, fecComplet: true, relevesCompletsJusquau: `${AN + 1}-12-31`,
    comptesRendusCompletsJusquau: `${AN + 1}-12-31`, lignesGerant: [] })));
  for (const x of ['fec-non-complet', 'releves-incomplets', 'comptes-rendus-incomplets']) assert.ok(f.acquisitions.raisons.includes(x), x);
  const { controle: _c, ...r } = f.acquisitions;
  assert.deepEqual(r, direct(), 'lignes des gérants lues dans le jeu actif, pas celles de l\'appelant');
});

test('A5a3-3 : contrôle bloquant : un résultat différent du recalcul n\'est jamais rangé (erreur + manquements), le robot le voit', async () => {
  const { acquisitionsControlees, erreurAcquisitions } = await import('../compta/preuves/fin-lmnp.js');
  const e = { an: AN, fec, journauxOuverture: ['AN'], lignes, pieces, liens, lignesGerant: [FAIT_G], biens, quotePart: [] };
  const ok = acquisitionsControlees(e);
  assert.deepEqual(ok.controle, []);
  // calcul falsifié : une acquisition forcée « prouvee »
  const faux = acquisitionsControlees(e, { calculer: (/** @type {any} */ x) => forcer(acquisitionsLmnp(x), 'f1', {}) });
  assert.ok(typeof faux.erreur === 'string' && faux.erreur.length > 0);
  assert.ok(Array.isArray(faux.manquements) && faux.manquements.length > 0);
  assert.equal(faux.acquisitions, undefined, 'rien n\'est rangé ni affiché'); assert.equal(faux.compte, undefined);
  // calcul en panne : erreur, jamais une exception
  const panne = acquisitionsControlees(e, { calculer: () => { throw new Error('panne'); } });
  assert.match(panne.erreur, /panne/); assert.equal(panne.acquisitions, undefined);
  // message au robot : texte sans chiffre de montant ; null seulement si les acquisitions sont calculées et contrôlées
  assert.equal(erreurAcquisitions({ acquisitions: ok }), null);
  assert.equal(erreurAcquisitions(null), null, 'liasse non calculée : déjà dit ailleurs');
  for (const f of [{ acquisitions: faux }, { acquisitions: panne }, { erreur: 'calcul en panne' }, {}, { acquisitions: { ...ok, controle: undefined } }]) {
    const t = erreurAcquisitions(f);
    assert.ok(typeof t === 'string' && t.length > 0, JSON.stringify(f).slice(0, 80));
    assert.ok(!/\d{3,}/.test(/** @type {string} */ (t)), 'aucun montant dans le message');
  }
});

test('A5a3-4 : faits d\'un gérant illisibles = acquisitions non calculées (erreur), jamais des lignes manquantes en silence', async () => {
  const { finLmnpBase, erreurAcquisitions } = await import('../compta/preuves/fin-lmnp.js');
  const fx = { jeuActif: async (/** @type {string} */ robot) => { if (robot === SOURCE_GERANT) throw new Error('panne'); return null; }, faitsDuDoc: async () => [] };
  const f = /** @type {any} */ (await finLmnpBase({ fx, ...base }));
  assert.ok(f.acquisitions.erreur); assert.equal(f.acquisitions.acquisitions, undefined);
  assert.ok(erreurAcquisitions(f));
  assert.ok(f.cessions, 'le reste de la fin d\'année reste calculé');
  // jeu sans tableau de lignes : illisible aussi
  const g = /** @type {any} */ (await finLmnpBase({ fx: fxDe({ cle: 'jeu-g-x', valeur: { lignes: 'x' } }), ...base }));
  assert.ok(g.acquisitions.erreur);
  // sans base des faits (tests, dépôt en mémoire) : aucun fait de gérant lisible = non calculé
  const h = /** @type {any} */ (await finLmnpBase({ fx: null, ...base }));
  assert.ok(h.acquisitions.erreur);
});

test('A5a3-5 : fraîcheur : version des acquisitions et jeux actifs des gérants dans les sources de fin_lmnp', async () => {
  const { finLmnpBase, signatureFinLmnp } = await import('../compta/preuves/fin-lmnp.js');
  const f = /** @type {any} */ (await finLmnpBase({ fx: fxDe(), ...base }));
  assert.ok(f.sources.versions.includes(VERSION_ACQUISITIONS));
  assert.equal(f.sources.gerants[SOURCE_GERANT], 'jeu-g-a');
  const a = await signatureFinLmnp({ fx: fxDe(), an: AN, precA: null });
  const b = await signatureFinLmnp({ fx: fxDe({ cle: 'jeu-g-b', valeur: { lignes: [] } }), an: AN, precA: null });
  assert.equal(f.sources_sha, a); assert.notEqual(a, b);
  const panne = await signatureFinLmnp({ fx: { jeuActif: async (/** @type {string} */ r) => { if (r === SOURCE_GERANT) throw new Error('x'); return null; }, faitsDuDoc: async () => [] }, an: AN, precA: null });
  assert.equal(panne, null, 'panne de lecture = périmée');
});

test('A5a3-6 : branchement : pièces et liens passés par le recalcul des liens ; erreur rendue au robot « Classement », bloquante', () => {
  const b = readFileSync('api/_compta_base.js', 'utf8');
  assert.match(b, /\.finLmnpBase\(\{ fx: faitsDe\(depot\), an, fec: fec\.lignes, lignes, pieces, liens, precA:/);
  assert.match(b, /acq = \(await import\('\.\.\/compta\/preuves\/fin-lmnp\.js'\)\)\.erreurAcquisitions\(l\.fin_lmnp\)/);
  assert.match(b, /\.\.\.\(acq \? \{ erreur_acquisitions: acq \} : \{\}\)/);
  assert.match(b, /\.\.\.\(r\.erreur_acquisitions \? \{ erreur_acquisitions: r\.erreur_acquisitions \} : \{\}\)/);
  assert.ok(b.split('\n').length <= 700, 'api/_compta_base.js ≤ 700 lignes');
  const c = readFileSync('compta/preuves/classement.mjs', 'utf8');
  assert.match(c, /if \(bb\.erreur_acquisitions\) \{ bloquants\+\+; console\.log\(`ÉCART acquisitions : \$\{sansChiffre\(bb\.erreur_acquisitions\)\}`\); \}/);
  for (const f of ['compta/preuves/fin-lmnp.js', 'compta/preuves/classement.mjs']) assert.ok(readFileSync(f, 'utf8').split('\n').length <= 700, f);
});
