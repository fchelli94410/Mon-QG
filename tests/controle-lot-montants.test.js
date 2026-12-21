// Lot 9.0 (méthode étape 9, M9 b corrigé par M-4) : la recette refuse toute ligne AJOUTÉE par la branche
// (git diff origin/main...HEAD) qui porte un montant décimal d'au moins 4 chiffres avant la virgule, dans tout fichier,
// docs/*.md compris, même pour un lot sans code. Vrai dépôt git jetable dans /tmp.
// Tous les montants ci-dessous sont inventés et construits par morceaux (aucun montant entier écrit dans ce fichier).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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
  finePonct: '12\u2009' + '345,67',
  chiffre: '12\u2007' + '345,67',
  anglais: '1,23' + '4.56',
  anglaisLong: '12,345,6' + '78.90',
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
const montants = (e) => e.filter((x) => /montant|octet nul|UTF-16/.test(x));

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

test('ligne marquée « inventé » (commentaire en fin de ligne) et fichier sous tests/donnees-inventees/ : vert', async () => {
  const r = depot();
  r.commit({
    'docs/note.md': `exemple : ${M.espace} <!-- inventé -->\n`,
    'api/c.js': `const a = '${M.colle}'; // inventé\nconst b = '${M.fine}'; /* inventée */\n`,
    'scripts/d.py': `x = "${M.points}"  # inventé\n`,
    'tests/donnees-inventees/releve.json': `{ "solde": "${M.colle}" }\n`,
  });
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('M1 : « inventé » non explicite (négation, mot dans la phrase, réinventé, guillemets) : rouge', async () => {
  const lignes = [
    `montant réel, non inventé : ${M.espace}`,
    `jamais inventé ${M.colle}`,
    `rien inventé ${M.colle}`,
    `exemple inventé : ${M.espace}`,
    `le calcul réinventé ${M.colle} // réinventé`,
    `const t = '${M.colle} // inventé';`,
    `${M.colle} // jamais inventé`,
  ];
  const r = depot(); r.commit({ 'docs/n.md': lignes.join('\n') + '\n' });
  assert.equal(montants(await erreurs(r)).length, lignes.length);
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

test('fichier .enc sous tests/donnees/ et binaire de la liste fermée (png, pdf) : ignorés', async () => {
  const r = depot();
  const bin = Buffer.concat([Buffer.from([0, 1, 2, 0]), Buffer.from(`\n${M.espace}\n`)]);
  r.commit({ 'tests/donnees/x.txt.enc': `${M.espace}\n`, 'public/img.PNG': bin, 'docs/a.pdf': bin });
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('F3 : fichier .enc hors de tests/donnees/ : contrôlé', async () => {
  const r = depot(); r.commit({ 'config/x.enc': `${M.espace}\n` });
  assert.match(montants(await erreurs(r)).join('\n'), /config\/x\.enc:1\b/);
});

test('G1 a et b : .gitattributes du lot (-diff, binary) ne cache pas un montant', async () => {
  for (const attr of ['*.json -diff', '*.json binary', '* -text -diff']) {
    const r = depot();
    r.commit({ '.gitattributes': `${attr}\n` });
    r.commit({ 'config/x.json': `{\n  "v": "${M.colle}"\n}\n` });
    assert.match(montants(await erreurs(r)).join('\n'), /config\/x\.json:2\b/, attr);
  }
});

test('G1 c : export CSV en UTF-16 (avec ou sans marque d’ordre) : refusé, fichier et ligne, sans valeur', async () => {
  for (const [nom, txt] of [['le.csv', `\ufeffdate;montant\r\n01/01;${M.espace}\r\n`], ['be.csv', `\ufeffdate;montant\n01/01;${M.colle}\n`], ['sans.csv', `date;montant\n01/01;${M.colle}\n`]]) {
    const r = depot();
    const octets = nom === 'be.csv' ? Buffer.from(txt, 'utf16le').swap16() : Buffer.from(txt, 'utf16le');
    r.commit({ [`docs/${nom}`]: octets });
    const e = (await erreurs(r)).join('\n');
    assert.ok(e.includes(`docs/${nom}:1 `) && /octet nul : UTF-16/.test(e), nom);
    assert.ok(!/\d{3}[,.]\d{2}/.test(e), 'jamais la valeur');
  }
});

test('G1 d : texte avec un octet nul : refusé (fichier et ligne)', async () => {
  const r = depot(); r.commit({ 'docs/n.txt': Buffer.concat([Buffer.from('a\n'), Buffer.from([0]), Buffer.from(` total ${M.colle}\n`)]) });
  assert.match((await erreurs(r)).join('\n'), /octet nul.*docs\/n\.txt:2\b/);
});

test('M2 : espace fine U+2009, espace chiffre U+2007 et format anglais (virgule des milliers) : vus', async () => {
  for (const v of [M.finePonct, M.chiffre, M.anglais, M.anglaisLong]) {
    const r = depot(); r.commit({ 'api/b.js': `const x = '${v}';\n` });
    assert.match(montants(await erreurs(r)).join('\n'), /api\/b\.js:1\b/, JSON.stringify(v));
  }
});

test('F6 : diff.noprefix ou diff.mnemonicPrefix dans la configuration locale : chemin bien lu', async () => {
  for (const [k, v] of [['diff.noprefix', 'true'], ['diff.mnemonicPrefix', 'true']]) {
    const r = depot(); r.g('config', k, v); r.commit({ 'b/c.js': `const x = '${M.colle}';\n` });
    assert.match(montants(await erreurs(r)).join('\n'), /: b\/c\.js:1\b/, k);
  }
});

test('F4 : main retire une ligne à montant après la séparation de la branche : vert (diff à trois points)', async () => {
  const r = depot({ 'docs/vieux.md': `a\n${M.espace}\nb\n` });
  r.g('checkout', '-q', '-b', 'branche');
  r.commit({ 'docs/b.md': 'texte\n' });
  r.g('checkout', '-q', 'main');
  r.commit({ 'docs/vieux.md': 'a\nb\n' });
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'branche');
  assert.deepEqual(montants(await erreurs(r)), []);
});

test('M3 : commande locale avant push (--montants) : ne contrôle que les montants', async () => {
  const r = depot(); r.commit({ 'api/b.js': `const x = '${M.colle}';\n` });
  const script = fileURLToPath(new URL('../scripts/controle-lot.mjs', import.meta.url));
  const p = spawnSync(process.execPath, [script, '--montants'], { cwd: r.d, encoding: 'utf8' });
  assert.equal(p.status, 1);
  assert.match(p.stdout, /api\/b\.js:1\b/);
  assert.ok(!/LOT-<n>\.json/.test(p.stdout), 'pas de contrôle de fiche avec --montants');
  const v = depot(); v.commit({ 'api/b.js': 'const x = 1;\n' });
  assert.equal(spawnSync(process.execPath, [script, '--montants'], { cwd: v.d, encoding: 'utf8' }).status, 0);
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
