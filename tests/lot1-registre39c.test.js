// Lot 1 de l'audit « outil pro » (17/12/2026, écart A9, D423) : registre 39 C de l'an dernier illisible = « non lu » dit, jamais un
// registre vide en silence (amortissements reportés à 0). Écrit AVANT le code (D65). Absent (jamais gardé) ≠ illisible (lecture en échec).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bDuRegistre, cumulDuRegistre, registresGardes, cumulAvecAnnee } from '../api/_registre39c.js';
import { etat39C } from '../api/_lmnp_calculs.js';
import { signerDeclaration } from '../api/_signature.js';

const panne = async () => { throw new Error('Supabase 503'); };

test('D423 : registre absent = vide (rien à reporter) ; lecture en échec = erreur levée, jamais vide', async () => {
  assert.deepEqual(await bDuRegistre(2026, async () => null), {});
  await assert.rejects(bDuRegistre(2026, panne), /registre 39 C 2025 illisible/);
  await assert.rejects(cumulDuRegistre(2026, panne, null), /registre 39 C 2025 illisible/);
  await assert.rejects(registresGardes(2026, panne, 2024), /registre 39 C 2024 illisible/);
  assert.deepEqual(await registresGardes(2026, async () => null, 2024), []);
  // le vrai etatLire rend {} pour une clé absente (api/_souvenirs.js) : même résultat que null
  assert.deepEqual(await bDuRegistre(2026, async () => ({})), {});
  assert.deepEqual(await registresGardes(2026, async () => ({}), 2024), []);
  await assert.rejects(cumulAvecAnnee(2026, null, panne, null), /illisible/);
});

test('D423 : le calcul LMNP dit le registre illisible dans les sources non lues (→ panne aux chiffres préparés) ; la signature refuse', () => {
  const lmnp = readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.ok(!/bDuRegistre\(an\)\.catch\(\(\) => \(\{\}\)\)/.test(lmnp), 'plus de registre vide en silence');
  assert.match(lmnp, /sourcesNonLues\.push\(`\$\{e\.message\} : amortissements reportés/);
  assert.match(lmnp, /if \(errCumul &&/);
  const sig = readFileSync(new URL('../api/_signature.js', import.meta.url), 'utf8');
  assert.ok(!/cumulDuRegistre\(an, lire\)\.catch\(\(\) => \(\{\}\)\)/.test(sig), 'signature : registre illisible = refus, jamais un cumul vide');
});

test('D423 : signature : registre de l’an dernier illisible = refus net, rien écrit', async () => {
  const ecrits = [];
  const lire = async (/** @type {string} */ k) => { if (k === 'registre39c:2025') throw new Error('Supabase 503'); return k === 'sauvegarde' ? { quand: new Date().toISOString() } : null; };
  const e39 = etat39C([{ nom: 'Arles', amort: 300000, recettes: 1000000, charges: 900000 }], { B: 0, C: 0, G: 0 });
  const feuille = { declaration: 'lmnp', titre: 'LMNP', an: 2026, version: 'v', empreinte: 'e'.repeat(64), lignes: [], totaux: [], signable: true, raisons: [], e39 };
  await assert.rejects(signerDeclaration({ decl: 'lmnp', an: 2026, feuille, lire, ecrire: async (/** @type {string} */ k) => { ecrits.push(k); }, journal: async () => {}, jeton: async () => null }), /registre 39 C 2025 illisible/);
  assert.deepEqual(ecrits, []);
});

test('D423 : mémoire pas configurée du tout (aucune donnée gardée) = absent, pas illisible', async () => {
  const nonBranchee = async () => { throw Object.assign(new Error('mémoire pas branchée'), { pasBranchee: true }); };
  assert.deepEqual(await bDuRegistre(2026, nonBranchee), {});
  assert.deepEqual(await registresGardes(2026, nonBranchee, 2024), []);
});
