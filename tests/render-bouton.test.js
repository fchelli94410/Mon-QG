// Lot render-bouton (23/12/2026) : le fichier lu par le bouton « Deploy to Render » reste gratuit, sans clé, et lance vraiment l'appli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const racine = new URL('..', import.meta.url).pathname;
const texte = readFileSync(racine + 'render.yaml', 'utf8');
const lignes = texte.split('\n').map((l) => l.replace(/\s+#.*$|^#.*$/, '')).filter((l) => l.trim());
const champ = (/** @type {string} */ n) => lignes.filter((l) => new RegExp(`^ {4}${n}:`).test(l)).map((l) => l.slice(l.indexOf(':') + 1).trim().replace(/^"(.*)"$/, '$1'));
/** @type {Record<string, string>} */ const env = {};
lignes.forEach((l, i) => { const m = /^ {6}- key: (\S+)$/.exec(l); if (m) env[m[1]] = (/^ {8}value: "?([^"]+)"?$/.exec(lignes[i + 1]) || [])[1]; });

test('un seul service, gratuit, mis à jour par la seule branche secours', () => {
  assert.equal(lignes.filter((l) => /^ {2}- /.test(l)).length, 1);
  assert.deepEqual(lignes.filter((l) => /^\S/.test(l)), ['services:'], 'ni base ni autre ressource (payante)');
  assert.deepEqual([champ('plan'), champ('autoDeployTrigger'), champ('branch')], [['free'], ['commit'], ['secours']]);
  assert.doesNotMatch(texte, /previews|scaling|disk|numInstances/);
});

test('aucune clé : sept réglages non secrets, et MONQG_URL absente tant que la bascule n’est pas faite', () => {
  const { NOTION_TOKEN: notion, ...reste } = env;
  assert.match(notion, /^sans-notion$/, 'case remplie par un mot public, jamais une clé');
  assert.deepEqual(reste, { HOTE: '0.0.0.0', ENTETE_VISITEUR: 'cf-connecting-ip', NODE_VERSION: '22', VERCEL_ENV: 'preview', SUPABASE_URL: new URL(JSON.parse(readFileSync(racine + 'config/sauvegarde.json', 'utf8')).relais).origin, COPIE_NOTION: '0' });
  assert.equal(lignes.filter((l) => /key:/.test(l)).length, 7);
});

test('la commande du fichier lance l’appli sans aucune clé : écrans servis, accès fermés', { timeout: 60e3 }, async () => {
  const [cmd, ...args] = champ('startCommand')[0].split(' ');
  assert.equal(cmd, 'node');
  const p = spawn(process.execPath, args, { cwd: racine, env: { PATH: process.env.PATH, PORT: '0', ...env }, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const port = await new Promise((ok, non) => { p.stdout.on('data', (c) => { const m = /port (\d+)/.exec(String(c)); if (m) ok(Number(m[1])); }); p.on('exit', () => non(new Error('arrêté'))); });
    assert.equal((await fetch(`http://127.0.0.1:${port}${champ('healthCheckPath')[0]}`)).status, 200);
    for (const c of ['/api/compta?op=lignes', '/api/mcp', '/api/tri']) assert.equal((await fetch(`http://127.0.0.1:${port}${c}`)).status, 401, c);
  } finally { p.kill('SIGKILL'); }
});
