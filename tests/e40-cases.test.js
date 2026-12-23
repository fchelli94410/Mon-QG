// Action 40 (23/12/2026, lot e40-1) : statut de chaque case de l'action 40 (compta/faits/cases40.js, jeu « cases40 »).
// « Fini quand » partiel : chaque case de la liste et chaque bloc d'économie collaborative a un statut, 0 sans statut ;
// 5NA, 5NY en attente de l'étape 29 (action 40 non cochée). Données INVENTÉES (dépôt public) : exercice 2031.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statutsCases40, jeuCases40, ATTENTE_29 } from '../compta/faits/cases40.js';
import { jugerCases40 } from '../api/_compta_faits_cases40.js';
import { rangerAvis } from '../api/_compta_faits_avis.js';
import { jugerCases40 as robot } from '../compta/preuves/avis.mjs';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2031;
const LISTE = ['1GB', '5NA', '5NY', '5GA', '5GB', '5GC', '5GD', '5GE', '5GF', '5GG', '5GH', '5GI', '5GJ', 'DSAE', 'DSEC', 'DSAA'];
const decl = (/** @type {Record<string, any>} */ cases, o = {}) => ({ lecture: { cases, fois: Object.fromEntries(Object.keys(cases).map((k) => [k, 1])), illisibles: [],
  eco: [{ raison: 'PLATEFORME A', brut: 100000, commissions: 15000, transactions: 3 }, { raison: 'PLATEFORME B', brut: 20000, commissions: 3000, transactions: 1 }, { raison: 'PLATEFORME A', brut: 5000, commissions: 500, transactions: 1 }], ...o } });
const IMPRIMEES = { '1GB': 2000000, '5NA': 900000, '5GF': 300000, DSAA: 100000, DSAE: 'X', DSEC: 3000000 };
const sb = (/** @type {string} */ reponse) => ({ cle: 'jeu:statutbic:2031:abc', valeur: { statut: { affiliation: { reponse, conditions: [] } } } });
const de = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);

test('E40-1 : chaque case de la liste et chaque bloc imprimé a un statut, 0 sans statut ; non imprimées comprises', () => {
  const r = statutsCases40(AN, { decl: decl(IMPRIMEES), statutbic: sb('oui'), connues: LISTE });
  assert.equal(r.raison, null);
  assert.equal(r.cases.length, LISTE.length + 3);
  for (const k of LISTE) assert.ok(de(r, k) && de(r, k).statut, k);
  assert.ok(r.cases.every((/** @type {any} */ x) => ['juste', 'écart', 'à prouver'].includes(x.statut)));
  assert.ok(r.cases.filter((/** @type {any} */ x) => x.statut === 'à prouver').every((/** @type {any} */ x) => x.raison && x.raison.length > 10));
  assert.match(de(r, '5GA').raison, /^non imprimée ; /);
  assert.doesNotMatch(de(r, '5GF').raison, /non imprimée/);
});

test('E40-2 : 5NA, 5NY à prouver « en attente de l\'étape 29 », même imprimées ; action 40 jamais finie', () => {
  const { jeu } = jeuCases40(AN, { decl: decl(IMPRIMEES), statutbic: sb('oui'), connues: LISTE }, new Date('2026-01-01T00:00:00Z'));
  for (const k of ATTENTE_29) { const c = jeu[1].cases.find((/** @type {any} */ x) => x.case === k); assert.equal(c.statut, 'à prouver'); assert.match(c.raison, /en attente de l'étape 29/); }
  assert.equal(jeu[1].compteurs.attente29, 2);
  assert.equal(jeu[1].action40_finie, false);
  assert.match(jeu[1].pas_finie, /5NA et 5NY/); assert.doesNotMatch(jeu[1].pas_finie, /5NZ/);
  assert.deepEqual(ATTENTE_29, ['5NA', '5NY']); // lot e40-3 : 5NZ absente des imprimés 2042 des revenus 2025
  assert.equal(jeu[1].compteurs.sans_statut, 0);
});

test('E40-3 : 5GA … 5GJ = déficit de exercice-10 … exercice-1 (5GF de 2025 = 2020), à prouver avec l\'étape 29', () => {
  const r = statutsCases40(2025, { decl: decl(IMPRIMEES), statutbic: null, connues: LISTE });
  assert.match(de(r, '5GA').raison, /déficit de 2015 /);
  assert.match(de(r, '5GF').raison, /déficit de 2020 : jugé avec l'imputation de l'étape 29/);
  assert.match(de(r, '5GJ').raison, /déficit de 2024 /);
  assert.equal(de(r, '5GF').statut, 'à prouver');
});

test('E40-4 : DSAE juste seulement si « oui » et cochée ; « oui » sans coche = écart ; « non », « à prouver », jeu absent = à prouver', () => {
  const j = (/** @type {any} */ s, cases = IMPRIMEES) => de(statutsCases40(AN, { decl: decl(cases), statutbic: s, connues: LISTE }), 'DSAE');
  assert.equal(j(sb('oui')).statut, 'juste');
  assert.equal(j(sb('oui')).preuves.statutbic, 'jeu:statutbic:2031:abc');
  const sans = { ...IMPRIMEES }; delete sans.DSAE;
  assert.equal(j(sb('oui'), sans).statut, 'écart');
  // gérant majoritaire affilié par une autre voie : « non » cochée n'est jamais un écart
  assert.equal(j(sb('non')).statut, 'à prouver');
  assert.equal(j(sb('non'), sans).statut, 'à prouver');
  assert.equal(j(sb('à prouver')).statut, 'à prouver');
  assert.match(j(null).raison, /statutbic/);
});

test('E40-5 : illisible ou imprimée deux fois passe avant tout statut (DSAE comprise)', () => {
  const d1 = decl(IMPRIMEES, { illisibles: [{ cle: 'DSAE', raison: 'x' }] });
  assert.equal(de(statutsCases40(AN, { decl: d1, statutbic: sb('oui'), connues: LISTE }), 'DSAE').raison, 'case illisible sur la déclaration déposée');
  const d2 = decl(IMPRIMEES); d2.lecture.fois.DSAE = 2;
  assert.equal(de(statutsCases40(AN, { decl: d2, statutbic: sb('oui'), connues: LISTE }), 'DSAE').raison, 'case imprimée deux fois');
});

test('E40-6 : 1GB, DSEC, DSAA à prouver avec la pièce manquante, jamais le net versé pris pour le net imposable', () => {
  const r = statutsCases40(AN, { decl: decl(IMPRIMEES), statutbic: sb('oui'), connues: LISTE });
  assert.match(de(r, '1GB').raison, /net imposable .* non lu.*net versé en banque n'est pas le net imposable.*CSG non déductible/);
  assert.match(de(r, 'DSEC').raison, /cotisations personnelles .* non prouvées/);
  assert.match(de(r, 'DSAA').raison, /soumise à cotisations.*L131-6/);
});

test('E40-7 : blocs d\'économie collaborative dans l\'ordre, homonymes à part, dits par leur rang ; rubrique ou valeur illisible signalée', () => {
  const r = statutsCases40(AN, { decl: decl(IMPRIMEES), statutbic: null, connues: LISTE });
  const eco = r.cases.filter((/** @type {any} */ x) => /^eco /.test(x.case));
  assert.deepEqual(eco.map((/** @type {any} */ x) => x.case), ['eco 1', 'eco 2', 'eco 3']);
  // lot e40-2 : sans relevés DAC7 lus (pas de jeton OneDrive), chaque bloc reste à prouver
  assert.ok(eco.every((/** @type {any} */ x) => x.statut === 'à prouver' && /DAC7\) non lu/.test(x.raison)));
  assert.ok(!JSON.stringify(eco).includes('PLATEFORME'));
  const d = decl(IMPRIMEES, { illisibles: [{ cle: 'eco_brut PLATEFORME A', raison: 'x' }] }); delete d.lecture.eco[1].commissions;
  const r2 = statutsCases40(AN, { decl: d, statutbic: null, connues: LISTE });
  assert.match(de(r2, 'eco 2').raison, /rubrique non imprimée : commissions/);
  // illisible d'un bloc nommé : tous les blocs de ce nom (les rubriques ont pu glisser de l'un à l'autre), pas les autres
  assert.match(de(r2, 'eco 1').raison, /valeur de bloc illisible \(eco_brut\)/);
  assert.match(de(r2, 'eco 3').raison, /valeur de bloc illisible/);
  const r3 = statutsCases40(AN, { decl: decl(IMPRIMEES, { illisibles: [{ cle: 'eco_brut', raison: 'x' }] }), statutbic: null, connues: LISTE });
  assert.ok(r3.cases.filter((/** @type {any} */ x) => /^eco /.test(x.case)).every((/** @type {any} */ x) => /illisible/.test(x.raison)));
});

test('E40-8 : déclaration absente = 0 sur 0 avec la raison ; liste absente = erreur', async () => {
  const { jeu } = jeuCases40(AN, { decl: null, statutbic: null, connues: LISTE }, new Date());
  assert.equal(jeu[1].compteurs.cases, 0);
  assert.match(jeu[1].a_prouver[0].raison, /pas encore rangée/);
  const r = await jugerCases40(AN, { faits: creerFaits(stockageMemoire()), perso: { papiersFiscaux: { declaration: { actions: {} } } } });
  assert.equal(r.ok, false);
  assert.match(r.erreur, /action 40 absente/);
});

test('E40-9 : jeux rangés → jeu « cases40 » écrit, 2e passage rien écrit ; robot : comptes sans montant, sorte cases40', async () => {
  const faits = creerFaits(stockageMemoire()), t = new Date('2026-01-01T00:00:00Z');
  const dv = decl(IMPRIMEES), sv = sb('oui').valeur, kd = cleJeu('declaration', AN, dv), ks = cleJeu('statutbic', AN, sv);
  await faits.ajouter([[kd, dv], [cleFin('declaration', AN, t), { jeu: kd }], [ks, sv], [cleFin('statutbic', AN, t), { jeu: ks }]]);
  const perso = { papiersFiscaux: { declaration: { actions: { 40: LISTE } } } };
  const r1 = await rangerAvis(null, AN, {}, { sorte: 'cases40', faits, perso, maintenant: new Date('2026-01-01T01:00:00Z') });
  assert.equal(r1.ok, true); assert.equal(r1.deja, false); assert.ok(r1.ecrites > 0);
  assert.equal(r1.cases, LISTE.length + 3); assert.equal(r1.justes, 1); assert.equal(r1.sansStatut, 0); assert.equal(r1.attente29, 2);
  const r2 = await jugerCases40(AN, { faits, perso, maintenant: new Date('2026-01-01T02:00:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  /** @type {string[]} */ const lignes = []; /** @type {string[]} */ const appels = [];
  const code = await robot(AN, async (/** @type {string} */ q) => { appels.push(q); return r1; }, (/** @type {string} */ l) => lignes.push(l));
  assert.equal(code, 0);
  assert.equal(appels[0], `op=avisfaits&an=${AN}&sorte=cases40`);
  assert.match(lignes[0], /^Cases de l'action 40 2031 : 19 case\(s\) dont 3 bloc\(s\) d'économie collaborative \(0 juste\(s\) ; relevés DAC7 non lus\), 1 justes, 0 écarts, 18 à prouver \(dont 2 en attente de l'étape 29\), 0 sans statut/);
  assert.doesNotMatch(lignes[0], /€|\d{4,}(?!\b)|PLATEFORME/);
  assert.equal(await robot(AN, async () => ({ ok: false, erreur: 'x' }), () => {}), 1);
});
