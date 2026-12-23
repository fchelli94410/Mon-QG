// Lot FCI-B3-raisons-1 (listes de cas fci/cas-B3-abandons.md et cas-B3-frais-octobre.md, relues : aucun lecteur, raisons exactes) :
// pièce attendue des rubriques d'inventaire FCI abandons-cc, frais-od, tva-od ; aucune preuve programmée. Aucune donnée réelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const C = req('../config/classement-entites.json');
const rub = (id) => C.entites.FCI.inventaire.rubriques.find((r) => r.id === id);

test('raisons1-1 : abandons de comptes courants : accord du créancier daté, signature, clause de retour ; aucune preuve programmée', () => {
  const r = rub('abandons-cc');
  for (const t of ['accord de la société créancière daté au plus tard du dernier jour de l\'exercice', 'signature', 'clause de retour à meilleure fortune', 'C. civ. art. 1350', 'C. com. art. L123-21']) assert.ok(r.piece.includes(t) || r.source.includes(t), t);
  assert.equal(r.preuve, undefined);
});

test('raisons1-2 : frais en OD : ticket de chaque ligne au nom de la société, usage professionnel, virement ; TVA : facture au nom de la société', () => {
  const f = rub('frais-od');
  for (const t of ['ticket ou facture de chaque ligne', 'usage professionnel', 'virement de remboursement', 'la note seule']) assert.ok(f.piece.includes(t), t);
  assert.equal(f.preuve, undefined);
  const v = rub('tva-od');
  assert.ok(v.piece.includes('établie au nom de la société'));
  assert.ok(/CGI art\. 271 II-1-a/.test(v.source || ''));
  assert.equal(v.preuve, undefined);
});
