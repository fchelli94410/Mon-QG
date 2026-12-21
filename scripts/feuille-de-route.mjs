// Copie la STRUCTURE de la feuille de route de travail (hors dépôt) dans docs/FEUILLE-DE-ROUTE.md : règles d'en-tête, titres,
// lignes d'action (numéro, état, intitulé), « Fini quand » et « Relecture : … » ; le détail (faits, chiffres) reste hors dépôt
// (dépôt public, règle 25 de REFERENCE : aucun montant ni relevé en clair) ; montants restants masqués.
// Usage : node scripts/feuille-de-route.mjs <chemin de la feuille>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** masque tout montant : décimal (1 234,56 / 12,30), ou entier suivi de €, k€, M€, % non concerné @param {string} t */
export function masquerMontants(t) {
  return String(t)
    .replace(/\d[\d \u00a0\u202f.]*,\d\d\b/g, '[montant]')
    .replace(/\d[\d \u00a0\u202f]*(?:[.,]\d+)?\s*(?:k|M)?€/g, '[montant]')
    .replace(/\b\d{1,3}(?:[ \u00a0\u202f]\d{3})+\b/g, '[montant]');
}
/** structure seule : en-tête jusqu'au 1er titre de bloc, titres, actions, « Fini quand », « Relecture » @param {string} t */
export function structure(t) {
  const ls = String(t).split('\n');
  const debut = ls.findIndex((l) => /^## /.test(l));
  return [...ls.slice(0, debut < 0 ? 0 : debut), ...ls.slice(debut < 0 ? 0 : debut).filter((l) => /^#{1,4} |^\d+\. |^\s*- .*Fini quand|^Relecture ?:|^-{3,}$/.test(l))].join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = process.argv[2];
  if (!src) { console.error('usage : node scripts/feuille-de-route.mjs <feuille-de-route.md>'); process.exit(2); }
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'FEUILLE-DE-ROUTE.md');
  fs.writeFileSync(out, `<!-- copie de ${path.basename(src)}, montants masqués (scripts/feuille-de-route.mjs) ; le détail chiffré reste hors dépôt -->\n${masquerMontants(structure(fs.readFileSync(src, 'utf8')))}`);
  console.log(`écrit ${out}`);
}
