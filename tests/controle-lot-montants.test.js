// Lot 9.0 (méthode étape 9, M9 b corrigé par M-4) : la recette refuse toute ligne AJOUTÉE par la branche
// (git diff origin/main...HEAD) qui porte un montant décimal d'au moins 4 chiffres avant la virgule, dans tout fichier,
// docs/*.md compris, même pour un lot sans code. Vrai dépôt git jetable dans /tmp.
// Tous les montants ci-dessous sont inventés et construits par morceaux (aucun montant entier écrit dans ce fichier).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const charger = () => import('../scripts/controle-lot.mjs');
// montants inventés, assemblés pour que ce fichier lui-même ne porte pas le motif
const M = {
  espace: '1 23' + '4,56',
  colle: '123' + '4.56',
  insecable: '12\u00a0' + '345,67',
  fine: '12\u202f' + '345,67',
  points: '1.23' + '4,56',
};

function depot(initial = {}) {
  const d = mkdtempSync(join(tmpdir(), 'lot-mt-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const ecrire = (f, c) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), c); };
  const commit = (fichiers, m = 'x') => { for (const [f, c] of Object.entries(fichiers)) ecrire(f, c); g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  commit({ 'api/a.js': 'export const a = 1;\n', ...initial }, 'départ');
  g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { d, g, commit };
}
const erreurs = async (r) => (await charger()).controlerLot({ cwd: r.d }).erreurs;
const montants = (e) => e.filter((x) => /montant/.test(x));

test('montant ajouté dans un .js : rouge, fichier et ligne seulement, jamais la valeur', async () => {
  for (const v of Object.values(M)) {
    const r = depot(); r.commit({ 'api/b.js': `// rien\nconst x = '${v}';\n` });
    const e = montants(await erreurs(r));
    assert.equal(e.length, 1, v);
    assert.match(e[0], /api\/b\.js:2\b/);
    assert.ok(!e.join('\n').includes(v) && !/\d{3}[,.]\d{2}/.test(e.join('\n')), 'la valeur ne doit jamais être écrite');
  }
});

test('lot docs seul (.md sous docs/) : contrôlé aussi, rouge', async () => {
  const r = depot(); r.commit({ 'docs/PLAN.md': `# Plan\n\nTotal ${M.espace} €\n` });
  assert.match(montants(await erreurs(r)).join('\n'), /docs\/PLAN\.md:3\b/);
});

test('ligne retirée qui portait un montant : vert', async () => {
  const r = depot({ 'docs/PLAN.md': `a\nTotal ${M.espace}\nb\n`, 'config/x.json': `{ "v": "${M.colle}" }\n` });
  r.commit({ 'docs/PLAN.md': 'a\nb\n', 'config/x.json': '{}\n' });
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('ligne marquée « inventé » et fichier sous tests/donnees-inventees/ : vert', async () => {
  const r = depot();
  r.commit({ 'docs/note.md': `exemple inventé : ${M.espace}\nExemple Inventée ${M.fine}\n`, 'tests/donnees-inventees/releve.json': `{ "solde": "${M.colle}" }\n` });
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('SHA, sha256, dates, heures, versions, IP, durées : aucune fausse alerte (fiche de lot normale)', async () => {
  const r = depot();
  const fiche = { lot: '9.0', auteur: 'a', relecteur: 'b', verdict: 'pro', graves: 0, base: '59b5c320f0697e532d3fc404f32dd6274edf727e', relu: '10f9e186704d19fa09c706dbf5f2bb1e54a3d65d', rapport: 'docs/lots/LOT-9.0-relecture.md', rapport_sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' };
  r.commit({
    'docs/lots/LOT-9.0.json': JSON.stringify(fiche, null, 2) + '\n',
    'docs/note.md': 'Le 2025-12-31 à 23:59:59, puis 31/12/2025 et 31.12.2025 ; version 1.2.3, 10.0.19045.2965 ; IP 192.168.1.10 ; durée 1234.56ms ; 2026-12-21T08:30:00.000Z ; 12.50 € ; 999,99 €\n',
  });
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('fichier .enc et fichier binaire : ignorés', async () => {
  const r = depot();
  r.commit({ 'tests/donnees/x.txt.enc': `${M.espace}\n`, 'public/img.png': Buffer.concat([Buffer.from([0, 1, 2, 0]), Buffer.from(M.espace)]) });
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('fusion de main qui apporte un montant : ce montant ne compte pas pour la branche', async () => {
  const r = depot();
  r.g('checkout', '-q', '-b', 'branche');
  r.commit({ 'docs/b.md': 'texte\n' });
  r.g('checkout', '-q', 'main');
  r.commit({ 'docs/vieux.md': `${M.espace}\n` });
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'branche');
  r.g('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('nom de fichier avec espaces et ligne ajoutée qui commence par « ++ » : vus', async () => {
  const r = depot();
  r.commit({ 'docs/a b é.md': `++ total ${M.colle}\n`, 'tests/donnees-inventees/c d.json': `"${M.colle}"\n` });
  assert.deepEqual(montants(await erreurs(r)).map((e) => e.split(' : ')[1].split(' (')[0]), ['docs/a b é.md:1']);
});
