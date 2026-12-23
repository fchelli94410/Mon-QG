// Étape 72 (23/12/2026), lot 72a : montants et noms des réglages lus en base pendant la construction, jamais au réveil d'une fonction.
// Données inventées ; aucune valeur réelle ici ni dans un message d'erreur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { poser, dire, PRIVES } from '../api/_prive.js';
import { preparer, relire, construire } from '../scripts/reglages-prives.mjs';
import { sansEffet } from '../scripts/cadence.mjs';

const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const CLAIR = { version: 1, an1: { revenu: 11, detail: [1, null] }, societe: { nom: 'Exemple', capital: 22 }, bareme: [[null, 3]] };
const TROUE = { version: 1, an1: null, societe: { nom: 'Exemple', capital: null }, bareme: [[null, 3]] };
const CHEMINS = ['an1', 'societe.capital'];
const jeu = () => preparer('x.json', CLAIR, CHEMINS);
const rangee = (/** @type {any} */ j) => ({ 'x.json': { empreinte: j.empreinte, chemins: CHEMINS } });
const genere = (/** @type {any} */ j) => ({ 'x.json': { empreinte: j.empreinte, valeurs: JSON.parse(j.texte).valeurs } });

test('72a-1 : la valeur est posée sur le repère (chemin listé et null), à sa place, sans toucher aux autres null', () => {
  const j = jeu(), r = poser('x.json', TROUE, rangee(j), genere(j));
  assert.deepEqual(r, CLAIR);
  assert.deepEqual(Object.keys(r), Object.keys(CLAIR), 'ordre gardé');
  assert.equal(TROUE.an1, null, 'le réglage lu n’est pas modifié sur place');
  assert.equal(TROUE.societe.capital, null, 'ni un niveau plus bas');
});

test('72a-2 : config/ déjà rempli gagne ; fichier non listé, sans fichier généré ou empreinte différente : inchangé, sans erreur', () => {
  const j = jeu(), autre = { ...CLAIR, an1: { revenu: 99 } };
  assert.deepEqual(poser('x.json', autre, rangee(j), genere(j)), autre);
  assert.equal(poser('y.json', TROUE, rangee(j), genere(j)), TROUE);
  assert.equal(poser('x.json', TROUE, rangee(j), null), TROUE);
  assert.equal(poser('x.json', TROUE, { 'x.json': { empreinte: 'b'.repeat(64), chemins: CHEMINS } }, genere(j)), TROUE);
});

test('72a-3 : chemin absent des réglages en ligne : rien d’ajouté, rien ne plante', () => {
  const j = jeu();
  assert.deepEqual(poser('x.json', { version: 1, an1: null }, rangee(j), genere(j)), { version: 1, an1: CLAIR.an1 });
});

test('72a-4 : le texte rangé en base a un aléa de 32 octets ; deux préparations = deux empreintes ; un chemin absent est refusé', () => {
  const a = jeu(), b = jeu();
  assert.notEqual(a.empreinte, b.empreinte);
  assert.match(JSON.parse(a.texte).alea, /^[0-9a-f]{64}$/);
  assert.equal(a.empreinte, createHash('sha256').update(a.texte).digest('hex'));
  assert.equal(a.cle, `reglages:x.json:${a.empreinte}`);
  assert.throws(() => preparer('x.json', CLAIR, ['societe.absent']), /societe\.absent/);
});

test('72a-5 : jeu relu seulement si l’empreinte est la bonne et si tous les chemins y sont', () => {
  const j = jeu(), p = rangee(j)['x.json'];
  assert.deepEqual(relire([{ valeur: { texte: j.texte } }], p), JSON.parse(j.texte).valeurs);
  for (const mauvais of [null, [], [{}], [{ valeur: { texte: j.texte.slice(0, -5) } }], [{ valeur: { texte: j.texte + ' ' } }], [{ valeur: JSON.parse(j.texte) }]]) assert.equal(relire(mauvais, p), null);
  assert.equal(relire([{ valeur: { texte: j.texte } }], { ...p, chemins: [...CHEMINS, 'an2'] }), null, 'un chemin attendu manque');
});

test('72a-6 : construction : fichier écrit si tout est bon, 3 essais, sinon rien d’écrit et aucune valeur au journal', async () => {
  const j = jeu(), d = mkdtempSync(join(tmpdir(), 'prives-')), sortie = join(d, 'g.json');
  const env = { SUPABASE_URL: 'https://base.invalid', SUPABASE_SERVICE_KEY: 'k' };
  const lignes = /** @type {string[]} */ ([]);
  let appels = 0;
  const suite = (/** @type {any[]} */ s) => { let i = 0; return async () => { appels++; const x = s[Math.min(i++, s.length - 1)]; if (x instanceof Error) throw x; return x; }; };
  const bonne = { ok: true, json: async () => [{ valeur: { texte: j.texte } }] }, sature = { ok: false, status: 503, json: async () => ({}) };
  const o = (/** @type {any} */ f, /** @type {any} */ e = env) => ({ prives: rangee(j), env: e, ouvrir: f, sortie, dire: (/** @type {string} */ t) => lignes.push(t), dormir: async () => {} });
  try {
    for (const s of [[sature], [new Error('réseau')], [{ ok: true, json: async () => { throw new Error('coupé'); } }], [{ ok: true, json: async () => [] }]]) {
      assert.equal(await construire(o(suite(s))), false);
      assert.equal(existsSync(sortie), false);
    }
    assert.equal(await construire({ ...o(suite([bonne])), prives: {} }), true);
    assert.equal(readFileSync(sortie, 'utf8'), '{}', 'aucun fichier listé : fichier vide, sans appel à la base');
    rmSync(sortie);
    appels = 0;
    assert.equal(await construire(o(suite([sature]))), false);
    assert.equal(appels, 3, '3 essais au plus');
    appels = 0;
    assert.equal(await construire(o(suite([bonne]), {})), false, 'clé absente');
    assert.equal(appels, 0, 'aucun appel sans clé');
    assert.equal(await construire(o(suite([sature, new Error('réseau'), bonne]))), true);
    assert.deepEqual(JSON.parse(readFileSync(sortie, 'utf8')), genere(j));
    const journal = lignes.join('\n');
    assert.ok(!/Exemple|revenu|capital|base\.invalid/.test(journal), 'aucune valeur ni adresse');
    assert.ok(!journal.includes(j.empreinte), 'empreinte raccourcie seulement');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('72a-7 : le fichier généré n’est jamais suivi par git ; la ligne du journal ne dit que le nom et 12 signes', () => {
  assert.equal(execFileSync('git', ['ls-files', 'api/_prive_genere.json'], { encoding: 'utf8' }), '');
  assert.match(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /^api\/_prive_genere\.json$/m);
  const j = jeu();
  assert.equal(dire(rangee(j), genere(j)), `réglages privés : lus (x.json ${j.empreinte.slice(0, 12)})`);
  assert.equal(dire(rangee(j), null), 'réglages privés : fichier généré absent');
  assert.equal(dire(rangee(j), {}), 'réglages privés : non lus (x.json)');
  assert.equal(dire({}, {}), 'réglages privés : fichier généré lu, aucun réglage listé');
});

test('72a-8 : config/prives.json : chaque chemin existe dans son fichier, empreinte entière', () => {
  for (const [f, p] of Object.entries(PRIVES)) {
    assert.match(p.empreinte, /^[0-9a-f]{64}$/, f);
    const c = lireJson('config/' + f);
    for (const ch of p.chemins) {
      let v = c;
      for (const k of ch.split('.')) { assert.ok(v && Object.hasOwn(v, k), `${f} : ${ch} absent de config/`); v = v[k]; }
    }
  }
});

test('72a-9 : lectures directes de perso.json : même pose que api/_config.js', () => {
  const re = /req\('[./]*config\/perso\.json'\)/, fautes = [], vues = [];
  for (const dossier of ['api', 'compta']) for (const f of readdirSync(new URL(`../${dossier}`, import.meta.url), { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.js') && x !== '_config.js')) {
    readFileSync(new URL(`../${dossier}/${f}`, import.meta.url), 'utf8').split('\n').forEach((l, i) => { if (re.test(l)) (/poser\('perso\.json', req\(/.test(l) ? vues : fautes).push(`${dossier}/${f}:${i + 1}`); });
  }
  assert.deepEqual(fautes, []);
  assert.equal(vues.length, 2, 'les deux lectures connues sont bien vues par ce test');
  assert.match(readFileSync(new URL('../api/_config.js', import.meta.url), 'utf8'), /const lire = \(f\) => poser\(f, FICHIERS\[f\]\(\)\);/);
});

test('72a-10 : construction lancée par Vercel sans jamais bloquer ; un correctif du seul script est construit', () => {
  assert.equal(lireJson('vercel.json').buildCommand, 'node scripts/reglages-prives.mjs || echo "réglages privés : échec du script"');
  assert.equal(sansEffet('scripts/reglages-prives.mjs'), false);
  assert.equal(sansEffet('scripts/cadence.mjs'), true);
});
