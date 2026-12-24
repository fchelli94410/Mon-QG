#!/usr/bin/env node
// Lot essais-branche (24/12/2026) : bilan de « npm test » joué sans la clé (.github/workflows/essais-branche.yml).
// Lit la sortie TAP de node --test et nomme chaque essai non joué avec sa raison ; rouge si un essai échoue ou est annulé, si un fichier ne joue
// aucun essai, si la sortie est coupée, ou si la liste des sautés n'a pas le nombre annoncé par node.
// Un essai réussi qui réduit son contrôle le dit par t.diagnostic('… sautée : … absente sur ce poste') : la ligne est recopiée ici.
// Usage : node scripts/essais-branche.mjs <fichier de sortie> <code de sortie de npm test>
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const COMPTES = ['tests', 'suites', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
const RESUME = new RegExp(`^${COMPTES.map((k) => `# ${k} (\\d+)\\n`).join('')}# duration_ms `, 'gm');
const NON_FAIT = /(?:saut[ée]e?s?|non (?:cherch|fait)[ée]?e?s?)(?!\p{L}).*(?:absente?s?|introuvable)/iu;

/** Lignes de résultat, à toute profondeur ; le détail d'un essai (entre « --- » et « ... ») n'est jamais pris pour un résultat.
 * @param {string} tap @returns {{ ok: boolean, nom: string, marque: string, raison: string, type: string }[]} */
export function resultats(tap) {
  const r = /** @type {ReturnType<typeof resultats>} */ ([]);
  const clair = (/** @type {string} */ t) => t.replace(/\\([\\#])/g, '$1').replaceAll('##[', '#[').trim();
  let detail = '';
  for (const l of tap.split('\n')) {
    if (detail) {
      if (l === detail + '...') detail = '';
      else if (l.startsWith(detail + "type: '")) r[r.length - 1].type = l.slice(detail.length + 7, -1);
      continue;
    }
    if (r.length && /^ +---$/.test(l)) { detail = l.slice(0, -3); continue; }
    const m = /^ *(not )?ok \d+ - (.*)$/.exec(l);
    if (!m) continue;
    const d = /(?<!\\)# (SKIP|TODO)\b(.*)$/.exec(m[2]);
    r.push({ ok: !m[1], nom: clair(d ? m[2].slice(0, d.index) : m[2]), marque: d ? d[1] : '', raison: d ? clair(d[2]) : '', type: '' });
  }
  return r;
}

/** @param {string} tap sortie de npm test @param {number} code son code de sortie @returns {{ refus: string[], lignes: string[] }} refus vide = vert */
export function bilan(tap, code) {
  const resume = [...tap.matchAll(RESUME)].pop(), refus = /** @type {string[]} */ ([]), lignes = /** @type {string[]} */ ([]);
  const liste = (/** @type {string} */ titre, /** @type {string[]} */ noms) => { if (noms.length) lignes.push(`${titre} : ${noms.length}`, ...noms.map((n) => `  - ${n}`)); };
  if (!resume) return { refus: [code ? 'essais pas joués ou coupés avant la fin : la cause est plus haut (syntaxe, eslint, tsc ou arrêt)' : 'résultat illisible ou coupé : pas compté comme réussi'], lignes };
  const c = Object.fromEntries(COMPTES.map((k, i) => [k, Number(resume[i + 1])])), tous = resultats(tap.slice(0, resume.index));
  const sautes = tous.filter((x) => x.marque === 'SKIP'), aFaire = tous.filter((x) => x.marque === 'TODO');
  const rates = tous.filter((x) => !x.ok && !x.marque), vides = tous.filter((x) => x.ok && !x.marque && /^\S+\.test\.js$/.test(x.nom));
  const raisons = Map.groupBy(sautes, (x) => x.raison || 'sans raison écrite');
  for (const [raison, l] of [...raisons].sort((a, b) => b[1].length - a[1].length)) liste(`Pas joués ici, ${raison}`, l.map((x) => (x.type === 'suite' ? `${x.nom} (groupe entier)` : x.nom)));
  liste('Contrôles réduits dans un essai réussi ou un programme', [...new Set(tap.split('\n').filter((l) => !/^ *(?:# Subtest: |(?:not )?ok \d+ - )/.test(l) && NON_FAIT.test(l)).map((l) => l.replace(/^[\s#]+/, '')))]);
  liste('Marqués « à faire »', aFaire.map((x) => x.nom));
  if (raisons.has('sans raison écrite') || aFaire.length) lignes.push('::warning::Des essais sont sautés sans raison écrite ou marqués « à faire » : noms dans le bilan.');
  liste('En échec', rates.map((x) => x.nom));
  liste('Fichiers sans aucun essai joué', vides.map((x) => x.nom));
  if (!c.tests) refus.push('aucun essai joué');
  if (c.fail) refus.push(`${c.fail} essai(s) en échec`);
  if (c.cancelled) refus.push(`${c.cancelled} essai(s) annulé(s)`);
  if (vides.length) refus.push(`${vides.length} fichier(s) sans aucun essai joué`);
  const nommes = sautes.filter((x) => x.type === 'test').length;
  if (nommes !== c.skipped) refus.push(`liste des sautés incomplète : ${c.skipped} annoncés, ${nommes} nommés`);
  if (code && !refus.length) refus.push(`essais réussis, mais un programme joué après eux a échoué (code ${code}), détail plus haut`);
  lignes.push(`${c.pass} essais réussis, ${c.fail + c.cancelled} en échec, ${c.skipped} pas joués ici. La recette joue ceux qui demandent la clé ou un navigateur. Un essai qui réduit son contrôle sans le dire n'est pas vu ici.`);
  return { refus, lignes };
}

const lance = () => { try { return realpathSync(process.argv[1] || '') === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (lance()) {
  const code = Number(process.argv[3] || NaN);
  const { refus, lignes } = Number.isInteger(code) ? bilan(readFileSync(process.argv[2], 'utf8'), code) : { refus: ['code de sortie des essais absent'], lignes: [] };
  console.log(['', '===== Bilan des essais de la branche =====', ...lignes, ...refus.map((r) => `::error::${r}`)].join('\n'));
  process.exitCode = refus.length ? 1 : 0;
}
