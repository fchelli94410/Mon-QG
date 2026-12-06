#!/usr/bin/env node
// Export complet de la compta en CSV (06/12/2026, exigence CON2) SANS Vercel, Supabase ni Notion : lit seulement des fichiers
// (la sauvegarde de nuit gardée par GitHub : qg_pieces.jsonl et qg_etat.jsonl ; les FEC ; les fichiers de décisions OneDrive).
// Usage :
//   node scripts/export-compta.mjs --sauvegarde <dossier de la sauvegarde> --sortie <dossier> \
//     [--fec fci:2025:"FEC 2025 FCI.txt"]... [--decisions gestion-2026:decisions.json]...
// Écrit ecritures-<société>-<an>.csv, pieces.csv, decisions.csv, LISEZ-MOI.txt et export-compta.pdf (06/12 : PDF texte écrit
// à la main, api/_export_pdf.js), puis les relit : relecture fausse (CSV ou structure du PDF) = code 1.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { exportComplet, fusionRegistres, PREFIXE } from '../api/_conservation.js';
import { exportPDF, verifierPDF } from '../api/_export_pdf.js';

const args = process.argv.slice(2);
const pris = (nom) => args.flatMap((a, i) => (a === nom && args[i + 1] ? [args[i + 1]] : []));
const sauvegarde = pris('--sauvegarde')[0], sortie = pris('--sortie')[0];
if (!sortie) { console.error('--sortie <dossier> manquant'); process.exit(2); }
const jsonl = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : []);
const fiches = sauvegarde ? jsonl(join(sauvegarde, 'qg_pieces.jsonl')) : [];
const etat = sauvegarde ? jsonl(join(sauvegarde, 'qg_etat.jsonl')) : [];
const registre = fusionRegistres(etat.filter((l) => String(l.cle || '').startsWith(PREFIXE)).map((l) => l.valeur));
const fec = pris('--fec').map((x) => { const [societe, an, ...f] = x.split(':'); return { societe, an: Number(an), texte: readFileSync(f.join(':'), 'utf8') }; });
const decisions = pris('--decisions').map((x) => { const [source, ...f] = x.split(':'); return { source, decisions: JSON.parse(readFileSync(f.join(':'), 'utf8')) }; });
const r = exportComplet({ fec, fiches, registre, decisions });
mkdirSync(sortie, { recursive: true });
for (const [nom, texte] of Object.entries(r.fichiers)) writeFileSync(join(sortie, nom), texte, 'utf8');
const { pdf } = exportPDF({ fec, fiches, registre, decisions });
writeFileSync(join(sortie, 'export-compta.pdf'), pdf);
const pdfRelu = verifierPDF(readFileSync(join(sortie, 'export-compta.pdf')));
if (!pdfRelu.ok) { console.error('PDF illisible :\n' + pdfRelu.ecarts.join('\n')); process.exit(1); }
console.log(Object.entries(r.attendu).map(([n, a]) => `${n} : ${a.lignes} lignes`).join('\n'));
if (!r.relu.ok) { console.error('relecture fausse :\n' + r.relu.ecarts.join('\n')); process.exit(1); }
console.log('export relu : ok');
