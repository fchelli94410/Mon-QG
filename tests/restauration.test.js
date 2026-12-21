// Faille A14 : la sauvegarde de nuit se restaure vraiment. Base source remplie (textes piégés : guillemets, barres obliques,
// retours à la ligne, accents, tableaux, JSON), exportée comme la sauvegarde (une ligne JSON par enregistrement),
// restaurée dans une base vide par scripts/restaurer-sauvegarde.sh, puis comparée. Une colonne inconnue = échec.
// Postgres : celui de PGHOST/PGPORT/PGUSER s'il est donné, sinon une base jetable lancée ici (initdb, comme sur le robot).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, chownSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TABLES_SAUVEGARDE } from '../api/_garde.js';

const RACINE = new URL('..', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'qg-restau-'));
let env = { ...process.env }, arret = null;

function binaires() {
  for (const d of ['/usr/lib/postgresql', '/usr/local/opt']) if (existsSync(d)) {
    const v = readdirSync(d).sort().reverse().map((x) => join(d, x, 'bin')).find((b) => existsSync(join(b, 'initdb')));
    if (v) return v;
  }
  return '';
}
if (!process.env.PGHOST) {
  const b = binaires();
  assert.ok(b, 'Postgres introuvable : donner PGHOST/PGPORT/PGUSER ou installer postgresql');
  const d = join(tmp, 'd');
  // 05/12 (étape 7) : Postgres refuse de tourner en root (conteneurs) : lancé alors sous l'utilisateur « postgres »
  const root = process.getuid && process.getuid() === 0;
  if (root) chownSync(tmp, Number(execFileSync('id', ['-u', 'postgres'], { encoding: 'utf8' })), Number(execFileSync('id', ['-g', 'postgres'], { encoding: 'utf8' })));
  const pg = (bin, args) => execFileSync(root ? 'runuser' : join(b, bin), root ? ['-u', 'postgres', '--', join(b, bin), ...args] : args, { stdio: 'ignore' });
  pg('initdb', ['-D', d, '-A', 'trust', '-U', 'qg']);
  pg('pg_ctl', ['-D', d, '-o', `-k ${tmp} -p 5497 -c listen_addresses=`, '-l', join(tmp, 'log'), '-w', 'start']);
  env = { ...env, PGHOST: tmp, PGPORT: '5497', PGUSER: 'qg' };
  arret = () => pg('pg_ctl', ['-D', d, '-m', 'immediate', 'stop']);
}
after(() => { try { arret && arret(); } catch { /* déjà arrêtée */ } rmSync(tmp, { recursive: true, force: true }); });

const psql = (db, sql) => execFileSync('psql', ['-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], { env, encoding: 'utf8' });
const base = (nom) => { psql('postgres', `drop database if exists ${nom}`); psql('postgres', `create database ${nom}`); return nom; };
const restaurer = (dos, db) => spawnSync('bash', [join(RACINE, 'scripts/restaurer-sauvegarde.sh'), dos], { env: { ...env, PGDATABASE: db }, encoding: 'utf8' });

function sauvegardeExemple() {
  const src = base('qg_source');
  execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', src, '-f', join(RACINE, 'docs/schema-coeur.sql')], { env, stdio: 'ignore' });
  const piege = `'Facture « EDF » : 1 234,56 € \\ C:\\dossier "x"' || chr(10) || 'ligne 2 ; tab' || chr(9) || 'fin'`;
  psql(src, `insert into qg_dossiers (cle, titre, objectif_fin, avancement, cree_le) values ('lmnp', 'LMNP 2026', 'Liasse déposée', 40, '2026-12-05 10:00:00+01');
    insert into qg_taches (cle, titre, detail, date, ordre, dossier_id) select 'appeler fideliance', 'Appeler Fideliance', ${piege}, '2026-12-08', 1.5, id from qg_dossiers;
    insert into qg_taches (cle, titre, statut, fait_le) values ('payer cfe', 'Payer la CFE', 'faite', now());
    insert into qg_relances (cle, objet, destinataires, envoye_le) values ('pinel', 'Correction Pinel 7JW', '{"v.soubrier@exemple.fr","x@exemple.fr"}', '2026-11-30');
    insert into qg_questions (cle, texte, choix, action, contexte) values ('q1', 'Gervais compté ?', '{Oui,Non,"Plus tard"}', '{"type":"maj","valeur":3700.5}', '{"texte":"a\\\\b « c »"}');
    insert into qg_mails_suivis (internet_id, sens, decision) values ('<a@b>', 'envoye', 'relance');
    insert into qg_historique (table_nom, element_id, action, avant, apres, par) values ('qg_taches', '1', 'maj', '{"titre":"a"}', '{"titre":"b","liste":[1,2,null]}', 'claude'), ('qg_taches', '2', 'creation', null, '{}', 'franck');
    insert into qg_etat (cle, valeur) values ('pointage', '{"dernier":"2026-12-05","n":3}'), ('vide', null);
    insert into qg_pieces (id, nom, dossier, modifie, type_doc, periode, montant_centimes, bien, confiance, source) values ('01ABC!123', '2020-07-02 - VENTE « Ben » - Courbevoie.pdf', 'Immo/X/1 - Achat', '2026-10-21 00:00:00+00', 'acte', null, 25000000, 'lehavre', 0.95, 'contenu');`);
  // action 73 (21/12/2026) : journal de banque compta sauvegardé et restauré (données INVENTÉES)
  psql('postgres', `do $$ begin if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if; if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$`);
  execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', src, '-f', join(RACINE, 'docs/schema-compta-journal.sql')], { env, stdio: 'ignore' });
  const e = 'a'.repeat(64);
  psql(src, `insert into compta_releves (empreinte, version_lecteur, version_code, compte, banque, fichier, du, au, ancien, nouveau, total_debit, total_credit, operations) values ('${e}', 'releves-x', 'abc', 'compte-fictif', 'CA', 'Banques/X/2025/releve.pdf', '2025-01-01', '2025-01-31', 100, 150, 0, 50, 1);
    insert into compta_lignes (releve, version_lecteur, version_code, compte, rang, date_op, montant, libelle, page) values ('${e}', 'releves-x', 'abc', 'compte-fictif', 1, '2025-01-15', 50, 'VIREMENT FICTIF « x »', 1);
    insert into qg_etat (cle, valeur) values ('base-liasse:2025', '{"cases":[{"statut":"prouvee"},{"statut":"a-prouver"},{"statut":"prouvee"}]}');`); // inventé
  const dos = join(tmp, 'sauvegarde');
  execFileSync('mkdir', ['-p', dos]);
  for (const t of TABLES_SAUVEGARDE) writeFileSync(join(dos, `${t}.jsonl`), psql(src, `select to_jsonb(t) from ${t} t order by 1::text`));
  return dos;
}

test('sauvegarde restaurée dans une base vide : mêmes lignes, mêmes valeurs, numéros de l’historique repris', () => {
  const dos = sauvegardeExemple();
  assert.equal(readFileSync(join(dos, 'qg_historique.jsonl'), 'utf8').trim().split('\n').length, 2);
  const db = base('qg_vide');
  const r = restaurer(dos, db);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /RESTAURATION OK/);
  assert.match(r.stdout, /qg_taches : 2 lignes restaurées, identiques : ok/);
  // les données relues valent celles de la base de départ (texte piégé compris)
  assert.equal(psql(db, `select detail from qg_taches where cle = 'appeler fideliance'`), psql('qg_source', `select detail from qg_taches where cle = 'appeler fideliance'`));
  // après restauration, la base fonctionne : un nouvel historique ne heurte pas les numéros restaurés
  psql(db, `insert into qg_historique (table_nom, action) values ('qg_taches', 'test')`);
  // action 73 : journal de banque restauré (relevé puis lignes), compteurs compta relus dans la base restaurée
  assert.match(r.stdout, /compta_releves : 1 lignes restaurées, identiques : ok/);
  assert.match(r.stdout, /compta_lignes : 1 lignes restaurées, identiques : ok/);
  assert.match(r.stdout, /compteurs restaurés : relevés 1 ; lignes 1 : identiques à la sauvegarde/);
  assert.match(r.stdout, /compteurs restaurés : base-liasse:2025 prouvées 2 sur 3 : identiques à la sauvegarde/);
  psql(db, `insert into compta_lignes (releve, version_lecteur, version_code, compte, rang, date_op, montant, libelle, page) values ('${'a'.repeat(64)}', 'releves-x', 'abc', 'compte-fictif', 2, '2025-01-16', -5, 'x', 1)`); // inventé
});

test('sauvegarde avec une colonne que la base ne connaît pas : échec (donnée qui serait perdue)', () => {
  const dos = sauvegardeExemple();
  const f = join(dos, 'qg_etat.jsonl');
  writeFileSync(f, readFileSync(f, 'utf8').replace('{"cle": "pointage"', '{"inconnue": 1, "cle": "pointage"'));
  const r = restaurer(dos, base('qg_vide2'));
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /qg_etat : .*colonnes inconnues 1.*ÉCHEC/);
});

test('fichier d’une table absent : échec ; base déjà remplie : refus', () => {
  const dos = sauvegardeExemple();
  rmSync(join(dos, 'qg_relances.jsonl'));
  const r = restaurer(dos, base('qg_vide3'));
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /qg_relances : fichier absent : ÉCHEC/);
  // restaurer par-dessus une base déjà remplie : refusé (jamais de mélange)
  const plein = base('qg_pleine');
  assert.equal(restaurer(sauvegardeExemple(), plein).status, 0);
  const r2 = restaurer(sauvegardeExemple(), plein);
  assert.notEqual(r2.status, 0);
  assert.match(r2.stdout, /la base n'est pas vide : ÉCHEC/);
});
