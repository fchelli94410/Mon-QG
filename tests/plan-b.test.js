// FC4 (06/12/2026) : mode d'emploi manuel par déclaration (plan B) : un export qui suffit sans Mon QG (cases, montants, pièces,
// totaux, étapes) et un document docs/PLAN-B-DECLARATIONS.md ; export possible hors ligne (scripts/plan-b.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exporterPlanB, declarationsPlanB } from '../api/_plan_b.js';
import { construireFeuille } from '../api/_feuille.js';
import { DECLARATIONS } from '../api/_signature.js';
import { OPS } from '../api/_ops_compta.js';
import { EFI } from '../api/_config.js';
import { planBHorsLigne } from '../scripts/plan-b.mjs';
import { testVraisPerso } from './aide-reglages-prives.js';

const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const liasse = { b: { 310: 1328500, 352: 1328500, 354: 0 }, a: { cases: { 180: 5566400 } }, d2042: { '5NA': 1328500, '5NY': 0 }, controles: [{ libelle: '2033-B 310 = recettes − charges', ok: false }] };
const feuille = () => construireFeuille(EFI.lmnp, liasse, { an: 2025, sources: { resultat: [{ nom: 'Registre 2025 › Recettes' }] } });

test('FC4 : chaque déclaration gérée a son mode d’emploi (perso, LMNP, FCI, Chelsy)', () => {
  assert.deepEqual([...declarationsPlanB()].sort(), [...DECLARATIONS].sort());
});

test('FC4 : l’export suffit sans Mon QG : où déposer, étapes, chaque case avec montant et pièce, totaux, contrôles rouges', () => {
  const f = feuille(), t = exporterPlanB('lmnp', f, { an: 2025, maintenant: '2027-05-01T10:00:00Z' });
  assert.match(t, /^# Plan B : .*2031.*\(2025\)/);
  assert.match(t, /## Où déposer\n\nimpots\.gouv\.fr/);
  assert.match(t, /## Étapes\n\n1\. /);
  for (const l of f.lignes) assert.ok(t.includes(`| ${l.n} | ${l.formulaire} | ${l.case} |`), `case ${l.formulaire} ${l.case} absente de l’export`);
  assert.match(t, /\| 2033-B \| 310 \| .* \| 13 285 € \| Registre 2025 › Recettes \| ROUGE /);
  assert.match(t, /Total du bilan \(2033-A, case 180\) : 55 664 €/);
  assert.match(t, /\*\*contrôle rouge : 2033-B 310 = recettes − charges\*\*/);
  assert.match(t, /Dossier OneDrive : « .+ »/);
  assert.match(t, /SANS PIÈCE/, 'une case sans pièce est écrite en clair');
});

test('FC4 : feuille impossible à calculer = le mode d’emploi sort quand même', () => {
  const t = exporterPlanB('fci', null, { an: 2026 });
  assert.match(t, /Feuille non calculée/);
  assert.match(t, /2572/);
  assert.throws(() => exporterPlanB('inconnue', null, { an: 2026 }), /pas de mode d'emploi/);
});

testVraisPerso('FC4 : export hors ligne de la déclaration perso, sans réseau (ni Vercel, ni Supabase, ni OneDrive)', async () => {
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => { throw new Error('réseau interdit dans ce test'); });
  try {
    const t = await planBHorsLigne('perso', 2025);
    assert.match(t, /\| 2042 \| 1GB \| .* \| 27 655 € \|/);
    assert.match(t, /5GA à 5GJ/);
  } finally { globalThis.fetch = avant; }
});

test('FC4, FC3, P7, P9 : routes servies par api/_ops_compta.js et branchées dans api/home.js ; lien « plan B » à l’écran', () => {
  for (const op of ['planb', 'saisie', 'deficits', 'archives']) {
    assert.ok(OPS.includes(op), `${op} absent de OPS`);
    assert.ok(lire('api/home.js').includes(`'${op}'`), `${op} pas routé dans api/home.js`);
  }
  assert.match(lire('public/feuille.js'), /op=planb/);
});

test('FC4 : le document du plan B couvre chaque déclaration et dit ce qui reste à vérifier', () => {
  const d = lire('docs/PLAN-B-DECLARATIONS.md');
  for (const x of ['2031', '2033', '2042 C PRO', '2044', '2065', '2572', '2072', 'DRI', '3916', '5GA à 5GJ', 'scripts/plan-b.mjs']) assert.ok(d.includes(x), `${x} absent du plan B`);
  assert.match(d, /à vérifier/);
});
