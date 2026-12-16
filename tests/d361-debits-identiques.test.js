// D361 (16/12/2026) : 3 débits identiques d'un même relevé (3 commandes Amazon du même jour, même montant) = 3 opérations ;
// le même débit lu sur un 2e relevé (chevauchement, autre langue, même relevé sous 2 noms) reste compté une fois. Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
const { dedoublonner } = await import('../robots/pointage.mjs');
const op = (releve, extra = {}) => ({ compte: 'Banque X', date: '2031-03-31', montant: -45.59, sens: 'debit', libelle: 'CARTE X9999 30/03 BOUTIQUE Z / COMMERCE ELECTRONIQUE', releve, releveDu: '2031-03-01', releveAu: '2031-04-22', ...extra });

test('BLOQUANT D361 : 3 lignes identiques du même relevé → 3 débits', () => {
  assert.equal(dedoublonner([op('r1.pdf'), op('r1.pdf'), op('r1.pdf')]).length, 3);
});
test('BLOQUANT D361 : les mêmes 3 lignes sur un 2e relevé → toujours 3 (jamais 6)', () => {
  assert.equal(dedoublonner([op('r1.pdf'), op('r1.pdf'), op('r1.pdf'), op('r1-copie.pdf'), op('r1-copie.pdf'), op('r1-copie.pdf')]).length, 3);
});
test('BLOQUANT D361 : sans relevé d\'origine connu, règle d\'avant (une fois)', () => {
  assert.equal(dedoublonner([op(undefined), op(undefined)]).length, 1);
});
test('BLOQUANT D361 relecture : 1 ligne sur r1, 3 sur r2 → 3, dans les deux ordres ; même nom dans 2 dossiers = 2 relevés', () => {
  assert.equal(dedoublonner([op('r1.pdf'), op('r2.pdf'), op('r2.pdf'), op('r2.pdf')]).length, 3);
  assert.equal(dedoublonner([op('r2.pdf'), op('r2.pdf'), op('r2.pdf'), op('r1.pdf')]).length, 3);
  assert.equal(dedoublonner([op('r.pdf', { releveId: 'A/r.pdf' }), op('r.pdf', { releveId: 'B/r.pdf' })]).length, 1);
  assert.equal(dedoublonner([op('r1.pdf'), op('r1.pdf'), op(undefined)]).length, 2);
});
