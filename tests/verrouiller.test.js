// 13/12/2026 (C115) : le dépôt est public : la sauvegarde et l'export de nuit partent chiffrés (scripts/verrouiller.sh),
// seule la clé privée de l'utilisateur les rouvre (scripts/deverrouiller.sh). Clés d'essai tirées pour le test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const sh = (args, cwd) => spawnSync('bash', args, { cwd, encoding: 'utf8' });
const outils = spawnSync('openssl', ['version']).status === 0 && spawnSync('bash', ['-c', 'true']).status === 0;

test('C115 : dossier chiffré puis rouvert à l’identique avec la clé privée ; plus aucun fichier en clair', { skip: !outils && 'openssl ou bash absent' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'verrou-'));
  try {
    const priv = join(d, 'priv.pem'), pub = join(d, 'pub.pem');
    assert.equal(spawnSync('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', priv]).status, 0);
    assert.equal(spawnSync('openssl', ['pkey', '-in', priv, '-pubout', '-out', pub]).status, 0);
    const s = join(d, 'sauvegarde');
    mkdirSync(join(s, 'sous'), { recursive: true });
    writeFileSync(join(s, 'qg_taches.jsonl'), '{"titre":"Appeler le plombier inventé"}\n');
    writeFileSync(join(s, 'sous', 'lisez.txt'), 'texte d’essai');
    const v = sh([join(RACINE, 'scripts/verrouiller.sh'), s, pub], d);
    assert.equal(v.status, 0, v.stderr);
    assert.deepEqual(readdirSync(s).sort(), ['LISEZ-MOI.txt', 'sauvegarde.cle.enc', 'sauvegarde.tgz.enc']);
    assert.ok(!readFileSync(join(s, 'sauvegarde.tgz.enc')).includes('plombier'), 'rien en clair');
    const o = join(d, 'ouvert');
    const r = sh([join(RACINE, 'scripts/deverrouiller.sh'), s, priv, o], d);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(join(o, 'qg_taches.jsonl'), 'utf8'), '{"titre":"Appeler le plombier inventé"}\n');
    assert.equal(readFileSync(join(o, 'sous', 'lisez.txt'), 'utf8'), 'texte d’essai');
    assert.ok(!readdirSync(d).some((x) => x.startsWith('.verrou.')), 'clé de la nuit effacée');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('C115 : sans clé publique ou dossier vide, échec (le robot est rouge et rien n’est envoyé)', { skip: !outils && 'openssl ou bash absent' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'verrou-'));
  try {
    mkdirSync(join(d, 'vide'));
    assert.notEqual(sh([join(RACINE, 'scripts/verrouiller.sh'), join(d, 'vide'), join(RACINE, 'config/sauvegarde-cle-publique.pem')], d).status, 0);
    mkdirSync(join(d, 'plein')); writeFileSync(join(d, 'plein', 'a.txt'), 'a');
    assert.notEqual(sh([join(RACINE, 'scripts/verrouiller.sh'), join(d, 'plein'), join(d, 'absente.pem')], d).status, 0);
    assert.ok(existsSync(join(d, 'plein', 'a.txt')), 'dossier laissé tel quel en cas d’échec');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('C115 : sauvegarde.yml chiffre l’export et la sauvegarde avant chaque envoi ; clé publique seule dans le dépôt', () => {
  const y = readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8');
  const iExp = y.indexOf('bash scripts/verrouiller.sh export'), iUpExp = y.indexOf('name: export-complet-');
  const iSauv = y.indexOf('run: node scripts/verifier-secrets.mjs sauvegarde && bash scripts/verrouiller.sh sauvegarde'), iUpSauv = y.indexOf('name: sauvegarde-');
  assert.ok(iExp > y.indexOf('mv export-tmp export') && iExp < iUpExp, 'export chiffré dans son étape, avant son envoi');
  assert.ok(iSauv > 0 && iSauv < iUpSauv, 'sauvegarde chiffrée dans l’étape « verif », avant son envoi');
  const pub = readFileSync(join(RACINE, 'config/sauvegarde-cle-publique.pem'), 'utf8');
  assert.match(pub, /^-----BEGIN PUBLIC KEY-----/);
  assert.doesNotMatch(pub, /PRIVATE/);
  for (const f of readdirSync(join(RACINE, 'config'))) assert.doesNotMatch(readFileSync(join(RACINE, 'config', f), 'utf8'), /BEGIN (RSA )?PRIVATE KEY/, f);
});
