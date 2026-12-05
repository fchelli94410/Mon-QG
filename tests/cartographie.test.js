// 04/12 (Franck : « la cartographie, l'index de tous les outils, que tu voies en un coup d'œil ce que fait l'application ») :
// la carte existait mais 87 fichiers et 3 outils n'y figuraient pas, et rien ne vérifiait qu'elle suive le code.
// Règle C11 (docs/REGLES.md) : tout fichier de code et tout outil Claude est dans la carte ou dans l'index, avec son rôle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const lire = (p) => readFileSync(join(RACINE, p), 'utf8');
const CARTE = lire('docs/CARTOGRAPHIE.md');
const INDEX = lire('docs/INDEX-FICHIERS.md');
const DOCS = `${CARTE}\n${INDEX}`;

const DOSSIERS = ['api', 'api/_coeur', 'api/auth', 'public', 'robots', 'scripts', 'pc', 'outils', 'config', '.github/workflows'];
const fichiers = DOSSIERS.flatMap((d) =>
  existsSync(join(RACINE, d)) ? readdirSync(join(RACINE, d)).map((f) => `${d}/${f}`).filter((p) => statSync(join(RACINE, p)).isFile()) : []);

const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Le nom doit être cité en entier (item.js ne compte pas pour items.js) : chemin complet, ou nom seul, ou nom d'un workflow sans .yml.
const cite = (p) => {
  const nom = basename(p);
  const formes = [p, nom, ...(p.startsWith('.github/workflows/') ? [basename(p, extname(p))] : [])];
  return formes.some((f) => new RegExp(`(^|[^\\w./-])${echapper(f)}($|[^\\w-])`).test(DOCS));
};

test('chaque fichier de code, d’écran, de robot, de configuration et de workflow est dans la carte ou l’index', () => {
  assert.ok(fichiers.length > 100, 'la liste des fichiers est lue (garde contre un test vide)');
  const absents = fichiers.filter((p) => !cite(p));
  assert.deepEqual(absents, [], `fichiers absents de docs/CARTOGRAPHIE.md et docs/INDEX-FICHIERS.md (ajouter une ligne de rôle, règle C11) : ${absents.join(', ')}`);
});

test('chaque outil Claude (MCP) est décrit dans la cartographie', () => {
  const sources = readdirSync(join(RACINE, 'api')).filter((f) => /^(_outils_.*|mcp)\.js$/.test(f));
  const outils = [...new Set(sources.flatMap((f) => [...lire(`api/${f}`).matchAll(/^\s*name:\s*'([a-z_]+)'/gm)].map((m) => m[1])))];
  assert.ok(outils.length >= 30, `les outils sont lus (${outils.length} trouvés)`);
  const absents = outils.filter((o) => !CARTE.includes(`\`${o}\``));
  assert.deepEqual(absents, [], `outils absents de la cartographie §5 : ${absents.join(', ')}`);
});

test('l’index ne parle d’aucun fichier disparu, et chaque ligne a un rôle', () => {
  const lignes = INDEX.split('\n').filter((l) => /^\| `/.test(l));
  assert.ok(lignes.length > 50, 'les lignes de l’index sont lues');
  const disparus = [];
  const sansRole = [];
  for (const l of lignes) {
    const [, chemin, role] = l.match(/^\| `([^`]+)` \| (.*) \|$/) || [];
    if (!chemin) { sansRole.push(l); continue; }
    if (!existsSync(join(RACINE, chemin))) disparus.push(chemin);
    if (!role || role.trim().length < 10) sansRole.push(chemin);
  }
  assert.deepEqual(disparus, [], `lignes d'index vers des fichiers qui n'existent plus : ${disparus.join(', ')}`);
  assert.deepEqual(sansRole, [], `lignes d'index sans rôle lisible : ${sansRole.join(', ')}`);
});

test('chaque document de docs/ est cité dans le README (point d’entrée du projet)', () => {
  const readme = lire('README.md');
  const absents = readdirSync(join(RACINE, 'docs'))
    .filter((f) => /\.(md|sql)$/.test(f))
    // documents de travail datés ou à usage unique : cités ailleurs, pas dans l'ordre de lecture
    .filter((f) => !/^(LMNP-|PROMPT-|AUDIT-)/.test(f))
    .filter((f) => !readme.includes(f));
  assert.deepEqual(absents, [], `documents absents du README : ${absents.join(', ')}`);
});

// 05/12 (cahier des charges compta, DOC1) : un document par ligne dans docs/INDEX-DOCUMENTS.md, archives comprises.
test('chaque document de docs/ et docs/archives/ est dans INDEX-DOCUMENTS, sans ligne morte, et chaque archive dit par quoi elle est remplacée', () => {
  const index = lire('docs/INDEX-DOCUMENTS.md');
  const docs = (d) => readdirSync(join(RACINE, d)).filter((f) => /\.(md|sql)$/.test(f)).map((f) => `${d}/${f}`);
  const tous = [...docs('docs'), ...(existsSync(join(RACINE, 'docs/archives')) ? docs('docs/archives') : [])];
  assert.ok(tous.length > 20, 'les documents sont lus');
  const absents = tous.filter((p) => !index.includes(`| \`${p}\` |`));
  assert.deepEqual(absents, [], `documents absents de docs/INDEX-DOCUMENTS.md : ${absents.join(', ')}`);
  const lignes = [...index.matchAll(/^\| `(docs\/[^`]+)` \|/gm)].map((m) => m[1]);
  const morts = lignes.filter((p) => !existsSync(join(RACINE, p)));
  assert.deepEqual(morts, [], `lignes vers des documents disparus : ${morts.join(', ')}`);
  const sansMention = tous.filter((p) => p.startsWith('docs/archives/') && !/remplacé par/i.test(lire(p).slice(0, 400)));
  assert.deepEqual(sansMention, [], `archives sans « remplacé par » en tête : ${sansMention.join(', ')}`);
});

test('la règle C11 est inscrite au registre et renvoie à ce test', () => {
  const regles = lire('docs/REGLES.md');
  assert.match(regles, /\| C11 \|[^\n]*Carte toujours complète[^\n]*tests\/cartographie\.test\.js/);
});
