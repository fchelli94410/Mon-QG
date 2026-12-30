// Lot listes-fixes-1 (étape 77, point 3) : les listes fixes « non calculées » ne gardent que ce qu'aucune famille ni raison ne dit déjà.
// Chaque sujet retiré reste dit par une raison précise : ces tests échouent si un lot la retire. Données inventées, sans montant réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ecrituresFinAnnee, VERSION_FIN_ANNEE } from '../compta/preuves/journal-fin-annee.js';
import { NON_CALCULEES as PF_NON, VERSION_PLATEFORMES, ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { jugerJournal, REGLAGES } from '../compta/preuves/journal-validable.js';

const req = createRequire(import.meta.url), FORMES = req('../config/forme-journaux.json');
const src = (/** @type {string} */ f) => readFileSync(new URL(`../compta/preuves/${f}`, import.meta.url), 'utf8');
const AV = 'avances-locations-directes-non-controlees', N408 = 'factures-non-parvenues-408-non-calculees';
const F = (/** @type {any} */ plus = {}, an = 2025) => ecrituresFinAnnee({ an, biensQuotePart: [], acquisitionsLues: true, ...plus });
const fam = (/** @type {any} */ r, /** @type {string} */ f) => r.familles.find((/** @type {any} */ x) => x.famille === f);
const dettes = (/** @type {any} */ x = {}) => ({ an: 2025, dettes: [], comptes: [{ compte: '401', calcul: 0 }], a_part: [], annee_suivante: [], anterieures: { nb: 0 }, ...x });
const b9 = { an: 2025, statut: 'a-prouver', complet: true, causes: [], b9: { avances: [], transit: [], limites: [] }, sejours: [], od: [] };

test('versions montées ; liste de fin d\'année vide ; liste des plateformes = le sujet non calculé restant (lot conciergerie-annuelle-1)', () => {
  assert.equal(VERSION_FIN_ANNEE, 'journal-fin-annee-11'); /* lot attente-papiers-1 : 9 → 10 */ assert.equal(VERSION_PLATEFORMES, 'journal-plateformes-13');
  for (const r of [F(), F({ dettes: dettes(), sejours: b9 }), F({}, 2031)]) assert.deepEqual(r.non_calculees, []);
  assert.equal(PF_NON.length, 1); assert.ok(!PF_NON.some((x) => /conciergerie à facture annuelle/.test(x)), 'lot conciergerie-annuelle-1 : dite par sa famille'); assert.ok(PF_NON.some((x) => /facture Booking du mois/.test(x)));
  assert.ok(!PF_NON.some((x) => /TVA des commissions|séjour versé avant la clôture/.test(x)), 'TVA et séjours à cheval dits par leurs familles');
  assert.deepEqual(ecrituresPlateformes(/** @type {any} */ (null)).non_calculees, PF_NON);
});

test('les deux raisons nouvelles : posées quel que soit l\'état de la famille, jamais une famille améliorée', () => {
  const cas = [['absente', {}], ['refusee (autre exercice)', { dettes: dettes({ an: 2024 }), sejours: { ...b9, an: 2024 } }], ['refusee (illisible)', { dettes: dettes({ a_part: null }), sejours: { ...b9, b9: { avances: null } } }],
    ['calculée', { dettes: dettes(), sejours: b9 }]];
  for (const [nom, plus] of cas) {
    const r = F(plus), d = fam(r, 'dettes-fournisseurs'), p = fam(r, 'produits-constates-avance');
    assert.ok(d.raisons.includes(N408), `listes-fixes-1 : 408 dit (${nom})`); assert.ok(p.raisons.includes(AV), `listes-fixes-1 : avances directes dites (${nom})`);
    assert.notEqual(d.etat, 'complete', nom); assert.notEqual(p.etat, 'complete', nom);
    assert.ok(!fam(r, 'versements-en-transit').raisons.includes(AV), 'transit non touché');
  }
  assert.equal(fam(F(cas[0][1]), 'dettes-fournisseurs').etat, 'absente'); assert.equal(fam(F(cas[1][1]), 'dettes-fournisseurs').etat, 'refusee');
  assert.equal(fam(F(cas[2][1]), 'dettes-fournisseurs').etat, 'refusee'); assert.equal(fam(F(cas[3][1]), 'dettes-fournisseurs').etat, 'incomplete');
  assert.deepEqual(fam(F(cas[3][1]), 'produits-constates-avance').raisons, [AV, 'exports-non-cites-non-lus']);
  assert.ok(F({ erreur: 1 }).familles, 'sortie normale'); assert.ok(ecrituresFinAnnee(/** @type {any} */ ({ an: 'x' })).erreur, 'module en erreur : aucune liste fabriquée');
});

test('chaque sujet retiré reste dit par une raison précise et bloquante (listes-fixes-1)', () => {
  const codes = JSON.stringify(FORMES);
  for (const c of ['gerants-incompletes', 'dettes-ou-creances-ouvertes', 'echeances-de-pret-incompletes', 'tva-commissions-incompletes']) assert.match(codes, new RegExp(`"${c}":"B"`), `listes-fixes-1 : ${c} bloque`);
  assert.match(src('part-privee-controle.js'), /new Set\(\['amortissement-non-reparti'/, 'listes-fixes-1 : part privée des amortissements dite');
  assert.match(src('journal-gerants.js'), /\n {2}incomplet\('(?:[^'\\]|\\.)*impayés \(411\) et avances \(487\) au 31\/12 non constatés/, 'listes-fixes-1 : 411 et 487 des gérants dits sans condition');
  assert.match(src('journal-fin-annee.js'), /incomplet\(fs\[0\], c\)/, 'produits constatés d\'avance des plateformes dits');
  assert.match(src('journal-lmnp.js'), /const estDette = \(\/\*\* @type \{string\} \*\/ c\) => \/\^\(4\|/, 'listes-fixes-1 : tout à-nouveau de classe 4 (487 compris) non soldé = dettes-ou-creances-ouvertes');
});

test('le juge refuse toujours le journal : liste de fin d\'année vide mais familles incomplètes', () => {
  const r = F({ dettes: dettes(), sejours: b9 });
  const raisons = jugerJournal({ entite: 'LMNP', an: 2025, jour: '2026-12-28', a_jour: true, journal: { fin_annee: r } }, REGLAGES).raisons.map((/** @type {any} */ x) => `${x.champ}=${x.vu}`);
  assert.ok(raisons.some((x) => x.startsWith('.fin_annee.familles[].etat=incomplete')), raisons.join('\n'));
  assert.ok(!raisons.some((x) => x.startsWith('.fin_annee.non_calculees=')), 'liste vide : plus de raison sur la liste');
});
