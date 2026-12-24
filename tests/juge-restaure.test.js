// Étape 73 (lot juge-restaure, 22/12/2026) : juge du journal de banque rejoué sur la base restaurée. Comptes, soldes et libellés INVENTÉS.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rejouerJournal, relevesDeLAnnee } from '../compta/preuves/juge-restaure.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { baseLocale } from '../scripts/juge-restaure.mjs';

const RACINE = new URL('..', import.meta.url).pathname;
const jour = (/** @type {number} */ an, /** @type {number} */ mois, /** @type {number} */ j) => new Date(Date.UTC(an, mois, j)).toISOString().slice(0, 10);

/** 13 relevés mensuels enchaînés (janvier 2025 à janvier 2026), un débit et un crédit chacun, en centimes inventés */
function compte(/** @type {string} */ id, banque = 'CA', n = 13) {
  const releves = /** @type {any[]} */ ([]), lignes = /** @type {any[]} */ ([]); let solde = 1000;
  for (let m = 0; m < n; m++) {
    const empreinte = Buffer.from(`${id}-${m}`).toString('hex').padEnd(64, '0'), ancien = solde, d = 300 + m, c = 500 + m;
    solde = ancien - d + c;
    releves.push({ empreinte, version_lecteur: VERSION_LECTEUR, compte: id, banque, du: jour(2025, m, 1), au: jour(2025, m + 1, 0), ancien, nouveau: solde, total_debit: d, total_credit: banque === 'LCL' ? c + ancien : c, operations: 2 });
    [[-d, 5], [c, 9]].forEach(([montant, j], i) => lignes.push({ releve: empreinte, version_lecteur: VERSION_LECTEUR, compte: id, rang: i + 1, date_op: jour(2025, m, j), montant, libelle: `OPERATION FICTIVE ${m}-${i}`, page: 1 }));
  }
  return { releves, lignes };
}
const juger = (/** @type {any} */ b, comptes = [{ id: 'compte-a', debut: '2025-01-01', fin: null }]) => rejouerJournal({ ...b, comptes, an: 2025 });
const refus = (/** @type {any} */ b, /** @type {RegExp} */ motif, /** @type {any} */ comptes = undefined) => {
  const r = juger(b, comptes), t = r.journal.join('\n');
  assert.ok(r.ecarts > 0, t); assert.match(t, motif); assert.doesNotMatch(t, /OPERATION FICTIVE/); return r;
};

test('compte ordinaire et LCL (ancien solde compris dans les totaux) : 13 relevés justes, solde prouvé, aucun écart', () => {
  for (const banque of ['CA', 'LCL']) {
    const r = juger(compte('compte-a', banque));
    assert.deepEqual([r.ecarts, r.justes, r.releves], [0, 13, 13], r.journal.join('\n'));
    assert.match(r.journal[0], /^2025 compte-a : OK 13\/13 relevés, solde au 31\/12 prouvé, relevé suivant : présent$/);
  }
});

test('relevé sans opération couvrant plus d’une année : juste', () => {
  const r = juger({ releves: [{ empreinte: 'b'.repeat(64), version_lecteur: VERSION_LECTEUR, compte: 'compte-a', banque: 'CA', du: '2023-12-31', au: '2025-12-31', ancien: 7, nouveau: 7, total_debit: 0, total_credit: 0, operations: 0 }], lignes: [] });
  assert.deepEqual([r.ecarts, r.justes], [0, 1], r.journal.join('\n'));
});

test('ligne perdue, montant changé, date hors période, rang ou compte faux : écart avec le rang du relevé', () => {
  let b = compte('compte-a'); b.lignes.splice(6, 1); refus(b, /compte-a relevé 4 : .*nombre de lignes/);
  b = compte('compte-a'); b.lignes[4].montant -= 1; refus(b, /relevé 3 : somme des débits ≠ total imprimé/);
  b = compte('compte-a'); b.lignes[4].date_op = '2025-08-01'; refus(b, /relevé 3 : opération datée hors/);
  b = compte('compte-a'); b.lignes[5].rang = 3; refus(b, /relevé 3 : rangs non continus/);
  b = compte('compte-a'); b.lignes[5].compte = 'compte-b'; refus(b, /relevé 3 : ligne rangée sur un autre compte/);
});

test('relevé absent au milieu, au début ou à la fin : écart ; janvier suivant absent : écrit, sans écart', () => {
  let b = compte('compte-a'); b.releves.splice(5, 1); refus(b, /relevé manquant avant les relevés 6/);
  b = compte('compte-a'); b.releves.splice(0, 1); refus(b, /début d'année non couvert/);
  b = compte('compte-a'); b.releves.splice(11, 2); refus(b, /fin d'année non couverte/);
  const r = juger(compte('compte-a', 'CA', 12));
  assert.equal(r.ecarts, 0, r.journal.join('\n')); assert.match(r.journal[0], /relevé suivant : absent/);
});

test('compte absent, inconnu, hors de l’année, ouvert en cours d’année, aucun compte', () => {
  const b = compte('compte-a'), a = { id: 'compte-a', debut: '2025-01-01', fin: null };
  refus(b, /compte-b : aucun relevé restauré/, [a, { id: 'compte-b' }]);
  refus(b, /compte-a : compte non suivi/, [{ id: 'compte-b' }]);
  assert.equal(juger(b, /** @type {any} */ ([a, { id: 'compte-b', debut: '2026-03-01' }, { id: 'compte-c', fin: '2024-06-30' }])).ecarts, 0);
  refus(b, /ouvert ou fermé en cours d'année/, [{ id: 'compte-a', debut: '2025-02-01' }]);
  refus({ releves: [], lignes: [] }, /aucun compte attendu/, []);
});

test('versions du lecteur : ancienne ignorée et comptée ; ancienne seulement = écart', () => {
  const b = compte('compte-a'), v = { ...b.releves[0], version_lecteur: 'releves-0', nouveau: 1 };
  const r = juger({ releves: [...b.releves, v], lignes: b.lignes });
  assert.equal(r.ecarts, 0); assert.match(r.journal[0], /1 relevé\(s\) d'une ancienne version/);
  refus({ releves: [v], lignes: [] }, /ancienne version du lecteur seulement/);
});

test('PDF remplacé : même contenu = copie écartée et comptée ; contenu différent = écart ; opération dans deux relevés = écart', () => {
  const b = compte('compte-a'), e = 'c'.repeat(64), copie = b.lignes.slice(4, 6).map((l) => ({ ...l, releve: e }));
  const r = juger({ releves: [...b.releves, { ...b.releves[2], empreinte: e }], lignes: [...b.lignes, ...copie] });
  assert.equal(r.ecarts, 0, r.journal.join('\n')); assert.match(r.journal[0], /1 copie\(s\) écartée\(s\)/);
  refus({ releves: [...b.releves, { ...b.releves[2], empreinte: e }], lignes: [...b.lignes, copie[0], { ...copie[1], montant: 1 }] }, /même période et de contenu différent/);
  // même opération imprimée dans le relevé suivant
  const d = compte('compte-a'); Object.assign(d.lignes[6], { date_op: d.lignes[4].date_op, montant: d.lignes[4].montant, libelle: d.lignes[4].libelle });
  refus(d, /1 opération\(s\) lue\(s\) dans deux relevés/);
});

test('plusieurs années en base : seulement les relevés de l’année et le suivant', () => {
  const l = ['2024-12-31', '2025-01-31', '2025-12-31', '2026-01-31', '2026-02-28'].map((au) => ({ au }));
  assert.deepEqual(relevesDeLAnnee(l, 2025), { releves: l.slice(1, 4), suivant: true });
  assert.deepEqual(relevesDeLAnnee(l, 2026).suivant, false);
});

test('jamais la vraie base : hôte local seulement, et aucune variable qui le contourne', () => {
  for (const h of ['localhost', '127.0.0.1', '/tmp/pg']) assert.equal(baseLocale({ PGHOST: h }), true);
  for (const env of [{}, { PGHOST: 'db.exemple.fr' }, { PGHOST: 'localhost.exemple.fr' }, { PGHOST: 'localhost', PGHOSTADDR: '10.0.0.1' }, { PGHOST: 'localhost', PGSERVICE: 'x' }, { PGHOST: 'localhost', DATABASE_URL: 'x' }]) assert.equal(baseLocale(env), false);
  const r = spawnSync('node', ['scripts/juge-restaure.mjs'], { cwd: RACINE, encoding: 'utf8', env: { PATH: process.env.PATH, PGHOST: 'db.exemple.fr' } });
  assert.equal(r.status, 1); assert.match(r.stdout, /refusé, seule la base restaurée locale/);
  const s = readFileSync(join(RACINE, 'scripts/juge-restaure.mjs'), 'utf8');
  assert.doesNotMatch(s, /\b(insert|update|delete|truncate|drop|alter)\b/i);
});

test('robot : après les envois, seulement si la restauration a réussi, sur la base locale', () => {
  const y = readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8'), i = y.indexOf('node scripts/juge-restaure.mjs');
  const e = y.slice(y.lastIndexOf('- name:', i), i);
  assert.ok(i > y.lastIndexOf('upload-artifact', y.indexOf('id: compte')) && i > y.indexOf('quoi=sauvegarde-faite'));
  assert.match(e, /if: always\(\) && steps\.restauration\.outcome == 'success'/); assert.match(e, /PGHOST: localhost/); assert.doesNotMatch(e, /continue-on-error/);
  assert.match(y, /comparer \(faille A14\)\n\s+id: restauration/);
});

// ---------- le programme entier, sur une base Postgres (celle de PGHOST, sinon jetable) ----------
const tmp = mkdtempSync(join(tmpdir(), 'qg-juge-'));
let env = /** @type {any} */ ({ ...process.env }), arret = () => {};
if (!process.env.PGHOST) {
  const racine = '/usr/lib/postgresql', b = existsSync(racine) ? readdirSync(racine).sort().reverse().map((v) => join(racine, v, 'bin')).find((d) => existsSync(join(d, 'initdb'))) : '';
  assert.ok(b, 'Postgres introuvable : donner PGHOST ou installer postgresql');
  const d = join(tmp, 'd'), root = process.getuid && process.getuid() === 0;
  const idPg = (/** @type {string} */ o) => Number(execFileSync('id', [o, 'postgres'], { encoding: 'utf8' }));
  if (root) chownSync(tmp, idPg('-u'), idPg('-g'));
  const pg = (/** @type {string} */ bin, /** @type {string[]} */ a) => execFileSync(root ? 'runuser' : join(b, bin), root ? ['-u', 'postgres', '--', join(b, bin), ...a] : a, { stdio: 'ignore' });
  pg('initdb', ['-D', d, '-A', 'trust', '-U', 'qg']);
  pg('pg_ctl', ['-D', d, '-o', `-k ${tmp} -p 5498 -c listen_addresses=`, '-l', join(tmp, 'log'), '-w', 'start']);
  env = { ...env, PGHOST: tmp, PGPORT: '5498', PGUSER: 'qg' };
  arret = () => pg('pg_ctl', ['-D', d, '-m', 'immediate', 'stop']);
}
after(() => { try { arret(); } catch { /* déjà arrêtée */ } rmSync(tmp, { recursive: true, force: true }); });
const psql = (/** @type {string} */ db, /** @type {string} */ sql) => execFileSync('psql', ['-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], { env, encoding: 'utf8' });
const lancer = (/** @type {string} */ db) => spawnSync('node', ['scripts/juge-restaure.mjs'], { cwd: RACINE, env: { ...env, PGDATABASE: db }, encoding: 'utf8' });

test('programme entier : base restaurée juste = code 0 ; compte manquant ou table absente = code 1, rien de la base au journal', () => {
  psql('postgres', 'drop database if exists qg_juge'); psql('postgres', 'create database qg_juge');
  assert.match(lancer('qg_juge').stdout, /base restaurée illisible/);
  psql('postgres', `do $$ begin if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if; if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$`);
  execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', 'qg_juge', '-f', join(RACINE, 'docs/schema-compta-journal.sql')], { env, stdio: 'ignore' });
  const ids = JSON.parse(readFileSync(join(RACINE, 'config/comptes-suivis.json'), 'utf8')).comptes;
  // 25 mois : le test reste vrai quand 2026 entrera dans les années jugées
  const ranger = (/** @type {any} */ c) => {
    const { releves, lignes } = compte(c.id, c.banque, 25), q = (/** @type {any} */ x) => `'${JSON.stringify(x)}'`;
    psql('qg_juge', `insert into compta_releves select * from jsonb_populate_recordset(null::compta_releves, ${q(releves.map((r) => ({ ...r, version_code: 'x', fichier: 'f', charge_le: '2026-12-22' })))});
      insert into compta_lignes (releve, version_lecteur, version_code, compte, rang, date_op, montant, libelle, page) select releve, version_lecteur, 'x', compte, rang, date_op, montant, libelle, page from jsonb_populate_recordset(null::compta_lignes, ${q(lignes)});`);
  };
  ids.slice(1).forEach(ranger);
  const r1 = lancer('qg_juge');
  assert.equal(r1.status, 1); assert.match(r1.stdout, new RegExp(`${ids[0].id} : aucun relevé restauré`)); assert.doesNotMatch(r1.stdout, /FICTIVE/);
  ranger(ids[0]);
  const r2 = lancer('qg_juge');
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  assert.match(r2.stdout, new RegExp(`juge 2025 rejoué sur la base restaurée : ${13 * ids.length}/${13 * ids.length} relevés justes, 0 écart`));
});
