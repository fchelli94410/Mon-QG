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
  assert.match(h, /Feuille de contrôle et « Je signe »/); assert.doesNotMatch(h, /feuille-ctrl/);
  assert.match(h, /data-lien="\/lmnp\?o=declaration"/);
  assert.match(h, /data-lien="\/api\/home\?op=planb&amp;decl=lmnp&amp;an=2026"/);
  assert.equal((h.match(/›|<svg/g) || []).length > 0, true);
});

test('société et perso : pages existantes, aucun résultat inventé ; année absente = à vérifier', () => {
  const f = vue({ id: 'fci' }, { annee: 2026 }, ui);
  assert.match(f, /data-lien="\/societe.html\?s=fci&amp;o=declaration"/); assert.doesNotMatch(f, /Résultat imposable/);
  const p = vue({ id: 'perso' }, { annee: 2026 }, ui);
  assert.match(p, /data-lien="\/perso\?o=cloture"/);
  assert.match(vue({ id: 'perso' }, {}, ui), /data-lien="\/perso"/);
});

test('cinq onglets (D60) : Comptes retiré, Résultats en 2e, « Bilan comptable » séparé', () => {
  assert.deepEqual(ui.TABS.map((x) => x[1]), ['Accueil', 'Résultats', 'Papiers', 'Agenda', 'Bilan comptable']);
});

// Relecture du lot D66 (M2) : année close : même source que l'Accueil (fiscalDefinitif, liasse corrigée lue) en premier ;
// le calcul du moteur à côté, avec l'écart nommé s'il diffère ; année ouverte : le calcul du moteur seul, comme avant.
test('M2 : année close : résultat fiscal définitif (liasse corrigée) en premier, calcul du moteur à côté avec l’écart nommé', () => {
  const FD = { resultat: 0, source: 'liasse.pdf, lue le 2026-12-09' };
  const h = vue({ id: 'lmnp' }, { annee: 2025, _bilan: {}, _photo: { an: 2025, close: true, fiscalDefinitif: FD, fiscal: { imposable: 99900 } } }, ui);
  assert.match(h, /Résultat fiscal définitif 2025/); assert.match(h, /liasse corrigée/);
  assert.ok(h.indexOf('Résultat fiscal définitif') < h.indexOf('Calcul du moteur'), 'le définitif vient en premier');
  assert.match(h, /0,00 €/); assert.match(h, /Calcul du moteur \(registre\) : 999,00 €/);
  assert.match(h, /Écart moteur − liasse corrigée : 999,00 €/);
  assert.match(h, /<details[^>]*><summary>source<\/summary><div class="s">liasse\.pdf, lue le 2026-12-09/);
  const egal = vue({ id: 'lmnp' }, { annee: 2025, _bilan: {}, _photo: { an: 2025, close: true, fiscalDefinitif: FD, fiscal: { imposable: 0 } } }, ui);
  assert.doesNotMatch(egal, /Écart moteur/); assert.match(egal, /Calcul du moteur \(registre\) : 0,00 € \(identique\)/);
  const ouverte = vue({ id: 'lmnp' }, { annee: 2026, _bilan: {}, _photo: { an: 2026, fiscal: { imposable: 859933 } } }, ui);
  assert.match(ouverte, /Résultat imposable 2026/); assert.doesNotMatch(ouverte, /définitif/);
});
