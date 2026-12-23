// Lot causes-chiffrees-1 (23/12/2026) : les journaux publics des robots ne disent plus la cause d'une panne. Ce que Mon QG a répondu est
// gardé par scripts/lire-qg.sh, puis part CHIFFRÉ (.github/actions/causes). Ici : ce qui est gardé, ce qui ne l'est jamais, et la vraie
// action jouée avec une clé d'essai puis rouverte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { jouer } from './aide-robots.js';

const RACINE = new URL('../', import.meta.url).pathname, PRIVE = 'TEXTE-PRIVE-DE-LA-BASE', JETON = 'jeton-valable', OIDC = 'ACTIONS_ID_TOKEN_REQUEST_'; // variables données par GitHub Actions
const dossier = () => mkdtempSync(join(tmpdir(), 'causes-'));
const gardes = (/** @type {string} */ d) => (existsSync(join(d, 'qg-causes')) ? readdirSync(join(d, 'qg-causes')).sort() : []);
const lus = (/** @type {string} */ d) => gardes(d).map((f) => readFileSync(join(d, 'qg-causes', f), 'utf8'));

/** Lance scripts/lire-qg.sh avec un faux curl. `corps` : fichier rendu à chaque appel. @param {{ d?: string, corps?: string, http?: number, curl?: number, jeton?: string, args?: string[], entree?: string, env?: Record<string, string> }} o */
function lire({ d = dossier(), corps = '{"ok":true}', http = 200, curl = 0, jeton = `{"value":"${JETON}"}`, args = [], entree = '', env = {} } = {}) {
  const b = mkdtempSync(join(tmpdir(), 'causes-bin-')); writeFileSync(join(b, 'corps'), corps); writeFileSync(join(b, 'jeton'), jeton);
  writeFileSync(join(b, 'curl'), `#!/usr/bin/env bash
F=''; P=("$@"); for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; done
case "$*" in *"https://jeton"*) cat ${b}/jeton > "$F"; echo -n 200; exit 0;; esac
cat ${b}/corps > "$F"; echo -n ${http}; exit ${curl}\n`); chmodSync(join(b, 'curl'), 0o755);
  const p = spawn('bash', [join(RACINE, 'scripts/lire-qg.sh'), ...args, '--data-urlencode', 'op=garde', '--data-urlencode', 'quoi=essai', '--data-urlencode', 'message=ARGUMENT-PRIVE'], {
    env: { ...process.env, PATH: `${b}:${process.env.PATH}`, LIRE_PAUSE: '0', QG_CAUSES: '1', RUNNER_TEMP: d, [OIDC + 'URL']: 'https://jeton', [OIDC + 'TOKEN']: 'demande', ...env } });
  p.stdin.end(entree); let sortie = '', erreur = '';
  p.stdout.on('data', (x) => { sortie += x; }); p.stderr.on('data', (x) => { erreur += x; });
  return new Promise((ok) => p.on('close', (code) => ok({ d, code, sortie, erreur })));
}

test('une étape de robot : un essai raté puis réussi, les deux sont gardés, rien au journal public', () => {
  const d = dossier(), rate = /** @type {[number, number, string]} */ ([503, 0, JSON.stringify({ message: PRIVE })]);
  const r = jouer('memoire', 'La base accepte-t-elle les écritures ?', { reponses: [rate, [200, 0, '{"ok":true}']], env: { QG_CAUSES: '1', RUNNER_TEMP: d } });
  assert.equal(r.code, 0); assert.ok(!r.texte.includes(PRIVE)); assert.match(r.texte, /écriture : oui/);
  const t = lus(d); assert.equal(t.length, 2);
  assert.match(t[0], /^\d{4}-\d\d-\d\dT[\d:]+Z op=base-ecriture essai 1 sur \d : HTTP 503, curl 0\n/); assert.ok(t[0].includes(PRIVE));
  assert.match(t[1], /essai 2 sur \d : HTTP 200, curl 0\n\{"ok":true\}$/);
});

test('échec dit de n’importe quelle façon sous un 200 : gardé, et la réponse rendue ne change pas d’un octet', async () => {
  for (const c of [{ erreur: PRIVE }, { ok: false, message: PRIVE }, { ok: true, mails_erreur: PRIVE }, { ok: true, scans: { erreur: PRIVE } }, { fin: true, erreurs: [PRIVE] }, { retires: [], refuses: [{ raison: PRIVE }] }, { ok: true, fait: false, statut: 'Raté', resume: PRIVE }]) {
    const corps = JSON.stringify(c) + '\n', r = await lire({ corps });
    assert.deepEqual([r.code, r.sortie, r.erreur], [0, corps, '']); assert.equal(gardes(r.d).length, 1); assert.ok(lus(r.d)[0].endsWith(corps), corps);
  }
});

test('page d’erreur, réponse vide, coupée ou délai dépassé : ce qui est arrivé est gardé, avec les codes', async () => {
  for (const [corps, http, curl] of /** @type {[string, number, number][]} */ ([[`<html>${PRIVE}</html>`, 502, 0], ['', 200, 0], [`{"message":"${PRIVE}`, 200, 18], ['', 0, 28]])) {
    const r = await lire({ corps, http, curl, args: ['--essais', '2'] });
    assert.notEqual(r.code, 0); assert.ok(!(r.sortie + r.erreur).includes(PRIVE));
    const t = lus(r.d); assert.equal(t.length, 2); assert.ok(t[0].endsWith(`HTTP ${http}, curl ${curl}\n${corps}`), t[0]);
  }
});

test('jamais gardés : jeton, réponse du service de jetons, arguments, corps envoyé, lien de téléchargement', async () => {
  const r = await lire({ args: ['--une-fois', '--poste', '-'], entree: '{"texte":"CORPS-PRIVE"}', corps: '{"id":"a","url": "https://exemple.test/lien?cle=LIEN-PRIVE"}' });
  assert.ok(r.sortie.includes('LIEN-PRIVE'), 'la réponse rendue garde le lien');
  assert.match(lus(r.d)[0], /Z quoi=essai essai 1 sur 6 : HTTP 200, curl 0\n\{"id":"a","url": "\[lien\]"\}$/);
  const refuse = await lire({ jeton: 'REPONSE-DU-SERVICE-DE-JETONS', args: ['--essais', '1'] });
  assert.match(lus(refuse.d)[0], /jeton GitHub refusé ou illisible \(HTTP 200\)\n$/);
  const coupe = await lire({ corps: '{"url":"https://exemple.test/LIEN-PRI', curl: 18, args: ['--essais', '1'] });
  const tout = [r, refuse, coupe].flatMap((x) => lus(x.d)).join('\n');
  assert.doesNotMatch(tout, new RegExp(`${JETON}|demande|ARGUMENT-PRIVE|CORPS-PRIVE|LIEN-PRI|REPONSE-DU-SERVICE`));
});

test('sans QG_CAUSES (tests, PC) ou sans RUNNER_TEMP : rien d’écrit ; dossier impossible à écrire : même sortie, même code, aucun mot', async () => {
  for (const env of [{ QG_CAUSES: '' }, { QG_CAUSES: '0' }]) assert.deepEqual(gardes((await lire({ env })).d), []);
  for (const RUNNER_TEMP of ['', '/dev/null/absent']) { const r = await lire({ env: { RUNNER_TEMP } }); assert.deepEqual([r.code, r.sortie, r.erreur], [0, '{"ok":true}', '']); }
  const d = dossier(); writeFileSync(join(d, 'qg-causes'), 'un fichier à la place du dossier');
  const r = await lire({ d }); assert.deepEqual([r.code, r.sortie, r.erreur], [0, '{"ok":true}', '']);
});

test('réponse énorme : début et fin gardés, taille dite ; 50 Mo atteints : plus rien d’écrit, le manque est compté', async () => {
  const corps = JSON.stringify({ debut: 'PREMIER', milieu: 'x'.repeat(3e6), erreurs: ['DERNIER'] }), r = await lire({ corps });
  assert.equal(r.sortie.length, corps.length);
  const t = lus(r.d)[0]; assert.ok(t.length < 1.001e6 && t.includes('PREMIER') && t.includes('DERNIER')); assert.ok(t.includes(`[tronqué : ${corps.length} octets en tout`));
  const d = dossier(); mkdirSync(join(d, 'qg-causes')); writeFileSync(join(d, 'qg-causes', '0.txt'), Buffer.alloc(51300 * 1024, 1));
  await lire({ d, corps: `{"m":"${PRIVE}"}` }); await lire({ d });
  assert.deepEqual(gardes(d), ['0.txt', 'trop.txt']); assert.equal(readFileSync(join(d, 'qg-causes/trop.txt'), 'utf8').trim().split('\n').length, 2);
});

test('appels en même temps : un fichier chacun ; noms faits de chiffres seulement', async () => {
  const d = dossier(); await Promise.all(Array.from({ length: 8 }, () => lire({ d })));
  const n = gardes(d); assert.equal(n.length, 8); for (const f of n) assert.match(f, /^[\d-]+\.txt$/);
});

const ACTION = readFileSync(join(RACINE, '.github/actions/causes/action.yml'), 'utf8');
/** Joue l'étape « Chiffrer » de l'action. @param {string} t RUNNER_TEMP @param {string | null} cle clé publique */
function chiffrer(t, cle) {
  const d = dossier(); mkdirSync(join(d, 'scripts')); mkdirSync(join(d, 'config'));
  cpSync(join(RACINE, 'scripts/verrouiller.sh'), join(d, 'scripts/verrouiller.sh')); if (cle) cpSync(cle, join(d, 'config/sauvegarde-cle-publique.pem'));
  const bloc = ACTION.slice(ACTION.indexOf('run: |\n') + 7), script = bloc.slice(0, bloc.indexOf('\n    - name: ')).split('\n').map((l) => l.slice(8)).join('\n');
  const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], { cwd: d, encoding: 'utf8', env: { ...process.env, RUNNER_TEMP: t, GITHUB_OUTPUT: join(d, 'sortie') } });
  return { code: r.status, texte: r.stdout + r.stderr, pret: existsSync(join(d, 'sortie')) && readFileSync(join(d, 'sortie'), 'utf8').trim() === 'pret=oui' };
}

test('la vraie action, clé d’essai : archive rouverte, cause entière ; rien de lisible dehors ; sans clé ou sans appel, rien ne part', async () => {
  const d = dossier(), priv = join(d, 'priv.pem'), pub = join(d, 'pub.pem');
  assert.equal(spawnSync('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', priv]).status, 0);
  assert.equal(spawnSync('openssl', ['pkey', '-in', priv, '-pubout', '-out', pub]).status, 0);
  const r = await lire({ corps: JSON.stringify({ ok: false, message: PRIVE }) }), nom = gardes(r.d)[0];
  const c = chiffrer(r.d, pub); assert.equal(c.code, 0, c.texte); assert.ok(c.pret); assert.ok(!c.texte.includes(PRIVE) && !c.texte.includes(nom));
  const f = join(r.d, 'qg-causes-fermees'); assert.deepEqual(readdirSync(f).sort(), ['LISEZ-MOI.txt', 'qg-causes-fermees.cle.enc', 'qg-causes-fermees.tgz.enc']);
  for (const x of readdirSync(f)) assert.ok(!readFileSync(join(f, x)).includes(PRIVE), x);
  assert.deepEqual(gardes(r.d), []);
  assert.equal(spawnSync('bash', [join(RACINE, 'scripts/deverrouiller.sh'), f, priv, join(d, 'ouvert')], { cwd: d }).status, 0);
  assert.ok(readFileSync(join(d, 'ouvert', nom), 'utf8').includes(PRIVE));
  const sansCle = chiffrer((await lire({})).d, null); assert.notEqual(sansCle.code, 0); assert.ok(!sansCle.pret);
  const vide = chiffrer(dossier(), pub); assert.equal(vide.code, 0); assert.ok(!vide.pret);
});

test('l’action n’envoie que les fichiers chiffrés, et seulement si le chiffrement a réussi', () => {
  assert.equal((ACTION.match(/uses:/g) || []).length, 1);
  assert.match(ACTION, /\n {6}if: steps\.verrou\.outcome == 'success' && steps\.verrou\.outputs\.pret == 'oui'\n {6}uses: actions\/upload-artifact@v4\n/);
  assert.match(ACTION, /\n {8}path: \|\n {10}\$\{\{ runner\.temp \}\}\/qg-causes-fermees\/\*\.tgz\.enc\n {10}\$\{\{ runner\.temp \}\}\/qg-causes-fermees\/\*\.cle\.enc\n {8}retention-days: 7\n$/);
  assert.match(ACTION, /name: causes-\$\{\{ github\.job \}\}-\$\{\{ inputs\.numero \}\}-\$\{\{ github\.run_attempt \}\}/);
});

// workflows laissés de côté, avec la raison ; tout autre job qui appelle Mon QG par la reprise partagée garde ses causes
const SANS = {
  'sauvegarde.yml': 'tenu par un autre fil ; ses fichiers partent déjà chiffrés',
  'maintenance.yml': 'un agent avec Bash y tourne : il pourrait changer la clé ou le script avant le chiffrement ; il lance aussi les tests',
};
test('tout job qui appelle la reprise partagée, directement ou par Node, garde ses causes en dernière étape', () => {
  const appelle = (/** @type {string} */ s) => /lire-qg\.sh|['"/]qg\.mjs/.test(s);
  const parNode = ['robots', 'scripts'].flatMap((d) => readdirSync(join(RACINE, d)).filter((f) => f.endsWith('.mjs') && f !== 'qg.mjs' && appelle(readFileSync(join(RACINE, d, f), 'utf8'))));
  assert.ok(parNode.includes('pieces-lent.mjs'));
  let n = 0;
  for (const f of readdirSync(join(RACINE, '.github/workflows'))) {
    const y = readFileSync(join(RACINE, '.github/workflows', f), 'utf8');
    assert.ok(!y.split('\n').some((l) => !/^\s*#/.test(l) && l.includes('qg-causes')), f + ' : seule l’action touche au dossier des causes');
    if (Object.hasOwn(SANS, f)) { assert.ok(!y.includes('QG_CAUSES'), f); continue; }
    for (const job of y.slice(y.indexOf('\njobs:\n')).split(/\n(?= {2}[\w-]+:\n)/).slice(1)) {
      const ici = `${f} ${job.slice(0, 20).trim()}`, code = job.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
      if (!code.includes('bash scripts/lire-qg.sh') && !parNode.some((s) => new RegExp(`\\bnode [^\\n]*\\b${s.replace('.', '\\.')}`).test(code))) { assert.ok(!code.includes('actions/causes'), ici); continue; }
      n++;
      const [tete, etapes] = code.split('\n    steps:\n');
      assert.equal((tete.match(/\n {4}env:/g) || []).length, 1, ici); assert.match(tete, /\n {6}QG_CAUSES: '1'/, ici);
      const matrice = /\n {4}strategy:\n/.test(tete) ? '\n        with:\n          numero: ${{ strategy.job-index }}' : '';
      const fin = `      - name: Garder les causes, chiffrées\n        if: always()\n        continue-on-error: true\n        timeout-minutes: 2\n        uses: ./.github/actions/causes${matrice}`;
      assert.ok(etapes.trimEnd().endsWith(fin), ici + ' : dernière étape');
      const partielle = etapes.includes('sparse-checkout'); if (partielle) for (const d of ['scripts', 'config', '.github/actions']) assert.ok(new RegExp(`\\n {12}${d.replace('.', '\\.')}\\n`).test(etapes), `${ici} : ${d} copié`);
      assert.ok(!/--allowedTools[^\n]*(Bash|Write|Edit)/.test(etapes), ici + ' : pas d’agent qui puisse écrire avant le chiffrement');
    }
  }
  assert.equal(n, 19);
});
