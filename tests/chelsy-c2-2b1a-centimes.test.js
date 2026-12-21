// Lot C2-2b1a : centimesIS = la source unique des montants des cases IS en centimes (classement des comptes + totaux), appelée
// par liasseIS (FCI, Chelsy) et par liasse-entite (lot 2b1b). Non-régression : sorties de liasseIS identiques à l'instantané pris
// avant le changement. FEC inventés (tests/liasse-is-2b1a-cas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liasseIS, balanceVersComptes, centimesIS } from '../api/_liasse_is.js';
import { LIASSE_IS } from '../api/_config.js';
import { CAS } from './liasse-is-2b1a-cas.js';

const AVANT = JSON.parse(readFileSync(new URL('./donnees/liasse-is-avant-2b1a.json', import.meta.url), 'utf8'));

test('C2-2b1a-1 : liasseIS rend exactement les mêmes sorties qu\'avant le lot', () => {
  for (const [k, b] of Object.entries(CAS)) assert.deepEqual(JSON.parse(JSON.stringify(liasseIS(balanceVersComptes(b)))), AVANT[k], k);
});

test('C2-2b1a-2 : centimesIS : 136 = comptes 12 + 310, 243 dans details, 110 − 112 − 180 = 0, centimes sans arrondi', () => {
  const c = centimesIS(balanceVersComptes(CAS.benefice).comptes, LIASSE_IS);
  assert.equal(c.B['310'], 90000 - 30000 - 2550); // inventé
  assert.equal(c.A['136'], 20000 + c.B['310']); // inventé : 120000 (résultat N-1 non affecté) + 310
  assert.deepEqual(c.details.dontResultat['243'].map((x) => x.num), ['635110']);
  assert.equal(c.dontB['243'], 2550); // inventé
  assert.equal(c.A['110'] - c.A['112'] - c.A['180'], 0);
  assert.equal(c.dontA['199'], 10000); // inventé
  const p = centimesIS(balanceVersComptes(CAS.perte).comptes, LIASSE_IS);
  assert.equal(p.B['310'], 4050 - 19050); // inventé
  assert.equal(p.A['110'] - p.A['112'] - p.A['180'], 0);
  assert.deepEqual(p.details.bilan['072'].map((x) => x.num), ['444000']);
  assert.deepEqual(p.nonClasses, { bilan: [], resultat: [] });
});

test('C2-2b1a-4 : comptes sans case : rendus par centimesIS (bilan, résultat) et erreurs de liasseIS dans l\'ordre', () => {
  const c = centimesIS(balanceVersComptes(CAS.nonClasse).comptes, LIASSE_IS);
  assert.deepEqual(c.nonClasses.bilan.map((x) => x.num), ['109999']);
  assert.deepEqual(c.nonClasses.resultat.map((x) => x.num), ['649999']);
  const l = liasseIS(balanceVersComptes(CAS.nonClasse));
  assert.equal(l.erreurs.length, 2);
  assert.match(l.erreurs[0], /109999/); assert.match(l.erreurs[1], /649999/);
  assert.equal(l.controles.find((/** @type {any} */ x) => x.nom === 'Tous les comptes ont une case').ok, false);
});

test('C2-2b1a-3 : un compte à solde nul n\'entre pas dans details (2b1b lit la balance pour les statuts)', () => {
  const c = centimesIS(balanceVersComptes([...CAS.benefice, { num: '401100', lib: 'Fournisseur soldé', ouverture: 0, solde: 0 }]).comptes, LIASSE_IS);
  assert.ok(!Object.values(c.details.bilan).flat().some((x) => x.num === '401100'));
});
