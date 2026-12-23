// Lot 51r (étape 51, 23/12/2026) : chaque taux et chaque seuil de config/fiscalite.json est vu par un essai. Le tableau
// tests/regles-fiscales-valeurs.json nomme l'essai ; ici, ce seul nombre est changé en mémoire et l'essai doit échouer.
// Les premiers essais sont des cas calculés à la main d'après le texte officiel, pour les nombres qu'aucun essai ne voyait.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { FISCALITE } from '../api/_config.js';
import { anneeEstimee, estimerAnnee, impotBareme } from '../api/_perso.js';
import { calculer2044 } from '../api/_foncier.js';
import { projeter } from '../api/_lmnp.js';
import { simulationMicro } from '../api/_simulations.js';
import { regimeDepot } from '../api/_regime.js';
import { acomptesDus } from '../api/_ecritures.js';
import { statutLoueur } from '../compta/faits/statut-bic.js';
import { developper } from '../api/_agenda_societes.js';
import { RACINE, lancer, parPaquets } from './aide-pannes.js';
import { ecartsValeurs, nombresFiscaux, unSeulChange, voitLeNombre } from './aide-valeurs-fiscales.js';

createRequire(import.meta.url)('../public/compta-simul.js');
const S = /** @type {any} */ (globalThis).ComptaSimul, PV = /** @type {any} */ (FISCALITE).plusValueImmo;
const CONFIG = 'config/fiscalite.json', TEXTE = fs.readFileSync(path.join(RACINE, CONFIG), 'utf8');
const TABLEAU = JSON.parse(fs.readFileSync(path.join(RACINE, 'tests/regles-fiscales-valeurs.json'), 'utf8'));

// ---------- Cas calculés à la main ----------
test('barème de l\'impôt (CGI art. 197, I, 1) : juste au-dessus de chaque tranche et au milieu', () => {
  // 29 700 : 17 979 à 11 % (1 977,69) + 121 à 30 % (36,30) = 2 013,99 ; 200 000 : + 54 998 à 30 %, 97 340 à 41 %, 18 083 à 45 % // inventé
  for (const [revenu, brut] of [[11600, 0], [11700, 11], [29579, 1978], [29700, 2014], [50000, 8104], [84577, 18477], [85000, 18651], [100000, 24801], [181917, 58386], [182500, 58649], [200000, 66524]]) {
    assert.equal(impotBareme(revenu).brut, brut, String(revenu));
  }
});

test('décote d\'une personne seule (CGI art. 197, I, 4) : 897 € moins 45,25 % de l\'impôt, rien au-dessus de 1 982 €', () => {
  // 28 000 : impôt 1 804, décote 897 − 816,31 = 81 ; 29 509 : impôt 1 970, décote 897 − 891,43 = 6 ; 29 700 : impôt 2 014, rien
  for (const [revenu, decote, net] of [[11700, 11, 0], [28000, 81, 1723], [29509, 6, 1964], [29700, 0, 2014]]) {
    const x = impotBareme(revenu); assert.deepEqual([x.decote, x.net], [decote, net], String(revenu));
  }
});

test('déficit foncier : 10 700 € plus les travaux d\'énergie, au plus 21 400 € ; 15 300 € avec un immeuble Cosse ; 20 € par local', () => {
  const d = (/** @type {any} */ x) => calculer2044({ immeubles: [{ nom: 'A', locaux: 2, lignes: { 211: 5000, 222: 40, 224: 54960, 250: 0 } }], deficitsAnterieurs: [], travauxEnergie: 0, ...x });
  assert.deepEqual([d({}).erreurs, d({}).cases['420']], [[], -50000]);
  assert.deepEqual([d({}).cases['4BC'], d({ travauxEnergie: 5000 }).cases['4BC'], d({ travauxEnergie: 30000 }).cases['4BC']], [10700, 15700, 21400]);
  assert.deepEqual([d({ cosse: true }).cases['4BC'], d({ cosse: true }).cases['4BB']], [15300, 34700]);
});

test('taxe sur les plus-values de plus de 50 000 € (CGI art. 1609 nonies G) : les dix tranches, à 1 € au-dessus de chaque borne et au milieu', () => {
  for (const [euros, taxe] of [[50000, 0], [50001, 50007], [55000, 85000], [60001, 120002], [80000, 160000], [100001, 200013], [105000, 265000], [110001, 330003], [130000, 390000], [150001, 450019], [155000, 545000],
    [160001, 640004], [180000, 720000], [200001, 800025], [205000, 925000], [210001, 1050005], [230000, 1150000], [250001, 1250031], [255000, 1405000], [260001, 1560006], [300000, 1800000]]) {
    assert.equal(S.surtaxe(euros * 100, PV), taxe, String(euros));
  }
});

test('plus-value : 22e année de détention, impôt effacé et 28 % des prélèvements sociaux', () => {
  assert.deepEqual([S.abattements(21, PV), S.abattements(22, PV), S.abattements(23, PV)], [{ ir: 0.96, ps: 0.264 }, { ir: 1, ps: 0.28 }, { ir: 1, ps: 0.37 }]);
});

test('exonération du loueur professionnel (CGI art. 151 septies) : 90 000 € et 126 000 € de recettes, cinq ans, à un centime près', () => {
  const part = (/** @type {number} */ recettes, fin = '2026-01-01') => S.exonerationLMP({ debutActivite: '2021-01-01', dateVente: fin, recettes }, /** @type {any} */ (FISCALITE).lmp151septies).part;
  assert.deepEqual([part(8999999), part(9000000), part(9036000), part(10800000), part(12600000)], [1, 1, 0.99, 0.5, 0]);
  assert.deepEqual([part(12564000), part(1000000, '2025-12-31')], [0.01, 0]);
});

test('micro-BIC : plafond de 77 700 € en 2025, 83 600 € en 2026 pour un meublé classé ; 15 000 € pour un non classé, un centime de plus refusé', () => {
  const m = (/** @type {number} */ an, /** @type {boolean} */ classe, /** @type {number} */ recettes) => simulationMicro({ an, biens: [{ nom: 'B', recettes }], fiscal: { imposable: 0 } }, [{ nom: 'B', micro: { type: 'tourisme', classe } }], /** @type {any} */ (FISCALITE).microBIC)?.possible;
  for (const [an, classe, plafond] of /** @type {[number, boolean, number][]} */ ([[2025, true, 7770000], [2026, true, 8360000], [2025, false, 1500000], [2026, false, 1500000]])) {
    assert.deepEqual([m(an, classe, plafond), m(an, classe, plafond + 1)], [true, false], `${an} ${classe}`);
  }
});

test('réel simplifié : plafond de chaque activité en 2025 et 2026, un centime de plus le dépasse', () => {
  for (const [activite, an, plafond] of /** @type {[string, number, number][]} */ ([['vente', 2025, 840000], ['vente', 2026, 945000], ['services', 2025, 254000], ['services', 2026, 286000],
    ['meuble_tourisme_classe', 2025, 840000], ['meuble_tourisme_classe', 2026, 945000], ['meuble_tourisme_non_classe', 2025, 254000], ['meuble_tourisme_non_classe', 2026, 286000]])) {
    assert.deepEqual([regimeDepot(plafond, activite, an).statut, regimeDepot(plafond + 0.01, activite, an).statut], ['a_surveiller', 'depasse'], `${activite} ${an}`);
  }
});

test('impôt sous 61 € pas réclamé (CGI art. 1657, 1 bis), prélèvements sociaux sous 61 € non plus ; déduction de 10 % au plus de 14 555 €', () => {
  const e = (/** @type {number} */ gerant, foncier = 0, revenusCapitaux = 0) => estimerAnnee(gerant, /** @type {any} */ ({ per: 0, pinel: 0, revenusCapitaux, connus: foncier ? [{ montant: foncier, abattement: false }] : [] }));
  // intérêts de 472 : 12,8 % = 60,42 donc 60 d'impôt, pas réclamé ; 473 : 60,54 donc 61, réclamé
  assert.deepEqual([e(0, 0, 472).impotCapitaux, e(0, 0, 473).impotCapitaux], [0, 61]);
  assert.equal(e(0, 0, 1000).prelevementsSociaux, 186); // 18,6 % de 1 000 d'intérêts
  // 351 × 17,2 % = 60,37 donc 60, pas réclamé ; 352 × 17,2 % = 60,54 donc 61, réclamé
  assert.deepEqual([e(0, 351).prelevementsSociaux, e(0, 352).prelevementsSociaux], [0, 61]);
  assert.deepEqual([e(145000).deduction, e(145600).deduction, e(300000).deduction], [14500, 14555, 14555]);
});

test('acomptes d\'impôt sur les sociétés : aucun jusqu\'à 3 000 € d\'impôt de référence, dus au-dessus (CGI art. 1668, 1)', () => {
  assert.deepEqual([acomptesDus(3000), acomptesDus(3001)], [false, true]);
});

test('affiliation du loueur (CSS art. L611-1, 6°) : 23 000 € de recettes, un centime de plus la déclenche', () => {
  const regle = { ...FISCALITE.statutLoueurMeuble, deduction: 10 };
  const a = (/** @type {number} */ n) => statutLoueur(2025, /** @type {any} */ ({ avis: null, avisAvant: null, cases: {}, regle, liasse218: { centimes: n, statut: 'prouvee', maj: null },
    declaration: { cle: 'k', valeur: { lecture: { cases: {}, fois: {}, eco: [{ raison: 'AIRBNB', brut: n, commissions: 0, transactions: 1 }] } } }, recettes: { total: n, biens: [], sources: [], manquantes: [] } })).affiliation.reponse;
  assert.deepEqual([a(2300000), a(2300001)], ['non', 'oui']);
});

test('prélèvements sociaux du loueur en meublé : 18,6 % du bénéfice imposable', () => {
  const p = projeter({ an: 2026, biens: [], total: { recettes: 1000000, charges: 0, amort: 0 }, fiscal: { deficitsParAn: { debut: [] }, reportsDebut: { deficits: 0, ard: 0 } } }, { tmi: 11 });
  assert.deepEqual([p.impot.ir, p.impot.ps, p.impot.total], [110000, 186000, 296000]);
});

test('textes : acomptes de TVA de 55 % et 40 % ; amende d\'un compte d\'actifs numériques à l\'étranger, 750 € ou 1 500 € au-delà de 50 000 €', () => {
  const tva = { assujettie: true, periodiciteLue: { 2025: { valeur: 'annuelle', source: 'x' }, 2026: { valeur: 'annuelle', source: 'x' } } };
  const l = developper({ id: 'tva-x-2026', annee: 2026, regle: 'tva', societe: 'X', qui: ['X'], obligation: 'tva' }, { aujourdhui: '2026-01-02', societes: /** @type {any} */ ({ X: { tva } }), dateLiasse: () => '2026-05-15', jourOuvre: (/** @type {string} */ x) => x }).lignes;
  assert.ok(l.some((/** @type {any} */ x) => x.quoi.includes('juillet (55 % de la TVA')) && l.some((/** @type {any} */ x) => x.quoi.includes('décembre (40 %)')), JSON.stringify(l.map((/** @type {any} */ x) => x.quoi)));
  const amende = /** @type {any} */ (anneeEstimee()).comptesEtranger.find((/** @type {any} */ c) => c.crypto).amende.replace(/[\u202f\u00a0]/g, ' ');
  assert.equal(amende, '750 € d’amende sinon, 1 500 € si le compte dépasse 50 000 €');
});

// ---------- Le tableau ----------
// Seuls nombres qu'aucun calcul ne lit : la liste ne s'allonge que par une relecture de ce fichier
const SANS_EFFET = ['pfu.parAnnee.2025.impot', 'pfu.parAnnee.2025.sociaux', 'pfu.parAnnee.2025.sociauxPlusValues', 'deduction10.parAnnee.2024.minimum', 'deduction10.parAnnee.2024.plafond', 'deduction10.parAnnee.2025.minimum', 'deduction10.parAnnee.2025.plafond', 'deficitFoncier.dureeReport', 'plusValueImmo.abattementIR.an22', 'plusValueImmo.surtaxe.tranches.1.4', 'plusValueImmo.surtaxe.tranches.3.4', 'plusValueImmo.surtaxe.tranches.5.4', 'plusValueImmo.surtaxe.tranches.7.4', 'plusValueImmo.surtaxe.tranches.9.4'];
const NOMBRES = nombresFiscaux(TEXTE);

test('51r : chaque nombre des règles fiscales a sa ligne, sans trou ni ligne de trop', () => {
  const e = ecartsValeurs(NOMBRES, TABLEAU, SANS_EFFET);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(NOMBRES.length >= 144, 'aucun nombre perdu');
  assert.ok(Object.keys(FISCALITE).length > 20 && NOMBRES.every((n) => n.cle.split('.').reduce((/** @type {any} */ o, k) => o?.[k], FISCALITE) === Number(n.brut)), 'place de chaque nombre lue juste');
});

test('51r : chaque nombre changé, seul, fait échouer l\'essai nommé, sur une comparaison', async () => {
  const lignes = NOMBRES.filter((n) => TABLEAU[n.cle]?.test), sains = new Map();
  const r = await parPaquets(lignes, 4, (n) => voitLeNombre(lancer, CONFIG, TEXTE, n, TABLEAU[n.cle], sains));
  const e = lignes.map((n, i) => r[i] && `${n.cle} : ${r[i]}`).filter(Boolean);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
});

test('51r : nombre ajouté, retiré, sans raison, hors liste ou mal écrit : vu', () => {
  const t = '{ "version": 3, "a": { "taux": 0.15, "annees": [2025], "annee": { "plafond": 9 }, "texte": "x \\" 7" }, "b": { "parAnnee": { "2025": { "seuil": 3000 } } } }', n = nombresFiscaux(t);
  assert.deepEqual(n.map((x) => [x.cle, x.brut]), [['a.taux', '0.15'], ['a.annee.plafond', '9'], ['b.parAnnee.2025.seuil', '3000']]);
  const bon = { 'a.taux': { test: 't', titre: 'x', voit: 'calcul' }, 'a.annee.plafond': { test: 't', titre: 'x', voit: 'texte' }, 'b.parAnnee.2025.seuil': { sans_effet: 'r' } }, liste = ['b.parAnnee.2025.seuil'];
  const vu = (/** @type {any} */ change, l = liste) => ecartsValeurs(n, { ...bon, ...change }, l).join(' | ');
  assert.equal(vu({}), '');
  assert.match(ecartsValeurs(n, { 'a.annee.plafond': bon['a.annee.plafond'], 'b.parAnnee.2025.seuil': bon['b.parAnnee.2025.seuil'] }, liste).join(), /^a\.taux : aucun essai/);
  assert.match(vu({ c: { sans_effet: 'r' } }), /^c : absent des règles/);
  assert.match(vu({}, []), /hors de la liste fermée/);
  assert.match(vu({ 'b.parAnnee.2025.seuil': { sans_effet: ' ' } }), /sans raison/);
  assert.match(vu({ 'b.parAnnee.2025.seuil': bon['a.taux'] }), /pas sans effet dans le tableau/);
  assert.match(vu({ 'a.taux': { test: 't', voit: 'calcul' } }), /mal nommé/);
  assert.match(vu({ 'a.taux': { ...bon['a.taux'], voit: 'tout' } }), /« voit »/);
  assert.match(vu({ 'a.taux': { ...bon['a.taux'], sens: 'plus' } }), /« sens »/);
  assert.match(vu({ 'a.taux': { ...bon['a.taux'], sans_effet: 'r' } }), /test, titre, voit en trop/);
  assert.deepEqual([unSeulChange(t, n[0], 'plus').includes('"taux": 0.16,'), unSeulChange(t, n[2], 'moins').includes('"seuil": 2970 ')], [true, true]);
});

test('51r : essai rouge au départ, absent, qui ne charge pas les règles, ne voit pas le nombre ou plante : refusé', async () => {
  const n = nombresFiscaux('{ "a": { "taux": 0.15 } }')[0], l = { test: 't', titre: 'x' };
  const juge = (/** @type {string} */ sain, /** @type {string} */ change, posee = true) => voitLeNombre(async (_f, _t, panne) => (panne ? { etat: change, posee } : { etat: sain, posee: false }), 'c', '{ "a": { "taux": 0.15 } }', n, l, new Map());
  assert.equal(await juge('ok', 'rouge'), null);
  assert.match(String(await juge('rouge', 'rouge')), /devrait réussir : rouge/);
  assert.match(String(await juge('absent', 'rouge')), /devrait réussir : absent/);
  assert.match(String(await juge('ok', 'rouge', false)), /jamais chargé/);
  assert.match(String(await juge('ok', 'ok')), /sur une comparaison : ok/);
  assert.match(String(await juge('ok', 'autre-erreur')), /autre-erreur/);
});
