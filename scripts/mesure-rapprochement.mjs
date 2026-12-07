// 06/12 (V5) : mesure, sur les jeux d'essai des tests, des rapprochements relevé ↔ pièce perdus ou gagnés entre deux versions.
// Usage : node scripts/mesure-rapprochement.mjs [avant=HEAD~1] [apres=HEAD]  (dossier de travail : /tmp ou $TMPDIR)
// 1) copie des deux versions (git archive) ; 2) dans une 3e copie (« apres »), chaque appel aux règles est noté (fichier .jsonl)
// pendant les tests ; 3) chaque appel noté est rejoué dans « avant » et « apres » : paires ligne → pièce comparées.
// Aucun réseau, rien d'écrit dans le dépôt. Résultat du 06/12 : 221 appels, 146 rapprochements avant, 143 après, 3 perdus
// (refus voulus de tests/rapprochement-strict.test.js), 0 gagné. Après relecture (base claude/eager-cerf-qaktk8) : 231 appels, 161 avant,
// 156 après, 7 perdus et 2 gagnés, tous voulus par les tests (docs/MATRICE-EXIGENCES.md, V5). 2e relecture (lecteur de date unique,
// papier couvrant limité, référence réservée) : 261 appels, 178 avant, 171 après, 9 perdus et 2 gagnés, tous voulus par les tests.
// V5 fin (07/12, plus aucun « approx », a5dffa2 → V5 fin) : 435 appels, 1276 avant, 1224 après, 47 perdus (anciens « approx » ou
// rapprochements par nom devenus questions) et 2 gagnés (mensualités justifiées par leur échéance lue), tous voulus par les tests.
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [avant = 'HEAD~1', apres = 'HEAD'] = process.argv.slice(2);
const racine = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'mesure-v5-'));
const CIBLES = { 'robots/pointage.mjs': ['pointer'], 'robots/depenses.mjs': ['ventiler', 'ajouterPaypal', 'noteDeFrais'],
  'api/_banque_societe.js': ['jugerDebitsSociete'], 'api/_rien_en_trop.js': ['rienEnTrop'], 'api/_lmnp_entrees.js': ['jugerEntreesLMNP'] };
for (const [d, ref] of [['avant', avant], ['apres', apres], ['note', apres]]) {
  fs.mkdirSync(`${T}/${d}`);
  execSync(`git archive ${ref} | tar -x -C ${JSON.stringify(`${T}/${d}`)}`, { cwd: racine });
  fs.symlinkSync(path.join(racine, 'node_modules'), `${T}/${d}/node_modules`);
}
// 2) noter les appels
const enc = (k, v) => v instanceof Set ? { __set: [...v] } : v instanceof Map ? { __map: [...v] } : v instanceof RegExp ? { __re: [v.source, v.flags] } : typeof v === 'function' ? { __fn: String(v) } : v;
for (const [f, noms] of Object.entries(CIBLES)) {
  let s = fs.readFileSync(`${T}/note/${f}`, 'utf8');
  for (const n of noms) s = s.replace(`export function ${n}(`, `function __${n}(`) + `\nexport function ${n}(...a) { __note(${JSON.stringify(f)}, '${n}', a); return __${n}(...a); }\n`;
  s += `\nimport { appendFileSync as __ajoute } from 'node:fs';\nconst __enc = ${enc.toString()};\nfunction __note(f, n, a) { __ajoute(process.env.V5_NOTES, JSON.stringify({ test: String(process.argv[1] || '').split('/').pop(), f, n, a }, __enc) + '\\n'); }\n`;
  fs.writeFileSync(`${T}/note/${f}`, s);
}
const notes = `${T}/appels.jsonl`;
const env = { ...process.env, V5_NOTES: notes, TZ: 'Europe/Paris' };
const tests = fs.readdirSync(`${T}/note/tests`).filter((x) => x.endsWith('.test.js')).map((x) => `tests/${x}`);
try { execFileSync('node', ['--test', '--test-concurrency=1', ...tests], { cwd: `${T}/note`, env, stdio: 'ignore' }); } catch { /* un test rouge n'empêche pas la mesure */ }
for (const t of ['pointage', 'lmnp', 'gestion', 'perso']) try { execFileSync('node', [`tests/${t}.mjs`], { cwd: `${T}/note`, env, stdio: 'ignore' }); } catch { /* idem */ }
// 3) rejouer
const dec = (k, v) => v && typeof v === 'object' ? ('__set' in v ? new Set(v.__set) : '__map' in v ? new Map(v.__map) : '__re' in v ? new RegExp(v.__re[0], v.__re[1]) : '__fn' in v ? new Function(`return (${v.__fn})`)() : v) : v;
const paires = (n, r) => {
  const out = new Set(), lig = (l) => `${l.compte || ''}|${l.date}|${l.montant}|${l.libelle || l.nom || ''}`;
  const just = (ls) => { for (const l of ls || []) if (l && l.statut === 'justifié') out.add(`${lig(l)} => ${l.justif}`); };
  if (n === 'pointer') just(r);
  else if (n === 'jugerDebitsSociete' || n === 'ventiler') just(r.lignes || r);
  else if (n === 'ajouterPaypal') for (const l of r) out.add(JSON.stringify([l.cle, l.date, l.montant, l.statut, l.societe, l.justif]));
  else if (n === 'noteDeFrais') { if (r.rembourse) out.add(JSON.stringify(r.rembourse)); }
  else if (n === 'rienEnTrop') { for (const v of r.verdicts) if (['débit', 'PayPal', 'note de frais'].includes(v.statut) && v.preuve) out.add(`${v.nom} => ${v.statut} ${v.preuve.compte}|${v.preuve.date}|${v.preuve.montant}`); }
  else if (n === 'jugerEntreesLMNP') { for (const l of r.lignes || []) if (l.statut === 'classée') out.add(`${lig(l)} => ${l.sorte || 'classée'}`); }
  return out;
};
const st = { appels: 0, avant: 0, apres: 0, erreurs: 0 }, perdus = new Map(), gagnes = new Map();
for (const brut of fs.existsSync(notes) ? fs.readFileSync(notes, 'utf8').split('\n').filter(Boolean) : []) {
  const c = JSON.parse(brut);
  st.appels++;
  try {
    const a = paires(c.n, (await import(`${T}/avant/${c.f}`))[c.n](...JSON.parse(JSON.stringify(c.a), dec)));
    const b = paires(c.n, (await import(`${T}/apres/${c.f}`))[c.n](...JSON.parse(JSON.stringify(c.a), dec)));
    st.avant += a.size; st.apres += b.size;
    for (const x of a) if (!b.has(x)) perdus.set(c.n + x, `${c.test} ${c.n} : ${x}`);
    for (const x of b) if (!a.has(x)) gagnes.set(c.n + x, `${c.test} ${c.n} : ${x}`);
  } catch { st.erreurs++; }
}
console.log(`${avant} → ${apres} : ${st.appels} appels rejoués (${st.erreurs} en erreur), rapprochements ${st.avant} avant, ${st.apres} après`);
console.log(`perdus (${perdus.size}) :\n${[...perdus.values()].map((x) => '- ' + x).join('\n')}`);
console.log(`gagnés (${gagnes.size}) :\n${[...gagnes.values()].map((x) => '+ ' + x).join('\n')}`);
fs.rmSync(T, { recursive: true, force: true });
