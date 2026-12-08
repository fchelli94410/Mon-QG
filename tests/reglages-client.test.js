// T13 (07/12/2026) : les écrans lisent le prénom, le nom des sociétés et leurs réglages dans public/reglages.js,
// écrit depuis config/ par scripts/reglages-client.mjs. Ce test échoue si le fichier n'est plus à jour.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { texteReglages, reglagesClient } from '../scripts/reglages-client.mjs';

test('public/reglages.js est à jour avec config/ (sinon : node scripts/reglages-client.mjs)', () => {
  assert.equal(fs.readFileSync(new URL('../public/reglages.js', import.meta.url), 'utf8'), texteReglages());
});

test('chaque société tenue a un écran : nom, dossier OneDrive et réglages de l’écran lus dans config/', async () => {
  const { SOCIETES_TENUES } = await import('../api/_config.js');
  const r = reglagesClient();
  assert.deepEqual(r.societes.map((s) => s.id), SOCIETES_TENUES.map((s) => s.id));
  for (const s of r.societes) { assert.ok(s.nom && s.court && s.dossier, s.id); assert.equal(typeof s.ecran, 'object'); }
  assert.ok(r.prenom, 'prénom lu dans config/profil.json');
});

test('les pages des sociétés passent par l’écran commun (vercel.json) et chargent les réglages avant lui', () => {
  const v = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  for (const s of reglagesClient().societes) assert.ok(v.rewrites.some((x) => x.source === `/${s.id}` && x.destination === '/societe.html'), s.id);
  const h = fs.readFileSync(new URL('../public/societe.html', import.meta.url), 'utf8');
  assert.ok(h.indexOf('/reglages.js') > 0 && h.indexOf('/reglages.js') < h.indexOf('/societe.js'));
});
