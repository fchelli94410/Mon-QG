// Lot A-5a-3, correction de la 1re relecture « non » (22/12/2026). Tests écrits AVANT le code, vus en échec.
//  G1 (GRAVE) : un seul calcul des acquisitions de l'exercice. L'ancien bloc de compta/preuves/fin-annee.js (lot 25) est retiré :
//     base-fin ne porte plus d'acquisitions ni de statut « prouvee » ; chercher_base table « fin » rend les acquisitions de
//     compta/preuves/acquisitions.js rangées dans base-liasse:<an> › fin_lmnp.acquisitions (fraîcheur de la liasse), montant
//     vérifié seulement pour une acquisition « prouvee » de ce module ; acquisitions en erreur ou périmées = erreur dite, jamais 0.
//  G2 (GRAVE) : étape des écarts ou de la liasse en échec (FEC absent, exception, relecture ratée) = erreur_acquisitions rendue par
//     rangerBanque (erreur_liasse transmise aussi) et comptée ÉCART bloquant par le robot « Classement » ; bb.ok === false aussi.
//  M1 : quote-part absente de la config = undefined (quote-part-non-fournie), une seule définition partagée.
//  FAIBLE : source de gérant sans jeu actif dite (gerants_sans_jeu), jamais [] en silence.
// Données inventées (aucun montant, nom ni compte réel : dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { finAnnee, VERSION_FIN } from '../compta/preuves/fin-annee.js';
import { chercherBase, rangerBanque } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { sansChiffre } from '../compta/preuves/charger.mjs';
import { configLue } from './aide-reglages-prives.js';

const req = createRequire(import.meta.url);
const IMMOS = configLue('lmnp.json').immobilisations;
const AN = Number(String(IMMOS.au).slice(0, 4));
const SOURCES_G = req('../config/intermediaires.json').sources.filter((/** @type {any} */ s) => s.faits && s.faits.bien).map((/** @type {any} */ s) => s.id);

/** dépôt en mémoire avec un FEC rangé en faits (une ligne inventée) @param {{ fec?: boolean }} [o] */
async function depotAvecFec({ fec = true } = {}) {
  const d = depotMemoire([]); const faits = creerFaits(stockageMemoire()); /** @type {any} */ (d).faits = faits;
  if (fec) {
    const sha = 'c'.repeat(64), doc = cleDoc(sha, 'fec-1');
    const f1 = cleFait({ type: 'fec', sha, position: 10, version: 'fec-1' });
    const v = { journal_fec: 'OD', date: `${AN}-12-31`, compte_fec: '681120', reference: null, libelle_imprime: 'DOT', montant: 100, sens_fec: 'D', champs: { ecriture_num: '1', piece_date: null, debit: 100, credit: 0 }, texte_sha: sha }; // inventé
    const jeuV = { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: 1, totaux: {}, docs_sans_fait: 0 };
    const jeu = cleJeu('fec', AN, jeuV);
    await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }],
      [f1, v], [jeu, jeuV], [cleFin('fec', AN, new Date(`${AN}-12-31T10:00:00Z`)), { jeu, version_code: 'fec-1', lignes: 1 }]]);
  }
  return d;
}
// une ligne de banque classée en immobilisation (inventée) : le nouveau module la liste « à prouver » (banque-non-reliee)
const LIGNES = [{ id: 'b1', compte: 'banque1', date: `${AN}-03-03`, montant: -5000, libelle: 'ZORGLUB MEUBLE', regle: 'r', type: 'lmnp', pcg: '218400' }]; // inventé
const ranger = (/** @type {any} */ d) => rangerBanque({ an: AN, lignes: LIGNES }, { depot: d, porte: async () => {}, maintenant: () => `${AN}-12-20T10:00:00.000Z` });

test('A5a3b-G1-1 : finAnnee ne calcule plus aucune acquisition ni aucun « prouvee » (une seule source : acquisitions.js)', () => {
  const I = { au: `${AN}-12-31`, total: { dotation: 0 }, sousTotaux: {}, terrains: [], lignes: [
    { numero: 'A1', compte: '218999', bien: 'b1', nature: 'mobilier', debut: `${AN}-04-08`, designation: 'Zorglub plaque', valeur: 412.3, duree: 5, amortDebut: 0, dotation: 0, amortFin: 0 }] }; // inventé
  // entrées qui prouvaient l'acquisition avec l'ancien bloc (pièce au montant, vendeur dans la désignation, paiement relié)
  const r = /** @type {any} */ (finAnnee(/** @type {any} */ ({ an: AN, immos: I, fec: [], journauxOuverture: [],
    pieces: [{ cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'Zorglub', date: `${AN}-04-08`, montant: 41230, montant_verifie: true, bien: 'b1' }], // inventé
    liens: [{ piece: 'p1', ligne: 'L1' }], biens: [] })));
  assert.equal(VERSION_FIN, 'fin-2', 'version changée : un base-fin rangé par fin-1 (acquisitions « prouvee ») n\'est plus rendu');
  assert.equal(r.version, VERSION_FIN);
  assert.equal(r.acquisitions, undefined, 'aucune acquisition calculée dans finAnnee');
  assert.equal(r.compte.acquisitions, undefined);
  assert.doesNotMatch(JSON.stringify(r), /prouvee/);
  assert.match(String(r.acquisitions_source), /acquisitions\.js/);
  const src = readFileSync('compta/preuves/fin-annee.js', 'utf8');
  assert.doesNotMatch(src, /'prouvee'|"prouvee"/, 'aucun statut « prouvee » produit hors de acquisitions.js');
});

test('A5a3b-G1-2 : bout en bout : base-fin sans acquisitions ; chercher_base « fin » rend celles de fin_lmnp (même clés, même statuts)', async () => {
  const d = await depotAvecFec();
  const r = /** @type {any} */ (await ranger(d));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.fin.acquisitions, undefined, 'compte de base-fin sans acquisitions');
  const f = d.etat.get(`base-fin:${AN}`);
  assert.equal(f.version, VERSION_FIN); assert.equal(f.acquisitions, undefined);
  assert.doesNotMatch(JSON.stringify(f), /prouvee/);
  const fa = d.etat.get(`base-liasse:${AN}`).fin_lmnp.acquisitions;
  assert.ok(Array.isArray(fa.acquisitions) && fa.acquisitions.length > 0, JSON.stringify(fa).slice(0, 200));
  const c = /** @type {any} */ (await chercherBase({ table: 'fin', an: AN }, { depot: d }));
  assert.ok(!c.erreur, c.erreur);
  assert.equal(c.nombre, fa.acquisitions.length);
  assert.deepEqual(c.lignes.map((/** @type {any} */ x) => [x.cle, x.statut]), fa.acquisitions.map((/** @type {any} */ x) => [x.cle, x.statut]));
  for (const x of c.lignes) assert.equal(x.montant_verifie, x.statut === 'prouvee');
  assert.equal(c.somme_centimes, 0, 'rien de prouvé : somme vérifiée nulle, le reste en somme non vérifiée');
  assert.equal(c.version_acquisitions, fa.version);
  assert.deepEqual(c.raisons_acquisitions, fa.raisons);
  assert.equal(c.dotations_jours.version, 'dotations-4'); // lot A28a : rendues avec la fin d'année
  assert.equal(c.compte_fin.egales, IMMOS.lignes.length, 'dotations toujours rendues par base-fin');
  // filtre par statut : aucune « prouvee » ici
  assert.equal((/** @type {any} */ (await chercherBase({ table: 'fin', an: AN, statut: 'prouvee' }, { depot: d }))).nombre, 0);
});

test('A5a3b-G1-3 : acquisitions périmées, en erreur ou absentes : erreur dite, jamais une liste vide', async () => {
  const d = await depotAvecFec();
  await ranger(d);
  const l = d.etat.get(`base-liasse:${AN}`);
  d.etat.set(`base-liasse:${AN}`, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: 'autre' } });
  assert.match(String((/** @type {any} */ (await chercherBase({ table: 'fin', an: AN }, { depot: d }))).erreur), /acquisitions/);
  d.etat.set(`base-liasse:${AN}`, { ...l, fin_lmnp: { ...l.fin_lmnp, acquisitions: { erreur: 'contrôle bloquant des acquisitions : 1 manquement(s)' } } });
  assert.match(String((/** @type {any} */ (await chercherBase({ table: 'fin', an: AN }, { depot: d }))).erreur), /acquisitions/);
  d.etat.delete(`base-liasse:${AN}`);
  assert.match(String((/** @type {any} */ (await chercherBase({ table: 'fin', an: AN }, { depot: d }))).erreur), /acquisitions/);
});

test('A5a3b-G1-4 : un base-fin de l\'ancienne version (acquisitions « prouvee » du lot 25) n\'est plus rendu', async () => {
  const d = await depotAvecFec();
  await ranger(d);
  const f = d.etat.get(`base-fin:${AN}`);
  d.etat.set(`base-fin:${AN}`, { ...f, version: 'fin-1', acquisitions: [{ numero: 'A1', statut: 'prouvee', valeur: 100 }] }); // inventé
  const c = /** @type {any} */ (await chercherBase({ table: 'fin', an: AN }, { depot: d }));
  assert.ok(c.erreur);
  assert.doesNotMatch(JSON.stringify(c), /prouvee/);
});

test('A5a3b-G2-1 : bout en bout : FEC absent = erreur_acquisitions rendue par rangerBanque, ÉCART bloquant du robot', async () => {
  const { ecartsBase } = await import('../compta/faits/classement.js');
  const d = await depotAvecFec({ fec: false });
  const bb = /** @type {any} */ (await ranger(d));
  assert.equal(bb.ok, true);
  assert.ok(bb.erreur_ecarts);
  assert.ok(typeof bb.erreur_acquisitions === 'string' && bb.erreur_acquisitions.length > 0, JSON.stringify(bb));
  const e = ecartsBase(bb, sansChiffre);
  assert.ok(e.bloquants >= 1);
  assert.ok(e.textes.some((/** @type {string} */ t) => /^ÉCART acquisitions/.test(t)), e.textes.join(' | '));
});

test('A5a3b-G2-2 : bout en bout : exception dans l\'étape liasse = erreur_liasse transmise et erreur_acquisitions bloquante', async () => {
  const { ecartsBase } = await import('../compta/faits/classement.js');
  const d = await depotAvecFec();
  const lire = d.etatLire.bind(d);
  d.etatLire = async (/** @type {string} */ k) => { if (k.startsWith('base-juge-liasse:')) throw new Error('panne de lecture 123456'); return lire(k); };
  const bb = /** @type {any} */ (await ranger(d));
  assert.equal(bb.ok, true);
  assert.match(String(bb.erreur_liasse), /panne/);
  assert.ok(bb.erreur_acquisitions, JSON.stringify(bb));
  const e = ecartsBase(bb, sansChiffre);
  assert.ok(e.bloquants >= 1);
  for (const t of e.textes) assert.doesNotMatch(t, /\d{5,}/, 'aucun chiffre long dans le journal public');
});

test('A5a3b-G2-3 : liasse non relue après écriture = acquisitions non rangées, bloquant', async () => {
  const { ecartsBase } = await import('../compta/faits/classement.js');
  const d = await depotAvecFec();
  const ecrire = d.etatEcrire.bind(d);
  d.etatEcrire = async (/** @type {string} */ k, /** @type {any} */ v) => { if (k.startsWith('base-liasse:')) return; return ecrire(k, v); };
  const bb = /** @type {any} */ (await ranger(d));
  assert.ok(bb.erreur_liasse);
  assert.ok(bb.erreur_acquisitions);
  assert.ok(ecartsBase(bb, sansChiffre).bloquants >= 1);
});

test('A5a3b-G2-4 : robot : base non rangée (ok false, réponse absente) = ÉCART bloquant ; tout calculé et contrôlé = 0', async () => {
  const { ecartsBase } = await import('../compta/faits/classement.js');
  for (const bb of [{ ok: false, erreur: 'banque rangée, liens ou verdicts non calculés : x' }, null, undefined, {}]) {
    const e = ecartsBase(bb, sansChiffre);
    assert.equal(e.bloquants, 1, JSON.stringify(bb));
    assert.match(e.textes[0], /^ÉCART/);
  }
  const d = await depotAvecFec();
  const bb = /** @type {any} */ (await ranger(d));
  assert.equal(bb.erreur_acquisitions, undefined, JSON.stringify(bb).slice(0, 300));
  assert.equal(ecartsBase(bb, sansChiffre).bloquants, 0);
  const c = readFileSync('compta/preuves/classement.mjs', 'utf8');
  assert.match(c, /ecartsBase\(bb, sansChiffre\)/, 'le robot compte ses écarts par ecartsBase');
  assert.doesNotMatch(c, /if \(bb\.erreur_acquisitions\)/, 'un seul endroit');
});

test('A5a3b-G2-5 : erreurAcquisitions : fin_lmnp absent = message (plus jamais « dit ailleurs »)', async () => {
  const { erreurAcquisitions } = await import('../compta/preuves/fin-lmnp.js');
  for (const f of [null, undefined]) {
    const t = erreurAcquisitions(f);
    assert.ok(typeof t === 'string' && t.length > 0);
  }
  assert.doesNotMatch(readFileSync('compta/preuves/fin-lmnp.js', 'utf8'), /dite ailleurs/);
});

test('A5a3b-M1 : quote-part : une seule définition ; absente de la config = undefined (quote-part-non-fournie), jamais []', async () => {
  const { quotePartDe, QUOTE_PART_A_PROUVER, biensAQuotePart } = await import('../compta/preuves/config-lmnp.js');
  assert.equal(quotePartDe({}), undefined);
  assert.equal(quotePartDe({ piecesBiens: {} }), undefined);
  assert.equal(quotePartDe(null), undefined);
  assert.deepEqual(quotePartDe({ piecesBiens: { quotePartAProuver: ['Zz'] } }), ['Zz']);
  assert.deepEqual(QUOTE_PART_A_PROUVER, req('../config/intermediaires.json').piecesBiens.quotePartAProuver);
  const B = [{ id: 'b1', nom: 'Bourgxyz', nomCourt: 'Bxy' }, { id: 'b2', nom: 'Villeqrs', nomCourt: 'Vqr' }]; // inventé
  assert.deepEqual(biensAQuotePart(B, ['Vqr']), ['b2']);
  assert.deepEqual(biensAQuotePart(B, undefined), ['b1', 'b2'], 'liste absente : tout bien à prouver (prudence), jamais aucun');
  const { acquisitionsLmnp } = await import('../compta/preuves/acquisitions.js');
  // une acquisition au moins (FEC inventé des tests d'acquisitions) : la raison est portée par chaque ligne
  const { fec: fecA, biens: biensA } = await import('./aide-acquisitions.js');
  const rq = acquisitionsLmnp({ an: 2025, fec: fecA, journauxOuverture: ['AN'], biens: biensA, quotePart: quotePartDe({}) });
  assert.ok(rq.acquisitions.length > 0 && rq.acquisitions.every((/** @type {any} */ x) => x.raisons.includes('quote-part-non-fournie')));
  for (const f of ['compta/preuves/fin-lmnp.js', 'api/_compta_base.js']) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /quotePartAProuver \|\| \[\]/, `${f} : jamais une liste vide par défaut`);
    assert.match(s, /from '(\.\.\/compta\/preuves|\.)\/config-lmnp\.js'/, `${f} : définition partagée`);
  }
});

test('A5a3b-FAIBLE-1 : source de gérant sans jeu actif dite dans les acquisitions, jamais [] en silence', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const fx = { jeuActif: async () => null, faitsDuDoc: async () => [] };
  const f = /** @type {any} */ (await finLmnpBase({ fx, an: AN, fec: [], lignes: [], pieces: [], liens: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {} }));
  assert.ok(!f.acquisitions.erreur, f.acquisitions.erreur);
  assert.deepEqual(f.acquisitions.gerants_sans_jeu, SOURCES_G);
  assert.ok(f.acquisitions.raisons.includes('comptes-rendus-incomplets'));
});

test('A5a3b-FAIBLE-2 : api/_compta_base.js ≤ 700 lignes, ligne de fin_lmnp allégée', () => {
  const b = readFileSync('api/_compta_base.js', 'utf8').split('\n');
  assert.ok(b.length <= 700, `${b.length} lignes`);
  for (const l of b.filter((x) => /fin_lmnp|finLmnp/.test(x))) assert.ok(l.length <= 220, `ligne trop chargée (${l.length}) : ${l.slice(0, 80)}`);
  for (const f of ['api/_compta_fin_table.js', 'compta/preuves/fin-lmnp.js', 'compta/preuves/config-lmnp.js', 'compta/faits/classement.js']) assert.ok(readFileSync(f, 'utf8').split('\n').length <= 700, f);
});
