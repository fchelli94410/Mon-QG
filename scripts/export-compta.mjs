#!/usr/bin/env node
// Export complet de Mon QG (06/12/2026, exigence CON2 ; 07/12 : toutes les tables) SANS aucun service en ligne : lit
// seulement des fichiers (la sauvegarde de nuit gardée par GitHub : un <table>.jsonl par table ; les FEC ; les fichiers de
// décisions OneDrive) et écrit un dossier lisible avec un tableur et un lecteur PDF (api/_export_tables.js) :
// LISEZ-MOI.txt, compta/ (écritures, pièces, décisions), tables/ (un CSV par table), chiffres-connus.csv,
// decisions-base.csv, export-compta.pdf, recapitulatifs/ (un PDF par année et par société), longs/ (textes trop longs).
// Usage :
//   node scripts/export-compta.mjs --sauvegarde <dossier> --sortie <dossier> [--version <commit>] \
//     [--fec fci:2025:"FEC 2025 FCI.txt"]... [--decisions gestion-2026:decisions.json]... [--manque "texte"]... [--signalements f.json]
// Tout est relu deux fois : en mémoire, puis RELU SUR LE DISQUE après écriture ; un seul écart = code 1.
// Ne lit aucune variable d'environnement (aucun secret ne peut en sortir).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { exportTout, relireTout, racinesDe } from '../api/_export_tables.js';
import { secretsRestants } from '../api/_secret.js';

const args = process.argv.slice(2);
const pris = (nom) => args.flatMap((a, i) => (a === nom && args[i + 1] ? [args[i + 1]] : []));
const sauvegardes = pris('--sauvegarde'), sortie = pris('--sortie')[0]; // 07/12 : plusieurs dossiers (sauvegarde + export-brut)
if (!sortie) { console.error('--sortie <dossier> manquant'); process.exit(2); }
const jsonl = (f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
const tables = {};
for (const d of sauvegardes) for (const f of readdirSync(d).filter((x) => /^qg_[a-z_]+\.jsonl$/.test(x)).sort()) {
  if (tables[f.slice(0, -6)]) { console.error(`${f} présent dans deux dossiers`); process.exit(2); }
  tables[f.slice(0, -6)] = jsonl(join(d, f));
}
const fec = pris('--fec').map((x) => { const [societe, an, ...f] = x.split(':'); return { societe, an: Number(an), texte: readFileSync(f.join(':'), 'utf8') }; });
const decisions = pris('--decisions').map((x) => { const [source, ...f] = x.split(':'); return { source, decisions: JSON.parse(readFileSync(f.join(':'), 'utf8')) }; });
// entités des récapitulatifs : racines OneDrive de config/gestion.json (chemins)
const conf = new URL('../config/gestion.json', import.meta.url);
const chemins = existsSync(conf) ? JSON.parse(readFileSync(conf, 'utf8')).chemins || {} : {};
const racines = racinesDe(chemins);
const r = exportTout({ tables, fec, decisions, racines, manques: pris('--manque'), version: pris('--version')[0] || 'inconnue' });
for (const [nom, contenu] of Object.entries(r.fichiers)) {
  mkdirSync(dirname(join(sortie, nom)), { recursive: true });
  writeFileSync(join(sortie, nom), contenu);
}
// relecture sur le disque : chaque fichier relu tel qu'il est écrit
const lus = Object.fromEntries(Object.keys(r.fichiers).map((nom) => [nom, nom.endsWith('.pdf') ? readFileSync(join(sortie, nom)) : readFileSync(join(sortie, nom), 'utf8')]));
const disque = relireTout(lus, r.pourRelire);
const lm = secretsRestants(lus['LISEZ-MOI.txt']); // le LISEZ-MOI relu à part (il porte la liste des longues chaînes)
if (lm.bloquants.length) { disque.ok = false; disque.ecarts.push(`LISEZ-MOI.txt : secret trouvé (${lm.bloquants.join(', ')})`); }
console.log(Object.entries(r.resume.lignes).map(([n, l]) => `${n} : ${l} lignes`).join('\n'));
console.log(r.resume.recapitulatifs.map((x) => `${x.fichier} : ${x.ecritures} écritures, ${x.pieces} pièces`).join('\n'));
// recherche large : signalée, ne bloque pas
const signal = [...new Set([...(r.relu.signalements || []), ...(disque.signalements || [])])];
if (signal.length) console.log(`à vérifier (sans bloquer) : ${signal.length} longue(s) chaîne(s)\n` + signal.slice(0, 20).join('\n'));
// 07/12 (2e relecture) : --signalements <fichier> : nombre et premiers signalements (tronqués), pour la tâche Mon QG du robot
const fs = pris('--signalements')[0];
if (fs) writeFileSync(fs, JSON.stringify({ n: signal.length, exemples: signal.slice(0, 3) }));
if (!r.relu.ok || !disque.ok) { console.error('relecture fausse :\n' + [...r.relu.ecarts, ...disque.ecarts].slice(0, 60).join('\n')); process.exit(1); }
console.log('export relu : ok');
