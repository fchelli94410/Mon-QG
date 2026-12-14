// Lot P8 perso (14/12/2026) : affichage seul, d'après les captures audit-forme-perso/v4/ : en-tête des années jamais coupé,
// pluriel « dépenses à trancher », Bilan de l'année en cours sans bouton pour les étapes « plus tard » et sans feuille à signer
// avant le 31/12. Écrit avant le code (D65). Aucun chiffre ajouté ni calculé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('P8-1 : la rangée des années passe à la ligne au lieu d’être coupée (titre + années + boutons)', () => {
  const css = src('compta.css');
  assert.match(css, /\.ptete-g\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.ptete-g \.exos\{[^}]*flex-wrap:wrap/);
  assert.doesNotMatch(css, /\.ptete-g\{[^}]*flex-wrap:nowrap/);
});

test('P8-2 : « dépenses à trancher » au pluriel juste, titre de la liste « Dépenses à trancher » pour le perso', () => {
  const p = src('compta-papiers.js');
  assert.doesNotMatch(p, /pl\(dp\.ailleurs, 'dépense à trancher', 'dépenses à trancher'\)/);
  assert.match(p, /dp\.ailleurs > 1 \? 'dépenses à trancher' : 'dépense à trancher'/);
  assert.match(p, /depenses: L\.depenses && L\.depenses\.ailleurs != null \? 'Dépenses à trancher' : 'Dépenses à justifier'/);
});

test('P8-3 : Bilan perso en cours : étape « plus tard » sans bouton ; pas de feuille à signer avant le 31/12', () => {
  const c = src('compta-comptable.js');
  assert.match(c, /if \(tard\) return x\.id === 'cases' \? off\(/); // D131 (P9, B2) : bouton grisé, non cliquable
  assert.doesNotMatch(c, /'Feuille de contrôle à signer'/);
  assert.match(c, /`Feuille de contrôle \$\{A\}`, `après le 31\/12\/\$\{A\}`/); // D131 (P9, B16)
});

test('P8-4 : ?v= montés (css, papiers, comptable)', () => {
  const h = src('compta.html');
  const v = (f) => Number((new RegExp(`${f}\\?v=(\\d+)`).exec(h) || [])[1]);
  assert.ok(v('compta.css') >= 30);
  assert.ok(v('compta-papiers.js') >= 33);
  assert.ok(v('compta-comptable.js') >= 36);
});
