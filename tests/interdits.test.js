// SEC1 (lot 3, 05/12/2026 ; spécifications techniques ST1, ST3, ST6) : les interdits sont bloqués par le code, pas par un texte.
// ST1 : aucun appel à impots.gouv, aucun envoi de mail, aucune API de paiement dans api/, robots/, scripts/. Seule exception :
//   le bouton « Envoyer » de l'appli, appuyé par Franck lui-même avec sa propre connexion Outlook (api/_direct.js envoyerReponse,
//   appelé seulement par api/journal.js) ; aucun outil de Claude ne peut l'appeler.
// ST3 : le garde-fou « avant commande » (.claude/hooks/interdits.sh) refuse un envoi sur main, une écriture Supabase directe,
//   une suppression OneDrive. ST6 : aucun mot de passe impots.gouv ou FranceConnect dans le code ou la configuration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const racine = new URL('../', import.meta.url);
const fichiers = (dir) => readdirSync(new URL(dir, racine)).flatMap((n) => {
  const p = `${dir}/${n}`;
  if (statSync(new URL(p, racine)).isDirectory()) return n === 'node_modules' ? [] : fichiers(p);
  return /\.(m?js|ya?ml|sh|json)$/.test(n) ? [p] : [];
});
const code = ['api', 'robots', 'scripts'].flatMap(fichiers).map((p) => ({ p, t: readFileSync(new URL(p, racine), 'utf8') }));

test('ST1 : aucun appel réseau vers impots.gouv (lien affiché seulement)', () => {
  const appels = code.filter(({ t }) => /(fetch|request|goto|axios\.\w+)\(\s*[`'"][^`'"]*impots\.gouv/i.test(t)).map((x) => x.p);
  assert.deepEqual(appels, []);
});

test('ST1 : aucun envoi de mail, sauf le bouton « Envoyer » de Franck (api/_direct.js), appelé seulement par api/journal.js', () => {
  const envois = code.filter(({ t }) => /\/sendMail\b|\/send[`'"]|\/send\?|\/send`/.test(t)).map((x) => x.p);
  assert.deepEqual(envois, ['api/_direct.js']);
  const d = code.find((x) => x.p === 'api/_direct.js').t;
  assert.equal((d.match(/\/send[`'"]/g) || []).length, 1, 'un seul envoi');
  assert.ok(/export async function envoyerReponse\(atServeur, atEnvoi,/.test(d), 'envoi fait avec la connexion de Franck (atEnvoi)');
  const appelants = code.filter(({ p, t }) => p !== 'api/_direct.js' && /envoyerReponse\(/.test(t)).map((x) => x.p);
  assert.deepEqual(appelants, ['api/journal.js']);
  assert.ok(!code.some(({ p, t }) => /^api\/_outils/.test(p) && /envoyerReponse|\/send\b/.test(t)), 'aucun outil de Claude n’envoie');
});

test('ST1 : aucune API de paiement', () => {
  const pay = code.filter(({ t }) => /api\.stripe\.com|api(-m)?\.paypal\.com\/v\d|gocardless|lydia-app|\/payments\b.*method:\s*['"]POST/i.test(t)).map((x) => x.p);
  assert.deepEqual(pay, []);
});

test('ST6 : aucun mot de passe impots.gouv ou FranceConnect écrit dans le code ou la configuration', () => {
  const tout = [...code, ...fichiers('config').map((p) => ({ p, t: readFileSync(new URL(p, racine), 'utf8') }))];
  const fautifs = tout.filter(({ t }) => /(impots|franceconnect|dgfip)[^\n]{0,40}(mot.de.passe|password|mdp)\s*[:=]\s*['"][^'"\s]{4,}/i.test(t)).map((x) => x.p);
  assert.deepEqual(fautifs, []);
});

test('ST3 : le garde-fou refuse l’envoi sur main, l’écriture Supabase directe, la suppression OneDrive ; laisse passer le reste', () => {
  const s = JSON.parse(readFileSync(new URL('.claude/settings.json', racine), 'utf8'));
  assert.ok(JSON.stringify(s.hooks.PreToolUse || []).includes('interdits.sh'), 'garde-fou branché avant chaque commande');
  const juge = (c) => spawnSync('bash', ['.claude/hooks/interdits.sh'], { cwd: racine, input: JSON.stringify({ tool_input: { command: c } }) }).status;
  const M = 'ma' + 'in';
  for (const c of [`git push origin HEAD:${M}`, `git push -q origin ${M}`, `git -C x push origin ${M}`, `git fetch && git push origin refs/heads/${M}`,
    'curl -X POST https://x.supabase.co/rest/v1/qg_etat -d {}', 'curl -X DELETE https://graph.microsoft.com/v1.0/me/drive/items/1']) assert.equal(juge(c), 2, c);
  for (const c of [`git fetch -q origin ${M} && git push -q origin HEAD:recette`, 'git push -u origin claude/x', 'curl https://x.supabase.co/rest/v1/qg_etat?select=*', 'npm test', `git log origin/${M}`]) assert.equal(juge(c), 0, c);
});
