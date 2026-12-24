// Lot donnees-scellees : les vraies données se chiffrent sur ce poste avec une clé publique (scripts/donnees-scellees.mjs) ; clés inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chiffrer } from '../scripts/donnees-test.mjs';
import { clePublique, entreesRobot, ouvrir, sceller } from '../scripts/donnees-scellees.mjs';

const RACINE = path.resolve(import.meta.dirname, '..'), OUTIL = path.join(RACINE, 'scripts/donnees-scellees.mjs');
const cle = (/** @type {string} */ mot) => createHash('sha256').update('clé inventée ' + mot).digest('hex');
const CLE = cle('un'), AUTRE = cle('deux'), TEXTE = Buffer.from('{"valeurs":{"é":"4 321 €"}}\n');
/** toutes les écritures courantes d'une clé (hexadécimal, base64) @param {string} texte @param {string} hex */
const montre = (texte, hex) => [hex, hex.toUpperCase(), Buffer.from(hex, 'hex').toString('base64'), Buffer.from(hex, 'hex').toString('base64url')].some((x) => texte.includes(x.slice(0, 16)));

test('scellé avec la seule clé publique, ouvert avec la clé secrète : octets identiques, deux scellements différents', () => {
  const p = clePublique(CLE), un = sceller(p, TEXTE), deux = sceller(p, TEXTE);
  assert.ok(ouvrir(CLE, un).equals(TEXTE) && ouvrir(CLE, deux).equals(TEXTE));
  assert.notEqual(un, deux);
  assert.ok(!un.includes('4 321') && !un.includes(TEXTE.toString('base64').slice(0, 12)));
  const gros = Buffer.alloc(3e5, 'ab\0é');
  assert.ok(ouvrir(CLE, sceller(p, gros)).equals(gros));
});

test('clé publique : toujours la même pour une clé secrète (espaces et casse sans effet), et sans rapport visible avec elle', () => {
  assert.equal(clePublique(CLE), clePublique(` ${CLE.toUpperCase()}\n`));
  assert.equal(clePublique('00'.repeat(32)), 'FTzDmahwmjrLQklv3kB8/pR6WGjhoMRvaMME6elcqmI=', 'valeur figée : une autre dérivation rendrait illisibles les fichiers déjà scellés');
  assert.notEqual(clePublique(CLE), clePublique(AUTRE));
  assert.ok(!montre(clePublique(CLE), CLE));
});

test('fichier changé, coupé, au caractère parasite, d’une autre clé ou de format inconnu : refusé, message sans extrait', () => {
  const bon = JSON.parse(sceller(clePublique(CLE), TEXTE)), octets = Buffer.from(bon.data, 'base64');
  const refus = (/** @type {string} */ data) => assert.throws(() => ouvrir(CLE, JSON.stringify({ ...bon, data })), /^Error: (fichier scellé abîmé, ou scellé pour une autre clé|fichier chiffré de forme inattendue)$/);
  for (let i = 0; i < octets.length; i++) { const x = Buffer.from(octets); x[i] ^= 1; refus(x.toString('base64')); }
  for (const n of [0, 1, 47, 48, octets.length - 1]) refus(octets.subarray(0, n).toString('base64'));
  for (const d of [' ' + bon.data, bon.data + '\n', bon.data + '!', bon.data.replace(/=*$/, '') + '====']) refus(d);
  assert.throws(() => ouvrir(AUTRE, JSON.stringify(bon)), /^Error: fichier scellé abîmé, ou scellé pour une autre clé$/);
  for (const e of ['null', '{}', '[]', '{"format":"autre","data":"AA=="}', `{"data":${JSON.stringify(bon.data)}}`]) assert.throws(() => ouvrir(CLE, e), /^Error: fichier chiffré de forme inattendue$/, e);
});

test('ancien fichier (AES-256-GCM) : lu pareil, refusé pareil', () => {
  const enc = chiffrer(CLE, TEXTE);
  assert.ok(ouvrir(CLE, enc).equals(TEXTE));
  assert.throws(() => ouvrir(AUTRE, enc));
});

test('clé secrète absente ou mal formée, clé publique mal formée, fichier vide : refusés sans montrer la valeur reçue', () => {
  for (const k of [undefined, '', 'zz' + CLE.slice(2), CLE.slice(1), CLE + '0']) assert.throws(() => clePublique(k), /^Error: clé des données de test absente ou mal formée \(32 octets en hexadécimal attendus\)$/);
  const p = clePublique(CLE);
  for (const k of ['', 'abc', p.slice(0, -2), p + p, CLE, Buffer.alloc(31).toString('base64'), p.replace(/=$/, '')]) assert.throws(() => sceller(k, TEXTE), /^Error: clé publique absente ou mal formée$/);
  assert.throws(() => sceller(Buffer.alloc(32).toString('base64'), TEXTE), 'clé publique nulle');
  assert.throws(() => sceller(p, Buffer.alloc(0)), /^Error: fichier vide : rien à sceller$/);
});

test('entrées du robot : rien, ou une branche claude/ et un .enc ; toute autre forme refusée sans être recopiée', () => {
  assert.equal(entreesRobot({}), null);
  assert.equal(entreesRobot({ branche: '', fichier: '' }), null);
  assert.deepEqual(entreesRobot({ branche: 'claude/lot-52f_a.1', fichier: 'tests/donnees/nuits/a-b.csv.enc' }), { branche: 'claude/lot-52f_a.1', fichier: 'tests/donnees/nuits/a-b.csv.enc' });
  const b = 'claude/x', f = 'tests/donnees/x.json.enc';
  for (const [branche, fichier] of [[b, ''], ['', f], ['main', f], ['claude/', f], ['claude/../main', f], ['claude/a..b', f], ['claude/$(id)', f], ['claude/x\n::set-output', f], ['claude/x\n', f], ['claude/x?ref=main', f],
    [b, 'tests/donnees/x.json'], [b, 'tests/donnees/../x.enc'], [b, '/etc/x.enc'], [b, 'tests/donnees/.enc'], [b, 'tests/donnees/$(id).enc'], [b, 'tests/donnees/a b.enc'], [b, f + '\n::error'], [b, f + '\n'], [b, 'tests/donnees//x.enc'], [b, f + '?ref=main'], [b, 'api/x.enc']]) {
    assert.throws(() => entreesRobot({ branche, fichier }), /^Error: (branche et fichier vont ensemble : un seul des deux est donné|branche refusée : claude\/<nom> attendu|fichier refusé : tests\/donnees\/<nom>\.enc attendu)$/, JSON.stringify([branche, fichier]));
  }
});

/** Petit dépôt à part, avec l'outil et origin/main. @param {(d: string, lancer: (args: string[], env?: Record<string, string>) => { code: number|null, dit: string }, git: (...a: string[]) => string) => void} f */
function dansUnDepot(f) {
  const d = mkdtempSync(path.join(tmpdir(), 'scelle-'));
  try {
    for (const x of ['scripts', 'tests/donnees']) mkdirSync(path.join(d, x), { recursive: true });
    for (const x of ['donnees-scellees.mjs', 'donnees-test.mjs']) cpSync(path.join(RACINE, 'scripts', x), path.join(d, 'scripts', x));
    symlinkSync(path.join(RACINE, 'node_modules'), path.join(d, 'node_modules'));
    writeFileSync(path.join(d, '.gitignore'), 'node_modules\ntests/donnees/prive*.json\n');
    const git = (/** @type {string[]} */ ...a) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...a], { cwd: d, encoding: 'utf8' });
    git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'x'); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const lancer = (/** @type {string[]} */ args, env = {}) => {
      const r = spawnSync(process.execPath, ['scripts/donnees-scellees.mjs', ...args], { cwd: d, encoding: 'utf8', env: { PATH: String(process.env.PATH), ...env } });
      return { code: r.status, dit: r.stdout + r.stderr };
    };
    f(d, lancer, git);
  } finally { rmSync(d, { recursive: true, force: true }); }
}

test('sceller un fichier : seulement une copie en clair ignorée par git, avec la clé publique de main dès qu’elle y est', () => dansUnDepot((d, lancer, git) => {
  const p = clePublique(CLE), P = 'tests/donnees/prive.json', enc = path.join(d, P + '.enc');
  writeFileSync(path.join(d, P), TEXTE); writeFileSync(path.join(d, 'tests/donnees/vu.json'), TEXTE); writeFileSync(path.join(d, 'autre.json'), TEXTE);
  const refus = (/** @type {string[]} */ args, /** @type {RegExp} */ dit) => { const r = lancer(['sceller', ...args]); assert.equal(r.code, 1, args.join(' ')); assert.match(r.dit, dit); };
  git('update-ref', '-d', 'refs/remotes/origin/main'); refus([P, p], /origin\/main absent ici/); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  refus([P], /pas encore sur main/);
  refus(['tests/donnees/vu.json', p], /non ignorée par git/);
  refus(['autre.json', p], /attendue sous tests\/donnees\//);
  refus([P + '.enc', p], /attendue sous/);
  symlinkSync('prive.json', path.join(d, 'tests/donnees/prive-lien.json'));
  refus(['tests/donnees/prive-lien.json', p], /fichier ordinaire attendu/);
  refus([P, 'abc'], /clé publique absente ou mal formée/);
  assert.ok(!existsSync(enc) && !existsSync(path.join(d, 'tests/donnees/vu.json.enc')), 'refus : rien d’écrit');
  assert.deepEqual(lancer(['sceller', P, p]), { code: 0, dit: `scellé : ${P}.enc\n` });
  assert.ok(ouvrir(CLE, readFileSync(enc, 'utf8')).equals(TEXTE));
  // suivi par git malgré .gitignore : refusé
  git('add', '-f', P); refus([P, p], /non ignorée par git/); git('rm', '-q', '--cached', P);
  // clé publique sur main : elle seule sert ; celle d'une branche ou de la commande ne la remplace pas
  writeFileSync(path.join(d, 'tests/donnees/cle-publique.txt'), p + '\n'); git('add', 'tests/donnees/cle-publique.txt'); git('commit', '-qm', 'clé'); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  writeFileSync(path.join(d, 'tests/donnees/cle-publique.txt'), clePublique(AUTRE) + '\n');
  rmSync(enc); refus([P, clePublique(AUTRE)], /différente de celle de main/);
  assert.equal(lancer(['sceller', P]).code, 0);
  assert.ok(ouvrir(CLE, readFileSync(enc, 'utf8')).equals(TEXTE), 'scellé pour la clé de main');
}));

test('robot : clé publique au journal, contrôle d’un fichier sans son contenu ; la clé secrète ne sort nulle part, même en échec', () => dansUnDepot((d, lancer) => {
  const env = { QG_CLE_DONNEES_TEST: CLE }, dit = /** @type {string[]} */ ([]), scelle = path.join(d, 'x.enc');
  const va = (/** @type {string[]} */ args, /** @type {number} */ code, /** @type {RegExp} */ re, e = {}) => { const r = lancer(args, { ...env, ...e }); assert.equal(r.code, code, r.dit); assert.match(r.dit, re); dit.push(r.dit); };
  va(['cle-publique'], 0, new RegExp('^clé publique : ' + clePublique(CLE).replace(/[+/]/g, '\\$&') + '\n$'));
  writeFileSync(path.join(d, 'tests/donnees/cle-publique.txt'), clePublique(AUTRE)); va(['cle-publique'], 1, /ne correspond pas à la clé secrète/);
  writeFileSync(path.join(d, 'tests/donnees/cle-publique.txt'), clePublique(CLE) + '\n'); va(['cle-publique'], 0, /^clé publique/);
  writeFileSync(scelle, sceller(clePublique(CLE), TEXTE)); va(['controler', scelle], 0, /^le fichier s’ouvre avec la clé \(contenu non montré\)\n$/);
  writeFileSync(scelle, sceller(clePublique(AUTRE), TEXTE)); va(['controler', scelle], 1, /^fichier scellé abîmé/);
  for (const x of ['4 321 €', '{"valeurs": 4 321', '']) { writeFileSync(scelle, x); va(['controler', scelle], 1, /^fichier illisible \(contenu non montré\)\n$/); }
  va(['controler', path.join(d, 'absent')], 1, /ENOENT/);
  va(['autre'], 1, /commande attendue/); va(['toString'], 1, /commande attendue/); va([], 1, /commande attendue/);
  for (const k of ['', CLE.slice(1)]) va(['cle-publique'], 1, /absente ou mal formée/, { QG_CLE_DONNEES_TEST: k });
  const ev = path.join(d, 'ev.json'), sortie = path.join(d, 'sortie'); writeFileSync(sortie, '');
  const entrees = (/** @type {any} */ inputs, /** @type {number} */ code, /** @type {RegExp} */ re) => { writeFileSync(ev, JSON.stringify({ inputs })); va(['entrees'], code, re, { GITHUB_EVENT_PATH: ev, GITHUB_OUTPUT: sortie }); };
  entrees(null, 0, /^$/); entrees({ branche: '', fichier: '' }, 0, /^$/); entrees({ branche: 'claude/x\n::error::vu', fichier: 'tests/donnees/x.enc' }, 1, /^branche refusée : claude\/<nom> attendu\n$/);
  assert.equal(readFileSync(sortie, 'utf8'), '');
  entrees({ branche: 'claude/x', fichier: 'tests/donnees/x.enc' }, 0, /^$/);
  assert.equal(readFileSync(sortie, 'utf8'), 'branche=claude/x\nfichier=tests/donnees/x.enc\n');
  for (const t of dit) assert.ok(!montre(t, CLE) && !montre(t, CLE.slice(1) + '0') && !/4 321/.test(t), 'ni clé secrète ni contenu au journal');
  for (const f of ['tests/donnees/cle-publique.txt', 'sortie', 'x.enc']) assert.ok(!montre(readFileSync(path.join(d, f), 'utf8'), CLE));
}));

test('lecture commune des essais (donnees-lues.js) : ancien fichier et fichier scellé lus de la même façon ; abîmé ou format inconnu = échec qui nomme le fichier', () => dansUnDepot((d) => {
  cpSync(path.join(RACINE, 'tests/donnees-lues.js'), path.join(d, 'tests/donnees-lues.js'));
  const D = path.join(d, 'tests/donnees'), scelle = sceller(clePublique(CLE), TEXTE);
  for (const [n, x] of Object.entries({ ancien: chiffrer(CLE, TEXTE), neuf: scelle, coupe: scelle.slice(0, 60), autre: scelle.replace('scelle-libsodium', 'x') })) writeFileSync(path.join(D, n + '.json.enc'), x);
  const lu = (/** @type {string} */ n, /** @type {Record<string, string>} */ env) => spawnSync(process.execPath, ['--input-type=module', '-e', `import { octetsDonnee } from './tests/donnees-lues.js'; process.stdout.write(octetsDonnee('${n}.json') ?? 'null');`], { cwd: d, env: { PATH: String(process.env.PATH), ...env } });
  for (const n of ['ancien', 'neuf']) { assert.ok(lu(n, { QG_CLE_DONNEES_TEST: CLE }).stdout.equals(TEXTE), n); assert.equal(String(lu(n, {}).stdout), 'null', n + ' : sans clé, sauté'); assert.notEqual(lu(n, { CI: '1' }).status, 0, n + ' : en recette sans clé, échec'); }
  for (const n of ['coupe', 'autre']) { const r = lu(n, { QG_CLE_DONNEES_TEST: CLE }); assert.notEqual(r.status, 0); assert.match(String(r.stderr), new RegExp(`D120 : ${n}\\.json\\.enc illisible avec la clé`)); }
  rmSync(path.join(d, 'node_modules')); // poste pas remis à jour après ce lot : seuls les fichiers scellés manquent, et l'outil dit quoi faire
  assert.ok(lu('ancien', { QG_CLE_DONNEES_TEST: CLE }).stdout.equals(TEXTE)); assert.notEqual(lu('neuf', { QG_CLE_DONNEES_TEST: CLE }).status, 0);
  const r = spawnSync(process.execPath, ['scripts/donnees-scellees.mjs', 'cle-publique'], { cwd: d, encoding: 'utf8', env: { PATH: String(process.env.PATH), QG_CLE_DONNEES_TEST: CLE } });
  assert.equal(r.status, 1); assert.match(r.stderr, /^bibliothèque libsodium-wrappers absente : lancer npm ci\n$/);
}));

test('robot donnees-scellees.yml : outil et bibliothèques de main, lecture seule, clé aux deux seules étapes qui en ont besoin, entrées jamais collées', () => {
  const y = readFileSync(path.join(RACINE, '.github/workflows/donnees-scellees.yml'), 'utf8');
  assert.match(y, /^permissions:\n {2}contents: read\njobs:/m);
  assert.equal((y.match(/actions\/checkout@/g) || []).length, 1); assert.match(y, /ref: main\n\s+persist-credentials: false/);
  assert.match(y, /npm ci --ignore-scripts/);
  assert.doesNotMatch(y, /\$\{\{\s*(inputs|github\.event)/, 'entrées lues par l’outil, jamais écrites dans le robot');
  const etapes = y.split(/\n {6}- /).slice(1), avecCle = etapes.filter((e) => e.includes('secrets.QG_CLE_DONNEES_TEST'));
  assert.deepEqual(avecCle.map((e) => /run: (.*)$/m.exec(e)?.[1]), ['node scripts/donnees-scellees.mjs cle-publique', 'node scripts/donnees-scellees.mjs controler "$RUNNER_TEMP/scelle.enc"']);
  // toutes les commandes, dans l'ordre : une de plus (prendre du code de la branche, par exemple) est refusée
  assert.deepEqual(etapes.flatMap((e) => (e.split(/\brun: /)[1] || '').split('\n').map((l) => l.trim()).filter((l) => l && l !== '|')), ['npm ci --ignore-scripts --no-audit --no-fund', 'node scripts/donnees-scellees.mjs entrees', 'node scripts/donnees-scellees.mjs cle-publique',
    `gh api -H 'Accept: application/vnd.github.raw' "repos/$GITHUB_REPOSITORY/contents/$FICHIER?ref=$BRANCHE" > "$RUNNER_TEMP/scelle.enc"`, 'node scripts/donnees-scellees.mjs controler "$RUNNER_TEMP/scelle.enc"']);
  assert.doesNotMatch(y, /upload-artifact|contents: write|git push|schedule/);
});

test('clé publique rangée dans le dépôt = celle de la vraie clé secrète (en recette ; rien à dire tant qu’elle n’y est pas)', (t) => {
  const f = path.join(RACINE, 'tests/donnees/cle-publique.txt'), secrete = process.env.QG_CLE_DONNEES_TEST;
  if (!existsSync(f)) return t.skip('clé publique pas encore rangée dans le dépôt');
  if (!secrete) return t.skip('clé QG_CLE_DONNEES_TEST absente sur ce poste (le test tourne en recette)');
  assert.ok(readFileSync(f, 'utf8').trim() === clePublique(secrete), 'clé publique du dépôt remplacée : données scellées pour un tiers');
});
