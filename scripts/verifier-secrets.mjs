#!/usr/bin/env node
// Dernière relecture d'un dossier avant son envoi en artefact (07/12/2026, 2e relecture CON2) : règles bloquantes de
// api/_secret.js (secretsRestants) sur CHAQUE fichier du dossier (sauvegarde : tables .jsonl, schema.json, fonctions.json,
// restauration.txt…). .jsonl et .json : chaque texte (clés et valeurs) ; autre : le texte entier. Un seul secret = code 1 et
// rien n'est envoyé (le robot est rouge). Le message dit le fichier, la ligne et le motif, jamais la valeur.
// Usage : node scripts/verifier-secrets.mjs <dossier>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { secretsRestants } from '../api/_secret.js';

const dossier = process.argv[2];
if (!dossier) { console.error('dossier manquant'); process.exit(2); }
const tous = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? tous(join(d, f)) : [join(d, f)]));
const textes = (v, out = [], p = 0) => {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && p < 20) for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.push(k); textes(x, out, p + 1); }
  return out;
};
const trouves = [];
let n = 0;
for (const f of tous(dossier)) {
  n++;
  const t = readFileSync(f, 'utf8');
  const morceaux = f.endsWith('.jsonl') ? t.split('\n').map((l, i) => [i + 1, l]) : [[0, t]];
  for (const [ligne, m] of morceaux) {
    if (!String(m).trim()) continue;
    let vus;
    if (f.endsWith('.jsonl') || f.endsWith('.json')) { try { vus = textes(JSON.parse(String(m))); } catch { vus = [String(m)]; } } else vus = [String(m)];
    for (const x of vus) { const r = secretsRestants(x); if (r.bloquants.length) trouves.push(`${f}${ligne ? ` ligne ${ligne}` : ''} : ${r.bloquants.join(', ')}`); }
  }
}
if (trouves.length) { console.error(`secret trouvé (${trouves.length}) : rien n'est envoyé\n` + trouves.slice(0, 40).join('\n')); process.exit(1); }
console.log(`aucun secret dans ${n} fichiers : ok`);
