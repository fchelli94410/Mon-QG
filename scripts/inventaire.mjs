// Feuille de route, action 67 : inventaire de l'existant (fichiers de code, écrans, robots, outils du connecteur), chacun avec
// son statut « gardée », « refaite » ou « abandonnée » et sa raison, dans config/inventaire.json. tests/inventaire.test.js bloque
// tout élément absent ou sans statut, et tout fichier gardé qui en charge un autre promis au retrait. Lecture seule.
// Usage : node scripts/inventaire.mjs  → compte par statut, puis ce qui reste à retirer.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const DOSSIERS = ['api', 'compta', 'public', 'robots', 'pc', 'scripts', 'outils', 'supabase'];
export const FAMILLES = ['fichiers', 'ecrans', 'robots', 'outils'];
export const STATUTS = ['gardée', 'refaite', 'abandonnée'];
const CODE = /\.(js|mjs|cjs|html|css|sh|py|ps1|bat|ts)$/;
/** fichiers des dossiers suivis qui ne sont pas du code (images, réglages, textes) */
const PAS_CODE = /\.(json|txt|png|svg|webmanifest|toml)$/;
/** reste de la racine, hors inventaire : tests, documents, réglages (aucun code de l'appli) ; une entrée nouvelle est une faute */
export const RACINE_HORS = ['.claude', '.github', '.gitignore', 'CLAUDE.md', 'README.md', 'config', 'docs', 'eslint.config.js', 'package-lock.json',
  'package.json', 'reports', 'research_notes', 'skills-a-installer', 'tests', 'tsconfig.json', 'vercel.json'];

/** Fichiers du dépôt vus par git : ni les fichiers ignorés ni les restes d'un essai local ne comptent.
 * @param {string} racine @param {boolean} nouveaux compter aussi les fichiers pas encore ajoutés @returns {string[]} */
function lister(racine, nouveaux) {
  return execFileSync('git', ['ls-files', '-z', '-c', ...(nouveaux ? ['-o', '--exclude-standard'] : [])], { cwd: racine, encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\0').filter((f) => f && fs.existsSync(path.join(racine, f)));
}

const SCRIPT = /\.(m?js|cjs|ts)$/, LANCEUR = /\.(ya?ml|sh|bat|ps1|py)$/;
const uniques = (/** @type {string[]} */ l) => [...new Set(l)];

/** Fichiers qu'un fichier charge : `direct` (il casse dès leur retrait) et `demande` (import() au moment de s'en servir).
 * Lu dans le texte, tous les appels d'une ligne compris ; un chemin cité en commentaire peut compter en trop, jamais en moins.
 * @param {string} f @param {string} texte @returns {{ direct: string[], demande: string[] }} */
export function charges(f, texte) {
  const depuis = (/** @type {string} */ c) => path.posix.normalize(c.startsWith('/') ? `public${c}` : `${path.posix.dirname(f)}/${c}`);
  const trouver = (/** @type {RegExp} */ re) => [...texte.matchAll(re)].map((m) => m[1]);
  /** @type {string[]} */ const direct = [], /** @type {string[]} */ demande = [];
  if (SCRIPT.test(f) || f.endsWith('.html')) {
    direct.push(...trouver(/\b(?:from|import)\s*['"`](\.{0,2}\/[^'"`?]+)/g).map(depuis), ...trouver(/(?:\breq(?:uire)?|\)|\bnew URL)\(\s*['"`](\.{1,2}\/[^'"`?]+)/g).map(depuis));
    demande.push(...trouver(/\bimport\(\s*(?:\/\*.*?\*\/\s*)?['"`](\.{0,2}\/[^'"`?]+)/g).map(depuis));
  }
  // page ou script d'écran : balise, script ajouté à la volée, travailleur
  if (f.startsWith('public/')) direct.push(...trouver(/['"`]([\w./-]+\.(?:js|css))(?:\?[^'"`]*)?['"`]/g).map(depuis).filter((c) => !demande.includes(c)));
  if (LANCEUR.test(f)) { // robot ou script : fichiers du dépôt qu'il lance (lignes de commentaire à part)
    const lignes = texte.split('\n').filter((l) => !/^\s*(#|::|rem\b)/i.test(l)).join('\n').replaceAll('\\', '/');
    direct.push(...[...lignes.matchAll(new RegExp(`(?:^|[\\s"'=:/])((?:${DOSSIERS.join('|')})/[\\w./-]+\\.(?:m?js|cjs|sh|py|ps1))`, 'gm'))].map((m) => m[1]));
    // nom seul (« node ohm.mjs ») : à côté du lanceur, ou dans le dossier où il se place
    const places = [path.posix.dirname(f), ...[...lignes.matchAll(/(?:working-directory:|\bcd)\s+["']?(?:\.\/)?([\w-]+(?:\/[\w-]+)*)/g)].map((m) => m[1])];
    for (const m of lignes.matchAll(/(?:^|[\s"'%=])(?:%~dp0|\.\/)?([\w-]+\.(?:m?js|cjs|sh|py|ps1))\b/gm)) direct.push(...places.map((d) => `${d}/${m[1]}`));
  }
  return { direct: uniques(direct), demande: uniques(demande).filter((c) => !direct.includes(c)) };
}

/** Un import() dont le chemin est calculé ne se contrôle pas : refusé. @param {string} f @param {string} texte */
export const chargeInconnue = (f, texte) => SCRIPT.test(f)
  && /\bimport\(\s*(?!\s*(?:\/\*.*?\*\/\s*)?(?:'|"|`[^`$]*`|\)))/.test(texte.replace(/^\s*(?:\/\/|\*|\/\*).*$|\s\/\/.*$/gm, ''));

/** Ce qui existe vraiment dans le dépôt. Les tâches Windows du PC (« pc:… ») ne se lisent pas d'ici : non comparées.
 * @param {string} racine @param {string[]} outils noms des outils définis pour le connecteur (retirés compris) */
export function existant(racine, outils) {
  const vercel = JSON.parse(fs.readFileSync(path.join(racine, 'vercel.json'), 'utf8'));
  const adresses = vercel.rewrites.filter((/** @type {any} */ r) => /\.html$/.test(r.destination)).map((/** @type {any} */ r) => r.source);
  const suivis = lister(racine, false), dossier = (/** @type {string} */ f) => f.split('/')[0];
  const tous = lister(racine, true).filter((f) => DOSSIERS.includes(dossier(f)) && f.includes('/'));
  return {
    inconnus: [...uniques(suivis.map(dossier)).filter((x) => !DOSSIERS.includes(x) && !RACINE_HORS.includes(x)), ...tous.filter((f) => !CODE.test(f) && !PAS_CODE.test(f))].sort(),
    fichiers: tous.filter((f) => CODE.test(f)).sort(),
    ecrans: [...tous.filter((f) => /^public\/[^/]+\.html$/.test(f)), ...adresses].sort(),
    robots: [...suivis.filter((f) => f.startsWith('.github/workflows/')), ...(vercel.crons || []).map((/** @type {any} */ c) => `vercel:${c.path}`), ...Object.keys(vercel.schedules || {}).map((n) => `vercel:${n}`)].sort(),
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

/** Fichier neuf d'un dossier qui a sa raison (inv.dossiers) : il la prend, sauf ligne à son nom.
 * @param {any} inv @param {string[]} fichiers fichiers existants */
export function completer(inv, fichiers) {
  const regle = (/** @type {string} */ f) => Object.entries(inv.dossiers || {}).find(([d]) => d.endsWith('/') && f.startsWith(d));
  const neufs = fichiers.filter((f) => !Object.hasOwn(inv.fichiers || {}, f)).flatMap((f) => { const r = regle(f); return r ? [[f, r[1]]] : []; });
  return { ...inv, fichiers: { ...inv.fichiers, ...Object.fromEntries(neufs) } };
}

/** Toutes les fautes de l'inventaire (liste vide = bon).
 * @param {any} inv config/inventaire.json @param {Record<string, string[]>} reel existant()
 * @param {{ actions: Set<string>, outilsOfferts: string[], lire: (f: string) => string }} o */
export function fautes(inv, reel, o) {
  inv = completer(inv, reel.fichiers);
  /** @type {string[]} */ const f = [];
  const raisons = inv.raisons || {}, attente = inv.retraitEnAttente || {};
  for (const [cle, r] of Object.entries(raisons)) {
    if (!STATUTS.includes(r.statut)) f.push(`raison « ${cle} » : statut « ${r.statut} » inconnu`);
    if (!r.raison || r.raison.trim().length < 15) f.push(`raison « ${cle} » : raison absente ou trop courte`);
    if (r.statut === 'refaite' && !o.actions.has(String(r.action))) f.push(`raison « ${cle} » : « refaite » sans action de la feuille de route (${r.action})`);
  }
  for (const x of reel.inconnus || []) f.push(`« ${x} » : ni un dossier suivi, ni une entrée connue (DOSSIERS, RACINE_HORS ou extensions de scripts/inventaire.mjs)`);
  const statut = (/** @type {string} */ x) => (raisons[(inv.fichiers || {})[x] || (inv.robots || {})[x]] || {}).statut;
  const promis = (/** @type {string} */ c) => ['refaite', 'abandonnée'].includes(statut(c)), liens = inv.liensACouper || {}, liensVus = new Set();
  for (const x of [...reel.fichiers, ...reel.robots.filter((r) => r.startsWith('.github/'))]) {
    if (statut(x) !== 'gardée') continue;
    const texte = o.lire(x), { direct, demande } = charges(x, texte);
    if (chargeInconnue(x, texte)) f.push(`fichiers : « ${x} » charge un fichier dont le nom est calculé : écrire le chemin en entier`);
    for (const c of direct.filter(promis)) f.push(`fichiers : « ${c} » est « ${statut(c)} » mais « ${x} », gardé, le charge`);
    for (const c of demande.filter(promis)) {
      const l = `${x} → ${c}`;
      liensVus.add(l);
      if (String(liens[l] || '').trim().length < 15) f.push(`liensACouper : « ${l} » : « ${c} » est « ${statut(c)} » mais chargé à la demande par un fichier gardé : écrire ce qu'il faut faire avant son retrait`);
    }
  }
  for (const l of Object.keys(liens)) if (!liensVus.has(l)) f.push(`liensACouper : « ${l} » n'existe plus : enlever sa ligne`);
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
