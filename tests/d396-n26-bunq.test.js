// D396 (17/12/2026, décision de Franck) : N26 = carte perso de secours ; bunq gardé en offre gratuite, un seul compte pour les
// paiements de la location meublée. Les cibles des changements de RIB (D395) ne changent pas : ni N26 ni bunq n'en sont une.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { reglagesCibles } from '../api/_rib_cibles.js';

const c = createRequire(import.meta.url)('../config/comptes.json');
const compte = (id) => c.comptes.find((x) => x.id === id);

test('D396 : N26 carte perso de secours, bunq carte de la location meublée, un seul compte', () => {
  assert.match(compte('n26').cartes[0].usage, /perso de secours/);
  assert.doesNotMatch(compte('n26').organisation, /^carte de la location meublée seule/);
  assert.match(compte('bunq').cartes[0].usage, /location meublée/);
  assert.match(compte('bunq').organisation, /UN seul compte pour les paiements PAR CARTE/);
  assert.match(compte('bunq').organisation, /prélèvements et virements de chaque bien = compte de son prêt/);
});

test('D396 : aucune cible de RIB sur N26 ni bunq (prêts, loyers, prélèvements restent sur le compte de chaque bien)', () => {
  const ids = reglagesCibles().comptes.map((x) => x.id);
  assert.ok(!ids.includes('n26') && !ids.includes('bunq'), ids.join(','));
});
