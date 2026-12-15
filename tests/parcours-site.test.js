// D196 (15/12/2026) : rapports Airbnb pris seuls par un « parcours » (pc/sites-factures.json) ; clé du mois et mois à 0 € sautés
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moisDuBouton, validerConfig } from '../pc/sites.mjs';

test('moisDuBouton : mois et année, montant nul repéré', () => {
  assert.deepEqual(moisDuBouton('novembre 2026 2 160,13 €'), { cle: 'novembre 2026', nul: false });
  assert.deepEqual(moisDuBouton('mars 2026 0,00 €'), { cle: 'mars 2026', nul: true });
  assert.deepEqual(moisDuBouton('Février 2026'), { cle: 'février 2026', nul: false });
  assert.equal(moisDuBouton('Afficher le rapport'), null);
});

test('parcours Airbnb présent et valide dans la liste des sites', () => {
  const cfg = JSON.parse(readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
  const sites = cfg.sites || cfg;
  const ab = sites.find(s => s.id === 'airbnb');
  assert.ok(ab.parcours && ab.parcours.etapes.length >= 1);
  assert.ok(new RegExp(ab.parcours.lignes, 'i').test('novembre 2026 2 160,13 €'));
});

test('parcours sans étapes refusé', () => {
  const cfg = JSON.parse(readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
  const sites = JSON.parse(JSON.stringify(cfg.sites || cfg));
  sites.find(s => s.id === 'airbnb').parcours = { lignes: 'x', etapes: [] };
  const r = validerConfig(Array.isArray(cfg) ? sites : { ...cfg, sites });
  const pbs = Array.isArray(r) ? r : (r.problemes || r.pb || []);
  assert.ok(pbs.some(p => /parcours sans lignes ou sans étapes/.test(p)), JSON.stringify(r).slice(0, 300));
});
