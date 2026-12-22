// Lot 70-reference (22/12/2026, action 70) : la référence et la feuille de route sont dans le dépôt, sans montants, et les
// consignes lues par chaque session y renvoient. Le dossier de travail n'existe pas en recette : l'égalité avec lui se contrôle
// avec « node scripts/feuille-de-route.mjs <dossier> --verifier » ; ici, on contrôle les copies et les renvois.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copieFeuille, copieReference, masquerMontants, resteMontant, structure } from '../scripts/feuille-de-route.mjs';
import { actions, rouvertes, sansEtat, CONFIG } from '../scripts/tableau-pro.mjs';

const RACINE = new URL('../', import.meta.url);
const lire = (/** @type {string} */ f) => fs.readFileSync(new URL(f, RACINE), 'utf8');

test('renvois : CLAUDE.md, lire_en_premier et le skill de maintenance citent la référence et la feuille de route', async () => {
  const { REGLES } = await import('../api/_regles.js');
  const textes = { 'CLAUDE.md': lire('CLAUDE.md'), 'api/_regles.js (texte renvoyé par lire_en_premier)': REGLES.join('\n'), '.claude/skills/maintenance-mon-qg/SKILL.md': lire('.claude/skills/maintenance-mon-qg/SKILL.md') };
  for (const [f, t] of Object.entries(textes)) for (const d of ['docs/REFERENCE.md', 'docs/FEUILLE-DE-ROUTE.md']) assert.ok(t.includes(d), `${f} doit citer ${d}`);
});

test('renvois : le skill fabrication-appli cite le plan, dont la tête renvoie à la référence et à la feuille de route', () => {
  assert.match(lire('.claude/skills/fabrication-appli/SKILL.md'), /docs\/PLAN-RECONSTRUCTION\.md/);
  const tete = lire('docs/PLAN-RECONSTRUCTION.md').split('\n## ')[0];
  for (const d of ['docs/REFERENCE.md', 'docs/FEUILLE-DE-ROUTE.md']) assert.ok(tete.includes(d), `la tête du plan doit citer ${d}`);
});

test('conflit : la règle « ordre écrit le plus récent » est dite dans CLAUDE.md, la tête du plan et l’en-tête de la copie', () => {
  for (const [f, t] of [['CLAUDE.md', lire('CLAUDE.md')], ['plan', lire('docs/PLAN-RECONSTRUCTION.md').split('\n## ')[0]]]) assert.match(t, /ordre écrit le plus récent de Franck gagne/, f);
  // en-tête écrit par le programme : même règle, sans prénom dans le code (tests/independance.test.js)
  assert.match(lire('docs/REFERENCE.md').split('\n')[0], /en cas de conflit avec docs\/PLAN-RECONSTRUCTION\.md, l’ordre écrit le plus récent gagne/);
});

test('copies du dépôt : complètes, sans montant, sans compte rendu', () => {
  const r = lire('docs/REFERENCE.md'), f = lire('docs/FEUILLE-DE-ROUTE.md');
  for (const s of 'ABCDEFGH') assert.match(r, new RegExp(`^## ${s}\\. `, 'm'), `section ${s} de la référence`);
  for (const [n, t] of [['REFERENCE', r], ['FEUILLE-DE-ROUTE', f]]) {
    assert.equal(resteMontant(t), false, `${n} : montant en clair`);
    assert.equal(masquerMontants(t), t, `${n} : numéro ou montant non masqué`);
    assert.doesNotMatch(t, /^\s+- Compte rendu/m, n);
  }
  assert.deepEqual(['32 bis', '32 ter', '32 quater'].filter((n) => !actions(f).some((a) => a.n === n)), []);
});

const feuille = (/** @type {string} */ corps) => `# Plan\nrègle\n\n## A. Bloc\n${corps}\n${Array.from({ length: 50 }, (_, i) => `${100 + i}. ⬜ action. Prévu : 01/01.\n   - Fini quand : critère ${i}`).join('\n')}\n`;

test('structure : un compte rendu n’est jamais copié, même au milieu des critères ou avec « Fini quand » ; les critères suivants restent', () => {
  const t = '## A\n1. ⬜ x. Fini quand :\n   - (a) un\n   - Compte rendu : SANTÉ 22/12, « Fini quand » atteint\n   - (b) deux\n32 bis. ⬜ y\n   - Fini quand : z';
  assert.equal(structure(t), '## A\n1. ⬜ x. Fini quand :\n   - (a) un\n   - (b) deux\n32 bis. ⬜ y\n   - Fini quand : z');
});

test('structure : sous-lignes d’un compte rendu exclues ; « notes de frais » et « preuve d’ouverture » sont des critères, « Preuve : » une étiquette', () => {
  assert.equal(structure('## A\n1. ⬜ x. Fini quand :\n   - Compte-rendu du jour : a\n     - SECRET\n       SECRET\n   - (b) deux'), '## A\n1. ⬜ x. Fini quand :\n   - (b) deux');
  assert.equal(structure('## A\n1. ⬜ x. Fini quand :\n   - notes de frais : une pièce chacune\n   - preuve d’ouverture du compte : relevé\n   - Preuve : détail\n   - suite du détail'), '## A\n1. ⬜ x. Fini quand :\n   - notes de frais : une pièce chacune\n   - preuve d’ouverture du compte : relevé');
  assert.equal(structure('## A\n1. ⬜ x. Fini quand :\n   - (a) un\n   - Fait 21/12 (lot) : détail\n   - Notes (relecture) : détail'), '## A\n1. ⬜ x. Fini quand :\n   - (a) un');
});

test('copie de la feuille : tout texte après la date réelle, ou étape datée, est refusé', () => {
  for (const r of ['Réel : 21/12 : « à prouver » : contrat AB1234', 'Réel : 21/12 (lot x)', 'FINIE 21/12 : a', 'Fait 21/12 : a', 'Avancement 21/12 : a', 'Constat 20/12 : a', 'État 21/12 : a', 'COCHÉE 22/12']) // inventé
    assert.throws(() => copieFeuille(feuille(`1. ✅ x. Prévu : 01/01. ${r}`)), /compte rendu.*1\b/i, r);
  assert.throws(() => copieFeuille(feuille('1. ⬜ x. Fini quand :\n   - (a) un\n   - Avancement 21/12 : a')), /compte rendu.*1\b/i);
  assert.ok(copieFeuille(feuille('1. ✅ x (cas fait le 13/12). Prévu : 01/01. Réel : 21/12.\n   - Fini quand : y')));
});

test('copie de la feuille : refusée si un compte rendu reste sur la ligne d’une action, si une action ouverte n’a pas de critère, si un numéro est inconnu ou disparaît', () => {
  assert.match(copieFeuille(feuille('1. ✅ x. Prévu : 01/01. Réel : 02/01.\n   - Fini quand : y')), /^<!-- .*\n# Plan/);
  assert.throws(() => copieFeuille(feuille('1. ✅ x. FINI le 21/12 : lot, robot run 12')), /compte rendu.*1\b/i);
  assert.throws(() => copieFeuille(feuille('1. ⬜ x. Vérif. prod 22/12 : rien')), /compte rendu.*1\b/i);
  assert.throws(() => copieFeuille(feuille('1. ⬜ x sans critère')), /Fini quand.*1\b/);
  assert.throws(() => copieFeuille(feuille('1 septies. ⬜ x\n   - Fini quand : y')), /numéro inconnu.*1 septies/);
  assert.throws(() => copieFeuille(feuille('1. ⬜ x\n   - Fini quand : y'), feuille('1. ⬜ x\n   - Fini quand : y\n2. ⬜ w\n   - Fini quand : v')), /disparu.*2\b/);
  assert.throws(() => copieFeuille('# Plan\n## A\n1. ⬜ x\n   - Fini quand : y'), /tronqué/);
  assert.throws(() => copieFeuille(''), /tronqué/);
});

test('copie de la référence : refusée si une section manque ; dates, articles et formulaires lisibles, pourcentage à virgule masqué', () => {
  const ref = (/** @type {string} */ s) => `# R\n${[...s].map((x) => `## ${x}. t\n22/12, art. 112-2, 2065, 12,34 %`).join('\n')}\n`; // inventé
  assert.match(copieReference(ref('ABCDEFGH')), /22\/12, art\. 112-2, 2065, \[montant\] %/);
  assert.throws(() => copieReference(ref('ABCDEFG')), /section H/);
});

test('--verifier : 0 si égal, 1 si différent sans rien écrire, 2 si le dossier de travail est absent', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lot70-')), docs = path.join(d, 'docs');
  fs.mkdirSync(docs);
  const src = path.join(d, 'travail'); fs.mkdirSync(src);
  const lancer = (/** @type {string[]} */ ...a) => spawnSync(process.execPath, [new URL('scripts/feuille-de-route.mjs', RACINE).pathname, ...a], { encoding: 'utf8', env: { ...process.env, QG_DOCS: docs } });
  fs.writeFileSync(path.join(src, 'feuille-de-route.md'), feuille('1. ⬜ x\n   - Fini quand : y'));
  fs.writeFileSync(path.join(src, 'REFERENCE.md'), [...'ABCDEFGH'].map((x) => `## ${x}. t`).join('\n'));
  assert.equal(lancer(src).status, 0);
  const ok = lancer(src, '--verifier'); assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /0 différence/);
  const avant = fs.readFileSync(path.join(docs, 'FEUILLE-DE-ROUTE.md'), 'utf8');
  fs.writeFileSync(path.join(src, 'feuille-de-route.md'), feuille('1. ⬜ x\n   - Fini quand : autre'));
  const ko = lancer(src, '--verifier'); assert.equal(ko.status, 1); assert.match(ko.stderr, /FEUILLE-DE-ROUTE\.md : 1 ligne/);
  assert.equal(fs.readFileSync(path.join(docs, 'FEUILLE-DE-ROUTE.md'), 'utf8'), avant);
  // une référence tronquée ne laisse pas une copie à moitié faite
  fs.writeFileSync(path.join(src, 'REFERENCE.md'), '## A. t');
  assert.equal(lancer(src).status, 1); assert.equal(fs.readFileSync(path.join(docs, 'FEUILLE-DE-ROUTE.md'), 'utf8'), avant);
  assert.equal(lancer(path.join(d, 'absent')).status, 2); assert.equal(lancer().status, 2);
  fs.rmSync(d, { recursive: true });
});

test('action cochée reprise : une seule fois par ligne écrite, puis gelée de nouveau', () => {
  const git = (/** @type {string[]} */ vs) => (/** @type {string[]} */ a) => (a[0] === 'log' ? vs.map((_, i) => i).join('\n') : vs[Number(a[1].split(':')[0])]);
  const A = '22. ✅ x\n   - Fini quand : a\n', B = '22. ❌ x\n   - Fini quand : b\n', C = '22. ✅ x\n   - Fini quand : b\n', D = '22. ✅ x\n   - Fini quand : d\n';
  const une = [{ n: 22, date: '22/12/2026', raison: 'décochée après l’audit, critère refait' }];
  assert.deepEqual(rouvertes(git([A, B]), []), [22]);
  assert.deepEqual(rouvertes(git([A, B, C]), une), []);
  assert.deepEqual(rouvertes(git([A, B, C, D]), une), [22], 'deuxième changement');
  assert.deepEqual(rouvertes(git([A, C]), [{ n: 22, date: '', raison: '' }]), [22], 'reprise sans date ni raison');
  assert.deepEqual(rouvertes(git([A.replace('22', '32 bis'), B.replace('22', '32 bis')]), une), ['32 bis']);
  assert.deepEqual(sansEtat('22. ❌ x\n32 bis. ✅ y\n32 ter. z'), ['32 ter. z']);
  assert.equal(actions(B)[0].etat, '❌');
});

test('reprises écrites : chaque action ❌ de la feuille du dépôt a sa ligne', () => {
  const r = CONFIG().reprises || [];
  for (const a of actions(lire('docs/FEUILLE-DE-ROUTE.md')).filter((x) => x.etat === '❌')) assert.ok(r.some((x) => String(x.n) === String(a.n)), `action ${a.n} décochée sans raison écrite`);
});
