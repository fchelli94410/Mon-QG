// Chercher un document PARTOUT avant de dire à Franck « tu ne l'as pas » (26/11/2026, après l'erreur AXA :
// la recherche avait été faite dans les seuls dossiers d'arrivée du robot, pas dans les dossiers des biens).
// Lit l'inventaire complet refait chaque nuit par le robot (pc/ranger.mjs) : tout OneDrive + Téléchargements, Bureau, pièces jointes.
// Usage : node pc/chercher.mjs "axa" "2026"            (tous les mots doivent être dans le dossier ou le nom, sans accents)
//         node pc/chercher.mjs "(red|sfr)" "2025-01"   (expressions régulières acceptées)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ONEDRIVE = process.env.ONEDRIVE_ALTEDIS || path.join(os.homedir(), 'Onedrive_FC', 'OneDrive - ALTEDIS');
const F = path.join(ONEDRIVE, '00 - Claude', 'Ranger', 'Inventaire des documents.csv');
const sa = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function chercher(mots, lignes) {
  const res = mots.map((x) => new RegExp(sa(x), 'i'));
  const vus = new Set();
  return lignes.filter((c) => {
    if (!res.every((r) => r.test(sa(`${c[1]}/${c[2]}`)))) return false;
    const k = c[2] + '|' + c[4]; if (vus.has(k)) return false; vus.add(k); return true;
  });
}
export const lireInventaire = (texte) => texte.replace(/^﻿/, '').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.slice(1, -1).split('";"'));

if (/chercher\.mjs$/.test(process.argv[1] || '')) {
  const mots = process.argv.slice(2);
  if (!mots.length) { console.log('Usage : node pc/chercher.mjs "mot1" "mot2" …'); process.exit(1); }
  const st = fs.statSync(F);
  const trouves = chercher(mots, lireInventaire(fs.readFileSync(F, 'utf8')));
  console.log(`Inventaire du ${st.mtime.toLocaleString('fr-FR')} : ${trouves.length} fichier(s)`);
  for (const c of trouves) console.log(`${c[0].padEnd(8)} ${c[1]}  |  ${c[2]}`);
}
