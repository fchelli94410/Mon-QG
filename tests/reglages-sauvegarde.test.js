// Étape 72 (23/12/2026) : après une restauration de la sauvegarde de nuit, l'appli doit pouvoir se reconstruire avec ses réglages privés.
// Chemin entier : ligne de la base → pageSauvegarde (masquage compris) → fichier .jsonl → scripts/restaurer-sauvegarde.sh dans une base
// Postgres vide → scripts/reglages-prives.mjs › construire → comparaison au jeu d'origine. Avec la clé : les vrais réglages.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { chownSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PRIVES, acces, jeuEmploye, poser } from '../api/_prive.js';
import { TABLES_SAUVEGARDE, pageSauvegarde } from '../api/_garde.js';
import { reglageExact } from '../api/_reglages_copie.js';
import { secretsProbables } from '../api/_secret.js';
import { construire, preparer } from '../scripts/reglages-prives.mjs';
import { octetsDonnee } from './donnees-lues.js';

const RACINE = join(import.meta.dirname, '..'), noms = Object.keys(PRIVES);
const vrais = noms.every((n) => jeuEmploye(n) === 'vrai');
if (!vrais && process.env.CI && process.env.QG_CLE_DONNEES_TEST) throw new Error('clé donnée, mais jeu inventé employé : cet essai ne doit pas être sauté en recette');
const tmp = mkdtempSync(join(tmpdir(), 'qg-reglages-'));
let env = /** @type {any} */ ({ ...process.env }), arret = () => {};
if (vrais && !process.env.PGHOST) {
  const racine = '/usr/lib/postgresql', b = existsSync(racine) ? readdirSync(racine).sort().reverse().map((v) => join(racine, v, 'bin')).find((d) => existsSync(join(d, 'initdb'))) : '';
  assert.ok(b, 'Postgres introuvable : donner PGHOST ou installer postgresql');
  const d = join(tmp, 'd'), root = process.getuid && process.getuid() === 0;
  const idPg = (/** @type {string} */ o) => Number(execFileSync('id', [o, 'postgres'], { encoding: 'utf8' }));
  if (root) chownSync(tmp, idPg('-u'), idPg('-g'));
  const pg = (/** @type {string} */ bin, /** @type {string[]} */ a) => execFileSync(root ? 'runuser' : join(b, bin), root ? ['-u', 'postgres', '--', join(b, bin), ...a] : a, { stdio: 'ignore' });
  pg('initdb', ['-D', d, '-A', 'trust', '-U', 'qg']);
  pg('pg_ctl', ['-D', d, '-o', `-k ${tmp} -p 5497 -c listen_addresses=`, '-l', join(tmp, 'log'), '-w', 'start']);
  env = { ...env, PGHOST: tmp, PGPORT: '5497', PGUSER: 'qg' };
  arret = () => pg('pg_ctl', ['-D', d, '-m', 'immediate', 'stop']);
}
after(() => { try { arret(); } catch { /* déjà arrêtée */ } rmSync(tmp, { recursive: true, force: true }); });

const psql = (/** @type {string} */ db, /** @type {string} */ sql) => execFileSync('psql', ['-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], { env, encoding: 'utf8' });
/** Lignes de la base, comme rangées : le texte exact du jeu (tests/donnees/, déchiffré avec la clé). */
const lignes = () => noms.map((n) => ({ cle: `reglages:${n}:${PRIVES[n].empreinte}`, valeur: { texte: String(octetsDonnee(`reglages-${n}`)) }, maj: '2026-12-23T00:00:00+00:00' }));
/** La construction de la mise en ligne, qui lit la base restaurée au lieu de Supabase. */
const reconstruire = async (/** @type {(cle: string) => any} */ lireLigne) => {
  const sortie = join(tmp, 'genere.json'); rmSync(sortie, { force: true });
  const ouvrir = async (/** @type {string} */ url) => ({ ok: true, json: async () => { const v = lireLigne(new URL(url).searchParams.get('cle')?.slice(3) || ''); return v ? [{ valeur: v }] : []; } });
  const dit = /** @type {string[]} */ ([]);
  const ok = await construire({ prives: PRIVES, env: { SUPABASE_URL: 'http://base-restauree', SUPABASE_SERVICE_KEY: 'essai' }, ouvrir, sortie, dire: (t) => { dit.push(t); }, dormir: async () => {} });
  return { ok, dit, jeu: ok ? JSON.parse(readFileSync(sortie, 'utf8')) : null };
};

test('72j-1 : vrais réglages sauvegardés, restaurés dans une base vide, puis appli reconstruite avec le même jeu', { skip: vrais ? false : 'vrais réglages : clé QG_CLE_DONNEES_TEST absente sur ce poste (le test tourne en recette)' }, async () => {
  // l'ajout seul laisse les anciennes copies en base : la reconstruction ne doit jamais prendre celle-ci
  const ancienne = { cle: `reglages:lmnp.json:${'0'.repeat(64)}`, valeur: { texte: JSON.stringify({ alea: '0', valeurs: { a: 'élève « x »\n"y"\t\\z' } }) }, maj: '2026-12-22T00:00:00+00:00' };
  const page = await pageSauvegarde('qg_etat', '', /** @type {any} */ (async () => [...lignes(), ancienne]), null);
  assert.equal(page.lignes.length, noms.length + 1);
  for (const t of TABLES_SAUVEGARDE) writeFileSync(join(tmp, `${t}.jsonl`), t === 'qg_etat' ? page.lignes.map((/** @type {any} */ l) => JSON.stringify(l) + '\n').join('') : '');
  psql('postgres', 'drop database if exists qg_reglages'); psql('postgres', 'create database qg_reglages');
  const r = spawnSync('bash', ['scripts/restaurer-sauvegarde.sh', tmp], { cwd: RACINE, env: { ...env, PGDATABASE: 'qg_reglages' }, encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, new RegExp(`qg_etat : ${noms.length + 1} lignes restaurées, identiques : ok`));
  assert.equal(JSON.parse(psql('qg_reglages', `select valeur from qg_etat where cle = '${ancienne.cle}'`)).texte, ancienne.valeur.texte); // accents, guillemets, retour à la ligne
  const { ok, dit, jeu } = await reconstruire((cle) => JSON.parse(psql('qg_reglages', `select valeur from qg_etat where cle = '${cle.replaceAll("'", "''")}'`) || 'null'));
  assert.ok(ok, `reconstruction arrêtée : ${dit.join(' ; ')}`);
  const memes = noms.filter((n, i) => JSON.stringify(jeu[n].valeurs) === JSON.stringify(JSON.parse(lignes()[i].valeur.texte).valeurs)); // jamais les valeurs dans un message d'échec
  assert.deepEqual(memes, noms);
  const vides = noms.flatMap((n) => {
    const pose = poser(n, JSON.parse(readFileSync(join(RACINE, 'config', n), 'utf8')), PRIVES, jeu);
    return PRIVES[n].chemins.filter((c) => { const a = acces(pose, c); return !a || (a.parent[a.cle] === null && jeu[n].valeurs[c] !== null); }).map((c) => `${n} › ${c}`);
  });
  assert.deepEqual(vides, [], 'repères restés vides');
});

test('72j-2 : une ligne manquante ou changée d’un seul signe dans la sauvegarde arrête la reconstruction, sans rien écrire', { skip: vrais ? false : 'vrais réglages : clé absente sur ce poste' }, async () => {
  const base = new Map(lignes().map((l) => [l.cle, l.valeur])), une = [...base.keys()][0];
  for (const v of [null, { texte: base.get(une)?.texte + ' ' }]) {
    const { ok, dit } = await reconstruire((cle) => (cle === une ? v : base.get(cle)));
    assert.equal(ok, false); assert.match(dit.join(), /non lu en 3 essais/);
    assert.equal(existsSync(join(tmp, 'genere.json')), false);
  }
});

test('72j-3 : un nouveau réglage est jugé comme la sauvegarde le jugera : aléa douteux retiré, valeur secrète refusée sans être dite', () => {
  const douteux = `${'a'.repeat(8)}cb4970100000000154${'c'.repeat(38)}`, bon = 'c'.repeat(64); // « cb » puis numéro de carte d'essai public
  assert.ok(secretsProbables(JSON.stringify({ alea: douteux })).length, 'exemple d’aléa douteux à refaire');
  const tirages = [douteux, douteux, bon], j = preparer('x.json', { a: 'texte' }, ['a'], { tirer: () => String(tirages.shift()) });
  assert.equal(JSON.parse(j.texte).alea, bon); assert.deepEqual(Object.keys(j).sort(), ['cle', 'empreinte', 'texte']);
  let n = 0;
  assert.throws(() => preparer('x.json', { a: 'texte' }, ['a'], { tirer: () => { n++; return douteux; } }), /dix aléas refusés/); assert.equal(n, 10);
  const faux = 'Tr0ub' + '4dor', champ = 'pass' + 'word'; // par morceaux : l'essai SEC2 refuse un secret écrit d'un bloc, même faux
  for (const [config, chemin] of /** @type {[any, string][]} */ ([[{ a: `mot de passe : ${faux}` }, 'a'], [{ a: { [champ]: faux } }, 'a']])) {
    for (const relues of typeof config.a === 'string' ? [[], [chemin]] : [[]]) { // dite relue ou non, une valeur secrète reste refusée
      assert.throws(() => preparer('x.json', config, [chemin], { relues }), (/** @type {any} */ e) => /ressemble à un secret \(a\)/.test(e.message) && !/Tr0ub/.test(e.message));
    }
  }
  // une phrase qui parle d'un mot de passe sans le donner ne passe que relue, et la sauvegarde l'accepte avec ce que preparer() rend
  const consigne = { a: 'saisir le mot de passe de societe@exemple.com dans Vercel (variable QG_IMAP), puis relancer', b: { c: 1 } };
  assert.throws(() => preparer('x.json', consigne, ['a']), /ressemble à un secret/);
  assert.throws(() => preparer('x.json', consigne, ['a', 'b'], { relues: ['b'] }), /pas une phrase/);
  const { cle, texte, empreinte, phrases } = preparer('x.json', consigne, ['a'], { relues: ['a'] });
  assert.equal(phrases?.length, 1);
  assert.equal(reglageExact({ cle, valeur: { texte } }, { 'x.json': { empreinte, phrases } }), 'x.json');
  assert.equal(reglageExact({ cle, valeur: { texte } }, { 'x.json': { empreinte } }), null);
});
