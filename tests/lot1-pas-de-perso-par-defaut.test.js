// D428 (lot 1 de l'audit « outil pro », écart A7 ; D39 ciblée, décision d'expert-comptable) : sur un compte personnel (mixte), seul un
// débit SANS piste pro est perso par défaut (hors activité par nature, cartes de la location = bunq seul, D396), avec sa source écrite ;
// un achat en ligne ou un débit qui a une piste (marchand de travaux, d'équipement, bien nommé) reste « à justifier ». Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
const { pointer } = await import('../robots/pointage.mjs');
const { POINTAGE } = await import('../api/_config.js');
const d = (libelle, compte = 'N26') => ({ date: '2031-03-02', libelle, montant: 12.3, sens: 'debit', compte });

test('BLOQUANT D428 : achat en ligne d’un compte perso = à justifier, jamais perso par défaut', () => {
  const [l] = pointer([d('CARTE X1 01/03 AMAZON PAYMENTS')], []);
  assert.equal(l.statut, 'à justifier');
  assert.equal(l.parDefautMixte, undefined);
  assert.deepEqual([l.date, l.montant, l.compte], ['2031-03-02', 12.3, 'N26']);
});

test('BLOQUANT D428 : marchand de travaux ou d’équipement sur un compte perso = à justifier', () => {
  for (const m of ['CARTE X1 01/03 LEROY MERLIN', 'CARTE X1 01/03 IKEA PARIS', 'CARTE X1 01/03 CASTORAMA']) assert.equal(pointer([d(m)], [])[0].statut, 'à justifier', m);
});

test('BLOQUANT D428 : débit perso sans piste pro = perso par défaut, avec sa source écrite (D396, CGI)', () => {
  const [l] = pointer([d('CARTE X1 01/03 MONOPRIX PARIS')], []);
  assert.equal(l.statut, 'sans facture');
  assert.equal(l.parDefautMixte, true);
  const src = (POINTAGE.reglesSourcees || {})[POINTAGE.sansFactureMixte];
  assert.match(src, /sans piste professionnelle/);
  assert.match(src, /D396/);
  assert.match(src, /CGI/);
});
