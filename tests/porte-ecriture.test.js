// SEC1, deuxième volet (lot 3, 05/12/2026 ; spécifications techniques ST2) : une écriture sur les vraies données (registre,
// décisions, chiffres notés, fiches des pièces) est refusée si la dernière sauvegarde réussie a plus de 26 h. Bornes 26 h / 26 h 01.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sauvegardeRecente, porteEcriture, SAUVEGARDE_MAX_H } from '../api/_porte.js';

const now = Date.parse('2026-12-05T20:00:00Z');

test('26 h pile passe, 26 h et 1 minute refuse ; jamais faite ou date illisible refuse', () => {
  assert.equal(SAUVEGARDE_MAX_H, 26);
  assert.equal(sauvegardeRecente('2026-12-04T18:00:00Z', now).ok, true);
  assert.equal(sauvegardeRecente('2026-12-04T17:59:00Z', now).ok, false);
  assert.equal(sauvegardeRecente(null, now).ok, false);
  assert.equal(sauvegardeRecente('illisible', now).ok, false);
  assert.match(sauvegardeRecente('2026-12-03T02:00:00Z', now).raison, /sauvegarde/);
});

test('porte : écriture refusée avec un message clair (423) ; acceptée si la sauvegarde est récente', async () => {
  await assert.rejects(porteEcriture({ lire: async () => ({ quand: '2026-12-03T02:00:00Z' }), maintenant: now }), (e) => e.status === 423 && /sauvegarde/.test(e.message));
  await assert.rejects(porteEcriture({ lire: async () => { throw new Error('mémoire 500'); }, maintenant: now }), (e) => e.status === 423, 'base illisible : refus');
  assert.deepEqual(await porteEcriture({ lire: async () => ({ quand: '2026-12-05T02:41:00Z' }), maintenant: now }), { ok: true });
});

test('la porte est appelée avant chaque écriture compta', async () => {
  const { readFileSync } = await import('node:fs');
  const lmnp = readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), gestion = readFileSync(new URL('../api/_gestion.js', import.meta.url), 'utf8'), pieces = readFileSync(new URL('../api/_pieces.js', import.meta.url), 'utf8');
  for (const [src, f] of [[lmnp, 'ajouterChargeLMNP'], [lmnp, 'majReportLMNP'], [lmnp, 'deciderDoc'], [lmnp, 'deciderPointage'], [gestion, 'deciderGestion'], [gestion, 'noterChiffre'], [pieces, 'passerPieces'], [pieces, 'verifierEmpreintes']]) {
    const i = src.indexOf(`export async function ${f}(`);
    assert.ok(i >= 0, f);
    assert.ok(/await porteEcriture\(/.test(src.slice(i, i + 1200)), `${f} passe par la porte`); // 06/12 (V6) : avec la période et le motif
  }
});
