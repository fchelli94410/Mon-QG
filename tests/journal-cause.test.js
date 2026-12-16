// D361 : le journal du passage « apprendre » dit la cause d'une connexion ratée et l'adresse, sans paramètres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAUSE, adresseCourte } from '../pc/seance.mjs';

test('chaque résultat de connecterSeul a une cause lisible', () => {
  for (const r of ['code', 'captcha', 'refuse', 'absent', 'franck', 'page', 'erreur']) assert.ok(CAUSE[r], r);
});

test('adresse sans paramètres ni ancre (jeton jamais écrit)', () => {
  assert.equal(adresseCourte('https://monespace.lcl.fr/connexion?token=abc#x'), 'https://monespace.lcl.fr/connexion');
  assert.equal(adresseCourte('pas une adresse'), 'adresse inconnue');
  assert.equal(adresseCourte('https://x.fr/reset/a8F3kQ9zP2mL7vB1xC4nR6tY/fin'), 'https://x.fr/reset/…/fin');
  assert.equal(adresseCourte('https://x.fr/callback/12345678'), 'https://x.fr/callback/…');
});

test('le passage « apprendre » écrit cause et adresse courte', () => {
  const src = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.match(src, /pas de connexion seul — \$\{CAUSE\[r\.resultat\][^\n]*adresseCourte\(page\.url\(\)\)/);
});
