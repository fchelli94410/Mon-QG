// Copie dans docs/ les deux documents de travail tenus hors dépôt (lot 70-reference, action 70), montants masqués :
// - REFERENCE.md en entier ;
// - feuille-de-route.md, STRUCTURE seule : règles d'en-tête, titres, lignes d'action (numéro, état, intitulé), « Fini quand » et
//   « Relecture : … ». Le détail (faits, chiffres) reste hors dépôt, dans des sous-lignes « - Compte rendu : … » jamais copiées
//   (dépôt public, règle 25 de REFERENCE : aucun montant ni relevé en clair).
// Usage : node scripts/feuille-de-route.mjs <dossier de travail> [--verifier]
//   sans option : écrit les deux copies, ou aucune ; --verifier : n'écrit rien, sortie 1 si une copie diffère.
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
/** ligne d'action : numéro (« 32 », « 32 bis »), puis état et intitulé */
export const ACTION = /^(\d+(?: (?:bis|ter|quater|quinquies|sexies))?)\. /;
const COMPTE_RENDU = /^\s+- Compte[- ]rendu(?![\p{L}])/iu;
/** sans les comptes rendus ni leurs sous-lignes (plus en retrait) @param {string[]} ls */
function sansComptesRendus(ls) {
  let retrait = -1;
  return ls.filter((l) => {
    const r = l.search(/\S/);
    if (r >= 0 && r <= retrait) retrait = -1;
    if (retrait >= 0) return false;
    if (!COMPTE_RENDU.test(l)) return true;
    retrait = r; return false;
  });
}
/** structure seule : en-tête jusqu'au 1er titre de bloc, titres, actions, « Fini quand », « Relecture » @param {string} t */
export function structure(t) {
  const ls = sansComptesRendus(String(t).split('\n'));
  const debut = ls.findIndex((l) => /^## /.test(l));
  // une ligne qui finit par « Fini quand … : » garde ses sous-lignes (le critère est dans la liste qui suit)
  let suite = false;
  const garder = (/** @type {string} */ l) => {
    // sous-ligne de critère seulement : une étiquette « Fait / Notes / Preuve / Méthode… : » arrête la copie ; « notes de frais : » ou
    // « preuve d'ouverture : » est un critère
    if (suite && /^\s+- (?:Faits?|Notes?|Preuves?|Méthode|Détail|État|Résultat|Mesures?|Source|Remarques?)(?: \([^)]*\)| (?:le |du |au )?\d\d\/\d\d[^:]*)? ?:/i.test(l)) { suite = false; return false; }
    if (/^\s+\S/.test(l) && suite) return true;
    suite = /Fini quand.*:\s*$/.test(l.replace(/(Fini quand[^:]*:)\s*Prévu ?:.*$/i, '$1'));
    return ACTION.test(l) || /^#{1,4} |^\s*- .*Fini quand|^Relecture ?:|^-{3,}$/.test(l);
  };
  return [...ls.slice(0, debut < 0 ? 0 : debut), ...ls.slice(debut < 0 ? 0 : debut).filter(garder)].join('\n');
}
const numeros = (/** @type {string} */ t) => String(t).split('\n').map((l) => (ACTION.exec(l) || [])[1]).filter(Boolean);
/** compte rendu resté dans ce qui serait publié : mot de suivi, étape datée, ou texte après la date réelle (« Réel : jj/mm. » finit la ligne) */
const RECIT = /Vérif\. prod|(?<!\p{L})(?:FINIE?S?|FAITE?S?|Finie?s?|Faite?s?|D[ÉE]COCHÉE|COCHÉE|AVANCEMENT|Avancement|État|Constat|REMISE EN COURS) ?:? ?(?:le |du )?\d\d\/\d\d|(?<!\p{L})(?:MANQUE|AVANCEMENT|COCHÉE|DÉCOCHÉE)(?!\p{L})|robot run|Réel ?: ?\d\d\/\d\d(?:\/\d{4})?\.?[ \t]*[^\s.]/u;
/** bloc de chaque action (sa ligne et ses sous-lignes) @param {string} t @returns {[string, string][]} */
function blocs(t) {
  /** @type {[string, string][]} */ const out = [];
  for (const l of String(t).split('\n')) {
    const m = ACTION.exec(l);
    if (m) out.push([m[1], l]);
    else if (out.length && /^\s+\S/.test(l)) out[out.length - 1][1] += `\n${l}`;
  }
  return out;
}
/** la copie est refusée si un montant reste @param {string} t @param {string} entete */
function copie(t, entete) {
  const txt = masquerMontants(t);
  if (resteMontant(txt)) throw new Error('un montant reste après masquage');
  return `<!-- ${entete} -->\n${txt}`;
}
/** copie de la feuille de route ; ancienne = copie actuelle du dépôt (aucun numéro ne doit disparaître) @param {string} t @param {string} [ancienne] */
export function copieFeuille(t, ancienne = '') {
  const inconnus = String(t).split('\n').filter((l) => /^\d+[^.\n]{0,15}\. \S/.test(l) && !ACTION.test(l)).map((l) => l.split('. ')[0]);
  if (inconnus.length) throw new Error(`feuille de route : numéro inconnu (${inconnus.join(', ')})`);
  const s = structure(t), bs = blocs(s), ns = bs.map(([n]) => n);
  if (ns.length < 50) throw new Error(`feuille de route vide ou tronquée (tronqué) : ${ns.length} actions`);
  const perdus = numeros(ancienne).filter((n) => !ns.includes(n));
  if (perdus.length) throw new Error(`feuille de route : action disparue (disparu) : ${perdus.join(', ')}`);
  const recits = bs.filter(([, b]) => RECIT.test(b)).map(([n]) => n);
  if (recits.length) throw new Error(`feuille de route : compte rendu à mettre dans une sous-ligne « - Compte rendu : … », action ${recits.join(', ')}`);
  const sans = bs.filter(([, b]) => !/^\S+(?: \S+)?\. ✅/.test(b) && !/Fini quand/.test(b)).map(([n]) => n);
  if (sans.length) throw new Error(`feuille de route : aucun « Fini quand », action ${sans.join(', ')}`);
  return copie(s, 'copie de feuille-de-route.md, montants masqués (scripts/feuille-de-route.mjs) ; comptes rendus, notes et détail chiffré restent hors dépôt ; un numéro de compte à six chiffres est masqué comme un montant');
}
/** copie de la référence, en entier @param {string} t */
export function copieReference(t) {
  for (const x of 'ABCDEFGH') if (!new RegExp(`^## ${x}\\. `, 'm').test(String(t))) throw new Error(`référence tronquée : section ${x} absente`);
  return copie(t, 'copie de REFERENCE.md, montants masqués (scripts/feuille-de-route.mjs) ; en cas de conflit avec docs/PLAN-RECONSTRUCTION.md, l’ordre écrit le plus récent de Franck gagne');
}
/** @param {string[]} args @param {string} docs @returns {number} code de sortie */
function principal(args, docs) {
  const verifier = args.includes('--verifier'), dossier = args.find((a) => !a.startsWith('--'));
  if (!dossier) { console.error('usage : node scripts/feuille-de-route.mjs <dossier de travail> [--verifier]'); return 2; }
  const lire = (/** @type {string} */ f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
  const feuille = lire(path.join(dossier, 'feuille-de-route.md')), reference = lire(path.join(dossier, 'REFERENCE.md'));
  if (feuille === null || reference === null) { console.error(`document de travail absent dans ${dossier} : ${feuille === null ? 'feuille-de-route.md' : 'REFERENCE.md'}`); return 2; }
  const fF = path.join(docs, 'FEUILLE-DE-ROUTE.md'), fR = path.join(docs, 'REFERENCE.md');
  /** @type {[string, string][]} */ let copies;
  try { copies = [[fF, copieFeuille(feuille, lire(fF) || '')], [fR, copieReference(reference)]]; } catch (e) { console.error(`refusé, rien n’est écrit : ${/** @type {Error} */ (e).message}`); return 1; }
  if (!verifier) { for (const [f, t] of copies) { fs.writeFileSync(f, t); console.log(`écrit ${f}`); } return 0; }
  let n = 0;
  for (const [f, t] of copies) {
    const a = (lire(f) || '').split('\n'), b = t.split('\n');
    // lignes de la version de travail absentes de la copie, ou l'inverse ; même contenu dans un autre ordre = 1 ligne
    const d = Math.max(b.filter((l) => !a.includes(l)).length, a.filter((l) => !b.includes(l)).length, a.join('\n') === b.join('\n') ? 0 : 1);
    if (d) console.error(`${path.basename(f)} : ${d} ligne(s) différente(s) de la version de travail`);
    n += d;
  }
  if (!n) console.log('0 différence : les deux copies du dépôt = versions de travail (hors montants, comptes rendus et notes)');
  return n ? 1 : 0;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = principal(process.argv.slice(2), process.env.QG_DOCS || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs'));
