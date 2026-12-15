// D244 : disponibilités au 31/12 du bilan LMNP = soldes de clôture LUS au 31/12 (relevés contrôlés au centime), jamais déduits.
// Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const { disponibilitesLMNP } = await import('../api/_compta_cashflow.js');
const BC = [[/^BQ1$/, /A/], [/^BQ2$/, /B/]];
const AT = [{ compte: 'BQ1' }, { compte: 'BQ2' }, { compte: 'PERSO' }];
const R = (compte, x, cloture, ecart = 0) => ({ compte, nom: `${compte} ${x.au || x.mois}`, ...x, soldes: cloture === null ? null : { ouverture: 0, cloture, mouvements: cloture, ecart } });
const D = (rel, at = AT) => disponibilitesLMNP(rel, 2031, BC, at);

test('BLOQUANT : somme des clôtures lues au 31/12, comptes hors location meublée ignorés', () => {
  const d = D([R('BQ1', { du: '2031-11-01', au: '2031-11-30' }, 500), R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, 1000), R('BQ2', { du: '2031-12-01', au: '2031-12-31' }, -300), R('PERSO', { du: '2031-12-01', au: '2031-12-31' }, 99999)]);
  assert.equal(d.inventaire && d.inventaire.centimes, 700);
  assert.match(d.inventaire.source, /BQ1 2031-12-31/);
});

test('BLOQUANT : relevé clos le 02/01 ou « mois » seul = solde du 31/12 non imprimé, jamais pris', () => {
  const d = D([R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, 1000), R('BQ2', { du: '2031-12-05', au: '2032-01-02' }, -300)]);
  assert.equal(d.inventaire, null);
  assert.match(d.raison, /BQ2 : solde du 31\/12 non imprimé/);
  assert.match(D([R('BQ1', { mois: '2031-12' }, 1000)], [{ compte: 'BQ1' }]).raison, /non imprimé/);
});

test('BLOQUANT : compte attendu sans relevé, soldes non lus ou faux, deux soldes différents = null, avec la raison', () => {
  assert.match(D([R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, 1000)]).raison, /BQ2 : relevé de décembre pas lu/);
  assert.match(D([R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, null)], [{ compte: 'BQ1' }]).raison, /non lus ou faux/);
  assert.match(D([R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, 1000, 3)], [{ compte: 'BQ1' }]).raison, /non lus ou faux/);
  assert.match(D([R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, 1000), R('BQ1', { du: '2031-01-01', au: '2031-12-31' }, 900)], [{ compte: 'BQ1' }]).raison, /différents/);
  // relevé partiel ignoré ; compte ouvert après le 31/12 pas attendu
  assert.equal(D([R('BQ1', { du: '2031-12-01', au: '2031-12-31' }, 1000)], [{ compte: 'BQ1' }, { compte: 'BQ2', ouvert: '2032-01-05' }]).inventaire.centimes, 1000);
});
