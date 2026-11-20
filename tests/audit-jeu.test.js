import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';
function charger() {
  const store = {};
  const ctx = { window: {}, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/lmnp-jeu.js', import.meta.url), 'utf8'), ctx);
  return { J: ctx.window.LMNPJeu, store };
}
const soc = { groupes: [{ id: 'banque', nom: 'Banque', docs: [{ id: 'releve', nom: 'Relevé', ou: 'Crédit Agricole Pro', cases: [{ periode: '2026-10', libelle: 'oct.', etat: 'manque' }] }], aClasser: [] }] };
test('« plus tard » sur la page FCI ne masque pas la même carte sur la page Chelsy', () => {
  const { J, store } = charger();
  const cleFci = J.cartes(soc)[0].cle;                 // page /fci : ouvrir({ donnees }) sans préfixe
  store.lmnp_tard = JSON.stringify({ [cleFci]: '2099-01-01' });
  assert.equal(J.cartes(soc).length, 1);               // page /chelsy : la carte Chelsy doit rester
});
