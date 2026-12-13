// D90 (Franck, 13/12/2026 : « regarde la balade dans les pages avec les bonnes pratiques, comme comment on remonte quand on est en
// bas ») : bouton « Haut de page » (NN/g, Back-to-Top, 2017 : bas à droite, libellé texte, après plusieurs écrans et en remontant,
// immobile), onglet actif retouché = haut de page, place gardée par onglet (Apple HIG Tab bars : « preserving the current navigation
// state within each section »), bouton Retour du navigateur = onglet d'avant ; pastilles d'exercice à la place du menu déroulant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta.js');
const hautVisible = globalThis.ComptaHautVisible;
const page = globalThis.ComptaPage;

test('« Haut de page » : seulement après 2 écrans ET en remontant ; caché tout en haut ou en descendant', () => {
  const H = 800;
  assert.equal(hautVisible(100, H, true), false, 'haut de la page');
  assert.equal(hautVisible(1500, H, true), false, 'moins de 2 écrans');
  assert.equal(hautVisible(2000, H, false), false, 'en descendant : ne cache pas le contenu');
  assert.equal(hautVisible(2000, H, true), true);
  assert.equal(hautVisible(NaN, H, true), false);
});

test('page : bouton « Haut de page » avec un libellé texte, une seule fois', () => {
  const h = page([{ id: 'lmnp', nom: 'Location meublée' }], 'lmnp', 0, { annee: 2040 }, 2040, false);
  assert.equal((h.match(/data-action="haut"/g) || []).length, 1);
  assert.match(h, /data-action="haut"[^>]*>[^<]*<svg[\s\S]*?<\/svg>Haut de page</);
  assert.match(h, /aria-label="Revenir en haut de la page"/);
});
