// Copie la STRUCTURE de la feuille de route de travail (hors dépôt) dans docs/FEUILLE-DE-ROUTE.md : règles d'en-tête, titres,
// lignes d'action (numéro, état, intitulé), « Fini quand » et « Relecture : … » ; le détail (faits, chiffres) reste hors dépôt
// (dépôt public, règle 25 de REFERENCE : aucun montant ni relevé en clair) ; montants restants masqués.
// Usage : node scripts/feuille-de-route.mjs <chemin de la feuille>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** masque tout montant ou numéro : décimal, entier suivi de €/k€/M€/euros/EUR, entier à milliers séparés, entier de 4 chiffres
 * ou plus (sauf une année 19xx/20xx), IBAN @param {string} t */
export function masquerMontants(t) {
  return String(t)
    .replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g, '[numéro]')
    .replace(/\d[\d \u00a0\u202f.]*,\d+\b/g, '[montant]')
    .replace(/\d[\d \u00a0\u202f]*(?:[.,]\d+)?\s*(?:k|M)?(?:€|euros?\b|EUR\b)/gi, '[montant]')
    .replace(/\b\d{1,3}(?:[ \u00a0\u202f]\d{3})+\b/g, '[montant]')
    .replace(/\b\d{4,}\b/g, (n) => (garde(n) ? n : '[montant]'));
}
/** numéros de formulaire fiscal (pas des montants) et années 19xx/20xx, gardés tels quels */
const FORMULAIRES = new Set(['2031', '2033', '2035', '2042', '2044', '2065', '2069', '2072', '2561', '2572', '2573', '2777', '3310', '3517', '1330', '1447']);
const garde = (/** @type {string} */ n) => FORMULAIRES.has(n) || /^(?:19|20)\d\d$/.test(n);
/** motif de montant restant après masquage (la copie est refusée s'il en reste) @param {string} t */
export const resteMontant = (t) => /\d,\d|\d\s*(?:€|euros?\b|EUR\b)/i.test(t) || (String(t).match(/\b\d{4,}\b/g) || []).some((n) => !garde(n));
/** structure seule : en-tête jusqu'au 1er titre de bloc, titres, actions, « Fini quand », « Relecture » @param {string} t */
export function structure(t) {
  const ls = String(t).split('\n');
  const debut = ls.findIndex((l) => /^## /.test(l));
  // une ligne qui finit par « Fini quand … : » garde ses sous-lignes (le critère est dans la liste qui suit)
  let suite = false;
  const garder = (/** @type {string} */ l) => {
    // sous-ligne de critère seulement : une sous-ligne « Fait / Notes / Preuve / Méthode… : » arrête la copie
    if (suite && /^\s+- (?:Faits?|Notes?|Preuves?|Méthode|Détail|État|Résultat|Mesures?|Source|Remarques?)\b/i.test(l)) { suite = false; return false; }
    if (/^\s+\S/.test(l) && suite) return true;
    suite = /Fini quand[^:]*:\s*$/.test(l.replace(/(Fini quand[^:]*:)\s*Prévu ?:.*$/i, '$1'));
    return /^#{1,4} |^\d+\. |^\s*- .*Fini quand|^Relecture ?:|^-{3,}$/.test(l);
  };
  return [...ls.slice(0, debut < 0 ? 0 : debut), ...ls.slice(debut < 0 ? 0 : debut).filter(garder)].join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = process.argv[2];
  if (!src) { console.error('usage : node scripts/feuille-de-route.mjs <feuille-de-route.md>'); process.exit(2); }
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'FEUILLE-DE-ROUTE.md');
  const txt = masquerMontants(structure(fs.readFileSync(src, 'utf8')));
  if (resteMontant(txt)) { console.error('refusé : un montant reste après masquage'); process.exit(1); }
  fs.writeFileSync(out, `<!-- copie de ${path.basename(src)}, montants masqués (scripts/feuille-de-route.mjs) ; le détail chiffré reste hors dépôt -->\n${txt}`);
  console.log(`écrit ${out}`);
}
