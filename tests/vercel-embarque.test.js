// 08/12/2026 : garde-fou après la panne 500 de production (api/_mailtache.js). Vercel n'embarque un fichier
// config/*.json que s'il le voit appelé sous la forme `req('../config/x.json')`, avec `const req = createRequire(import.meta.url)`
// sur sa propre ligne (comme api/_config.js). La forme `createRequire(import.meta.url)('../config/x.json')` en une ligne
// passait les tests locaux mais faisait planter toutes les routes en ligne (« Cannot find module »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fichiersJs(dossier) {
  const sortie = [];
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) sortie.push(...fichiersJs(p));
    else if (e.name.endsWith('.js')) sortie.push(p);
  }
  return sortie;
}

test('Vercel : chaque config/*.json lu par le serveur l’est sous la forme req(\'../config/x.json\') (sinon panne 500 en ligne)', () => {
  const fautes = [];
  // 21/12/2026 (lot base 2) : aussi compta/ (lecteurs importés par le serveur) : compta/faits/fec.js avait la forme fautive
  for (const f of [...fichiersJs(path.join(RACINE, 'api')), ...fichiersJs(path.join(RACINE, 'compta'))]) {
    const rel = path.relative(RACINE, f).split(path.sep).join('/');
    fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((l, i) => {
      if (/^\s*\/\//.test(l)) return;
      if (/createRequire\([^)]*\)\s*\(/.test(l)) fautes.push(`${rel}:${i + 1} createRequire(…)(…) en une ligne`);
      const m = l.match(/(\w+)\(\s*['"](\.\.\/)+config\/[^'"]+\.json['"]\s*\)/);
      if (m && m[1] !== 'req' && m[1] !== 'import') fautes.push(`${rel}:${i + 1} lu par ${m[1]}(…) au lieu de req(…)`);
      // Lot imprimes-81-8 : seule forme admise hors req(), pour un fichier par millésime (le millésime n'est jamais écrit dans le code, T13 et
      // IND1) : readFileSync(new URL(`../config/<nom>-${m}.json`, import.meta.url), …), un seul gabarit en fin de nom. Vérifié le 28/12/2026
      // avec @vercel/nft 1.11.23 sur api/home.js, api/mcp.js, api/compta.js : config/imprimes-2026.json et mesures-2026.json embarqués (motif).
      const gabarit = /readFileSync\(new URL\(`\.\.\/config\/[a-z]+-\$\{\w+\}\.json`, import\.meta\.url\)/;
      if (/readFileSync\([^)]*config\/[^)]*\.json/.test(l) && !gabarit.test(l)) fautes.push(`${rel}:${i + 1} readFileSync d'un config/*.json`);
    });
  }
  assert.deepEqual(fautes, []);
});

test('Vercel : le gabarit admis (lot imprimes-81-8) est le seul : chemin entier, autre dossier ou deux gabarits restent refusés', () => {
  const g = /readFileSync\(new URL\(`\.\.\/config\/[a-z]+-\$\{\w+\}\.json`, import\.meta\.url\)/;
  assert.ok(g.test("JSON.parse(readFileSync(new URL(`../config/imprimes-${m}.json`, import.meta.url), 'utf8'))"));
  assert.ok(!g.test("readFileSync(new URL('../config/lmnp.json', import.meta.url))"), 'chemin entier : req() exigé');
  assert.ok(!g.test('readFileSync(new URL(`../config/${nom}.json`, import.meta.url))'), 'nom entier en gabarit : refusé');
  assert.ok(!g.test("readFileSync(path.join(dir, '../config/x.json'))"));
});

test('Vercel : le garde-fou voit bien la forme qui a cassé la production', () => {
  const mauvaise = "const X = (createRequire(import.meta.url)('../config/organisation.json').a || []);";
  assert.ok(/createRequire\([^)]*\)\s*\(/.test(mauvaise));
  assert.ok(!/createRequire\([^)]*\)\s*\(/.test('const req = createRequire(import.meta.url);'));
});
