// D117 (14/12/2026) : lot F7, forme FCI 3e tour (note indépendante audit-forme-fci/note-v3.md) : mêmes nombres entre onglets, mots simples.
import test from 'node:test';
import assert from 'node:assert/strict';
import { motsErreur } from '../api/_compta_bilan_societe.js';
import { readFileSync } from 'node:fs';

test('D117 (B-2) : erreur d’écritures connue dite en mots courts, sinon rien de déduit', () => {
  assert.equal(motsErreur('opération 3 : date hors exercice 2026'), 'une opération datée d’une autre année');
  assert.equal(motsErreur('à-nouveaux 2026 déséquilibrés : 1 € au débit'), 'ouverture de l’année déséquilibrée');
  assert.equal(motsErreur('ligne 12 : montant illisible'), 'une ligne illisible');
  assert.equal(motsErreur('FEC absent ou illisible'), null, 'relecture F7 : pas une ligne');
  assert.equal(motsErreur('quelque chose d’inconnu'), null);
  assert.equal(motsErreur(undefined), null);
});

test('D117 (P-1) : nom d’écran des papiers lu en config, identifiant « nom » inchangé', () => {
  const g = JSON.parse(readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8'));
  const docs = JSON.stringify(g);
  assert.match(docs, /"nom":"Factures et justificatifs du mois","nomEcran":"Factures et notes de frais"/);
});

test('D117 (G-3) : « Comment faire » d’une échéance lu en config, sans nom de société', () => {
  const c = JSON.parse(readFileSync(new URL('../config/calendrier.json', import.meta.url), 'utf8'));
  const e = c.echeances.find((x) => x.id === 'emission-fci-2027');
  assert.ok(Array.isArray(e.etapes) && e.etapes.length >= 2);
  for (const t of e.etapes) assert.doesNotMatch(t, /\bFCI\b/);
});

test('D117 (G-1) : l’en-tête de l’Agenda reprend le nombre de « À faire maintenant » (échéance urgente comprise)', () => {
  const src = readFileSync(new URL('../public/compta-agenda.js', import.meta.url), 'utf8');
  assert.match(src, /nM = S\.length \+ nU/);
  assert.match(src, /<b>\$\{nM\}<\/b> à faire maintenant/);
});
