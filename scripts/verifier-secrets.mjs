#!/usr/bin/env node
// Dernière relecture d'un dossier avant son envoi en artefact (07/12/2026, 2e relecture CON2) : règles bloquantes de
// api/_secret.js (secretsRestants) sur CHAQUE fichier du dossier (sauvegarde : tables .jsonl, schema.json, fonctions.json,
// restauration.txt…). .jsonl et .json : chaque texte (clés et valeurs) ; autre : le texte entier. Un seul secret = code 1 et
// rien n'est envoyé (le robot est rouge). Le message dit le fichier, la ligne et le motif, jamais la valeur.
// Usage : node scripts/verifier-secrets.mjs <dossier>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { basename } from 'node:path';
import { secretsRestants } from '../api/_secret.js';
import { COPIE_EXACTE } from '../api/_garde.js';
import { textesDe, reglageExact } from '../api/_reglages_copie.js';

const dossier = process.argv[2];
if (!dossier) { console.error('dossier manquant'); process.exit(2); }
const tous = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? tous(join(d, f)) : [join(d, f)]));
const trouves = [];
let n = 0, exacts = 0, reglages = 0;
for (const f of tous(dossier)) {
  n++;
  const t = readFileSync(f, 'utf8');
  const morceaux = f.endsWith('.jsonl') ? t.split('\n').map((l, i) => [i + 1, l]) : [[0, t]];
  for (const [ligne, m] of morceaux) {
    if (!String(m).trim()) continue;
    let vus;
    if (f.endsWith('.jsonl') || f.endsWith('.json')) { try {
      const l = JSON.parse(String(m));
      // réglage privé relu (config/prives.json), copié tel quel : sa valeur est déjà jugée par reglageExact, le reste de la ligne l'est ici
      const relu = f === join(dossier, 'qg_etat.jsonl') && !!reglageExact(l);
      if (relu) reglages++;
      vus = textesDe(relu ? { ...l, valeur: null } : l);
    } catch { vus = [String(m)]; } } else vus = [String(m)];
    // 21/12/2026 (action 73, relecture A-0 G1) : journal de banque copié tel quel (api/_garde.js › COPIE_EXACTE, ajout seul : un
    // libellé de banque ne peut ni être masqué ni retiré) : un secret probable y est compté, jamais bloquant ; l'artefact est chiffré
    const exact = f.endsWith('.jsonl') && COPIE_EXACTE.has(basename(f, '.jsonl'));
    for (const x of vus) { const r = secretsRestants(x); if (r.bloquants.length && exact) exacts++; else if (r.bloquants.length) trouves.push(`${f}${ligne ? ` ligne ${ligne}` : ''} : ${r.bloquants.join(', ')}`); }
  }
}
if (trouves.length) { console.error(`secret trouvé (${trouves.length}) : rien n'est envoyé\n` + trouves.slice(0, 40).join('\n')); process.exit(1); }
console.log(`aucun secret dans ${n} fichiers : ok${exacts ? ` (${exacts} texte(s) du journal de banque à forme de secret, copie exacte, non bloquant)` : ''}${reglages ? ` (${reglages} réglage(s) relu(s), copie exacte)` : ''}`);
