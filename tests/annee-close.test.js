// 04/12 : LMNP 2025 close, mais l'écran demandait encore de classer 12 fichiers, montrait 2 alertes rouges « dossier introuvable »,
// et « Mes comptes › À prendre sur chaque site » redemandait les documents tranchés (contrat Cleerz). Ces tests cassent si ça revient.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fermerAnnee } from '../api/_annee_close.js';
import { resumeEtatLMNP, ANNEES_CLOSES } from '../api/_lmnp.js';

const donnees = () => ({ an: 2025, total: {}, pointage: { aJustifier: [{ cle: 'x' }] }, biens: [
  { id: 'arles', nom: 'Arles', aClasser: [{ id: 'f1', nom: 'x.pdf' }], dossiersAbsents: ['LMNP25/Recettes'], compte: {}, docs: [
    { nom: 'Box RED', cases: [{ periode: '2025-01', etat: 'manque' }, { periode: '2025-02', etat: 'ok', fichiers: [{}] }, { periode: '2025-03', etat: 'a_verifier' }] }] }] });

test('année close : plus rien à classer, plus d’alerte rouge, plus de case rouge, plus de paiement à justifier', () => {
  const d = fermerAnnee(donnees(), 'close');
  assert.equal(d.close, 'close');
  assert.deepEqual(d.biens[0].aClasser, []);
  assert.deepEqual(d.biens[0].dossiersAbsents, []);
  assert.deepEqual(d.pointage.aJustifier, []);
  assert.deepEqual(d.biens[0].docs[0].cases.map((c) => c.etat), ['introuvable', 'ok', 'introuvable']);
  assert.equal(d.total.manque, 0); assert.equal(d.total.a_verifier, 0); assert.equal(d.total.ok, 1); assert.equal(d.total.a_classer, 0);
  assert.equal(fermerAnnee(donnees(), undefined).close, undefined); // année ouverte : inchangée
  assert.equal(fermerAnnee(donnees(), undefined).biens[0].aClasser.length, 1);
});

test('année close : Claude reçoit quand même les cases à chercher lui-même (a_clore), rien n’est demandé à Franck', () => {
  assert.ok(ANNEES_CLOSES[2025], 'config/lmnp.json › anneesCloses › 2025');
  const r = resumeEtatLMNP(fermerAnnee(donnees(), ANNEES_CLOSES[2025]), []);
  assert.equal(r.manquants.length, 0);
  assert.equal(r.a_clore_par_claude_sans_rien_demander.length, 2);
  assert.equal(r.a_classer.length, 0);
});

test('écrans : « À prendre sur chaque site » ignore les cases tranchées et les années closes ; LMNP n’affiche pas « À classer » d’une année close', () => {
  const comptes = fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8');
  assert.match(comptes, /src\.close\) return/);
  assert.doesNotMatch(comptes, /c\.etat === 'manque' \|\| c\.etat === 'introuvable'/);
  const lmnp = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  assert.match(lmnp, /lignes\.length && !d\.close/);
  assert.match(fs.readFileSync(new URL('../public/lmnp-afaire.js', import.meta.url), 'utf8'), /Année \$\{esc\(d\.an\)\} close/); // phrase essayée dans tests/phrases-prouvees.test.js
  assert.match(lmnp, /d\.close \? \[\] : d\.attendus/);
});
