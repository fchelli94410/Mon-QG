// Onglet « Bilan comptable » de /compta (D56) : reprend l'existant (feuille de contrôle, pages /lmnp, /fci, /perso, plan B).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-comptable.js');
const ui = globalThis.ComptaUI;
const vue = globalThis.ComptaVues.comptable;

test('Location meublée : résultat lu du moteur, feuille de contrôle de l\'année, liens vers les pages existantes', () => {
  const h = vue({ id: 'lmnp' }, { annee: 2026, _photo: { an: 2026, fiscal: { imposable: 859933, ardFin: 12345 } } }, ui);
  assert.match(h, /Résultat imposable 2026/);
  assert.match(h, /class="feuille-ctrl" data-decl="lmnp"/);
  assert.match(h, /data-lien="\/lmnp\?o=declaration"/);
  assert.match(h, /data-lien="\/api\/home\?op=planb&amp;decl=lmnp&amp;an=2026"/);
  assert.equal((h.match(/›|<svg/g) || []).length > 0, true);
});

test('société et perso : pages existantes, aucun résultat inventé ; année absente = à vérifier', () => {
  const f = vue({ id: 'fci' }, { annee: 2026 }, ui);
  assert.match(f, /data-lien="\/societe.html\?s=fci&amp;o=declaration"/); assert.doesNotMatch(f, /Résultat imposable/);
  const p = vue({ id: 'perso' }, { annee: 2026 }, ui);
  assert.match(p, /data-lien="\/perso\?o=cloture"/);
  assert.match(vue({ id: 'perso' }, {}, ui), /class="feuille-ctrl" data-decl="perso">/, 'sans année choisie : le serveur choisit');
});

test('six onglets, « Résultats » et « Bilan comptable » séparés', () => {
  assert.deepEqual(ui.TABS.map((x) => x[1]), ['Accueil', 'Comptes', 'Papiers', 'Agenda', 'Résultats', 'Bilan comptable']);
});
