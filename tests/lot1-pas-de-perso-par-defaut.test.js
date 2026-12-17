// D428 (lot 1 de l'audit « outil pro », écart A7 ; D39 de Franck du 08/12/2026 15 h 30, qui remplace D28) : une dépense sans facture
// d'un compte mixte n'est JAMAIS rangée « perso par défaut » : elle reste « à justifier » (ni perso ni pro, à rattacher par marchand),
// avec date, montant et compte, pour la revue unique. Un marchand décidé (perso ou pro) garde sa décision. Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
const { pointer } = await import('../robots/pointage.mjs');
const { POINTAGE } = await import('../api/_config.js');

test('BLOQUANT D428 : réglage « perso par défaut » absent des réglages', () => {
  assert.equal(POINTAGE.sansFactureMixte, undefined);
  assert.ok(!Object.keys(POINTAGE.reglesSourcees || {}).some((k) => /par défaut/.test(k)));
});

test('BLOQUANT D428 : débit sans facture d’un compte mixte = à justifier (date, montant, compte gardés), jamais perso', () => {
  const r = pointer([{ date: '2031-03-02', libelle: 'CARTE X1 01/03 MAGASIN QUELCONQUE', montant: 12.3, sens: 'debit', compte: 'N26' }], []);
  assert.equal(r[0].statut, 'à justifier');
  assert.equal(r[0].piste, 'à rattacher');
  assert.equal(r[0].parDefautMixte, undefined);
  assert.ok(!/perso/i.test(String(r[0].raison || '')));
  assert.deepEqual([r[0].date, r[0].montant, r[0].compte], ['2031-03-02', 12.3, 'N26']);
});

test('BLOQUANT D428 : marchand décidé perso par la personne = décidé (sa décision reste)', () => {
  const r = pointer([{ date: '2031-03-02', libelle: 'CARTE X1 01/03 MONOPRIX PARIS', montant: 12.3, sens: 'debit', compte: 'N26' }], [], { 'marchand|monoprix': 'perso|2031-01-07' });
  assert.equal(r[0].statut, 'décidé');
});
