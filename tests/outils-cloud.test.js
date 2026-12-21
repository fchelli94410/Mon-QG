// C182 : CodeGraph et graphify dans les discussions du cloud (scripts/outils-cloud.sh, demandé par CLAUDE.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const lire = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('C182 : hors du cloud, le script ne fait rien', () => {
  const r = spawnSync('bash', ['scripts/outils-cloud.sh'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_REMOTE: '' } });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Hors du cloud : rien à faire/);
});
test('C182 : versions fixées, demandé par CLAUDE.md, cartes jamais versionnées', () => {
  const s = lire('scripts/outils-cloud.sh');
  assert.match(s, /CODEGRAPH=\d+\.\d+\.\d+ GRAPHIFY=\d+\.\d+\.\d+/);
  assert.match(lire('CLAUDE.md'), /bash scripts\/outils-cloud\.sh/);
  assert.match(lire('.gitignore'), /^\.codegraph\/\r?\ngraphify-out\//m);
});
