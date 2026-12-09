// Lot D66, règle C2 de Franck (09/12/2026) : messages de /compta = une puce par point, 10 mots au plus, l'action à faire ;
// numéros, fichiers, sources dans un détail replié ; mois qui se suivent regroupés (« février à novembre »).
// Briques communes de public/compta-ui.js (utilisées par l'écran et par api/_compta_cashflow.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
const ui = globalThis.ComptaUI;

test('mois regroupés : suite = « février à novembre », trous dits, deux mois = virgule, plusieurs années = année écrite', () => {
  const m = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `2026-${String(a + i).padStart(2, '0')}`);
  assert.equal(ui.moisGroupes(m(2, 11)), 'février à novembre');
  assert.equal(ui.moisGroupes(['2026-03']), 'mars');
  assert.equal(ui.moisGroupes(['2026-01', '2026-02']), 'janvier, février');
  assert.equal(ui.moisGroupes(['2026-01', '2026-03', '2026-04', '2026-05', '2026-09']), 'janvier, mars à mai et septembre');
  assert.equal(ui.moisGroupes(['2026-05', '2026-01', '2026-05']), 'janvier et mai', 'ordre et doublons sans effet');
  assert.equal(ui.moisGroupes(['2025-12', '2026-01']), 'décembre 2025, janvier 2026');
  assert.equal(ui.moisGroupes([2, 3, 4], 2026), 'février à avril');
  assert.equal(ui.moisGroupes([]), ''); assert.equal(ui.moisGroupes(['n’importe quoi']), '');
});

test('exemples validés par Franck : 10 mots au plus', () => {
  for (const t of ['Montévrain : lien du prêt LCL à confirmer', `Saint-Maurice : échéances BRED de ${ui.moisGroupes(['2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'])} non lues`]) {
    assert.ok(ui.mots(t) <= 10, t);
  }
  assert.equal(ui.mots('A : b c'), 3, '« : » ne compte pas');
});

test('puces : texte court visible, détail (numéro, fichier, source) replié, échappé, doublons retirés', () => {
  const h = ui.puces([{ texte: 'Montévrain : lien du prêt LCL à confirmer', detail: 'prêt n° 123 lu dans « x.pdf »' }, 'Relevés 2026 à pointer', 'Relevés 2026 à pointer', { texte: '<b>' }]);
  assert.equal((h.match(/<li>/g) || []).length, 3);
  assert.match(h, /^<ul class="puces">/);
  assert.match(h, /<li>Montévrain : lien du prêt LCL à confirmer<details class="cf-det"><summary>détail<\/summary><div class="s">prêt n° 123 lu dans « x\.pdf »<\/div><\/details><\/li>/);
  const visible = h.replace(/<details[\s\S]*?<\/details>/g, '');
  assert.doesNotMatch(visible, /123|x\.pdf/, 'numéro et fichier jamais visibles sans ouvrir');
  assert.match(h, /&lt;b&gt;/); assert.equal(ui.puces([]), ''); assert.equal(ui.puces(null), '');
});

test('C2 onglet Papiers : notes en puces de 10 mots au plus, réponse « pas un doublon » courte', () => {
  require('../public/compta-papiers.js');
  const h = globalThis.ComptaVues.papiers({ id: 'lmnp' }, { annee: 2026, total: {}, manquants: [], banque: { moisManquants: [], comptesManquants: [], aJustifier: [], entrees: { questions: [{ date: '2026-01-02', montant: 1 }] } } }, ui);
  const lis = h.match(/<li>[^<]*/g) || [];
  assert.ok(lis.length >= 2);
  for (const li of lis) assert.ok(ui.mots(li.slice(4)) <= 10, li);
  assert.ok(ui.mots(globalThis.ComptaVues.papiersPasDoublon) <= 10);
});
