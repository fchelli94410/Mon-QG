// D343 (coordinateur 16/12 4 h 51 : « point 46 (blocs) ») : l'état récapitulatif du gérant rangé sous le nom « CRG recap <gérant>
// <compte> » (à côté du CRG du compte) est lu comme les autres comptes-rendus : sans lui, le mois dont le virement ne tombe pas sur
// la somme des CRG lus (Montévrain janvier, août, octobre 2026) restait sans preuve. Comptes et montants fictifs (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { lireCompteRenduGerance } = await import('../api/_compta_releve_gerance.js');

const g = JSON.parse(readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8')).nuits.versements.gerance;
const re = new RegExp(g.re, 'i');
const nom = g.payeur.charAt(0).toUpperCase() + g.payeur.slice(1);

test('BLOQUANT D343 : « AAAA-MM - X Studio CRG recap <gérant> 00001.pdf » est lu comme un compte-rendu ; le CRG du compte aussi ; un autre papier non', () => {
  assert.ok(re.test(`2031-08 - X Studio CRG recap ${nom} 00001.pdf`));
  assert.ok(re.test(`2031-08 - X Studio CRG ${nom} 00001.pdf`));
  assert.ok(!re.test(`2031-08 - X Studio recap ${nom} 00001.pdf`));
  assert.ok(!re.test(`2031-08 - X Studio CRG recap ${nom} 00001.docx`));
});

test('BLOQUANT D343 : état récapitulatif seul : virement = Σ des comptes au centime, date « Fait le » lue', () => {
  const t = `001 00001 Fait le : 25/08/2031\nCOMPTE-RENDU DE GERANCE\nEtat récapitulatif de vos comptes\n00001 1 rue Fictive 629.81 €\n00002 1 rue Fictive 0.00 €\n00003 1 rue Fictive 840.12 €\nFolio 1 Soit à vous devoir la somme de\nRèglement par virement de\n1 469.93 €`;
  const r = lireCompteRenduGerance(t, 'recap.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.faitLe, '2031-08-25');
  assert.equal(r.versement.centimes, 146993);
  assert.equal(r.comptes.length, 3);
});
