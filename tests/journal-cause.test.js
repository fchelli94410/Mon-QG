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

test('D285 : le passage vient avant la recherche des pages (un seul essai par site et par jour) ; site déjà ouvert = aucun essai ; captcha venu après coup = captcha', () => {
  for (const f of ['lancer-ranger.bat', 'veilleur.bat']) {
    const bat = fs.readFileSync(new URL(`../pc/${f}`, import.meta.url), 'utf8');
    const p = bat.indexOf('factures.mjs --passage'), a = bat.indexOf('factures.mjs --apprendre');
    assert.ok(p > 0 && p < a, f);
  }
  const code = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.match(code, /estConnecte\(page, s\.documents, s\)\.catch\(\(\) => false\)\) \? \{ resultat: 'deja' \} : await connecterSeul/);
  assert.match(code, /s\.selecteurs\.suivant\)\)\) return \(await visiblePremier\(page, CAPTCHA_VISIBLE\)\) \? \{ resultat: 'captcha'/);
  const notion = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8')).sites.find((s) => s.id === 'notion');
  assert.match(notion.selecteurs.suivant, /:text-is\("Continuer"\)/, 'texte exact : jamais « Continuer avec Google »');
});
