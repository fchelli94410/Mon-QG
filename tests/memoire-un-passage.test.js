// Lot memoire-nuit-1 (C197, 23/12/2026) : la Mémoire totale passe une fois par jour. Les étapes du vrai fichier sont lancées
// avec un faux serveur : rappels, paquets d'attentes, délai du job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RACINE = new URL('../', import.meta.url).pathname;
const lire = (/** @type {string} */ f) => fs.readFileSync(path.join(RACINE, f), 'utf8').replace(/\r\n/g, '\n');
const Y = lire('.github/workflows/memoire.yml');
const synchro = Y.slice(Y.indexOf('  synchro:'), Y.indexOf('  ecran-t6:')), t6 = Y.slice(Y.indexOf('  ecran-t6:'));
/** Commandes d'une étape. @param {string} nom */
const etape = (nom) => {
  const bloc = Y.slice(Y.indexOf(`- name: ${nom}`)), corps = bloc.slice(bloc.indexOf('run: |\n') + 7).split('\n'), fin = corps.findIndex((l) => l.trim() && !l.startsWith('          '));
  return corps.slice(0, fin < 0 ? undefined : fin).map((l) => l.slice(10)).join('\n');
};
/** Lance une étape ; `reponses` : une par appel (null = pas de réponse), la dernière se répète. @param {string} nom @param {any[]} reponses */
function lancer(nom, reponses) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'memoire-')); fs.mkdirSync(path.join(d, 'scripts')); fs.mkdirSync(path.join(d, 'bin'));
  for (const f of ['public.sh', 'public.jq']) fs.copyFileSync(path.join(RACINE, 'scripts', f), path.join(d, 'scripts', f));
  reponses.forEach((r, i) => fs.writeFileSync(path.join(d, `r${i + 1}`), r === null ? '' : JSON.stringify(r)));
  fs.writeFileSync(path.join(d, 'scripts/lire-qg.sh'), `n=$(($(cat ${d}/n 2>/dev/null || echo 0) + 1)); echo $n > ${d}/n; f=${d}/r$n; [ -f "$f" ] || f=${d}/r${reponses.length}; [ -s "$f" ] || exit 1; cat "$f"\n`);
  fs.writeFileSync(path.join(d, 'bin/sleep'), '#!/bin/sh\n', { mode: 0o755 });
  fs.writeFileSync(path.join(d, 'bin/date'), '#!/bin/sh\necho 19\n', { mode: 0o755 }); // l'heure du départ : aucune étape ne se saute à cette heure
  const r = spawnSync('bash', ['-e', '-c', etape(nom)], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: path.join(d, 'bin') + ':' + process.env.PATH } });
  const appels = Number(fs.existsSync(path.join(d, 'n')) ? fs.readFileSync(path.join(d, 'n'), 'utf8') : 0); fs.rmSync(d, { recursive: true, force: true });
  return { appels, code: r.status, sortie: r.stdout + r.stderr };
}
const MEM = 'Mettre la mémoire à jour', ATT = 'Fermer les attentes réglées';

test('C197 : un seul départ par jour, le soir, le même qu’en config ; T6 suit la mémoire dans le même passage', () => {
  const robots = JSON.parse(lire('config/organisation.json')).robots;
  assert.deepEqual([...Y.matchAll(/^\s*- cron: '([^']+)'/gm)].map((m) => m[1]), [robots['memoire.yml']]);
  const [min, heure, ...reste] = robots['memoire.yml'].split(' ');
  assert.match(min, /^\d+$/); assert.deepEqual(reste, ['*', '*', '*']);
  // au moins 2 h avant minuit à Paris l'été (UTC + 2), et après 9 h : les alertes « À toi de faire » partent même en retard
  assert.ok(Number(heure) + 2 <= 21 && Number(heure) + 1 >= 9, heure);
  assert.equal(robots._memoire_t6, undefined);
  assert.doesNotMatch(Y, /event\.schedule ==|event\.schedule !=/, 'plus de second départ à distinguer');
  assert.match(t6, /needs: synchro/); assert.match(t6, /^ {4}if: always\(\)/m);
  assert.match(t6, /^ {4}continue-on-error: true/m, 'T6 coupé ou raté ne change pas l’état de la mémoire');
});

test('C197 : 6 rappels au plus, arrêt dès que tout est à jour, retard restant dit', () => {
  assert.deepEqual([lancer(MEM, [{ ok: true }]).appels, lancer(MEM, [{ ok: true, suite: true }, { ok: true, suite: true }, { ok: true, suite: true }, { ok: true, suite: true }, { ok: true }]).appels], [1, 5]);
  const long = lancer(MEM, [{ ok: true, suite: true }]);
  assert.deepEqual([long.appels, long.code], [6, 0]); assert.match(long.sortie, /::warning::mémoire : encore du retard/);
  assert.doesNotMatch(lancer(MEM, [{ ok: true }]).sortie, /::warning::/);
  assert.equal(lancer(MEM, [null, { ok: true }]).code, 0, 'planté puis bon');
  const rate = lancer(MEM, [{ ok: true, suite: true }, null]);
  assert.deepEqual([rate.appels, rate.code], [6, 1], 'planté sans vraie mise à jour après = rouge');
});

test('C197 : toutes les attentes ouvertes sont vues le même soir, par paquets', () => {
  assert.equal(lancer(ATT, [{ vues: 12, ouvertes: 30 }, { vues: 12, ouvertes: 30 }, { vues: 6, ouvertes: 30 }]).appels, 3);
  assert.equal(lancer(ATT, [{ vues: 12, ouvertes: 30, fermees: ['a'] }, { vues: 12, ouvertes: 20 }, { vues: 12, ouvertes: 14 }]).appels, 3, 'nombre figé au premier appel : des attentes se ferment en route');
  assert.equal(lancer(ATT, [{ vues: 5, ouvertes: 8 }, { vues: 3, ouvertes: 8 }]).appels, 2, 'paquet coupé faute de temps');
  for (const seul of [{ vues: 0, ouvertes: 0 }, { vues: 12 }, { vues: 12, ouvertes: 'x' }]) { const r = lancer(ATT, [seul]); assert.deepEqual([r.appels, r.code], [1, 0], JSON.stringify(seul)); }
  const trop = lancer(ATT, [{ vues: 12, ouvertes: 200 }]);
  assert.deepEqual([trop.appels, trop.code], [8, 0]); assert.match(trop.sortie, /::warning::attentes : 104 pas vues/);
  const bloque = lancer(ATT, [{ vues: 12, ouvertes: 30 }, { vues: 0, ouvertes: 30 }]);
  assert.equal(bloque.appels, 2); assert.match(bloque.sortie, /::warning::attentes : 18 pas vues/);
  const panne = lancer(ATT, [{ vues: 12, ouvertes: 30 }, null]);
  assert.deepEqual([panne.appels, panne.code], [2, 0]); assert.match(panne.sortie, /pas de réponse valable[\s\S]*18 pas vues/);
});

test('C197 : à 19 h UTC, les compteurs du jour sont bien demandés', () => {
  const r = lancer('Compteurs de la nuit et tirage du mois', [{ ok: true, jour: '2030-01-02', place: { ok: true } }]);
  assert.deepEqual([r.appels, r.code], [1, 0]); assert.match(r.sortie, /mesures : .*2030-01-02/);
});

test('C197 : mémoire en échec : attentes, alertes et compteurs passent quand même, à chaque départ', () => {
  for (const nom of [ATT, 'Alertes « À toi de faire »', 'Compteurs de la nuit et tirage du mois']) {
    const tete = Y.slice(Y.indexOf(`- name: ${nom}`)).split('run: |')[0];
    assert.deepEqual([...tete.matchAll(/^\s*if: (.*?)(?: #.*)?$/gm)].map((m) => m[1]), ['${{ !cancelled() }}'], nom);
  }
});

test('C197 : Mémoire arrêtée exprès jusqu’à son rallumage : ni panne après son passage à la main du 23/12, ni alerte ; une vraie reprise compte', async () => {
  const { suspendu } = await import('../api/_departs_robots.js');
  const main = Date.parse('2026-12-23T03:25:26Z'), tard = Date.parse('2026-12-27T12:00:00Z');
  assert.match(String(suspendu('memoire.yml', main, tard)), /suspendu exprès/);
  assert.equal(suspendu('memoire.yml', Date.parse('2026-12-27T19:20:00Z'), tard + 86400e3), null);
});

test('C197 : le serveur dit combien d’attentes sont ouvertes ; le délai du job couvre le pire cas', () => {
  assert.match(lire('api/_fermeture.js'), /bilan\.ouvertes = ouvertes\.length/);
  assert.match(lire('api/_fermeture.js'), /etatEcrire\('fermeture:vues', vues\)\.catch\([^\n]*bilan\.vues = 0/, 'vues non gardées : jamais comptées comme vues');
  const n = (/** @type {RegExp} */ r, s = synchro) => Number(/** @type {any} */ (s.match(r))[1]);
  const mem = n(/for i in \$\(seq 1 (\d+)\)/), att = n(/for n in \$\(seq 1 (\d+)\)/);
  const pire = n(/--max-time (\d+) "\$S\/"/) + 40 + mem * 85 + (mem - 1) * 5 + att * 85 + 45 + 85 + 85 + n(/Garder les causes[\s\S]*?timeout-minutes: (\d+)/) * 60;
  assert.deepEqual([mem, att], [6, 8]);
  assert.ok(n(/timeout-minutes: (\d+)/) * 60 >= pire, `${pire} s`);
});
