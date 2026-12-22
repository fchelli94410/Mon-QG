#!/usr/bin/env node
// Preuve du lot sauvegarde-directe (22/12/2026) : les tables que le robot vient de lire par le relais Supabase (dossier donné) sont
// relues par l'ancienne voie (appli Vercel, scripts/lire-qg.sh) et comparées ligne à ligne. Seulement à la demande (case
// « comparer » du lancement à la main) : cette relecture consomme l'offre gratuite de Vercel.
// Journal public : nombres et empreintes seulement, jamais une clé ni un texte. Écart = code 1 (une ligne changée entre les deux lectures compte).
// Usage : node scripts/comparer-voies.mjs <dossier>
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TABLES_SAUVEGARDE, CLE_CASES } from '../api/_garde.js';

const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
/** @param {any[]} a @param {any[]} b lignes des deux voies */
export function comparer(a, b) {
  const e = (/** @type {any[]} */ l) => l.map((x) => sha(JSON.stringify(x))).sort();
  const ea = e(a), eb = e(b), sa = new Set(ea), sb = new Set(eb);
  return { lignes: [a.length, b.length], empreintes: [sha(ea.join()), sha(eb.join())].map((x) => x.slice(0, 16)), ecarts: [ea.filter((x) => !sb.has(x)).length, eb.filter((x) => !sa.has(x)).length], pareil: sha(ea.join()) === sha(eb.join()) };
}
/** @param {string} table @returns {any[]} */
function ancienne(table) {
  const lignes = [];
  for (let apres = '', p = 0; p < 500; p++) {
    const r = spawnSync('bash', ['scripts/lire-qg.sh', ...['op=garde', 'quoi=sauvegarde', `table=${table}`, `apres=${apres}`].flatMap((x) => ['--data-urlencode', x])], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
    if (r.status !== 0) throw new Error('ancienne voie en échec');
    const j = JSON.parse(r.stdout);
    lignes.push(...j.lignes);
    if (j.fin) return lignes;
    apres = String(j.dernier);
  }
  throw new Error('plus de 500 pages');
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pareils = 0;
  for (const t of TABLES_SAUVEGARDE) {
    const f = join(process.argv[2], `${t}.jsonl`);
    try {
      if (!existsSync(f)) throw new Error('table pas copiée');
      // l'ancienne voie réécrit elle-même la ligne CLE_CASES de qg_etat (détail des secrets de la nuit) : mise de côté des deux côtés
      const [a, b] = [readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), ancienne(t)].map((l) => l.filter((x) => x.cle !== CLE_CASES));
      const c = comparer(a, b);
      if (c.pareil) pareils++;
      console.log(`${t} : ${c.pareil ? 'identique' : 'ÉCART'} ; lignes ${c.lignes.join(' / ')} ; empreintes ${c.empreintes.join(' / ')} ; propres à une voie ${c.ecarts.join(' / ')}`);
    } catch { console.log(`${t} : comparaison impossible`); }
  }
  console.log(`${pareils} tables identiques sur ${TABLES_SAUVEGARDE.length}`);
  process.exitCode = pareils === TABLES_SAUVEGARDE.length ? 0 : 1;
}
