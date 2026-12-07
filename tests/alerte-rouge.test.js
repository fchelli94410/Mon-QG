import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// L'alerte rouge de FCI / Chelsy / perso / gestion : chargée telle quelle depuis public/lmnp-jeu.js.
const window = {}; const document = { addEventListener() {}, getElementById() { return null; }, createElement() { return { style: {}, classList: { add() {}, remove() {} }, appendChild() {}, addEventListener() {} }; }, body: { appendChild() {} }, querySelector() { return null; } };
vm.runInNewContext(fs.readFileSync(new URL('../public/lmnp-jeu.js', import.meta.url), 'utf8'), { window, document, localStorage: { getItem() { return null; }, setItem() {} }, console, setTimeout, fetch() {} });
const alerte = window.LMNPJeu.alerte;

test('alerte rouge : rien si tout va bien, ou si la lecture a échoué (erreur affichée ailleurs)', () => {
  assert.equal(alerte(null), ''); assert.equal(alerte({ erreur: 'x' }), '');
  assert.equal(alerte({ erreursLecture: [], verifPartout: { fichiers: 10, erreur: null }, autocontrole: { ok: true, anomalies: [] } }), '');
});
test('alerte rouge : lecture incomplète et anomalie d\'autocontrôle apparaissent en rouge', () => {
  const h = alerte({ erreursLecture: ['21.FCI/2026 : 404'], autocontrole: { ok: false, anomalies: [{ code: 'total_faux', detail: 'manque : total 3, recompté 4' }] } });
  assert.match(h, /#c0392b/); assert.match(h, /Lecture incomplète/); assert.match(h, /1 anomalie/); assert.match(h, /total_faux/);
});
test('alerte rouge : le texte venu des données est échappé', () => {
  const h = alerte({ autocontrole: { ok: false, anomalies: [{ code: 'x', detail: '"><script>alert(1)</script>' }] } });
  assert.ok(!h.includes('<script>'));
});
test('écran des sociétés, perso et gestion appellent bien l\'alerte', () => {
  for (const f of ['societe', 'perso', 'gestion']) assert.match(fs.readFileSync(new URL(`../public/${f}.js`, import.meta.url), 'utf8'), /LMNPJeu\.alerte/);
  assert.match(fs.readFileSync(new URL('../public/gestion.html', import.meta.url), 'utf8'), /lmnp-jeu\.js/);
});
