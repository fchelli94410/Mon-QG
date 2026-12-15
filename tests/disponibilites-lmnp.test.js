// D244 : disponibilités au 31/12 du bilan LMNP = soldes de clôture LUS des relevés de décembre (contrôlés au centime), jamais déduits.
// Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const { disponibilitesLMNP } = await import('../api/_compta_cashflow.js');
const BC = [[/^BQ1$/, /A/], [/^BQ2$/, /B/]];
const R = (compte, x, cloture, ecart = 0) => ({ compte, nom: `${compte} ${x.mois || x.au}`, ...x, soldes: cloture === null ? null : { ouverture: 0, cloture, mouvements: cloture, ecart } });

test('BLOQUANT : somme des clôtures des relevés de décembre, comptes hors location meublée ignorés', () => {
  const d = disponibilitesLMNP([R('BQ1', { mois: '2031-11' }, 500), R('BQ1', { mois: '2031-12' }, 1000), R('BQ2', { du: '2031-12-05', au: '2032-01-02' }, -300), R('PERSO', { mois: '2031-12' }, 99999)], 2031, BC);
  assert.deepEqual(d.inventaire && d.inventaire.centimes, 700);
  assert.match(d.inventaire.source, /BQ1 2031-12/);
});

test('BLOQUANT : un compte sans relevé de décembre, aux soldes non lus ou faux = null, avec la raison', () => {
  assert.equal(disponibilitesLMNP([R('BQ1', { mois: '2031-12' }, 1000), R('BQ2', { mois: '2031-11' }, 5)], 2031, BC).inventaire, null);
  assert.match(disponibilitesLMNP([R('BQ1', { mois: '2031-12' }, null)], 2031, BC).raison, /soldes non lus/);
  assert.match(disponibilitesLMNP([R('BQ1', { mois: '2031-12' }, 1000, 3)], 2031, BC).raison, /faux/);
  assert.equal(disponibilitesLMNP([], 2031, BC).inventaire, null);
});
