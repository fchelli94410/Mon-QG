// Lot A77b1 (24/12/2026) : preuve que le champ « biens » ajouté aux lignes du journal LMNP ne change rien d'autre.
// Relance les fichiers de test qui appellent journalLmnp (compta/preuves/journal-lmnp.js) avec un crochet de chargement Node qui enveloppe
// la fonction en mémoire (le code n'est pas modifié), et relève pour chaque fichier l'empreinte de chaque journal rendu, sans version,
// sans empreinte et sans le champ biens des lignes, triées (l'ordre des appels ne compte pas).
//   node scripts/egalite-journal-lmnp.mjs --ecrire docs/essais/LOT-A77b1-reference.json   (sur la base, avant le code)
//   node scripts/egalite-journal-lmnp.mjs --comparer docs/essais/LOT-A77b1-reference.json (après le code)
// Refuse : un test en échec, une référence vide, des réglages d'essai différents de ceux de la référence.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXCLUS = ['tests/compta-lotA77b1.test.js'];
const MOTS = /journal-lmnp\.js|_compta_journal_lmnp|journalLmnp/;
const [mode, fichier] = process.argv.slice(2);
if (!['--ecrire', '--comparer'].includes(mode) || !fichier) { console.error('usage : --ecrire|--comparer <référence.json>'); process.exit(2); }

// réglages d'essai : ceux que tests/syntaxe.sh prépare ; leur ligne est gardée dans la référence
const syn = spawnSync('bash', ['tests/syntaxe.sh'], { cwd: RACINE, encoding: 'utf8' });
if (syn.status !== 0) { console.error('tests/syntaxe.sh en échec'); process.exit(1); }
const reglages = (syn.stdout.split('\n').find((l) => l.startsWith('réglages privés')) || '').trim();
if (!reglages) { console.error('réglages d\'essai non dits par tests/syntaxe.sh'); process.exit(1); }

const dossier = mkdtempSync(join(tmpdir(), 'egalite-lmnp-'));
const crochet = join(dossier, 'crochet.mjs'), chargeur = join(dossier, 'chargeur.mjs');
writeFileSync(chargeur, `
export async function load(url, context, suivant) {
  const r = await suivant(url, context);
  if (!url.endsWith('/compta/preuves/journal-lmnp.js')) return r;
  const src = String(r.source).replace('export function journalLmnp(e) {', 'function __journalLmnpBase(e) {');
  if (src === String(r.source)) throw new Error('egalite-journal-lmnp : journalLmnp introuvable');
  return { ...r, source: src + \`
import { appendFileSync as __ecrire } from 'node:fs';
import { createHash as __h } from 'node:crypto';
const __trie = (v) => Array.isArray(v) ? v.map(__trie) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter((k) => k !== 'biens').map((k) => [k, __trie(v[k])])) : v;
export function journalLmnp(e) {
  const r = __journalLmnpBase(e);
  const { version, empreinte, ...reste } = r && typeof r === 'object' ? r : { valeur: r };
  const j = reste.journal && typeof reste.journal === 'object' ? { ...reste, journal: (({ empreinte: _e, version: _v, ...x }) => x)(reste.journal) } : reste;
  __ecrire(process.env.EGALITE_SORTIE, __h('sha256').update(JSON.stringify(__trie(j))).digest('hex') + '\\\\n');
  return r;
}\` };
}
`);
writeFileSync(crochet, `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(chargeur).href)});\n`);

const candidats = readdirSync(join(RACINE, 'tests')).filter((f) => f.endsWith('.test.js')).map((f) => `tests/${f}`)
  .filter((f) => !EXCLUS.includes(f) && MOTS.test(readFileSync(join(RACINE, f), 'utf8'))).sort();
const releve = {};
let n = 0;
for (const f of candidats) {
  const sortie = join(dossier, `s${n++}.txt`);
  writeFileSync(sortie, '');
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(crochet).href, f], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, TZ: 'Europe/Paris', EGALITE_SORTIE: sortie }, maxBuffer: 1 << 28 });
  if (r.status !== 0) { console.error(`${f} : tests en échec (code ${r.status})\n${(r.stdout || '').split('\n').filter((l) => l.startsWith('not ok')).join('\n')}${(r.stderr || '').slice(-2000)}`); process.exit(1); }
  const empreintes = readFileSync(sortie, 'utf8').split('\n').filter(Boolean).sort();
  if (empreintes.length) releve[f] = { appels: empreintes.length, empreintes };
}
if (!Object.keys(releve).length) { console.error('référence vide : aucun appel à journalLmnp constaté'); process.exit(1); }

if (mode === '--ecrire') {
  writeFileSync(resolve(RACINE, fichier), JSON.stringify({ lot: 'A77b1', reglages, exclus: EXCLUS, fichiers: releve }, null, 1) + '\n');
  console.log(`référence écrite : ${Object.keys(releve).length} fichiers, ${Object.values(releve).reduce((s, x) => s + x.appels, 0)} appels`);
  for (const [f, x] of Object.entries(releve)) console.log(`  ${f} : ${x.appels}`);
} else {
  if (!existsSync(resolve(RACINE, fichier))) { console.error('référence absente'); process.exit(1); }
  const ref = JSON.parse(readFileSync(resolve(RACINE, fichier), 'utf8'));
  if (ref.reglages !== reglages) { console.error(`réglages d'essai différents de la référence :\n  référence : ${ref.reglages}\n  ici : ${reglages}`); process.exit(1); }
  const ecarts = [];
  for (const [f, x] of Object.entries(ref.fichiers)) {
    const ici = releve[f];
    if (!ici) { ecarts.push(`${f} : plus aucun appel`); continue; }
    if (ici.appels !== x.appels) ecarts.push(`${f} : ${ici.appels} appels au lieu de ${x.appels}`);
    else if (ici.empreintes.some((h, i) => h !== x.empreintes[i])) ecarts.push(`${f} : ${ici.empreintes.filter((h, i) => h !== x.empreintes[i]).length} journaux différents`);
  }
  if (ecarts.length) { console.error(`ÉCART avec la référence :\n${ecarts.join('\n')}`); process.exit(1); }
  console.log(`égal à la référence : ${Object.keys(ref.fichiers).length} fichiers, ${Object.values(ref.fichiers).reduce((s, x) => s + x.appels, 0)} appels`);
}
