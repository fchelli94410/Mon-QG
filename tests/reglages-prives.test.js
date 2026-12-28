// Étape 72 (23/12/2026), lot 72a : montants et noms des réglages lus en base pendant la construction, jamais au réveil d'une fonction.
// Données inventées ; aucune valeur réelle ici ni dans un message d'erreur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { acces, siLu, poser, garder, jeuEmploye, dire, PRIVES } from '../api/_prive.js';
import { configLue } from './aide-reglages-prives.js';
import { preparer, relire, construire, aRemplir, introuvables, pourEssais } from '../scripts/reglages-prives.mjs';
import { sansEffet } from '../scripts/cadence.mjs';
import { ecartsFec } from '../compta/preuves/ecarts.js';

const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const CLAIR = { version: 1, an1: { revenu: 11, detail: [1, null] }, societe: { nom: 'Exemple', capital: 22 }, bareme: [[null, 3]] };
const TROUE = { version: 1, an1: null, societe: { nom: 'Exemple', capital: null }, bareme: [[null, 3]] };
const CHEMINS = ['an1', 'societe.capital'];
/** Mots de structure lus par le code, les mêmes dans tout jeu : ni nom, ni phrase, ni source. */
const TEXTES_DE_STRUCTURE = new Set(['Salaires', 'Revenus de gérant (case 1GB)', 'Déduction de 10 %', 'Revenus fonciers nets', 'CSG déductible', 'pinel', 'per', 'deficits', 'loyer', 'missions', 'partsSCI',
  'loyer_bureau_sm_fci', 'loyer_bureau_sm_chelsy', 'gerant_fci_salaire', 'gerant_fci_cotisations', 'per_ag2r', 'personne physique', 'personne morale', 'SARL', 'SCI', 'SAS',
  'arles', 'lehavre', 'courbevoie', 'montevrain', 'saintmaurice', 'construction', 'agencements', 'mobilier', 'réglé', 'assumé', 'lmnp', 'perso', 'fci', 'chelsy', 'montevrain_pret', 'montevrain_copro_generales', 'montevrain_copro_batiment', 'montevrain_copro_parking', 'IMMO', 'SOC', 'PRO', 'PERSO', 'explique', 'a-prouver']);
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
      assert.ok(acces(c, ch), `${f} : ${ch} absent de config/, ou identifiant en double`);
    }
  }
});

test('72a-9 : lectures directes d’un fichier listé : même pose que api/_config.js, ou réglage sans montant nommé ici', () => {
  const noms = Object.keys(PRIVES).map((n) => n.replace('.', '\\.')).join('|'), re = new RegExp(`(?:req|require|import|URL|readFileSync|lire\\w*)\\(\\s*'[./]*config/(${noms})'`), fautes = [], vues = [], parts = [], sansMontant = ['compta/preuves/classement-base.mjs:, import.meta.url), \'utf8\')).cabinet)', 'compta/preuves/classement.mjs:, RACINE), \'utf8\')).cabinet)', 'api/_lmnp_pieces.js:arrondiLiasse', 'api/_sites_preuves.js:essaisRobotDepuis', 'compta/preuves/prets-interets.js:raisons_prets', 'compta/preuves/classement.mjs:const cfgLiasse', 'scripts/export-compta.mjs:const conf = new URL'];
  for (const dossier of ['api', 'compta', 'robots', 'scripts']) for (const f of readdirSync(new URL(`../${dossier}`, import.meta.url), { recursive: true, encoding: 'utf8' }).filter((x) => /\.m?js$/.test(x) && !x.includes('node_modules') && x !== '_config.js')) {
    readFileSync(new URL(`../${dossier}/${f}`, import.meta.url), 'utf8').split('\n').forEach((l, i) => {
      const nom = (re.exec(l.replace(/typeof import\([^)]*\)/g, '')) || [])[1];
      if (/biens_a_part/.test(l.replace(/^\s*(?:\/\/|\/?\*).*/, ''))) parts.push(`${dossier}/${f}`);
      if (nom === 'fin-lmnp.json' && `${dossier}/${f}` !== 'api/_brut.js') return; // lot 72i : seules les parts d’un avis commun sont privées, voir « parts »
      if (!nom || sansMontant.some((x) => `${dossier}/${f}` === x.split(':')[0] && l.includes(x.split(':')[1]))) return;
      (l.includes(`garder('${nom}', `) && l.includes(`poser('${nom}', req(`) ? vues : fautes).push(`${dossier}/${f}:${i + 1}`);
    });
  }
  assert.deepEqual(fautes, []);
  assert.deepEqual([...new Set(parts)], ['compta/preuves/impots-taxes.js'], 'fin-lmnp.json : un seul fichier lit les parts, avec le jeu');
  assert.doesNotMatch(readFileSync(new URL('../compta/preuves/impots-taxes.js', import.meta.url), 'utf8'), /config\/fin-lmnp\.json'\)/);
  assert.equal(vues.length, 8, 'les huit lectures connues (perso deux fois, api/_brut.js cinq fois, api/_sites_depart.js) sont bien vues par ce test');
  const lus = [...readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8').matchAll(/cfgLiasse\b(?! =)(\.\w+)?/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(lus)], ['.prets'], 'le robot « Classement » ne lit que les prêts, publics');
  assert.match(readFileSync(new URL('../api/_config.js', import.meta.url), 'utf8'), /const lire = \(f\) => poser\(f, FICHIERS\[f\]\(\)\);/);
});

test('72a-10 : construction lancée par Vercel, son échec arrête la mise en ligne (72c) ; un correctif du seul script est construit', () => {
  assert.equal(lireJson('vercel.json').buildCommand, 'node scripts/reglages-prives.mjs');
  assert.equal(sansEffet('scripts/reglages-prives.mjs'), false);
  assert.equal(sansEffet('scripts/cadence.mjs'), true);
});

test('72c-1 : les quinze fichiers listés (perso, FCI, Chelsy, LMNP, commun, écarts, pointage, tri, sites, liasses déposées, profil, boîtes, demandes, sociétés, parts d’un avis de taxe) : les blocs listés ne sont plus dans config/ ; réglage vidé + jeu = même objet, vide normal gardé', () => {
  const genere = lireJson('api/_prive_genere.json');
  assert.deepEqual(Object.keys(PRIVES).sort(), ['boites.json', 'chelsy.json', 'commun.json', 'decisions-ecarts.json', 'demandes.json', 'fci.json', 'fin-lmnp.json', 'gestion.json', 'liasses-deposees.json', 'lmnp.json', 'perso.json', 'pointage.json', 'profil.json', 'sites-depart.json', 'tri.json']);
  assert.doesNotMatch(readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'), /(?<!\d)\d{9,}(?!\d)/, 'aucun numéro de compte');
  for (const [nom, { chemins }] of Object.entries(PRIVES)) {
    const c = lireJson('config/' + nom), j = genere[nom], attendu = structuredClone(c), listes = new Set(chemins.map((ch) => (acces(c, ch) || { rang: ch }).rang));
    assert.deepEqual(Object.keys(j.valeurs).sort(), [...chemins].sort(), `${nom} : un bloc du jeu sorti de la liste ne serait ni posé ni gardé`);
    for (const ch of chemins) {
      const a = /** @type {{ parent: any, cle: string }} */ (acces(attendu, ch));
      assert.ok(a && a.parent[a.cle] === null, `${nom} › ${ch}`);
      a.parent[a.cle] = j.valeurs[ch];
    }
    const r = poser(nom, c, PRIVES, { [nom]: j }, true);
    assert.ok(isDeepStrictEqual(r, attendu), `${nom} : réglage vidé + jeu différent du réglage attendu (détail non écrit : journal public)`);
    assert.ok(isDeepStrictEqual(garder(nom, structuredClone(r), PRIVES), r), `${nom} : rien ne reste à remplir`);
    const memeOrdre = (/** @type {any} */ x, /** @type {any} */ y, /** @type {string} */ ou) => {
      if (listes.has(ou) || !x || typeof x !== 'object') return;
      assert.deepEqual(Object.keys(y), Object.keys(x), `${nom} › ${ou} : ordre gardé`);
      for (const k of Object.keys(x)) memeOrdre(x[k], y[k], ou ? `${ou}.${k}` : k);
    };
    memeOrdre(c, r, '');
  }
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
    for (const f of ['scripts/reglages-prives.mjs', 'api/_prive.js', 'api/_reglages_copie.js', 'api/_secret.js', 'config/prives.json', ...Object.keys(PRIVES).map((n) => 'config/' + n)]) { mkdirSync(join(d, f, '..'), { recursive: true }); copyFileSync(new URL('../' + f, import.meta.url), join(d, f)); }
    const r = spawnSync(process.execPath, [join(d, 'scripts/reglages-prives.mjs')], { encoding: 'utf8', env: { PATH: process.env.PATH } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /perso\.json, fci\.json, chelsy\.json, lmnp\.json, commun\.json, decisions-ecarts\.json, pointage\.json, tri\.json, sites-depart\.json, liasses-deposees\.json, profil\.json, boites\.json, demandes\.json, gestion\.json, fin-lmnp\.json vide sans son jeu : mise en ligne arrêtée/);
    assert.equal(existsSync(join(d, 'api/_prive_genere.json')), false);
    const f = join(d, 'config/lmnp.json'), lu = readFileSync(f, 'utf8'), renomme = lu.replace(/"id": ?"arles"/, '"id":"renomme"'); // identifiant renommé : refus avant même de lire la base
    assert.notEqual(renomme, lu);
    writeFileSync(f, renomme);
    const q = spawnSync(process.execPath, [join(d, 'scripts/reglages-prives.mjs')], { encoding: 'utf8', env: { PATH: process.env.PATH } });
    assert.equal(q.status, 1);
    assert.match(q.stderr, /lmnp\.json › biens\.id=arles\.prixAchatHorsTerrain.* introuvable dans config\/ : mise en ligne arrêtée/);
  } finally { rmSync(d, { recursive: true, force: true }); }
  assert.match(readFileSync(new URL('../render.yaml', import.meta.url), 'utf8'), /buildCommand: npm ci [^\n#]*&& node scripts\/reglages-prives\.mjs/);
});

test('72c-6 : hors de l’appli en ligne, sans jeu : tout ce que lancent les robots, le PC et les scripts se charge et rend les mêmes cases ; la liste de départ des sites, elle, s’arrête', () => {
  const racine = fileURLToPath(new URL('..', import.meta.url)), entrees = new Set(/** @type {string[]} */ ([]));
  for (const dossier of ['robots', 'pc', 'scripts', 'compta']) for (const f of readdirSync(join(racine, dossier), { recursive: true, encoding: 'utf8' }).filter((x) => /\.m?js$/.test(x) && !x.includes('node_modules'))) {
    for (const m of readFileSync(join(racine, dossier, f), 'utf8').matchAll(/(?:from|import\()\s*'((?:\.\.?\/)+api\/[\w./-]+\.js)'/g)) entrees.add(relative(racine, join(racine, dossier, f, '..', m[1])));
  }
  assert.ok(entrees.has('api/_agenda_collecte.js') && entrees.has('api/_sites.js') && entrees.size > 10, 'les lectures connues sont vues');
  const code = `import { registerHooks } from 'node:module';
    if (process.env.SANS_JEU) registerHooks({ resolve(u, c, n) { if (u.endsWith('_prive_genere.json')) throw new Error('absent'); return n(u, c); } });
    const rates = [];
    for (const f of ${JSON.stringify([...entrees].sort())}) await import('./' + f).catch((e) => rates.push(f + ' : ' + e.message));
    const { jeuEmploye } = await import('./api/_prive.js'), A = await import('./api/_agenda_collecte.js'), S = await import('./api/_sites_depart.js'), J = await import('./api/_banque_juge.js'), jours = ['2026-12-08', '2027-01-15'];
    console.log(JSON.stringify({ jeu: jeuEmploye('perso.json'), reste: { rates, agenda: jours.map((auj) => A.agendaCollecte({ auj })), robots: jours.map((auj) => A.robotsDuJour({ auj })), attendus: J.comptesAttendus((await import('./api/_config.js')).LMNP.comptesPointes).map((x) => [x.dossier, x.compte]) }, sites: (() => { try { return S.listeDeDepart().liste.length; } catch (e) { return e.message; } })() }));`;
  const lancer = (/** @type {Record<string, string>} */ env) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: racine, encoding: 'utf8', env: { PATH: process.env.PATH, TZ: 'Europe/Paris', NODE_TEST_CONTEXT: 'child-v8', ...env }, maxBuffer: 1 << 28 }).trim().split('\n').pop() || '');
  const sans = lancer({ SANS_JEU: '1' }), avec = lancer({});
  assert.equal(sans.jeu, null);
  assert.ok(avec.jeu);
  assert.deepEqual(sans.reste.rates, []);
  assert.deepEqual(sans.reste, avec.reste);
  assert.match(sans.sites, /^réglage privé non lu : sites-depart\.json/); // lot 72g : jamais une fiche sans identifiant qui passe pour vide
  assert.equal(avec.sites, lireJson('config/sites-depart.json').sites.length);
});

test('72c-7 : l’exemple ne trahit aucun vrai montant de 100 € ou plus ni aucun vrai texte (comparé quand le vrai jeu est là)', (t) => {
  if (Object.keys(PRIVES).some((n) => jeuEmploye(n) !== 'vrai')) return t.skip('vrai jeu absent sur ce poste (essai fait en recette)');
  const vus = (/** @type {any} */ v, s = { nombres: new Set(), textes: new Set() }) => {
    if (typeof v === 'number' && Math.abs(v) >= 100 && !(v >= 2000 && v < 2100)) s.nombres.add(Math.abs(v));
    else if (typeof v === 'string') s.textes.add(v.trim());
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'pourcentage') vus(x, s); // 100 % n'est pas un montant
    return s;
  };
  const genere = lireJson('api/_prive_genere.json'), noms = Object.keys(PRIVES), exemple = (/** @type {string} */ n) => lireJson('tests/donnees-inventees/reglages/' + n);
  const vrais = vus(noms.map((n) => genere[n].valeurs)), inventes = vus(noms.map(exemple));
  assert.equal([...inventes.nombres].filter((x) => vrais.nombres.has(x)).length, 0, 'un nombre de l’exemple est dans le vrai jeu (valeur non écrite)');
  const dansTextes = [...inventes.textes].flatMap((x) => (x.match(/\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(/[ \u00a0\u202f]/g, '').replace(',', '.'))));
  assert.equal(dansTextes.filter((x) => x > 100 && !(x >= 2000 && x < 2100) && vrais.nombres.has(x)).length, 0, 'un vrai montant est écrit dans une phrase de l’exemple (valeur non écrite)');
  const phrases = [...vrais.textes].filter((x) => x.length >= 12 && !TEXTES_DE_STRUCTURE.has(x));
  assert.equal([...inventes.textes].filter((x) => phrases.some((p) => x.includes(p))).length, 0, 'un vrai texte est repris dans une phrase de l’exemple (texte non écrit)');
  // Un texte est sans danger s'il ne porte ni nom ni phrase : code, numéro de compte, date, ou mot de structure lu par le code.
  const neutre = (/** @type {string} */ x) => x.length < 3 || /^[\d.,/ -]+$/.test(x) || TEXTES_DE_STRUCTURE.has(x);
  assert.equal([...inventes.textes].filter((x) => vrais.textes.has(x) && !neutre(x)).length, 0, 'un texte de l’exemple est dans le vrai jeu (texte non écrit)');
});

test('72d-1 : un chemin qui passe par une liste est posé et gardé à son rang ; liste raccourcie = arrêt à l’essai', () => {
  const clair = { regles: [{ re: 'a', raison: 'publique' }, { re: 'b', raison: 'privée' }] }, vide = { regles: [clair.regles[0], { re: 'b', raison: null }] }, ch = ['regles.1.raison'];
  const j = preparer('x.json', clair, ch), p = { 'x.json': { empreinte: j.empreinte, chemins: ch } };
  const r = poser('x.json', vide, p, genere(j));
  assert.deepEqual(r, clair);
  assert.ok(Array.isArray(r.regles), 'la liste reste une liste');
  const g = garder('x.json', structuredClone(vide), p);
  assert.equal(g.regles[0].raison, 'publique');
  assert.throws(() => g.regles[1].raison, /réglage privé non lu : x\.json › regles\.1\.raison/);
  assert.throws(() => preparer('x.json', { regles: [clair.regles[0]] }, ch), /regles\.1\.raison absent/);
});

test('72d-2 : les essais des sociétés sont sautés dès qu’un seul des deux jeux est inventé, et refusés en recette avec la clé', () => {
  const racine = fileURLToPath(new URL('..', import.meta.url));
  const code = `import { registerHooks } from 'node:module'; import { pathToFileURL } from 'node:url'; import { readFileSync } from 'node:fs';
    registerHooks({ load(u, c, n) { if (!u.endsWith('_prive_genere.json')) return n(u, c); const g = JSON.parse(readFileSync(new URL(u), 'utf8')); for (const x of Object.keys(g)) delete g[x].exemple; g['chelsy.json'].exemple = true; return { format: 'json', source: JSON.stringify(g), shortCircuit: true }; } });
    const A = await import(pathToFileURL('tests/aide-reglages-prives.js')), T = await import('node:test');
    console.log(JSON.stringify([A.testVraisPerso === T.default, A.testVraisSocietes === T.default, A.testVraisTous === T.default]));`;
  const lancer = (/** @type {Record<string, string>} */ env) => spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: racine, encoding: 'utf8', env: { PATH: process.env.PATH, NODE_TEST_CONTEXT: 'child-v8', ...env } });
  assert.match(lancer({}).stdout, /\[true,false,false\]/);
  const recette = lancer({ CI: '1', QG_CLE_DONNEES_TEST: 'x' });
  assert.notEqual(recette.status, 0);
  assert.match(recette.stderr, /jeu inventé employé/);
});

test('72d-3 : la garde est branchée sur les réglages de l’appli : sans jeu, chaque bloc retiré s’arrête à la lecture', () => {
  const code = `import { registerHooks } from 'node:module';
    registerHooks({ resolve(u, c, n) { if (u.endsWith('_prive_genere.json')) throw new Error('absent'); return n(u, c); } });
    const C = await import('./api/_config.js'), { PRIVES, acces, garder: G } = await import('./api/_prive.js'), R = { 'perso.json': C.PERSO, 'fci.json': C.FCI, 'chelsy.json': C.CHELSY, 'lmnp.json': C.LMNP, 'commun.json': C.COMMUN, 'pointage.json': C.POINTAGE, 'tri.json': C.TRI, 'profil.json': C.PROFIL, 'boites.json': C.BOITES, 'demandes.json': C.DEMANDES, 'gestion.json': C.GESTION, 'fin-lmnp.json': (await import('./api/_brut.js')).FIN_LMNP_BRUT, 'sites-depart.json': (await import('./api/_sites_depart.js')).departLu(), 'liasses-deposees.json': (await import('./api/_brut.js')).LIASSES_BRUT, 'decisions-ecarts.json': G('decisions-ecarts.json', JSON.parse((await import('node:fs')).readFileSync('config/decisions-ecarts.json', 'utf8'))) }, lus = [];
    for (const [nom, { chemins }] of Object.entries(PRIVES)) for (const ch of chemins) {
      try { const a = acces(R[nom], ch); void a.parent[a.cle]; lus.push(nom + ' › ' + ch); } catch (e) { if (!/réglage privé non lu/.test(e.message)) lus.push(nom + ' › ' + ch + ' : autre erreur'); }
    }
    console.log(JSON.stringify(lus));`;
  const sortie = execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', env: { PATH: process.env.PATH, NODE_TEST_CONTEXT: 'child-v8' } });
  assert.deepEqual(JSON.parse(sortie.trim().split('\n').pop() || ''), []);
});

test('72d-4 : l’exemple des sociétés est cohérent : résultat, résultat fiscal et balance tombent juste', () => {
  for (const nom of ['fci.json', 'chelsy.json']) {
    const e = lireJson('tests/donnees-inventees/reglages/' + nom), a = e.annee2025, somme = (/** @type {any[]} */ l, /** @type {string} */ k) => l.reduce((s, x) => s + x[k], 0);
    assert.equal(somme(a.produits, 'montant') - somme(a.charges, 'montant') + (a.fiscal.mecenat || 0), a.resultat, nom);
    assert.equal(a.resultat + a.fiscal.reintegre - a.fiscal.deduit, a.fiscal.resultat, nom);
    for (const k of ['ouverture', 'solde']) if (k === 'solde' || nom === 'chelsy.json') assert.equal(somme(e.liasse.annees['2025'].balance, k), 0, `${nom} : ${k}`);
  }
});

test('72e-1 : chemin par identifiant : posé et gardé sur la bonne entrée après un déplacement ; identifiant absent ou en double refusé', () => {
  const clair = { biens: [{ id: 'a', prix: 1 }, { id: 'b', prix: 2, prets: [{ fin: '2025-12', source: 's' }, { source: null }] }] }, ch = ['biens.id=b.prix', 'biens.id=b.prets.fin=2025-12.source'];
  const j = preparer('x.json', clair, ch), p = { 'x.json': { empreinte: j.empreinte, chemins: ch } };
  const vide = { biens: [{ id: 'neuf', prix: null, prets: [] }, { id: 'b', prix: null, prets: [{ source: null }, { fin: '2025-12', source: null }] }, { id: 'a', prix: 1 }] };
  const r = poser('x.json', vide, p, genere(j));
  assert.deepEqual(r, { biens: [{ id: 'neuf', prix: null, prets: [] }, { id: 'b', prix: 2, prets: [{ source: null }, { fin: '2025-12', source: 's' }] }, { id: 'a', prix: 1 }] });
  const g = garder('x.json', structuredClone(vide), p);
  assert.equal(g.biens[0].prix, null, 'un null non listé reste une valeur normale');
  assert.throws(() => g.biens[1].prix, /réglage privé non lu : x\.json › biens\.id=b\.prix/);
  assert.equal(acces({ biens: [{ id: 'c' }] }, ch[0]), null);
  assert.equal(acces({ biens: [{ id: 'b', prix: 1 }, { id: 'b', prix: 2 }] }, ch[0]), null, 'en double');
  assert.throws(() => preparer('x.json', { biens: [] }, ch), /biens\.id=b\.prix absent/);
  assert.deepEqual(aRemplir(p, () => vide), ['x.json']);
  assert.deepEqual(aRemplir(p, () => clair), []);
  assert.deepEqual(aRemplir(p, () => ({ biens: [{ id: 'renomme', prix: null }] })), ['x.json'], 'chemin introuvable : construction refusée, jamais ignoré');
  assert.deepEqual(introuvables(p, () => vide), []);
  assert.deepEqual(introuvables(p, () => ({ biens: [{ id: 'renomme' }] })), ['x.json › biens.id=b.prix', 'x.json › biens.id=b.prets.fin=2025-12.source']);
});

test('72e-2 : siLu : valeur normale si elle est lue ; sinon arrêt à chaque usage, jamais « vide » ; une autre erreur passe', () => {
  assert.deepEqual(siLu(() => [1]), [1]);
  assert.throws(() => siLu(() => { throw new Error('autre'); }), /autre/);
  const g = /** @type {any} */ (garder('x.json', { bloc: null }, { 'x.json': { empreinte: '', chemins: ['bloc'] } })), v = siLu(() => g.bloc || []);
  for (const usage of [() => v.length, () => v.x, () => v[0], () => [...v], () => ({ ...v }), () => Object.keys(v), () => JSON.stringify(v), () => `${v}`, () => 'a' in v, () => v.map(String), () => { for (const x of v) return x; }, () => [].concat(v), () => { v.x = 1; }]) {
    assert.throws(usage, /réglage privé non lu : x\.json › bloc/, String(usage));
  }
  assert.throws(() => structuredClone(v));
});

test('72e-3 : api/_brut.js : sa propre copie, au contenu exact des réglages LMNP', async () => {
  const { LMNP_BRUT } = await import('../api/_brut.js');
  assert.ok(isDeepStrictEqual(LMNP_BRUT, configLue('lmnp.json')), 'contenu différent (détail non écrit : journal public)');
  const brut = createRequire(import.meta.url)('../config/lmnp.json');
  assert.equal(brut.immobilisations, null, 'le fichier partagé n’est pas modifié');
  assert.notEqual(LMNP_BRUT.biens, brut.biens);
});

// Nombres qui peuvent rester dans config/lmnp.json et config/commun.json, chacun avec sa raison.
const NOMBRES_PUBLICS = {
  'lmnp.json › biens.2.nuitsMax': '120 nuits par an : la loi', 'commun.json › seuilsEcartN1.euros': 'seuil d’alerte rond', 'commun.json › seuilsEcartN1.verifier.euros': 'seuil d’alerte rond',
};
test('72e-4 : aucun montant ne reste dans config/lmnp.json et config/commun.json : ni nombre du jeu privé, ni centimes, ni chiffre suivi de € ou EUR', (t) => {
  const nombres = (/** @type {any} */ t) => [...String(t).matchAll(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?(?!\d)|\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(/[ \u00a0\u202f]/g, '').replace(',', '.')));
  const feuilles = (/** @type {any} */ v, ou = '') => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => /** @type {[string, any][]} */ (feuilles(x, ou ? `${ou}.${k}` : k))) : /** @type {[string, any][]} */ ([[ou, v]]));
  const annee = (/** @type {number} */ x) => Number.isInteger(x) && x >= 1990 && x < 2100, genere = lireJson('api/_prive_genere.json'), vrai = ['lmnp.json', 'commun.json'].every((n) => jeuEmploye(n) === 'vrai');
  const ecrits = (/** @type {string} */ t) => [...t.matchAll(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:,\d\d)?(?!\d)|\d+,\d\d(?!\d)|\d+(?=\s*(?:€|EUR\b))|(?<![\w.,/])\d{4,8}(?![\w.,/])/g)].flatMap((m) => nombres(m[0])); // dans une phrase : seulement ce qui est écrit comme un montant
  const prives = new Set((vrai ? ['lmnp.json', 'commun.json'] : []).flatMap((n) => feuilles(genere[n].valeurs)).flatMap(([, v]) => (typeof v === 'number' ? [Math.abs(v)] : typeof v === 'string' ? ecrits(v) : [])).filter((x) => x >= 100 && !annee(x)));
  if (!vrai) t.diagnostic('72e-4, comparaison au vrai jeu sautée : clé QG_CLE_DONNEES_TEST absente sur ce poste (faite en recette)');
  const vus = [], permis = new Set();
  for (const n of ['lmnp.json', 'commun.json']) for (const [ou, v] of feuilles(lireJson('config/' + n))) {
    if (v === null || /\.re$|^motifs\./.test(ou)) continue; // motif de lecture : ses chiffres sont une syntaxe
    const euros = typeof v === 'string' && /\d\s*[kM]?(?:€|EUR\b|euros?\b)|€\s*\d/i.test(v), nombre = typeof v === 'number' && !annee(v) && (Math.abs(v) >= 100 || (Math.abs(v) >= 1 && !Number.isInteger(v))) && !/^fecComptes\..*\.ligne$|\.quotePart$/.test(ou); // numéro de case, part en %
    const centimes = typeof v === 'string' && /\d[.,]\d\d(?![\d%]| ?%)(?!\.\d)/.test(v);
    const dujeu = (typeof v === 'number' ? [Math.abs(v)] : ecrits(String(v))).some((x) => prives.has(x));
    if (!euros && !centimes && !dujeu && !nombre) continue;
    if (Object.hasOwn(NOMBRES_PUBLICS, `${n} › ${ou}`) && !euros && !centimes) permis.add(`${n} › ${ou}`); else vus.push(`${n} › ${ou} (${euros ? 'euros' : centimes ? 'centimes' : nombre ? 'nombre' : 'nombre du jeu privé'})`);
  }
  assert.deepEqual(vus, []);
  assert.deepEqual([...permis].sort(), Object.keys(NOMBRES_PUBLICS).sort(), 'une exception devenue inutile se retire');
});

test('72e-5 : l’exemple LMNP tombe juste : dotations, sous-totaux, totaux, cumuls par bien, chaîne des amortissements différés', (t) => {
  const e = lireJson('tests/donnees-inventees/reglages/lmnp.json'), i = e.immobilisations, c2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;
  const somme = (/** @type {any[]} */ l, /** @type {string} */ k) => c2(l.reduce((s, x) => s + x[k], 0));
  if (jeuEmploye('lmnp.json') === 'vrai') {
    const vraies = new Set(lireJson('api/_prive_genere.json')['lmnp.json'].valeurs.immobilisations.lignes.map((/** @type {any} */ x) => x.debut));
    assert.equal(i.lignes.filter((/** @type {any} */ x) => vraies.has(x.debut)).length, 0, 'une vraie date d’achat est dans l’exemple');
  } else t.diagnostic('72e-5, comparaison au vrai jeu sautée : clé QG_CLE_DONNEES_TEST absente sur ce poste (faite en recette)');
  for (const x of i.lignes) assert.equal(c2(x.amortFin - x.amortDebut), x.dotation, x.numero);
  for (const [compte, t] of Object.entries(i.sousTotaux)) for (const k of Object.keys(t)) assert.equal(somme(i.lignes.filter((/** @type {any} */ x) => x.compte === compte), k), t[k], `${compte} ${k}`);
  assert.equal(c2(somme(i.lignes, 'valeur') + somme(i.terrains, 'valeur')), i.total.valeur);
  assert.equal(somme(i.lignes, 'amortFin'), i.total.amortFin);
  assert.equal(somme(Object.values(e.cumulOuverture.parBien), 'comptabilise'), i.total.amortFin);
  const annees = Object.entries(e.deduitsHistorique.liasse).map(([, l]) => /** @type {any} */ (l));
  annees.forEach((l, n) => { assert.equal(l.B + l.C - l.G, l.H); if (n) assert.equal(l.B, annees[n - 1].H); });
  assert.equal(annees[annees.length - 1].cumulFin, i.total.amortFin);
  assert.equal(e.cumulOuverture.total.differes39C, annees[annees.length - 1].H);
  assert.equal(c2(Object.values(e.deduitsHistorique.repartitionDecidee.differeFin2025).reduce((s, x) => s + /** @type {number} */ (x), 0)), annees[annees.length - 1].H);
});

test('72f-3 : décisions sur les écarts non lues : arrêt, jamais « aucune décision »', () => {
  const p = { 'd.json': { empreinte: 'a'.repeat(64), chemins: ['decisions'] } }, decisions = siLu(() => garder('d.json', { decisions: null }, p).decisions);
  assert.throws(() => ecartsFec({ fec: [], lignes: [], pieces: [], liens: [], cfg: {}, an: 2025, decisions }), /réglage privé non lu : d\.json › decisions/);
});
