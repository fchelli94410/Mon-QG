// Feuille de route, action 67 : inventaire de l'existant (fichiers de code, écrans, robots, outils du connecteur), chacun avec
// son statut « gardée », « refaite » ou « abandonnée » et sa raison, dans config/inventaire.json. tests/inventaire.test.js bloque
// tout élément absent ou sans statut. Lecture seule.
// Usage : node scripts/inventaire.mjs  → compte par statut, puis ce qui reste à retirer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOSSIERS = ['api', 'compta', 'public', 'robots', 'pc', 'scripts', 'outils'];
export const FAMILLES = ['fichiers', 'ecrans', 'robots', 'outils'];
export const STATUTS = ['gardée', 'refaite', 'abandonnée'];
const CODE = /\.(js|mjs|cjs|html|css|sh|py|ps1|bat)$/;
/** fichiers des dossiers suivis qui ne sont pas du code (images, réglages, textes) */
const PAS_CODE = /\.(json|txt|png|svg|webmanifest)$/;
/** reste de la racine, hors inventaire : tests, documents, réglages (aucun code de l'appli) ; une entrée nouvelle est une faute */
export const RACINE_HORS = ['.claude', '.codegraph', '.git', '.github', '.gitignore', 'CLAUDE.md', 'README.md', 'config', 'docs', 'eslint.config.js', 'graphify-out',
  'node_modules', 'package-lock.json', 'package.json', 'reports', 'research_notes', 'skills-a-installer', 'tests', 'tsconfig.json', 'vercel.json'];

/** @param {string} racine @param {string} dir @returns {string[]} */
function lister(racine, dir) {
  return fs.readdirSync(path.join(racine, dir), { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules') return [];
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? lister(racine, p) : [p];
  });
}

/** Fichiers de code chargés à coup sûr par un fichier : import en tête (pas les import() à la demande), balises d'une page.
 * @param {string} f @param {string} texte @returns {string[]} */
export function charges(f, texte) {
  if (f.endsWith('.html')) return [...texte.matchAll(/(?:src|href)="\/?([\w./-]+\.(?:js|css))(?:\?[^"]*)?"/g)].map((m) => `public/${m[1]}`);
  if (!/\.(m?js|cjs)$/.test(f)) return [];
  return [...texte.matchAll(/^\s*(?:import|export)\b[^;'"]*?['"](\.[^'"?]+)/gm)].map((m) => path.posix.join(path.posix.dirname(f), m[1]));
}

/** Ce qui existe vraiment dans le dépôt. Les tâches Windows du PC (« pc:… ») ne se lisent pas d'ici : non comparées.
 * @param {string} racine @param {string[]} outils noms des outils définis pour le connecteur (retirés compris) */
export function existant(racine, outils) {
  const vercel = JSON.parse(fs.readFileSync(path.join(racine, 'vercel.json'), 'utf8'));
  const pages = fs.readdirSync(path.join(racine, 'public')).filter((f) => f.endsWith('.html')).map((f) => `public/${f}`);
  const adresses = vercel.rewrites.filter((/** @type {any} */ r) => /\.html$/.test(r.destination)).map((/** @type {any} */ r) => r.source);
  const tous = DOSSIERS.flatMap((d) => lister(racine, d));
  return {
    inconnus: [...fs.readdirSync(racine).filter((x) => !DOSSIERS.includes(x) && !RACINE_HORS.includes(x)), ...tous.filter((f) => !CODE.test(f) && !PAS_CODE.test(f))].sort(),
    fichiers: tous.filter((f) => CODE.test(f)).sort(),
    ecrans: [...pages, ...adresses].sort(),
    robots: [...lister(racine, '.github/workflows'), ...vercel.crons.map((/** @type {any} */ c) => `vercel:${c.path}`)].sort(),
    outils: [...outils].sort()
  };
}

/** Le robot part-il encore tout seul ? (toute autre façon que le lancement à la main) @param {string} yml */
export function partSeul(yml) {
  const m = /^on:[ \t]*(.*)\n((?:[ \t]+.*\n|[ \t]*#.*\n|\n)*)/m.exec(`${yml}\n`);
  if (!m) return true;
  if (m[1].replace(/#.*/, '').trim()) return m[1].replace(/#.*/, '').trim() !== 'workflow_dispatch';
  const cles = m[2].split('\n').map((l) => /^( +)["']?([a-z_]+)["']?\s*:/.exec(l)).filter(Boolean).map((x) => /** @type {RegExpExecArray} */ (x));
  const bord = Math.min(...cles.map((c) => c[1].length));
  const declencheurs = cles.filter((c) => c[1].length === bord).map((c) => c[2]);
  return !declencheurs.length || declencheurs.some((d) => d !== 'workflow_dispatch');
}

/** Toutes les fautes de l'inventaire (liste vide = bon).
 * @param {any} inv config/inventaire.json @param {Record<string, string[]>} reel existant()
 * @param {{ actions: Set<string>, outilsOfferts: string[], lire: (f: string) => string }} o */
export function fautes(inv, reel, o) {
  /** @type {string[]} */ const f = [];
  const raisons = inv.raisons || {}, attente = inv.retraitEnAttente || {};
  for (const [cle, r] of Object.entries(raisons)) {
    if (!STATUTS.includes(r.statut)) f.push(`raison « ${cle} » : statut « ${r.statut} » inconnu`);
    if (!r.raison || r.raison.trim().length < 15) f.push(`raison « ${cle} » : raison absente ou trop courte`);
    if (r.statut === 'refaite' && !o.actions.has(String(r.action))) f.push(`raison « ${cle} » : « refaite » sans action de la feuille de route (${r.action})`);
  }
  for (const x of reel.inconnus || []) f.push(`« ${x} » : ni un dossier suivi, ni une entrée connue (DOSSIERS, RACINE_HORS ou extensions de scripts/inventaire.mjs)`);
  const statut = (/** @type {string} */ x) => (raisons[(inv.fichiers || {})[x]] || {}).statut;
  for (const x of reel.fichiers) {
    if (statut(x) !== 'gardée') continue;
    for (const c of charges(x, o.lire(x))) if (['refaite', 'abandonnée'].includes(statut(c))) f.push(`fichiers : « ${c} » est « ${statut(c)} » mais « ${x} », gardé, le charge`);
  }
  for (const [x, cle] of Object.entries(inv.ecrans || {})) if (x.startsWith('public/') && (inv.fichiers || {})[x] !== cle) f.push(`ecrans : « ${x} » n'a pas la même raison que son fichier`);
  const vus = new Set();
  for (const fam of FAMILLES) {
    const liste = inv[fam] || {}, la = new Set(reel[fam]);
    for (const x of reel[fam]) if (!Object.hasOwn(liste, x)) f.push(`${fam} : « ${x} » absent de config/inventaire.json : ajouter une ligne "${x}": "<clé de raisons>"`);
    for (const [x, cle] of Object.entries(liste)) {
      const r = Object.hasOwn(raisons, cle) ? raisons[cle] : null;
      vus.add(cle);
      if (!r) { f.push(`${fam} : « ${x} » : raison « ${cle} » inconnue (pas de statut)`); continue; }
      if (x.startsWith('pc:')) continue; // tâche Windows : invisible depuis le dépôt
      const present = la.has(x), enAttente = Object.hasOwn(attente, x);
      if (r.statut !== 'abandonnée') {
        if (!present) f.push(`${fam} : « ${x} » est « ${r.statut} » mais n'existe plus`);
        if (fam === 'outils' && present && !o.outilsOfferts.includes(x)) f.push(`outils : « ${x} » est « ${r.statut} » mais n'est plus proposé par le connecteur`);
        if (enAttente) f.push(`${fam} : « ${x} » attend un retrait mais son statut est « ${r.statut} »`);
        continue;
      }
      if (fam === 'outils') { // un outil abandonné n'est plus proposé par le connecteur
        if (o.outilsOfferts.includes(x)) f.push(`outils : « ${x} » est « abandonnée » mais encore proposé par le connecteur`);
        continue;
      }
      if (present && !enAttente) f.push(`${fam} : « ${x} » est « abandonnée » mais existe encore, sans retrait en attente`);
      if (!present && enAttente) f.push(`${fam} : « ${x} » est retiré : enlever sa ligne de retraitEnAttente`);
      if (present && fam === 'robots' && (x.startsWith('vercel:') || partSeul(o.lire(x)))) f.push(`robots : « ${x} » est « abandonnée » mais part encore tout seul`);
    }
  }
  for (const cle of Object.keys(raisons)) if (!vus.has(cle)) f.push(`raison « ${cle} » : aucun élément ne la porte`);
  for (const [x, quand] of Object.entries(attente)) {
    if (!FAMILLES.some((fam) => Object.hasOwn(inv[fam] || {}, x))) f.push(`retraitEnAttente : « ${x} » n'est dans aucune liste`);
    if (!String(quand).trim()) f.push(`retraitEnAttente : « ${x} » sans condition de retrait`);
  }
  return f;
}

/** Nombre d'éléments par famille et par statut. @param {any} inv */
export function compter(inv) {
  return Object.fromEntries(FAMILLES.map((fam) => [fam, Object.fromEntries(STATUTS.map((s) => [s, Object.values(inv[fam]).filter((c) => inv.raisons[c].statut === s).length]))]));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inv = JSON.parse(fs.readFileSync(new URL('../config/inventaire.json', import.meta.url), 'utf8'));
  console.table(compter(inv));
  for (const [x, quand] of Object.entries(inv.retraitEnAttente)) console.log(`à retirer : ${x} (${quand})`);
}
