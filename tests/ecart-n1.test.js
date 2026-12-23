// Contrôle d'écart N / N-1 (06/12/2026, DC4) : chaque poste de N comparé à N-1 ; plus de 20 % et 500 € (seuil unique,
// config/commun.json › seuilsEcartN1), sans raison écrite = alerte. Bloquant : compte de résultat (sauf l'impôt) ; bilan : à vérifier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparerAnnees, controlesEcartN1, postesLiasseIS, postesLiasseLMNP, postesResultatFEC, ecartN1LMNP, ecartNotable, SEUILS } from '../api/_ecart_n1.js';
import { liasseSociete, balanceVersComptes } from '../api/_liasse_is.js';
import { parseFEC } from '../api/_fec.js';
import { construireFeuille } from '../api/_feuille.js';
import { FCI, CHELSY, COMMUN, EFI } from '../api/_config.js';
import { donnee, testDonnees } from './donnees-lues.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
const testD = testDonnees('chelsy-fec-2024.txt');

const N1 = { Loyer: 8746, 'Sous-traitance': 13500, Honoraires: 2094, Fournitures: 300 };
const EXPL = /** @type {any} */ (COMMUN).ecartsExpliques;
const fecLMNP = (lignes) => balanceVersComptes(lignes.map(([num, solde]) => ({ num, lib: num, ouverture: 0, solde })));
const BL = { 218: 1200000, 242: 300000, 244: 80000, 254: 400000, 294: 150000, 232: 1200000 };

test('seuil unique lu dans la configuration (20 % et 500 €)', () => {
  assert.deepEqual({ pourcent: SEUILS.pourcent, euros: SEUILS.euros }, { pourcent: 0.2, euros: 500 });
  assert.equal(ecartNotable(13285, 11310), false, '+1 975 € mais +17,5 %');
  assert.equal(ecartNotable(13285, 11000), true);
  assert.equal(ecartNotable(600, 300), false, '+100 % mais 300 €');
});

test('poste doublé : détecté (+100 %)', () => {
  const a = comparerAnnees({ ...N1, Loyer: 17492 }, N1, []);
  assert.equal(a.length, 1);
  assert.deepEqual(a[0], { poste: 'Loyer', n: 17492, n1: 8746, ecart: 8746, pct: 100, type: 'ecart' });
  // une même ligne saisie deux fois dans une liste : les deux s'additionnent, donc le doublon se voit
  assert.equal(comparerAnnees([{ libelle: 'Loyer', montant: 8746 }, { libelle: 'Loyer', montant: 8746 }], [{ libelle: 'Loyer', montant: 8746 }], [])[0].type, 'ecart');
});

test('poste disparu : détecté', () => {
  const { 'Sous-traitance': _, ...sans } = N1;
  assert.deepEqual(comparerAnnees(sans, N1, []).map((x) => [x.poste, x.type, x.n, x.n1, x.pct]), [['Sous-traitance', 'disparu', 0, 13500, -100]]);
});

test('poste nouveau : détecté', () => {
  assert.deepEqual(comparerAnnees({ ...N1, 'Créance douteuse': 17462 }, N1, []).map((x) => [x.poste, x.type, x.pct]), [['Créance douteuse', 'nouveau', null]]);
});

test('petit écart ignoré : moins de 500 € (même à +100 %), ou moins de 20 %', () => {
  assert.deepEqual(comparerAnnees({ ...N1, Fournitures: 600 }, N1, []), []);
  assert.deepEqual(comparerAnnees({ ...N1, 'Petit nouveau': 499 }, N1, []), []);
  assert.deepEqual(comparerAnnees({ ...N1, 'Sous-traitance': 16000 }, N1, []), []); // +2 500 € mais +18,5 %
  assert.equal(comparerAnnees({ ...N1, 'Sous-traitance': 16300 }, N1, []).length, 1); // +2 800 € et +20,7 %
});

test('écart expliqué ignoré : même poste, même année, raison écrite, même signe, écart réel entre 0,8 et 1,25 fois l’écrit ; apostrophes confondues', () => {
  const n = { ...N1, 'Charges d’entretien': 5000 }, n1 = { ...N1, 'Charges d’entretien': 1000 }; // écart +4 000 € = 400 000 centimes
  const ex = (o) => comparerAnnees(n, n1, [{ libelle: 'Charges d’entretien', an: 2026, ecart: 400000, cause: 'toiture refaite', ...o }], { an: 2026 });
  assert.equal(comparerAnnees(n, n1, [], { an: 2026 }).length, 1);
  assert.deepEqual(ex({}), [], 'montant exact');
  assert.deepEqual(ex({ libelle: 'Charges d\'entretien' }), [], 'apostrophe droite');
  assert.deepEqual(ex({ ecart: 350000 }), [], 'écart réel 1,14 fois l’écrit : accepté');
  assert.equal(ex({ ecart: 300000 }).length, 1, 'écart réel 1,33 fois l’écrit : refusé');
  assert.equal(ex({ ecart: 200000 }).length, 1, 'charge saisie deux fois (2 fois l’écrit) : refusé');
  assert.deepEqual(ex({ ecart: 450000 }), [], 'écart réel 0,89 fois l’écrit : accepté');
  assert.equal(ex({ ecart: 800000 }).length, 1, 'écart réel la moitié de l’écrit : refusé');
  assert.equal(ex({ ecart: 150000 }).length, 1, 'écart réel 2,7 fois l’écrit : refusé');
  assert.equal(ex({ ecart: -400000 }).length, 1, 'signe contraire : refusé');
  assert.equal(ex({ ecart: undefined }).length, 1, 'sans montant : refusé');
  assert.equal(ex({ an: 2027 }).length, 1, 'autre année');
  assert.equal(ex({ cause: ' ' }).length, 1, 'sans raison');
  assert.deepEqual(comparerAnnees(N1, N1, EXPL, { an: 2025 }), [], 'format existant accepté');
});

test('« travaux 600 € » ne couvre pas un écart de 60 000 € (case 254)', () => {
  const poste = 'LMNP — 2033-B 254 (dotations aux amortissements)';
  const expl = [{ libelle: poste, an: 2025, ecart: 60000, cause: 'travaux 600 €' }];
  const a = comparerAnnees({ [poste]: 70000 }, { [poste]: 10000 }, expl, { an: 2025 });
  assert.deepEqual(a.map((x) => [x.poste, x.ecart]), [[poste, 60000]]);
  assert.deepEqual(comparerAnnees({ [poste]: 10700 }, { [poste]: 10000 }, expl, { an: 2025 }), [], '+700 € couvert par « 600 € »… et sous 20 % de toute façon');
  assert.deepEqual(comparerAnnees({ [poste]: 1700 }, { [poste]: 1000 }, expl, { an: 2025 }), [], '+700 € (+70 %) couvert par « 600 € »');
});

test('second niveau non bloquant « à vérifier » : plus de 1 000 € OU plus de 20 % (configuration)', () => {
  assert.deepEqual(SEUILS.verifier, { pourcent: 0.2, euros: 1000 });
  const v = (n, n1) => comparerAnnees({ X: n }, { X: n1 }, [], { niveau: 'a_verifier' }).length;
  assert.equal(v(101500, 100000), 1, '+1 500 € à +1,5 % : à vérifier');
  assert.equal(comparerAnnees({ X: 101500 }, { X: 100000 }, []).length, 0, '… mais pas bloquant');
  assert.equal(v(130, 100), 1, '+30 % sur un petit poste : à vérifier');
  assert.equal(v(1100, 1000), 0, '+100 € et +10 % : rien');
  // sociétés : un écart du compte de résultat sous le seuil bloquant sort en point « à vérifier »
  const bal25 = FCI.liasse.annees['2025'];
  const plus = bal25.balance.map((l) => (l.num === '604000' ? { ...l, solde: l.solde + 1500 } : l)); // 13 500 → 15 000 : +11 %
  const cfg = { ...FCI, liasse: { annees: { 2025: bal25, 2026: { ...bal25, balance: plus } } } };
  const r = /** @type {any} */ (liasseSociete(cfg, 2026, null));
  assert.deepEqual(r.ecartsN1, []);
  assert.ok(r.ecartsN1AVerifier.some((a) => /2033-B 242/.test(a.poste)));
  // LMNP : idem, en point
  const fec = fecLMNP([['706000', -12000], ['615000', 3000], ['635000', 800], ['681100', 4000], ['661000', 1500]]);
  const l = { b: { ...BL, 218: 1350000 }, controles: [], points: [] };
  assert.deepEqual(ecartN1LMNP(l, fec, 2025, { enCours: false, explications: [] }), []);
  assert.ok(l.points.some((p) => /À vérifier \(non bloquant\) : Écart N\/N-1 : LMNP — 2033-B 218/.test(p)), JSON.stringify(l.points));
});

test('alerte → contrôle rouge bloquant qui porte sa case ; la feuille ne marque que cette ligne', () => {
  const [c] = controlesEcartN1(comparerAnnees({ 'LMNP — 2033-B 242 (autres charges externes)': 6000 }, { 'LMNP — 2033-B 242 (autres charges externes)': 3000 }, []));
  assert.equal(c.ok, false); assert.equal(c.bloquant, true);
  assert.equal(c.case, '242'); assert.equal(c.formulaire, '2033-B');
  assert.match(c.nom, /6\s000 € contre 3\s000 €/);
  const calc = { b: { 218: 100, 242: 600000, 310: 1 }, controles: [{ libelle: c.libelle, ok: false, case: c.case, formulaire: c.formulaire }] };
  const f = construireFeuille(/** @type {any} */ (EFI).lmnp, calc, { an: 2025, sources: {} });
  const marquees = f.lignes.filter((x) => x.controles.length).map((x) => `${x.formulaire} ${x.case}`);
  assert.deepEqual(marquees, ['2033-B 242']);
  assert.equal(f.signable, false);
});

test('vraies données FCI 2025 contre elles-mêmes : 0 alerte', () => {
  const r = liasseSociete(FCI, 2025, null, null, { sansN1: true });
  const postes = postesLiasseIS(r), bilan = postesLiasseIS(r, '', { bloquants: false });
  assert.ok(Object.keys(postes).length > 10 && Object.keys(bilan).length > 5, 'postes lus');
  assert.deepEqual(comparerAnnees(postes, postes, EXPL, { an: 2025 }), []);
  assert.deepEqual(comparerAnnees(bilan, bilan, EXPL, { an: 2025 }), []);
  const resume = [...FCI.annee2025.charges, ...FCI.annee2025.produits];
  assert.deepEqual(comparerAnnees(resume, resume), []);
  const meme = /** @type {any} */ (liasseSociete(FCI, 2025, null, null, { precedent: r }));
  assert.deepEqual(meme.ecartsN1, []); assert.deepEqual(meme.ecartsN1AVerifier, []);
});

testD('vraies données Chelsy 2025 (configuration) contre le FEC 2024 réel : 0 bloquant, écarts du bilan en « à vérifier »', () => {
  const fec = { nom: 'FEC 2024', ...parseFEC(donnee('chelsy-fec-2024.txt', 'utf8')) };
  const precedent = liasseSociete(CHELSY, 2024, fec, null, { sansN1: true });
  const r = /** @type {any} */ (liasseSociete(CHELSY, 2025, null, null, { entite: 'Chelsy', precedent }));
  assert.deepEqual(r.controles.filter((c) => c.code === 'ecart_n1'), []);
  assert.deepEqual(r.ecartsN1, []);
  const av = r.ecartsN1AVerifier.map((a) => a.poste);
  for (const c of ['134', '136', '166', '172', '173']) assert.ok(av.some((p) => p.includes(`2033-A ${c}`)), `bilan ${c} à vérifier`);
  assert.ok(av.some((p) => p.includes('2033-B 306')), 'impôt à vérifier');
  assert.ok(r.points.filter((p) => p.titre === 'À vérifier (non bloquant)').length >= 6);
});

testVraisSocietes('branché dans la liasse : un poste doublé du compte de résultat rend la liasse rouge ; N = N-1 reste vert', () => {
  const bal25 = FCI.liasse.annees['2025'];
  const double = bal25.balance.map((l) => (l.num === '604000' ? { ...l, solde: l.solde * 2 } : l));
  const cfg = { ...FCI, liasse: { annees: { 2025: bal25, 2026: { ...bal25, balance: double } } } };
  const r = /** @type {any} */ (liasseSociete(cfg, 2026, null, null, { entite: 'FCI' }));
  const rouges = r.controles.filter((c) => !c.ok && c.code === 'ecart_n1');
  assert.ok(rouges.some((c) => /FCI — 2033-B 242 .*autres charges externes/.test(c.nom) && c.case === '242'), JSON.stringify(rouges.map((c) => c.nom)));
  const meme = /** @type {any} */ (liasseSociete({ ...cfg, liasse: { annees: { 2025: bal25, 2026: bal25 } } }, 2026, null));
  assert.deepEqual(meme.ecartsN1, []);
  assert.ok(meme.controles.some((c) => /Écarts N\/N-1/.test(c.nom) && c.ok));
});

test('sociétés : sans N-1 un point le dit ; FEC N-1 illisible → « FEC N-1 non lu (raison) » ; année en cours → à la clôture', () => {
  const seul = /** @type {any} */ (liasseSociete(FCI, 2025, null));
  assert.ok(seul.points.some((p) => /Comparaison avec 2024 impossible/.test(p.titre) && /Ni FEC ni balance 2024/.test(p.detail)));
  const nonLu = /** @type {any} */ (liasseSociete(FCI, 2025, null, null, { raisonN1: 'OneDrive a répondu 503' }));
  assert.ok(nonLu.points.some((p) => p.titre === 'FEC 2024 non lu (OneDrive a répondu 503)'), JSON.stringify(nonLu.points.map((p) => p.titre)));
  assert.ok(!nonLu.points.some((p) => /Ni FEC ni balance/.test(p.detail || '')));
  const r = liasseSociete(FCI, 2025, null, null, { sansN1: true });
  const prov = /** @type {any} */ (liasseSociete(FCI, 2026, null, { fec: balanceVersComptes(FCI.liasse.annees['2025'].balance) }, { precedent: r }));
  assert.equal(prov.provisoire, true);
  assert.equal(prov.ecartsN1, undefined);
  assert.ok(prov.points.some((p) => /Comparaison avec 2025 à la clôture/.test(p.titre)));
});


test('LMNP : seulement les cases du registre (218, 242, 244, 254, 294) ; les autres cases du FEC N-1 en point non bloquant', () => {
  const fec = fecLMNP([['706000', -12000], ['615000', 3000], ['635000', 800], ['681100', 4000], ['661000', 1500], ['758000', -2000]]);
  assert.deepEqual(Object.keys(postesLiasseLMNP({ ...BL, 230: 999999 })).map((p) => p.slice(7, 10)), ['218', '242', '244', '254', '294']);
  const l = { b: BL, controles: [], points: [] };
  assert.deepEqual(ecartN1LMNP(l, fec, 2025, { enCours: false, explications: [] }), []);
  assert.deepEqual(l.controles, []);
  assert.equal(l.points.length, 1); assert.match(l.points[0], /À vérifier \(non bloquant\) : LMNP — 2033-B 230/);
  const l2 = { b: { ...BL, 242: 600000 }, controles: [], points: [] };
  const an = ecartN1LMNP(l2, fec, 2025, { enCours: false, explications: [] });
  assert.deepEqual(an.map((x) => x.code), ['ecart_n1']);
  assert.equal(l2.controles[0].ok, false); assert.equal(l2.controles[0].case, '242');
  assert.deepEqual(comparerAnnees(postesLiasseLMNP(BL, 'LMNP — '), postesResultatFEC(fec, 'LMNP — ', ['218', '242', '244', '254', '294']), []), []);
});

test('LMNP : année en cours → aucune anomalie, point « à la clôture » ; FEC N-1 partiel ou non lu → point avec la raison', () => {
  const fec = fecLMNP([['706000', -1000], ['615000', 100]]);
  const l = { b: BL, controles: [], points: [] };
  assert.deepEqual(ecartN1LMNP(l, fec, 2026, { enCours: true }), []);
  assert.deepEqual(l.controles, []); assert.match(l.points[0], /à la clôture/);
  const cette = { b: BL, controles: [], points: [] };
  assert.deepEqual(ecartN1LMNP(cette, fec, new Date().getFullYear()), [], 'par défaut, l’année civile en cours n’est pas comparée');
  const partiel = { b: BL, controles: [], points: [] };
  assert.deepEqual(ecartN1LMNP(partiel, fecLMNP([['615000', 480]]), 2025, { enCours: false }), []);
  assert.match(partiel.points[0], /Comparaison avec 2024 impossible \(FEC 2024 absent ou sans recette\)/);
  const nonLu = { b: BL, controles: [], points: [] };
  ecartN1LMNP(nonLu, null, 2025, { enCours: false, raisonN1: 'OneDrive a répondu 503' });
  assert.match(nonLu.points[0], /FEC 2024 non lu : OneDrive a répondu 503/);
});
