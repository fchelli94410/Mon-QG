// P7 et FC3 (06/12/2026) : déficits LMNP préremplis par l'administration comparés au registre (cases 5GA à 5GJ), et montants
// relus sur impots.gouv après la saisie comparés case par case à la feuille de contrôle (api/_declaration_controles.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { casesDeficitsLMNP, verifierDeficitsPreremplis, comparerSaisie, casesDuTexte } from '../api/_declaration_controles.js';
import { calculerChiffres } from '../api/_lmnp.js';
import { construireFeuille } from '../api/_feuille.js';
import { feuillePerso } from '../api/_signature.js';
import { EFI, PERSO } from '../api/_config.js';

const REG = [{ an: 2019, montant: 14219 }, { an: 2020, montant: 7718 }];

test('P7 : 5GA = N-10 … 5GJ = N-1 (2042 C PRO des revenus 2025 : 5GA = 2015, 5GF = 2020, 5GJ = 2024)', () => {
  const c = casesDeficitsLMNP(2025);
  assert.equal(Object.keys(c).length, 10);
  assert.equal(c['5GA'], 2015); assert.equal(c['5GF'], 2020); assert.equal(c['5GJ'], 2024);
  assert.equal(casesDeficitsLMNP(2024)['5GF'], 2019);
});

test('P7 : préremplissage juste = rien à signaler', () => {
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: REG, declare: { '5GE': 14219, '5GF': '7 718' } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.ecarts, []);
  assert.deepEqual(r.lignes.map((x) => [x.case, x.an, x.monQG, x.declare]), [['5GE', 2019, 14219, 14219], ['5GF', 2020, 7718, 7718]]);
});

test('P7 : préremplissage faux = signalé case par case (montant faux, déficit oublié, déficit en trop)', () => {
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: REG, declare: { '5GF': 7841, '5GH': 500 } });
  assert.equal(r.ok, false);
  assert.equal(r.ecarts.length, 3);
  assert.match(r.ecarts.find((e) => e.includes('5GE')), /déficit de 2019.*impots\.gouv dit 0 €, Mon QG 14 219 €/);
  assert.match(r.ecarts.find((e) => e.includes('5GF')), /impots\.gouv dit 7 841 €, Mon QG 7 718 € \(écart 123 €\)/);
  assert.match(r.ecarts.find((e) => e.includes('5GH')), /déficit de 2022.*500 €, Mon QG 0 €/);
  assert.ok(r.controles.some((c) => /5GF/.test(c.nom) && !c.ok));
});

test('P7 : déficit sans année, déficit de plus de dix ans et case BIC hors meublé remplie : signalés', () => {
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: [...REG, { an: null, montant: 100 }, { an: 2014, montant: 50 }], declare: { '5GE': 14219, '5GF': 7718, '5RO': 7718, '5GX': 1 } });
  assert.equal(r.ok, false, 'année inconnue : impossible de vérifier');
  assert.ok(r.points.some((p) => /sans année d'origine/.test(p)));
  assert.ok(r.points.some((p) => /2014.*plus de dix ans/.test(p)));
  assert.ok(r.points.some((p) => /5RO.*écrit deux fois/.test(p)));
});

test('P7 sur les vraies données : déclaration des revenus 2024 (5GF, 5GG) = registre ; doublon 5RO / 5RP signalé', () => {
  const j = JSON.parse(fs.readFileSync(new URL('./registre-2026.json', import.meta.url), 'utf8'));
  const obj = (v) => { const [h, ...l] = v; return l.map((x) => Object.fromEntries(h.map((c, k) => [c, x[k]]))); };
  const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports), an: 2026 });
  const registre = ch.fiscal.deficitsParAn.debut.map((x) => ({ an: x.an, montant: Math.round(x.montant / 100) }));
  const r = verifierDeficitsPreremplis({ revenus: 2024, registre, declare: PERSO.annee2024.cases2042.cases });
  assert.deepEqual(r.ecarts, [], 'les cases 5GF (2019) et 5GG (2020) de la déclaration 2024 tombent juste');
  assert.equal(r.lignes.length, 2);
  assert.ok(r.points.some((p) => p.includes('5RO')) && r.points.some((p) => p.includes('5RP')), 'doublon de la déclaration 2024 vu');
});

// --- FC3 ---
const liasse = { b: { 310: 1409600, 352: 1409600, 354: 0 }, a: { cases: { 180: 5566400 } }, d2042: { '5NA': 1409600, '5NY': 0 }, controles: [] };
const efiMini = { id: 'lmnp', declaration: 'LMNP', lignes: EFI.lmnp.lignes.filter((l) => ['180', '310', '352', '354', '5NA'].includes(l.case)), totaux: EFI.lmnp.totaux };
const feuille = () => construireFeuille(/** @type {any} */ (efiMini), liasse, { an: 2025, sources: {} });

test('FC3 : saisie identique à la feuille = rien à signaler ; tout relu = complet', () => {
  const f = feuille();
  const r = comparerSaisie(f, { cases: { 180: 55664, 310: '14 096', 352: 14096, 354: 0, '5NA': 14096 }, totaux: { 'Total du bilan (2033-A, case 180)': 55664 } });
  assert.equal(r.ok, true); assert.equal(r.complet, true);
  assert.ok(r.lignes.every((x) => x.statut === 'ok'));
});

test('FC3 : un écart de saisie est signalé avec sa case, son formulaire et les deux montants ; le total donne la ligne probable', () => {
  const f = feuille();
  const r = comparerSaisie(f, { cases: { '2033-B 310': 14069, '5NA': 14096 }, totaux: { 'Résultat comptable (2033-B, ligne 310)': 14069 } });
  assert.equal(r.ok, false); assert.equal(r.complet, false);
  assert.equal(r.lignes.find((x) => x.case === '310').statut, 'écart');
  assert.match(r.ecarts[0], /2033-B case 310 .*saisi 14 069 €, feuille 14 096 € \(écart -27 €\)/);
  assert.ok(r.ecarts.some((e) => /Résultat comptable.*ligne probable : 2033-B 310/.test(e)));
  assert.ok(r.nonRelues > 0, 'les cases non relues sont comptées');
});

test('FC3 : case saisie absente de la feuille, montant illisible : signalés', () => {
  const r = comparerSaisie(feuille(), { cases: { '5NY': 300, '5NA': '14.096' } });
  assert.ok(r.ecarts.some((e) => /5NY saisie \(300 €\) mais absente de la feuille/.test(e)));
  assert.ok(r.ecarts.some((e) => /5NA : montant relu illisible/.test(e)));
});

test('FC3 : même numéro sur deux formulaires = il faut écrire le formulaire (pas de comparaison au hasard)', () => {
  const efi = { id: 'is', declaration: 'IS', unite: 'euros', lignes: [{ formulaire: '2065', case: 'impot', clair: 'IS', valeur: 'x' }, { formulaire: '2572', case: 'impot', clair: 'IS', valeur: 'y' }] };
  const f = construireFeuille(/** @type {any} */ (efi), { x: 100, y: 100, controles: [] }, { an: 2025 });
  assert.ok(comparerSaisie(f, { cases: { impot: 90 } }).lignes.every((x) => x.statut === 'non relue'));
  const r = comparerSaisie(f, { cases: { '2572 impot': 90 } });
  assert.deepEqual(r.lignes.map((x) => x.statut), ['non relue', 'écart']);
});

test('FC3 : cases lues dans le texte du PDF de la déclaration (lecture mécanique), absentes rendues à part', () => {
  const t = 'Rémunérations 1GB 27 655\nDéficits 2020 5GF : 7 841,00 €\nCSG 6DE 163';
  const r = casesDuTexte(t, ['1GB', '5GF', '6DE', '7JW']);
  assert.deepEqual(r.cases, { '1GB': 27655, '5GF': 7841, '6DE': 163 });
  assert.deepEqual(r.nonTrouvees, ['7JW']);
});

test('FC3 sur la vraie feuille perso 2025 : les cases déposées relues = feuille, un chiffre changé = écart', async () => {
  const f = await feuillePerso(2025);
  assert.ok(f, 'feuille perso 2025');
  const cases = { ...PERSO.annee2025.cases2042.cases };
  assert.equal(comparerSaisie(f, { cases }).ok, true);
  const r = comparerSaisie(f, { cases: { ...cases, '1GB': 27565 } });
  assert.equal(r.ok, false);
  assert.match(r.ecarts.join(' '), /1GB .*saisi 27 565 €, feuille 27 655 €/);
});
