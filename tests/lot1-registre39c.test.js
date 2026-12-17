// Lot 1 de l'audit « outil pro » (17/12/2026, écart A9, D423) : registre 39 C de l'an dernier illisible = « non lu » dit, jamais un
// registre vide en silence (amortissements reportés à 0). Écrit AVANT le code (D65). Absent (jamais gardé) ≠ illisible (lecture en échec).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bDuRegistre, cumulDuRegistre, registresGardes } from '../api/_registre39c.js';

const panne = async () => { throw new Error('Supabase 503'); };

test('D423 : registre absent = vide (rien à reporter) ; lecture en échec = erreur levée, jamais vide', async () => {
  assert.deepEqual(await bDuRegistre(2026, async () => null), {});
  await assert.rejects(bDuRegistre(2026, panne), /registre 39 C 2025 illisible/);
  await assert.rejects(cumulDuRegistre(2026, panne, null), /registre 39 C 2025 illisible/);
  await assert.rejects(registresGardes(2026, panne, 2024), /registre 39 C 2024 illisible/);
  assert.deepEqual(await registresGardes(2026, async () => null, 2024), []);
});

test('D423 : le calcul LMNP dit le registre illisible dans les sources non lues (→ panne aux chiffres préparés) ; la signature refuse', () => {
  const lmnp = readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.ok(!/bDuRegistre\(an\)\.catch\(\(\) => \(\{\}\)\)/.test(lmnp), 'plus de registre vide en silence');
  assert.match(lmnp, /sourcesNonLues\.push\(`Registre 39 C/);
  assert.match(lmnp, /cumul\.erreur\) sourcesNonLues\.push/);
  const sig = readFileSync(new URL('../api/_signature.js', import.meta.url), 'utf8');
  assert.ok(!/cumulDuRegistre\(an, lire\)\.catch\(\(\) => \(\{\}\)\)/.test(sig), 'signature : registre illisible = refus, jamais un cumul vide');
});
