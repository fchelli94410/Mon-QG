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

test('la porte est appelée AVANT toute écriture compta (dans le corps de chaque fonction)', async () => {
  const { readFileSync } = await import('node:fs');
  const lire = (f) => readFileSync(new URL(`../api/${f}`, import.meta.url), 'utf8');
  const lmnp = lire('_lmnp_decisions.js'), gestion = lire('_gestion.js'), pieces = lire('_pieces.js'), entrees = lire('_lmnp_entrees.js');
  // écritures : PUT / PATCH OneDrive, écriture dans qg_etat ou la base, nouvelle version (V6)
  const ECRIT = /method: '(PUT|PATCH|POST|DELETE)'|ecrireJson\(|ecrirePlage\(|etatEcrire\(|\becrire\(|avecVersion\(|\.modifier\(|\.inserer\(|upsert/;
  for (const [src, f] of [[lmnp, 'ajouterChargeLMNP'], [lmnp, 'majReportLMNP'], [lmnp, 'deciderDoc'], [lmnp, 'deciderPointage'], [gestion, 'deciderGestion'], [gestion, 'noterChiffre'], [entrees, 'deciderEntreeLMNP'], [pieces, 'passerPieces'], [pieces, 'verifierEmpreintes']]) {
    const i = src.indexOf(`export async function ${f}(`);
    assert.ok(i >= 0, f);
    const fin = src.indexOf('\nexport ', i + 10), corps = src.slice(i, fin < 0 ? undefined : fin);
    const porte = corps.search(/await porteEcriture\(/), ecrit = corps.search(ECRIT);
    assert.ok(porte > 0, `${f} passe par la porte`);
    assert.ok(ecrit < 0 || porte < ecrit, `${f} : la porte vient avant la première écriture`);
  }
});
