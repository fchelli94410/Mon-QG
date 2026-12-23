// Lot mails-recherche-1 (23/12/2026) : le filtre « tous les mots » de la copie des mails, essayé sur une vraie base Postgres jetable, avec la vraie
// colonne tsv de docs/schema-memoire-vraie.sql. Un faux qui compare par « contient » ne voit pas ce que la racine française change (« travaux » → « traval »).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { motsDe } from '../api/_mails_direct.js';
import { filtreMots } from '../api/_recherche_directe.js';

const racine = '/usr/lib/postgresql', bin = existsSync(racine) ? readdirSync(racine).sort().reverse().map((v) => join(racine, v, 'bin')).find((d) => existsSync(join(d, 'initdb'))) || '' : '';
const tmp = mkdtempSync(join(tmpdir(), 'qg-filtre-')), root = process.getuid && process.getuid() === 0;
const pg = (/** @type {string} */ p, /** @type {string[]} */ a) => execFileSync(root ? 'runuser' : join(bin, p), root ? ['-u', 'postgres', '--', join(bin, p), ...a] : a, { stdio: 'ignore' });
const sql = (/** @type {string} */ s) => execFileSync(join(bin, 'psql'), ['-h', tmp, '-p', '5498', '-U', 'qg', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
let lancee = false;
after(() => { if (lancee) pg('pg_ctl', ['-D', join(tmp, 'd'), '-m', 'immediate', 'stop']); });

test('filtre de la copie sur une vraie base : tous les mots courants sont trouvés, un mot de trop ne l’est jamais', () => {
  assert.ok(bin, 'Postgres introuvable : installer postgresql');
  if (root) { const i = (/** @type {string} */ o) => Number(execFileSync('id', [o, 'postgres'], { encoding: 'utf8' })); chownSync(tmp, i('-u'), i('-g')); }
  pg('initdb', ['-D', join(tmp, 'd'), '-A', 'trust', '-U', 'qg', '-E', 'UTF8', '--no-locale']);
  pg('pg_ctl', ['-D', join(tmp, 'd'), '-o', `-k ${tmp} -p 5498 -c listen_addresses=`, '-l', join(tmp, 'log'), '-w', 'start']); lancee = true;
  const colonne = /tsv tsvector generated always as \([\s\S]*?\) stored/.exec(readFileSync(new URL('../docs/schema-memoire-vraie.sql', import.meta.url), 'utf8'))?.[0];
  assert.ok(colonne);
  sql(`create extension unaccent; create function public.qg_immutable_unaccent(t text) returns text language sql immutable as $$ select public.unaccent('public.unaccent', t) $$;
    create table m(titre text, personnes text, refs text, texte text, ${colonne});
    insert into m values ('Devis travaux cuisine', 'Paul Villes <a.b@exemple.invalid>', '', 'dont acte : échéances et commissions des locaux commerciaux, au cœur des sommes dues, facture F-2025-12 numéro 2025-0042');`);
  // même sens que PostgREST : tous les mots en français, ou bien chaque mot, en français ou en simple
  const trouve = (/** @type {string} */ q) => {
    const [tout, ...m] = [...filtreMots(motsDe(q)).matchAll(/tsv\.fts\((french|simple)\)\."([^"]*)"/g)].map((x) => `tsv @@ to_tsquery('${x[1]}', $q$${x[2]}$q$)`), parMot = [];
    for (let i = 0; i < m.length; i += 2) parMot.push(`(${m[i]} or ${m[i + 1]})`);
    return sql(`select count(*) from m where ${tout} or (${parMot.join(' and ')});`) === '1';
  };
  // limite connue : « sommes » seul (mot vide en français, absent de la base) passe par la recherche habituelle
  for (const q of ['travaux', 'devis travaux', 'commissions', 'locaux commerciaux', 'villes', 'devis dont', 'échéance', 'echeances', 'cœur', 'facture F-2025-12', '2025-0042', 'a.b@exemple.invalid', 'facture 2025']) assert.ok(trouve(q), q);
  for (const q of ['zoulou', 'devis zoulou', 'travaux dont zoulou', 'facture 2024']) assert.ok(!trouve(q), q);
});
