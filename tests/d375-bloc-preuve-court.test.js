// D375 (Franck 16/12/2026 22 h 09 : « c'est quoi ce gros bla-bla ») : sous le gros chiffre, une ou deux lignes simples
// (« N lignes à prouver : X € » ou « Tout est prouvé par la banque ») ; tout le détail replié dans « Sur quoi le chiffre est arrêté ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-bilan.js');
const ui = globalThis.ComptaUI, phare = globalThis.ComptaVues.phare;
const cf = (preuve) => ({ an: 2031, dernierMoisClos: 11, total: { loyers: 100000, depenses: 50000, pret: 0, impots: 0, reste: 50000, complet: false, preuve }, biens: [], mois: [], manques: [], alertes: [], doutes: [] });
const avant = (h) => h.slice(h.indexOf('</div>', h.indexOf('cf-gros')), h.indexOf('Sur quoi le chiffre')).replace(/<[^>]+>/g, ' ');

test('BLOQUANT D375 : 2 lignes à prouver (1 dépense + 1 loyer) = une ligne courte ; le détail seulement dans le repli', () => {
  const h = phare(ui, cf({ depensesProuvees: 394, depensesAVerifier: 12, aProuver: 4957, lignesAProuver: 1, piecesNommees: 111, sansPiece: 0, blocs: 0, loyersRelies: 93, loyersARapprocher: 1, montantARapprocher: 21180 }), '2031', false);
  const vu = avant(h);
  assert.match(vu, /2 lignes à prouver : 261,37/);
  assert.match(vu, /12 dépenses pas encore reliées à un débit lu/);
  assert.doesNotMatch(vu, /pièce nommée|Arrêté sur|394/);
  assert.match(h, /Sur quoi le chiffre est arrêté/);
});

test('BLOQUANT D375 : rien à prouver = « Tout est prouvé par la banque » ; soldes faux toujours visibles', () => {
  assert.match(avant(phare(ui, cf({ depensesProuvees: 10, depensesAVerifier: 0, aProuver: 0, lignesAProuver: 0, loyersRelies: 3, loyersARapprocher: 0, soldes: { justes: 3, ecarts: 0, nonLus: 0 } }), '2031', false)), /Tout est prouvé par la banque/);
  assert.match(avant(phare(ui, cf({ depensesProuvees: 10, lignesAProuver: 0, loyersARapprocher: 0, soldes: { ecarts: 2 } }), '2031', false)), /Non arrêté/);
});

test('BLOQUANT D376 : chaque dépense « pas encore reliée à un débit lu » est nommée (date, libellé, montant, lien), une ligne par dépense', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../api/_compta_cashflow.js', import.meta.url), 'utf8');
  assert.match(src, /aVerifierLignes: \[\.\.\.aLireLignes\.map/);
  assert.match(src, /nonVerifLignes\.push\(\{ date: .*montant: v, lien:/);
});
