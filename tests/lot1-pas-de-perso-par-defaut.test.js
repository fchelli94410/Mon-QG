// D428 (lot 1 de l'audit « outil pro », écart A7 ; D39 ciblée, décision d'expert-comptable) : sur un compte personnel (mixte), seul un
// débit SANS piste pro est perso par défaut (hors activité par nature, cartes de la location = bunq seul, D396), avec sa source écrite ;
// un débit qui a une piste (marchand de travaux, d'équipement, bien nommé) reste « à justifier ». D474 (17/12/2026) : D428 annulée pour
// les achats en ligne et bunq principal (retour au comptage d'avant, D28) : perso par défaut sans facture rangée. Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
const { pointer } = await import('../robots/pointage.mjs');
const { POINTAGE } = await import('../api/_config.js');
const d = (libelle, compte = 'N26') => ({ date: '2031-03-02', libelle, montant: 12.3, sens: 'debit', compte });

test('BLOQUANT D474 : achat en ligne d’un compte perso sans facture rangée = perso par défaut (jamais déduit sans pièce)', () => {
  const [l] = pointer([d('CARTE X1 01/03 AMAZON PAYMENTS')], []);
  assert.equal(l.statut, 'sans facture');
  assert.equal(l.parDefautMixte, true);
  assert.deepEqual([l.date, l.montant, l.compte], ['2031-03-02', 12.3, 'N26']);
  assert.equal(pointer([d('PRLV AMAZON PAYMENTS', 'Crédit Agricole')], [])[0].statut, 'sans facture');
});

test('BLOQUANT D428 : marchand de travaux ou d’équipement sur un compte perso = à justifier', () => {
  for (const m of ['CARTE X1 01/03 LEROY MERLIN', 'CARTE X1 01/03 IKEA PARIS', 'CARTE X1 01/03 CASTORAMA']) assert.equal(pointer([d(m)], [])[0].statut, 'à justifier', m);
});

test('BLOQUANT D428 : débit perso sans piste pro = perso par défaut, avec sa source écrite (D396, CGI)', () => {
  const [l] = pointer([d('CARTE X1 01/03 MONOPRIX PARIS')], []);
  assert.equal(l.statut, 'sans facture');
  assert.equal(l.parDefautMixte, true);
  const src = (POINTAGE.reglesSourcees || {})[POINTAGE.sansFactureMixte];
  assert.match(src, /D474/);
  assert.match(src, /CGI/);
});

test('BLOQUANT D474 : D428 annulée, bunq principal redevient un compte mixte ordinaire (D315) : perso par défaut sans facture', () => {
  assert.equal(pointer([d('CARTE X1 01/03 MONOPRIX PARIS', 'bunq principal')], [])[0].statut, 'sans facture');
  assert.equal(pointer([d('CARTE X1 01/03 AMAZON PAYMENTS', 'bunq principal')], [])[0].statut, 'sans facture');
});

test('BLOQUANT D428 : une décision « perso » par marchand solde tous ses achats en ligne en un clic', () => {
  const r = pointer([d('CARTE X1 01/03 AMAZON PAYMENTS'), { ...d('CARTE X1 05/03 AMAZON PAYMENTS'), date: '2031-03-05' }], [], { 'marchand|amazon payments': 'perso|2031-01-07' });
  assert.ok(r.every((l) => l.statut === 'décidé'));
});
