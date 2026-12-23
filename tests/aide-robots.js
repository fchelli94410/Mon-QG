// Joue pour de vrai (bash -e) une étape d'un robot GitHub, avec un faux Mon QG ; sorti de tests/reprise-robots.test.js le 22/12/2026
// (lot journaux-filtre-2), servi aussi par tests/journaux-publics-robots.test.js.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RACINE = new URL('../', import.meta.url).pathname;
export const yml = (/** @type {string} */ f) => readFileSync(`${RACINE}.github/workflows/${f}.yml`, 'utf8');

/** Joue une étape avec de faux curl, sleep et date. `reponses` : une ligne « code HTTP, sortie de curl, corps » par appel à Mon QG (la
 * dernière est répétée). @param {string} robot @param {string} nom @param {{ reponses?: [number, number, string][], copie?: boolean, sans?: string[], outils?: Record<string, string>, env?: Record<string, string>, evenement?: any, fichiers?: Record<string, string>, garderCorps?: string }} o
 * `evenement` : le fichier de lancement lu par $GITHUB_EVENT_PATH (jamais celui de la recette) ; `fichiers` : posés à côté de l'étape ; `garderCorps` : chemin où garder le corps du dernier envoi */
export function jouer(robot, nom, { reponses = [[200, 0, '{"ok":true}']], copie = true, sans = [], outils = {}, env = {}, evenement = {}, fichiers = {}, garderCorps = '' } = {}) {
  const y = yml(robot), i = y.indexOf('- name: ' + nom); assert.ok(i > 0, nom);
  const bloc = y.slice(i), lignes = bloc.slice(bloc.indexOf('run: |\n') + 7).split('\n');
  const fin = lignes.findIndex((l) => l && !l.startsWith('          '));
  const script = lignes.slice(0, fin < 0 ? undefined : fin).map((l) => l.slice(10)).join('\n').replace(/\$\{\{[^}]*\}\}/g, 'valeur');
  const d = mkdtempSync(join(tmpdir(), 'reprise-')); mkdirSync(join(d, 'bin')); mkdirSync(join(d, 'scripts'));
  if (copie) for (const f of ['lire-qg.sh', 'public.sh', 'public.jq']) if (!sans.includes(f)) cpSync(`${RACINE}scripts/${f}`, join(d, 'scripts', f));
  writeFileSync(join(d, 'evenement.json'), JSON.stringify(evenement));
  for (const [n, c] of Object.entries(fichiers)) writeFileSync(join(d, n), c);
  reponses.forEach(([c, s, t], n) => writeFileSync(join(d, `r${n + 1}`), `${c}\n${s}\n${t}`));
  const outil = (/** @type {string} */ n, /** @type {string} */ c) => { writeFileSync(join(d, 'bin', n), '#!/usr/bin/env bash\n' + c); chmodSync(join(d, 'bin', n), 0o755); };
  outil('sleep', ':\n'); for (const [n, c] of Object.entries(outils)) outil(n, c + '\n');
  outil('curl', `F=''; P=("$@"); for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; case "\${P[$k]}" in @*) [ -z '${garderCorps}' ] || cat "\${P[$k]#@}" > '${garderCorps}';; esac; done
sortir() { if [ -n "$F" ]; then echo -n "$1" > "$F"; echo -n "$2"; else echo -n "$1"; fi; }
case "$*" in *"https://jeton"*) sortir '{"value":"jeton-valable"}' 200; exit 0;; esac
echo "$*" >> ${d}/vus; N=$(grep -c . ${d}/vus); [ -f ${d}/r$N ] || N=${reponses.length}
C=$(sed -n 1p ${d}/r$N); S=$(sed -n 2p ${d}/r$N); sortir "$(tail -n +3 ${d}/r$N)" "$C"; exit "$S"\n`);
  const r = spawnSync('bash', ['-e', '-c', script], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: `${d}/bin:${process.env.PATH}`, LIRE_PAUSE: '0', GITHUB_EVENT_PATH: join(d, 'evenement.json'), GITHUB_OUTPUT: join(d, 'sortie'), RUNNER_TEMP: d, ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', LIEN: 'lien', ROBOT: 'Robot', ...env } });
  const lu = (/** @type {string} */ f) => { try { return readFileSync(join(d, f), 'utf8'); } catch { return ''; } };
  return { code: r.status, texte: r.stdout + r.stderr, sortie: lu('sortie').trim(), vus: lu('vus').split('\n').filter(Boolean) };
}
