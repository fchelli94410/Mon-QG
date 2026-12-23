#!/usr/bin/env node
// Lot secret-reglages-1 (23/12/2026) : les réglages privés listés dans config/prives.json sont-ils tous dans la sauvegarde, tels quels ?
// Sans eux, une base restaurée ne permet pas de reconstruire l'appli. Un seul manque, une liste vide ou un fichier illisible = code 1.
// Le journal est public : noms de fichiers de config/ et nombres seulement. Usage : node scripts/reglages-sauvegarde.mjs <dossier>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LISTES, reglagesManquants } from '../api/_reglages_copie.js';

const total = Object.keys(LISTES).length;
let manquants = null;
try {
  const lignes = readFileSync(join(process.argv[2] || '', 'qg_etat.jsonl'), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  if (total) manquants = reglagesManquants(lignes);
} catch { /* dit plus bas, sans le texte de l'erreur : il peut citer une ligne */ }
if (!manquants) { console.log('réglages privés : liste vide, ou qg_etat.jsonl absent ou illisible : sauvegarde incomplète'); process.exit(1); }
console.log(`réglages privés : ${total - manquants.length} sur ${total} copiés tels quels${manquants.length ? ` ; absents ou pas exacts : ${manquants.join(', ')} : l'appli ne se reconstruira pas sans eux` : ''}`);
process.exit(manquants.length ? 1 : 0);
