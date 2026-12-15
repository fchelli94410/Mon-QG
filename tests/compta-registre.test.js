// D320 (15/12/2026, point 45) : bouton du registre de la location meublée dans l'onglet Papiers (route op=registre-ligne, D241)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

await import('../public/compta-ui.js');
await import('../public/compta-registre.js');
await import('../public/compta-papiers.js');
const ui = globalThis.ComptaUI;
const V = globalThis.ComptaVues;
const LMNP = { id: 'lmnp' };

test('D320 : carte du registre pour la location meublée d’une année ouverte, jamais pour une société ni une année close', () => {
  const h = V.registreCarte(LMNP, { _photo: { biens: [{ nom: 'Bien A' }, { nom: 'Bien B' }] } }, ui, 2031);
  assert.match(h, /data-reg="recette"/);
  assert.match(h, /data-reg="corriger"/);
  assert.match(h, /<option value="Bien A">/);
  assert.match(h, /placeholder="2031-MM-JJ"/);
  assert.match(h, /<select name="compte"><option value="">choisir<\/option>/, 'Compté : jamais de valeur par défaut');
  assert.equal(V.registreCarte({ id: 'fci' }, {}, ui, 2031), '');
  assert.equal(V.registreCarte(LMNP, { annee_close: true }, ui, 2031), '');
  assert.equal(V.registreCarte(LMNP, { _photo: { close: true } }, ui, 2031), '');
  assert.equal(V.registreCarte(LMNP, {}, ui, null), '', 'année inconnue : pas de bouton');
});

test('D320 : corps envoyé = champs remplis seulement, action et année', () => {
  assert.deepEqual(V.registreCorps('recette', '2031', { date: '2031-07-01', bien: 'Bien A', montant: ' ', compte: '', motif: 'oubli du relevé de juillet' }),
    { action: 'recette', an: 2031, date: '2031-07-01', bien: 'Bien A', motif: 'oubli du relevé de juillet' });
});

test('D320 : l’onglet Papiers de la location meublée montre la carte ; la page charge le script ; la route est celle de D241', () => {
  const h = V.papiers(LMNP, { annee: 2031, total: {}, banque: {} }, ui);
  assert.match(h, /Registre de la location meublée/);
  const html = fs.readFileSync(new URL('../public/compta.html', import.meta.url), 'utf8');
  assert.match(html, /compta-registre\.js/);
  assert.ok(html.indexOf('compta-registre.js') < html.indexOf('compta-papiers.js'));
  const js = fs.readFileSync(new URL('../public/compta-registre.js', import.meta.url), 'utf8');
  assert.match(js, /\/api\/home\?op=registre-ligne/);
  assert.doesNotMatch(js, /\b(alert|confirm)\(/);
});
