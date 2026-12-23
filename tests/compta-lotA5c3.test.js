// Lot A5c3 (22/12/2026) : affiliation sociale du loueur, deux conditions reliées par « ou » (CSS art. L611-1, 6°, version du 16/12/2020).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { affiliationLoueur, passageSurSeuil, statutLoueur } from '../compta/faits/statut-bic.js';
import { jugerStatut } from '../api/_compta_faits_statut.js';

const S = 2300000, json = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));

test('affiliation : clientèle de passage OU loueur professionnel ; « non » seulement si les deux sont écartées', () => {
  const r = (/** @type {boolean | null} */ p, /** @type {string} */ s) => affiliationLoueur(p, s);
  assert.deepEqual(r(true, 'LMP'), { reponse: 'oui', conditions: ['clientèle de passage', 'loueur professionnel'] });
  assert.deepEqual(r(true, 'LMNP'), { reponse: 'oui', conditions: ['clientèle de passage'] });
  assert.deepEqual(r(true, 'à prouver'), { reponse: 'oui', conditions: ['clientèle de passage'] });
  for (const p of [false, null]) assert.deepEqual(r(p, 'LMP'), { reponse: 'oui', conditions: ['loueur professionnel'] });
  assert.deepEqual(r(false, 'LMNP'), { reponse: 'non', conditions: [] });
  assert.deepEqual(r(false, 'à prouver'), { reponse: 'à prouver', conditions: [] });
  for (const s of ['LMNP', 'à prouver']) assert.deepEqual(r(null, s), { reponse: 'à prouver', conditions: [] });
});

test('passage : au-dessus du seuil par les plateformes ; écarté seulement si plateformes, liasse et recettes lues sont au plus au seuil', () => {
  const p = (/** @type {number | null} */ a, /** @type {number | null} */ b, /** @type {number | null} */ c = S) => passageSurSeuil(a === null ? null : { total: a }, b === null ? null : { centimes: b }, c === null ? null : { total: c }, S);
  assert.equal(p(S + 1, null), true); assert.equal(p(S, S), false); assert.equal(p(0, S), false);
  assert.equal(p(S, S + 1), null); assert.equal(p(S, null), null); assert.equal(p(null, 0), null); assert.equal(p(null, null), null);
  assert.equal(p(S, S, S + 1), null); assert.equal(p(S, S, null), null); // lot A5c4 : « non » exige aussi les recettes lues au plus au seuil
});

test('statutLoueur : conditions remplies nommées, article et version cités ; sources absentes = « à prouver »', () => {
  const regle = { seuilRecettes: 23000, seuilAffiliation: 23000, ansReport: 10, plateformes: ['P1'], declarants: [['1AJ', '1GB']], deduction: 10 };
  const lect = (/** @type {any} */ l) => ({ cle: 'k', valeur: { lecture: l } });
  const avis = lect({ salaires_nets: 1000000, brut_global: 1000000, fois: { salaires_nets: 1, brut_global: 1 } });
  const a2 = (/** @type {number} */ n) => ({ total: n, biens: [], sources: [], manquantes: [], minimum: true, illisibles: 0, sources_illisibles: [], hors_recettes: 0 });
  const dec = (/** @type {number} */ n) => lect({ cases: { '5NA': 0, '1AJ': 1111111 }, fois: { '1AJ': 1 }, eco: [{ raison: 'P1', brut: n, commissions: 0, transactions: 1 }] });
  const s = (/** @type {any} */ x) => statutLoueur(2025, { avis, avisAvant: null, declaration: dec(3000000), liasse218: { centimes: 3000000, statut: 'prouvee', maj: null }, recettes: a2(3000000), regle, cases: {}, ...x }).affiliation;
  const r = s({}); assert.equal(r.reponse, 'oui'); assert.deepEqual(r.conditions, ['clientèle de passage', 'loueur professionnel']); assert.match(r.article, /L611-1, 6°/);
  assert.equal(s({ declaration: null }).reponse, 'à prouver');
  const n = s({ declaration: dec(1000000), liasse218: { centimes: 1000000, statut: 'prouvee', maj: null }, recettes: a2(1000000) }); assert.equal(n.reponse, 'non'); assert.deepEqual(n.conditions, []);
});

test('règle : version à jour citée, plus de renvoi à la version de 2018 ; année non relue = rien de jugé', async () => {
  const r = json('fiscalite.json').statutLoueurMeuble;
  assert.match(r.source, /16\/12\/2020/); assert.match(r.source, /loueur professionnel/); assert.doesNotMatch(r.controle, /2018/);
  for (const m of ['régime général', 'chambres d\'hôtes', 'début ou de fin']) assert.ok(r.nonLu.includes(m), m);
  for (const an of [2024, 2027]) { const x = await jugerStatut(an, {}); assert.equal(x.absent, true, String(an)); assert.match(String(x.raison), /pas relue/); }
});

test('A5c3 ter : seuil d\'affiliation des réglages = 23 000 €, ni plus haut ni plus bas (CSS art. L611-1, 6°)', () => {
  assert.equal(json('fiscalite.json').statutLoueurMeuble.seuilAffiliation, 23000);
});

test('A5c3 bis : année pas relue : rien de jugé, rien d\'écrit', async () => {
  /** @type {any[]} */ const ecrits = [];
  const faits = /** @type {any} */ ({ jeuActif: async () => null, ajouter: async (/** @type {any} */ x) => { ecrits.push(...x); return { ecrites: x.length }; } });
  for (const an of [2020, 2024, 2027]) { const x = await jugerStatut(an, { faits, liasse: async () => null }); assert.equal(x.absent, true, String(an)); }
  assert.deepEqual(ecrits, []);
});

// Lot A5c5 (23/12/2026) : règle relue pour les revenus 2026
test('A5c5 : 2026 relue, limites écrites ; exercice en cours sans avis ni déclaration = « à prouver », jamais LMP ni LMNP d\'office', async () => {
  const r = json('fiscalite.json').statutLoueurMeuble; assert.deepEqual(r.annees, [2025, 2026]); assert.doesNotMatch(r.controle, /avant d'ajouter/);
  assert.match(r.source, /non-résidents seulement/); assert.match(r.controle, /loi de finances pour 2027 n'étant pas promulguée/); assert.match(r.nonLu, /foyer non résident/);
  /** @type {any[]} */ const ecrits = [];
  const faits = /** @type {any} */ ({ jeuActif: async () => null, ajouter: async (/** @type {any} */ x) => { ecrits.push(...x); return { ecrites: x.length }; } });
  const x = await jugerStatut(2026, { faits, liasse: async () => null }); assert.equal(x.ok, true); assert.equal(x.absent, undefined); assert.equal(x.statutsVides, 0); assert.ok(Number(x.aProuver) > 0);
  const s = ecrits[0][1].statut; assert.deepEqual([s.an, s.statut, s.affiliation.reponse, s.depose], [2026, 'à prouver', 'à prouver', 'à prouver']);
});

test('A5c5 : avis et déclaration présents : même calcul en 2026 qu\'en 2025 avec la règle du dépôt', () => {
  const f = json('fiscalite.json'), regle = { ...f.statutLoueurMeuble, deduction: Math.round(f.deduction10.taux * 100) }, lect = (/** @type {any} */ l) => ({ cle: 'k', valeur: { lecture: l } });
  const avis = lect({ salaires_nets: 1000000, brut_global: 1000000, fois: { salaires_nets: 1, brut_global: 1 } });
  const s = (/** @type {number} */ an, /** @type {number} */ n) => { const { an: _a, ...x } = statutLoueur(an, /** @type {any} */ ({ avis, avisAvant: null, cases: {}, regle, liasse218: { centimes: n, statut: 'prouvee', maj: null },
    declaration: lect({ cases: { '5NA': 0, '1AJ': 1111111 }, fois: { '1AJ': 1 }, eco: [{ raison: 'AIRBNB', brut: n, commissions: 0, transactions: 1 }] }), recettes: { total: n, biens: [], sources: [], manquantes: [] } })); return x; };
  for (const [n, statut] of /** @type {[number, string][]} */ ([[3000000, 'LMP'], [2300000, 'LMNP'], [2300001, 'LMP']])) { assert.equal(s(2026, n).statut, statut); assert.deepEqual(s(2026, n), s(2025, n)); }
});

test('panne : base muette = le robot s\'arrête en erreur, rien n\'est écrit ; avis illisible = statut « à prouver », jamais « non »', async () => {
  let ecrit = 0;
  const muette = /** @type {any} */ ({ jeuActif: async () => { throw new Error('base 500'); }, ajouter: async () => { ecrit++; return { ecrites: 1 }; } });
  await assert.rejects(jugerStatut(2025, { faits: muette, liasse: async () => null }), /base 500/); assert.equal(ecrit, 0);
  const regle = { seuilRecettes: 23000, seuilAffiliation: 23000, ansReport: 10, plateformes: ['P1'], declarants: [['1AJ', '1GB']], deduction: 10 };
  const d = (/** @type {number} */ n) => ({ cle: 'k', valeur: { lecture: { cases: {}, eco: [{ raison: 'P1', brut: n, commissions: 0, transactions: 1 }] } } });
  const s = (/** @type {number} */ n) => statutLoueur(2025, { avis: null, avisAvant: null, declaration: d(n), liasse218: { centimes: 3000000, statut: 'prouvee', maj: null }, recettes: null, regle, cases: {} });
  assert.equal(s(3000000).statut, 'à prouver'); assert.equal(s(3000000).affiliation.reponse, 'oui');
  assert.equal(s(1000000).affiliation.reponse, 'à prouver');
});

test('choix comptables : texte, date et passage écrits pour l\'affiliation et les dettes à plus d\'un an', () => {
  const c = json('decisions-compta.json').choix;
  const a = c.find((/** @type {any} */ x) => x.id === 'lmnp-affiliation-loueur'), d = c.find((/** @type {any} */ x) => x.id === 'lmnp-dettes-plus-un-an');
  assert.match(a.source, /CGI art\. 155.*L611-1.*16\/12\/2020/); assert.match(d.source, /PCG art\. 834-10.*835-10.*durée restant à courir/);
});
