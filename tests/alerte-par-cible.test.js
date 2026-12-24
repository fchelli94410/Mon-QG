// 22/12/2026 (état des lieux, C9) : un passage réussi pour une société fermait l'alerte ouverte par une autre. Le nom du passage
// (run-name) porte maintenant sa cible, et surveillance.yml ouvre et ferme l'alerte à ce nom. Les expressions run-name sont
// calculées ici, les étapes de surveillance.yml jouées pour de vrai (bash, faux curl), les alertes ouvertes et fermées en base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alerte, retabli } from '../api/_garde.js';
import { pannesEcran } from '../api/_coeur/technique.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';

const yml = (/** @type {string} */ n) => readFileSync(new URL(`../.github/workflows/${n}.yml`, import.meta.url), 'utf8');
const ligne = (/** @type {string} */ f, /** @type {string} */ c) => (new RegExp(`^${c}: (.*)$`, 'm').exec(yml(f)) || [])[1] || '';
const nomDe = (/** @type {string} */ f) => ligne(f, 'name');

/** Nom du passage, comme GitHub le calcule (choix absent = null). @param {string} f @param {Record<string, string>} [choix] */
function titre(f, choix = {}) {
  const inputs = new Proxy(choix, { get: (o, k) => { if (!new RegExp(`^      ${String(k)}:$`, 'm').test(yml(f))) throw new Error(`choix inconnu dans ${f} : ${String(k)}`); return o[String(k)] ?? null; } });
  const format = (/** @type {string} */ t, /** @type {string} */ v) => t.replace('{0}', v);
  return ligne(f, 'run-name').replace(/\$\{\{(.*?)\}\}/g, (_, e) => String(new Function('github', 'inputs', 'format', `return (${e})`)({ workflow: nomDe(f) }, inputs, format) ?? ''));
}

/** Joue l'étape de surveillance.yml ; rend le robot envoyé à Mon QG. @param {'alerte' | 'retabli'} quoi @param {string} nom @param {string} t */
function robotEnvoye(quoi, nom, t) {
  const y = yml('surveillance'), bloc = y.slice(y.indexOf(quoi === 'alerte' ? '- name: Prévenir l’utilisateur' : "- name: Fermer l'alerte du robot"));
  const lignes = bloc.slice(bloc.indexOf('run: |\n') + 7).split('\n'), fin = lignes.findIndex((l) => l && !l.startsWith('          '));
  const d = mkdtempSync(join(tmpdir(), 'cible-'));
  writeFileSync(join(d, 'curl'), `#!/usr/bin/env bash\nP=("$@"); F=/dev/null; for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; case "\${P[$k]}" in robot=*) echo "\${P[$k]#robot=}" >> ${d}/robot; echo "$*" | grep -o 'quoi=[a-z]*' >> ${d}/quoi;; esac; done\ncase "$*" in *https://jeton*) echo '{"value":"x"}' > "$F";; *) echo '{"ok":true}' > "$F";; esac; echo -n 200\n`);
  chmodSync(join(d, 'curl'), 0o755);
  const r = spawnSync('bash', ['-e', '-c', lignes.slice(0, fin < 0 ? undefined : fin).map((l) => l.slice(10)).join('\n')], { cwd: new URL('../', import.meta.url).pathname, encoding: 'utf8', env: { ...process.env, LIRE_PAUSE: '0', PATH: `${d}:${process.env.PATH}`, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'j', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton?x=1', NOM: nom, TITRE: t, LIEN: 'https://exemple.test/1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(readFileSync(join(d, 'quoi'), 'utf8').trim(), 'quoi=' + quoi);
  return readFileSync(join(d, 'robot'), 'utf8').replace(/\n$/, '');
}

const J = 'compta-journal', C = 'compta-classement', S = 'robots-sites', P = 'lmnp-pointage', I = 'compta-intermediaires';
/** Suite de passages [robot, choix, réussi] ; rend les alertes encore ouvertes. @param {[string, Record<string, string>, boolean][]} passages */
async function apres(...passages) {
  const k = coeur({ qui: 'garde', base: baseMemoire(), aujourdhui: () => '2026-12-22' });
  for (const [f, choix, bon] of passages) {
    const robot = robotEnvoye(bon ? 'retabli' : 'alerte', nomDe(f), titre(f, choix));
    if (bon) await retabli({ robot }, { k }); else await alerte({ robot, lien: 'l' }, { k, quand: '2026-12-22', noterJournal: async () => {} });
  }
  return (await pannesEcran(k.base)).map((p) => p.robot);
}

test('C9 : une société réussie ne ferme pas l’alerte d’une autre ; la même société, même année, la ferme', async () => {
  const rate = /** @type {[string, Record<string, string>, boolean]} */ ([J, { entite: 'FCI', an: '2025', charger: 'non' }, false]);
  assert.deepEqual(await apres(rate, [J, { entite: 'CHELSY', an: '2025', charger: 'non' }, true], [J, { entite: 'FCI', an: '2026', charger: 'non' }, true]), [`${nomDe(J)} · FCI · 2025`]);
  assert.deepEqual(await apres(rate, [J, { entite: 'FCI', an: '2025', charger: 'non' }, true]), []);
});

test('C9 : l’alerte de la nuit n’est fermée que par un passage aux mêmes réglages que la nuit', async () => {
  assert.deepEqual(await apres([J, {}, false], [J, { entite: 'FCI', an: '2025', charger: 'non' }, true]), [nomDe(J)]);
  assert.deepEqual(await apres([J, {}, false], [J, { an: '', date: '', entite: '', charger: 'non' }, true]), [], 'à la main sans rien remplir = la nuit');
  assert.deepEqual(await apres([J, { entite: 'LMNP', charger: 'non' }, false], [J, {}, true]), [], 'LMNP ou vide : même cible');
});

test('C9 : chargement, passage complet, essai et diagnostic ont leur nom ; ni la date ni le compte demandés n’y sont', async () => {
  assert.deepEqual(await apres([J, { entite: 'FCI', charger: 'oui' }, false], [J, { entite: 'FCI', charger: 'non' }, true]), [`${nomDe(J)} · FCI · charge`]);
  assert.deepEqual(await apres([C, { sans_cache: 'oui' }, false], [C, {}, true]), [`${nomDe(C)} · complet`]);
  // lot recalcul-base : un passage depuis la base ne ferme pas l'alerte du passage complet
  assert.deepEqual(await apres([C, {}, false], [C, { depuis_la_base: 'oui' }, true]), [nomDe(C)]);
  assert.deepEqual(await apres([C, {}, false], [C, { depuis_la_base: 'non' }, true]), []);
  assert.equal(titre(C, { sans_cache: 'oui', depuis_la_base: 'oui' }), `${nomDe(C)} · depuis la base`);
  // lot societes-base : le même principe pour une société
  assert.deepEqual(await apres([J, { entite: 'FCI', an: '2025', charger: 'non' }, false], [J, { entite: 'FCI', an: '2025', charger: 'non', depuis_la_base: 'oui' }, true]), [`${nomDe(J)} · FCI · 2025`]);
  for (const f of [J, I, C]) assert.deepEqual(await apres([f, {}, false], [f, { date: '2027-01-05' }, true]), [nomDe(f)]);
  assert.equal(titre(I, { an: '2025', date: '2027-01-05' }), `${nomDe(I)} · 2025 · essai`);
  assert.equal(titre(P, { an: '2025', dump: 'compte-demande' }), `${nomDe(P)} · 2025 · diagnostic`);
});

test('C9 : un site raté reste signalé après le passage du jour, jusqu’au passage réussi de ce site', async () => {
  assert.deepEqual(await apres([S, { site: 'orange' }, false], [S, {}, true], [S, { site: 'axa', par_franck: 'oui' }, true]), [`${nomDe(S)} · orange`]);
  assert.deepEqual(await apres([S, { site: 'orange' }, false], [S, { site: 'orange' }, true]), []);
});

test('C9 : sans cible (autre robot, phrase d’un commit, titre vide) = le nom du robot, à l’ouverture et à la fermeture', () => {
  for (const quoi of /** @type {const} */ (['alerte', 'retabli'])) {
    for (const t of ['Tri des mails', 'Lot x : corrige le Tri des mails · y', 'Tri des mails du soir', '']) assert.equal(robotEnvoye(quoi, 'Tri des mails', t), 'Tri des mails', t);
    const piege = 'Tri des mails · "a" $(touch /tmp/jamais) `id` * \\';
    assert.equal(robotEnvoye(quoi, 'Tri des mails', piege), piege, 'gardé tel quel, jamais exécuté');
  }
});

test('C9 : le nom fixe du robot vient de workflow.name (GitHub met le titre du passage dans workflow_run.name)', () => {
  const y = yml('surveillance');
  assert.equal(y.match(/\n {10}NOM: \$\{\{ (?:inputs\.robot \|\| )?github\.event\.workflow\.name \|\| github\.event\.workflow_run\.name \}\}\n {10}TITRE: \$\{\{ github\.event\.workflow_run\.display_title \}\}\n/g)?.length, 2);
  assert.doesNotMatch(y, /workflow_run\.name [!=]=/);
});

test('C9 : le nom le plus long tient en 60 signes ; robots surveillés sous leur nom inchangé', () => {
  const long = titre(J, { entite: 'CHELSY', an: '2025', charger: 'oui', date: '2027-01-05' });
  assert.equal(long, `${nomDe(J)} · CHELSY · 2025 · charge · essai`); assert.ok(long.length <= 60, String(long.length));
  assert.ok(titre(C, { an: '2025', sans_cache: 'oui', date: 'x' }).length <= 60);
  for (const f of [J, I, C, S, P]) { assert.equal(titre(f), nomDe(f)); assert.ok(yml('surveillance').includes(`'${nomDe(f)}'`), f); }
});

test('C9 : une alerte jamais rejouée (faute de saisie) se ferme à la main, à son nom exact, sans toucher les autres', async () => {
  const y = yml('surveillance');
  assert.match(y, /\n {2}workflow_dispatch:\n {4}inputs:\n {6}robot:\n[^\n]*\n {8}required: true\n/);
  assert.equal(y.match(/inputs\.robot/g)?.length, 1); assert.match(y.slice(y.indexOf("- name: Fermer l'alerte du robot")), /NOM: \$\{\{ inputs\.robot \|\|/);
  assert.equal(y.match(/event_name == 'workflow_dispatch'/g)?.length, 1, 'lancé à la main : seulement la fermeture');
  const faute = `${nomDe(S)} · oragne`, k = coeur({ qui: 'garde', base: baseMemoire(), aujourdhui: () => '2026-12-22' });
  for (const robot of [faute, nomDe(S)]) await alerte({ robot, lien: 'l' }, { k, quand: '2026-12-22', noterJournal: async () => {} });
  await retabli({ robot: robotEnvoye('retabli', faute, '') }, { k });
  assert.deepEqual((await pannesEcran(k.base)).map((p) => p.robot), [nomDe(S)]);
});
