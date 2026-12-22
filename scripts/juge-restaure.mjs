#!/usr/bin/env node
// Étape 73 (lot juge-restaure, 22/12/2026) : juge du journal de banque rejoué sur la base restaurée par scripts/restaurer-sauvegarde.sh,
// à chaque sauvegarde, pour chaque année de config/annees-jugees.json. Lecture seule, base LOCALE du robot seulement (PGHOST).
// Journal public : comptes par leur identifiant, rangs et raisons ; aucun montant, libellé ni numéro. Code 1 au moindre écart.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { rejouerJournal } from '../compta/preuves/juge-restaure.js';

const config = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));

/** jamais la vraie base : hôte local écrit, et aucune variable de psql qui le contournerait */
export function baseLocale(/** @type {Record<string, string|undefined>} */ env) {
  const h = env.PGHOST || '';
  return (h === 'localhost' || h === '127.0.0.1' || h.startsWith('/')) && !env.PGHOSTADDR && !env.PGSERVICE && !env.PGSERVICEFILE && !env.DATABASE_URL;
}

/** lecture seule de la base de PGHOST (réponse brute de psql) @param {string} sql */
export const lirePsql = (sql) => execFileSync('psql', ['-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-c', sql],
    { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, PGOPTIONS: '-c default_transaction_read_only=on' } });

/** @param {string} table table du journal, relue une ligne JSON par enregistrement ; son nombre est recompté par la base */
export function relire(table) {
  const lignes = lirePsql(`select to_jsonb(t) from ${table} t`).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  if (Number(lirePsql(`select count(*) from ${table}`)) !== lignes.length) throw new Error('lecture partielle');
  return lignes;
}

function main() {
  if (!baseLocale(process.env)) { console.log('::error::juge 73 : refusé, seule la base restaurée locale est permise'); return 1; }
  let releves, lignes;
  // jamais le message d'origine : il peut citer une ligne de la base
  try { releves = relire('compta_releves'); lignes = relire('compta_lignes'); } catch { console.log('::error::juge 73 : base restaurée illisible'); return 1; }
  const annees = config('annees-jugees.json').jugees || [];
  if (!annees.length) { console.log('::error::juge 73 : aucune année jugée'); return 1; }
  let ecarts = 0;
  for (const an of annees) {
    const r = rejouerJournal({ releves, lignes, comptes: config('comptes-suivis.json').comptes, an });
    r.journal.forEach((l) => console.log(l));
    console.log(`juge ${an} rejoué sur la base restaurée : ${r.justes}/${r.releves} relevés justes, ${r.ecarts} écart(s)`);
    ecarts += r.ecarts;
  }
  if (ecarts) console.log(`::error::juge 73 : ${ecarts} écart(s) sur la base restaurée`);
  return ecarts ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
