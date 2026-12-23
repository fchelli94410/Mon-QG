// Contrôles LMNP du 06/12/2026 (étape 6, lot « Should / Could ») : L9 (même objet amorti deux fois, CP14), L10 (même recette
// sur deux biens, CP15), L6 (cumul des amortissements déduits par bien), L13 (LMP 23 000 € et autres revenus ; 100 et 120 nuits,
// CP22, CP23), L12 (fonds de travaux jamais en charge), L15 (l'écran dit l'heure de ses chiffres). Bornes des deux côtés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { doubleAmortissement, recetteDeuxBiens, fondsTravauxEnCharge } from '../api/_controles.js';
import { controlesSeuils, autresRevenusActivite, nuitsDuBien, seuilsLMNP } from '../api/_controles_compta.js';
import { registreDe, cumulAmortissements, cumulDuRegistre } from '../api/_registre39c.js';
import { etat39C } from '../api/_lmnp_calculs.js';
import { PERSO, LMNP } from '../api/_config.js';
import { testVraisPerso } from './aide-reglages-prives.js';
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';

const reg = registreEssai();
const obj = ([h, ...l]) => l.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]])));
const vrai = { charges: obj(reg.Charges), recettes: obj(reg.Recettes), amortissements: obj(reg.Amortissements) };

// ---------- L9 / CP14 : chauffe-eau du Havre amorti deux fois (incident du 26/11) ----------
test('CP14 : chauffe-eau du Havre déjà amorti dans l’onglet ET acheté « À amortir » dans les charges → signalé', () => {
  const amort = [{ Bien: 'Le Havre', Composant: 'Bâti', 'Montant 2026': 1205 }, { Bien: 'Le Havre', Composant: 'Chauffe-eau', 'Montant 2026': 52, Remarque: 'Plaquette Fideliance' }];
  const achat = { Date: '2026-03-10', Bien: 'Le Havre', Fournisseur: 'Leroy Merlin', Objet: 'Chauffe-eau 200 L', 'Montant TTC': 520, 'Déductible': 0, Traitement: 'À amortir', Remarque: '' };
  const r = doubleAmortissement(amort, 2026, [achat]);
  assert.equal(r.length, 1); assert.equal(r[0].code, 'double_amortissement'); assert.equal(r[0].bien, 'Le Havre'); assert.match(r[0].detail, /Chauffe-eau/);
  assert.deepEqual(doubleAmortissement(amort, 2026, [{ ...achat, Remarque: 'déjà compté par Fideliance' }]), [], 'la correction du 26/11 (« déjà compté ») éteint l’alerte');
  assert.deepEqual(doubleAmortissement(amort, 2026, [{ ...achat, Bien: 'Arles' }]), [], 'autre bien');
  assert.deepEqual(doubleAmortissement([{ Bien: 'Le Havre', Composant: 'Agencements', 'Montant 2026': 104 }], 2026, [achat]), [], 'composant générique : rien à comparer');
});

test('CP14 : même objet déduit en charge ET à amortir, ou deux fois à amortir (à 1 € près) → signalé', () => {
  const l = { Date: '2026-02-08', Bien: 'Le Havre', Fournisseur: 'Leroy Merlin', Objet: 'Chauffe-eau + kit', 'Montant TTC': 520, 'Déductible': 520, Traitement: 'Charge', Remarque: '' };
  const r = doubleAmortissement([], 2026, [l, { ...l, 'Montant TTC': 521, 'Déductible': 0, Traitement: 'À amortir' }]);
  assert.equal(r.length, 1); assert.match(r[0].detail, /déduit en charge ET amorti/);
  assert.equal(doubleAmortissement([], 2026, [{ ...l, Traitement: 'À amortir' }, { ...l, Traitement: 'À amortir (5 ans)', 'Montant TTC': 519 }]).length, 1, 'deux fois à amortir');
  assert.deepEqual(doubleAmortissement([], 2026, [l, { ...l, 'Montant TTC': 521.01, Traitement: 'À amortir' }]), [], '1,01 € d’écart');
  assert.deepEqual(doubleAmortissement([], 2026, [l, { ...l }]), [], 'deux charges : contrôle des doublons de charges, pas celui-ci');
  assert.deepEqual(doubleAmortissement([], 2026, [l, { ...l, Traitement: 'À amortir', Remarque: 'pas un doublon : 2 appareils' }]), []);
});

test('CP14 : deux lignes de l’onglet Amortissements pour le même objet, montant à 1 € près → signalé ; 1,01 € → non', () => {
  const a = { Bien: 'Le Havre', Composant: 'Chauffe-eau', 'Montant 2026': 52 };
  assert.equal(doubleAmortissement([a, { ...a, Composant: 'Chauffe-eau (Fideliance)', 'Montant 2026': '52,99' }], 2026).length, 1);
  assert.deepEqual(doubleAmortissement([a, { ...a, 'Montant 2026': 53.01 }], 2026), []);
  assert.deepEqual(doubleAmortissement([a, { ...a, Bien: 'Arles' }], 2026), []);
});

test('CP14 : vrai registre 2026 (copie de test) sans fausse alerte', () => {
  assert.deepEqual(doubleAmortissement(vrai.amortissements, 2026, vrai.charges), []);
});

// ---------- L10 / CP15 : recette Airbnb « T1 Paix » comptée sur deux biens (26/10) ----------
test('CP15 : « T1 Paix » (25 004 €) compté pour Courbevoie et Saint-Maurice → signalé ; au centime près (relecture : 0,01 €)', () => {
  const l = { Date: '2025', Bien: 'Courbevoie', Source: 'Airbnb', Objet: 'Airbnb « T1 Paix », année', Montant: 25004, 'Compté': 'Oui', Remarque: '' };
  const r = recetteDeuxBiens([l, { ...l, Bien: 'Saint-Maurice', Montant: '25 004,00' }]); // inventé
  assert.equal(r.length, 1); assert.equal(r[0].code, 'recette_deux_biens'); assert.match(r[0].detail, /Courbevoie et Saint-Maurice/);
  assert.deepEqual(recetteDeuxBiens([l, { ...l, Bien: 'Saint-Maurice', Montant: 25004.02 }]), []); // inventé
  assert.deepEqual(recetteDeuxBiens([l, { ...l, Bien: 'Saint-Maurice', 'Compté': 'Non' }]), [], 'la correction (une seule ligne comptée) éteint l’alerte');
  assert.deepEqual(recetteDeuxBiens([l, { ...l }]), [], 'même bien : pas ce contrôle');
  assert.deepEqual(recetteDeuxBiens(vrai.recettes), [], 'vrai registre 2026');
});

// ---------- L6 : cumul des amortissements réellement déduits par bien ----------
const biens = (k) => [{ nom: 'Arles', amort: 300000 * k, recettes: 1000000, charges: 900000 }, { nom: 'Courbevoie', amort: 100000 * k, recettes: 500000, charges: 450000 }];
test('L6 : déduit de l’année = dotations − C + G ; cumul par bien = somme des années', () => {
  const e1 = etat39C(biens(1), { B: 0, C: 250000, G: 0 });
  const r1 = registreDe(e1, 2026);
  assert.deepEqual(r1.biens.map((b) => b.deduit), e1.biens.map((b) => b.dotations - b.C + b.G));
  const e2 = etat39C(biens(1), { B: e1.total.H, C: 0, G: 120000, ardParBien: Object.fromEntries(r1.biens.map((b) => [b.nom, b.H])) });
  const r2 = registreDe(e2, 2027, {}, Object.fromEntries(r1.biens.map((b) => [b.nom, { cumul: b.cumulDeduit, complet: b.cumulComplet, depuis: b.cumulDepuis }])));
  const c = cumulAmortissements([r2, r1]);
  assert.deepEqual(c.constats, []);
  for (const b of r2.biens) {
    assert.equal(c.parBien[b.nom].cumul, c.parBien[b.nom].parAn[2026] + c.parBien[b.nom].parAn[2027]);
    assert.equal(c.parBien[b.nom].cumul, b.cumulDeduit);
  }
  assert.equal(r1.biens.reduce((s, b) => s + b.deduit, 0) + r2.biens.reduce((s, b) => s + b.deduit, 0), 400000 - 250000 + 400000 + 120000);
});

test('L6 : cumul gardé faux (1 centime) ou année manquante → à vérifier', () => {
  const r1 = registreDe(etat39C(biens(1), { B: 0, C: 0, G: 0 }), 2026);
  const r2 = registreDe(etat39C(biens(1), { B: 0, C: 0, G: 0 }), 2027, {}, Object.fromEntries(r1.biens.map((b) => [b.nom, { cumul: b.cumulDeduit, complet: b.cumulComplet, depuis: b.cumulDepuis }])));
  r2.biens[0].cumulDeduit += 1;
  const c = cumulAmortissements([r1, r2]);
  assert.equal(c.constats.length, 1); assert.equal(c.constats[0].code, 'cumul_amortissements_ecart'); assert.equal(c.constats[0].bien, 'Arles');
  const r3 = registreDe(etat39C(biens(1), { B: 0, C: 0, G: 0 }), 2028);
  assert.ok(cumulAmortissements([r1, r3]).constats.some((x) => /2027 absent/.test(x.detail)));
});

test('L6 : cumul de l’an passé relu ; outil : année en cours ajoutée aux années gardées', async () => {
  const r1 = registreDe(etat39C(biens(1), { B: 0, C: 0, G: 0 }), 2026);
  const m = new Map([['registre39c:2026', r1]]);
  const lire = async (k) => m.get(k) ?? null;
  assert.deepEqual(await cumulDuRegistre(2027, lire, null), { Arles: { cumul: 300000, complet: false, depuis: 2026 }, Courbevoie: { cumul: 100000, complet: false, depuis: 2026 } });
  assert.deepEqual(await cumulDuRegistre(2026, async () => null, null), {}); // null : sans le cumul d'ouverture de la config
  const { cumulAvecAnnee } = await import('../api/_registre39c.js');
  const c = await cumulAvecAnnee(2027, etat39C(biens(1), { B: 0, C: 0, G: 0 }), lire, null);
  assert.equal(c.depuis, 2026); assert.deepEqual(c.constats, []);
  assert.equal(c.parBien.Arles.cumul, 600000); assert.equal(c.parBien.Courbevoie.cumul, 200000);
});

// ---------- L13 / CP22, CP23 : seuils ----------
const code = (r, k) => r.find((x) => x.code.startsWith(k));
test('CP22 : LMP si recettes > 23 000 € ET > autres revenus d’activité (bloquant) ; bornes', () => {
  const s = (recettes, autres) => code(controlesSeuils({ recettesMeublees: recettes, autresRevenusActivite: autres, nuitsResidencePrincipale: 0 }), 'lm');
  assert.equal(s(2300000, 0).code, 'lmnp', '23 000,00 € : pas « au-dessus »');
  assert.equal(s(2300001, 0).code, 'lmp'); assert.equal(s(2300001, 0).ok, false); assert.equal(s(2300001, 0).bloquant, true);
  assert.equal(s(3000000, 3000000).code, 'lmnp', 'recettes = autres revenus : pas « au-dessus »');
  assert.equal(s(3000001, 3000000).code, 'lmp');
  assert.deepEqual([s(3000000, null).code, s(3000000, null).ok, s(3000000, null).bloquant], ['lmp_a_verifier', false, true], 'relecture G3 : LMP impossible à exclure = bloquant');
  const ind = code(controlesSeuils({ recettesMeublees: 7024459, autresRevenusActivite: null, autresRevenusAnPasse: 2876500 }), 'lm');
  assert.match(ind.nom, /l'an passé : 28\s765,00\s€, les recettes les dépassent/); assert.equal(ind.bloquant, true);
  assert.equal(s(1000000, null).code, 'lmnp', 'sous 23 000 € : LMNP sans connaître les autres revenus');
});

test('CP23 : Saint-Maurice : 100 nuits ok, 101 à 120 alerte mineure, 121 bloquant ; inconnu = à renseigner', () => {
  const n = (x) => code(controlesSeuils({ recettesMeublees: 0, nuitsResidencePrincipale: x }), 'nuits');
  assert.deepEqual([n(100).code, n(100).ok], ['nuits_ok', true]);
  assert.deepEqual([n(101).code, n(101).ok, n(101).bloquant], ['nuits_alerte', false, false]);
  assert.deepEqual([n(120).code, n(120).bloquant], ['nuits_alerte', false]);
  assert.deepEqual([n(121).code, n(121).ok, n(121).bloquant], ['nuits_depassees', false, true]);
  assert.deepEqual([n(null).code, n(null).ok, n(null).bloquant], ['nuits_a_renseigner', false, false], 'inconnu : montré, jamais caché');
});

testVraisPerso('L13 : nuits lues dans les recettes comptées ; autres revenus lus dans la déclaration', () => {
  const r = [{ Bien: 'Saint-Maurice', Objet: 'Booking mars (12 nuits)', 'Compté': 'Oui' }, { Bien: 'Saint-Maurice', Objet: 'Airbnb', Remarque: '3 nuitées', 'Compté': 'Oui' }, { Bien: 'Saint-Maurice', Objet: '40 nuits', 'Compté': 'Non' }, { Bien: 'Arles', Objet: '50 nuits', 'Compté': 'Oui' }];
  assert.equal(nuitsDuBien(r, /saint[- ]?maurice/i), 15);
  assert.equal(nuitsDuBien(vrai.recettes, /saint[- ]?maurice/i), null, 'registre réel : nuits à renseigner, jamais 0 inventé');
  assert.equal(autresRevenusActivite(PERSO.annee2025), 2765500, '2025 : revenus de gérant 27 655 €');
  assert.equal(autresRevenusActivite({ cases2042: { cases: { '1AJ': 30000, '1GB': 1000 } } }), 3100000);
  assert.equal(autresRevenusActivite(null), null);
  const reel = seuilsLMNP(7024459, vrai.recettes, PERSO, 2026, LMNP.biens);
  assert.deepEqual(reel.map((c) => [c.code, c.ok, c.bloquant]), [['lmp_a_verifier', false, true], ['nuits_a_renseigner', false, false], ['cfe_due', false, false]], '2026 réel : autres revenus 2026 inconnus = bloquant (G3) ; nuits à renseigner ; CFE due');
  assert.equal(reel[1].bien, 'Saint-Maurice');
});

// ---------- L12 : fonds de travaux jamais en charge ----------
essaiVraiRegistre()('L12 : fonds de travaux passé en charge → à vérifier ; « retiré » dans la remarque → non', () => {
  const l = { Date: '2026-10-05', Bien: 'Courbevoie', Fournisseur: 'L’ADB', Objet: 'Cotisation fonds de travaux (loi ALUR)', 'Montant TTC': 31.4, 'Déductible': 31.4, Traitement: 'Charge', Remarque: '' };
  const r = fondsTravauxEnCharge([l]);
  assert.equal(r.length, 1); assert.equal(r[0].code, 'fonds_travaux_en_charge'); assert.equal(r[0].montant, 31.4);
  assert.deepEqual(fondsTravauxEnCharge([{ ...l, Objet: '4 appels + régul 2025', Remarque: 'Fonds travaux 31,40 retiré' }]), []);
  assert.deepEqual(fondsTravauxEnCharge([{ ...l, Traitement: 'Exclu' }]), [], 'hors charges');
  assert.deepEqual(fondsTravauxEnCharge([{ ...l, 'Montant TTC': -31.4, 'Déductible': -31.4 }]), [], 'remboursement');
  assert.equal(fondsTravauxEnCharge([{ ...l, Objet: 'Appel de fonds T4 2026', Remarque: 'part fonds travaux non déductible à isoler' }]).length, 1, 'part comprise, pas encore isolée');
  const vraies = fondsTravauxEnCharge(vrai.charges);
  assert.deepEqual(vraies.map((x) => [x.bien, x.code, x.periode]).sort(), [['Le Havre', 'appel_fonds_travaux', '2026-02'], ['Saint-Maurice', 'fonds_travaux_en_charge', '2026-10'], ['Saint-Maurice', 'fonds_travaux_probable', '2026-01'], ['Saint-Maurice', 'fonds_travaux_probable', '2026-04'], ['Saint-Maurice', 'fonds_travaux_probable', '2026-07']], 'registre réel : appel de travaux du Havre ; T4 de Saint-Maurice et ses 3 autres appels');
});

// ---------- L15 : l'écran dit l'heure de ses chiffres ----------
test('L15 : l’onglet Chiffres affiche l’heure du calcul (maj), gardée avec le cache de 5 minutes', () => {
  const js = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  const vue = js.slice(js.indexOf('function vueChiffres()'), js.indexOf('async function chargerImpot'));
  assert.match(vue, /\$\{heureChiffres\(c\)\}/);
  assert.match(js, /const heureChiffres = \(c\) =>[\s\S]{0,200}c\.maj/);
  const srv = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(srv, /maj: new Date\(\)\.toISOString\(\)/);
  assert.match(srv, /cacheChiffres\.t < 5 \* 60000\) return cacheChiffres\.data/, 'copie de 5 minutes au plus, avec son heure d’origine');
});

test('L13 : CFE : cotisation minimum non due jusqu’à 5 000 € de recettes, due au-dessus (à vérifier, non bloquant)', () => {
  const c = (r) => code(controlesSeuils({ recettesMeublees: r, nuitsResidencePrincipale: 0 }), 'cfe');
  assert.deepEqual([c(500000).code, c(500000).ok], ['cfe_exoneree', true], '5 000,00 € : exonérée');
  assert.deepEqual([c(500001).code, c(500001).ok, c(500001).bloquant], ['cfe_due', false, false]);
  assert.match(c(7024459).nom, /15\/12/);
});
