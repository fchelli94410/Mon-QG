// Étape 72 (23/12/2026), lot 72a : montants et noms des réglages lus en base pendant la construction, jamais au réveil d'une fonction.
// Données inventées ; aucune valeur réelle ici ni dans un message d'erreur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { join, relative } from 'node:path';
import { poser, garder, jeuEmploye, dire, PRIVES } from '../api/_prive.js';
import { preparer, relire, construire, aRemplir, pourEssais } from '../scripts/reglages-prives.mjs';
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
    readFileSync(new URL(`../${dossier}/${f}`, import.meta.url), 'utf8').split('\n').forEach((l, i) => { if (re.test(l)) (/garder\('perso\.json', poser\('perso\.json', req\(/.test(l) ? vues : fautes).push(`${dossier}/${f}:${i + 1}`); });
  }
  assert.deepEqual(fautes, []);
  assert.equal(vues.length, 2, 'les deux lectures connues sont bien vues par ce test');
  assert.match(readFileSync(new URL('../api/_config.js', import.meta.url), 'utf8'), /const lire = \(f\) => poser\(f, FICHIERS\[f\]\(\)\);/);
});

test('72a-10 : construction lancée par Vercel, son échec arrête la mise en ligne (72c) ; un correctif du seul script est construit', () => {
  assert.equal(lireJson('vercel.json').buildCommand, 'node scripts/reglages-prives.mjs');
  assert.equal(sansEffet('scripts/reglages-prives.mjs'), false);
  assert.equal(sansEffet('scripts/cadence.mjs'), true);
});

test('72c-1 : les six années perso et le n° de compte ne sont plus dans config/ ; réglage vidé + jeu = même objet, vide normal gardé', () => {
  const c = lireJson('config/perso.json');
  for (const ch of PRIVES['perso.json'].chemins) assert.ok(c[ch] === null, ch);
  assert.doesNotMatch(readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'), /(?<!\d)\d{9,}(?!\d)/, 'aucun numéro de compte');
  const j = JSON.parse(readFileSync(new URL('../api/_prive_genere.json', import.meta.url), 'utf8'))['perso.json'];
  const r = poser('perso.json', c, PRIVES, { 'perso.json': j }, true);
  assert.ok(isDeepStrictEqual(r, { ...c, ...j.valeurs }), 'réglage vidé + jeu différent du réglage attendu (détail non écrit : journal public)');
  assert.deepEqual(Object.keys(r), Object.keys(c), 'ordre gardé');
});

test('72c-2 : un repère encore vide s’arrête dès qu’on le lit, sans valeur au message ; listé sans rien lire ; un null non listé reste null', () => {
  const p = { 'x.json': { empreinte: 'a'.repeat(64), chemins: CHEMINS } }, r = garder('x.json', structuredClone(TROUE), p);
  assert.deepEqual(Object.keys(r), Object.keys(TROUE));
  assert.throws(() => r.an1, /réglage privé non lu : x\.json › an1/);
  assert.throws(() => r.societe.capital, /x\.json › societe\.capital/);
  assert.equal(r.bareme[0][0], null);
  assert.deepEqual(garder('x.json', structuredClone(CLAIR), p), CLAIR, 'réglage posé : inchangé');
  assert.deepEqual(garder('y.json', { an1: null }, p), { an1: null }, 'fichier non listé : inchangé');
});

test('72c-3 : jeu « exemple » accepté sous les essais seulement', () => {
  const j = jeu(), g = { 'x.json': { ...genere(j)['x.json'], exemple: true } };
  assert.deepEqual(poser('x.json', TROUE, rangee(j), g, true), CLAIR);
  assert.equal(poser('x.json', TROUE, rangee(j), g, false), TROUE);
  assert.deepEqual(poser('x.json', TROUE, rangee(j), genere(j), false), CLAIR, 'le vrai jeu est accepté partout');
  const etat = (/** @type {Record<string, string>} */ plus) => execFileSync(process.execPath, ['-e', "import('./api/_prive.js').then((m) => console.log(String(m.jeuEmploye('perso.json'))))"], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', env: { PATH: process.env.PATH, ...plus } }).trim().split('\n').pop();
  if (jeuEmploye('perso.json') === 'exemple') for (const e of [{}, { VERCEL: '1', NODE_TEST_CONTEXT: 'child-v8' }, { RENDER: 'true', NODE_TEST_CONTEXT: 'child-v8' }]) assert.equal(etat(e), 'null', JSON.stringify(e));
  assert.notEqual(etat({ NODE_TEST_CONTEXT: 'child-v8' }), 'null');
});

test('72c-4 : fichier des essais : vrai jeu vérifié par l’empreinte, sinon exemple marqué ; autre jeu ou chemin manquant = refus ; jamais en ligne', () => {
  const j = jeu(), d = mkdtempSync(join(tmpdir(), 'prives-')), sortie = join(d, 'g.json'), dits = /** @type {string[]} */ ([]);
  const o = (/** @type {any} */ plus) => ({ prives: rangee(j), vrai: () => j.texte, exemple: () => ({ an1: { revenu: 1 }, 'societe.capital': 2 }), sortie, env: {}, dire: (/** @type {string} */ t) => dits.push(t), ...plus });
  try {
    for (const env of [{ VERCEL: '1' }, { RENDER: 'true' }]) assert.throws(() => pourEssais(o({ env })), /refusé/);
    assert.throws(() => pourEssais(o({ vrai: () => j.texte + ' ' })), /pas celui de config\/prives\.json/);
    assert.throws(() => pourEssais(o({ vrai: () => null, exemple: () => ({ an1: {} }) })), /societe\.capital absent de l'exemple/);
    assert.equal(existsSync(sortie), false);
    pourEssais(o({}));
    assert.deepEqual(JSON.parse(readFileSync(sortie, 'utf8')), genere(j));
    pourEssais(o({ vrai: () => null }));
    assert.equal(JSON.parse(readFileSync(sortie, 'utf8'))['x.json'].exemple, true);
    assert.deepEqual(dits, ['réglages privés pour les essais : x.json vrai jeu', 'réglages privés pour les essais : x.json inventé']);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('72c-5 : construction arrêtée si un repère est vide sans son jeu ; pas si config/ est rempli', () => {
  const p = rangee(jeu());
  assert.deepEqual(aRemplir(p, () => TROUE), ['x.json']);
  assert.deepEqual(aRemplir(p, () => ({ ...TROUE, an1: { revenu: 1 } })), ['x.json'], 'un seul repère vide suffit');
  assert.deepEqual(aRemplir(p, () => CLAIR), []);
  const d = mkdtempSync(join(tmpdir(), 'prives-')); // copie du dépôt réduite : le vrai fichier généré n'est pas touché
  try {
    for (const f of ['scripts/reglages-prives.mjs', 'config/prives.json', 'config/perso.json']) { mkdirSync(join(d, f, '..'), { recursive: true }); copyFileSync(new URL('../' + f, import.meta.url), join(d, f)); }
    const r = spawnSync(process.execPath, [join(d, 'scripts/reglages-prives.mjs')], { encoding: 'utf8', env: { PATH: process.env.PATH } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /perso\.json vide sans son jeu : mise en ligne arrêtée/);
    assert.equal(existsSync(join(d, 'api/_prive_genere.json')), false);
  } finally { rmSync(d, { recursive: true, force: true }); }
  assert.match(readFileSync(new URL('../render.yaml', import.meta.url), 'utf8'), /buildCommand: npm ci [^\n#]*&& node scripts\/reglages-prives\.mjs/);
});

test('72c-6 : hors de l’appli en ligne, sans jeu : tout ce que lancent les robots, le PC et les scripts se charge et rend les mêmes cases', () => {
  const racine = fileURLToPath(new URL('..', import.meta.url)), entrees = new Set(/** @type {string[]} */ ([]));
  for (const dossier of ['robots', 'pc', 'scripts', 'compta']) for (const f of readdirSync(join(racine, dossier), { recursive: true, encoding: 'utf8' }).filter((x) => /\.m?js$/.test(x) && !x.includes('node_modules'))) {
    for (const m of readFileSync(join(racine, dossier, f), 'utf8').matchAll(/(?:from|import\()\s*'((?:\.\.?\/)+api\/[\w./-]+\.js)'/g)) entrees.add(relative(racine, join(racine, dossier, f, '..', m[1])));
  }
  assert.ok(entrees.has('api/_agenda_collecte.js') && entrees.has('api/_sites.js') && entrees.size > 10, 'les lectures connues sont vues');
  const code = `import { registerHooks } from 'node:module';
    if (process.env.SANS_JEU) registerHooks({ resolve(u, c, n) { if (u.endsWith('_prive_genere.json')) throw new Error('absent'); return n(u, c); } });
    const rates = [];
    for (const f of ${JSON.stringify([...entrees].sort())}) await import('./' + f).catch((e) => rates.push(f + ' : ' + e.message));
    const { jeuEmploye } = await import('./api/_prive.js'), A = await import('./api/_agenda_collecte.js'), jours = ['2026-12-08', '2027-01-15'];
    console.log(JSON.stringify({ jeu: jeuEmploye('perso.json'), reste: { rates, agenda: jours.map((auj) => A.agendaCollecte({ auj })), robots: jours.map((auj) => A.robotsDuJour({ auj })) } }));`;
  const lancer = (/** @type {Record<string, string>} */ env) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: racine, encoding: 'utf8', env: { PATH: process.env.PATH, TZ: 'Europe/Paris', NODE_TEST_CONTEXT: 'child-v8', ...env }, maxBuffer: 1 << 28 }).trim().split('\n').pop() || '');
  const sans = lancer({ SANS_JEU: '1' }), avec = lancer({});
  assert.equal(sans.jeu, null);
  assert.ok(avec.jeu);
  assert.deepEqual(sans.reste.rates, []);
  assert.deepEqual(sans.reste, avec.reste);
});

test('72c-7 : l’exemple ne trahit aucun vrai montant de 100 € ou plus (comparé quand le vrai jeu est là)', (t) => {
  if (jeuEmploye('perso.json') !== 'vrai') return t.skip('vrai jeu absent sur ce poste (essai fait en recette)');
  const vus = (/** @type {any} */ v, /** @type {Set<number>} */ s = new Set()) => { if (typeof v === 'number' && Math.abs(v) >= 100 && !(v >= 2000 && v < 2100)) s.add(Math.abs(v)); else if (v && typeof v === 'object') for (const x of Object.values(v)) vus(x, s); return s; };
  const vrais = vus(lireJson('api/_prive_genere.json')['perso.json'].valeurs);
  assert.equal([...vus(lireJson('tests/reglages-exemple/perso.json'))].filter((x) => vrais.has(x)).length, 0);
});
