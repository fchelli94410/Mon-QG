#!/usr/bin/env node
// Lot ecrans-recette (22/12/2026, audit É-E2) : lance les tests qui ouvrent un vrai navigateur, et refuse un test sauté.
// Avant : Playwright n'est pas dans package.json (D201), donc ces tests étaient sautés en recette et comptés comme réussis.
// Trouve seul les fichiers de tests/ qui chargent le navigateur ; l'installe s'il ne démarre pas (version du robot du PC, sans rien
// écrire dans package.json) ; un test sauté, en échec, annulé ou à faire, aucun test, ou un résultat coupé = code 1.
// Marche aussi sous Windows, sans droits d'administrateur. QG_ECRANS_PARALLELE : nombre de fichiers lancés ensemble (2 par défaut : l'un après l'autre, 9 minutes ne suffisaient plus le 27/12/2026).
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const MINUTE = 60e3, LIMITE = 9, ALERTE = 7; // LIMITE : les essais d'écran sont coupés ; ALERTE : durée dite au journal (minutes)
const CHARGE = /(?:\b(?:from|import)\s*|[\w)]\s*\(\s*)['"`](?:playwright(?:-core|\/test)?|@playwright\/test|puppeteer(?:-core)?)['"`]/;

/** Le texte d'un test charge-t-il un navigateur ? @param {string} t */
export const ouvreNavigateur = (t) => CHARGE.test(t);
export const fichiersEcran = (racine = RACINE) => readdirSync(join(racine, 'tests')).filter((f) => f.endsWith('.test.js') && ouvreNavigateur(readFileSync(join(racine, 'tests', f), 'utf8'))).sort().map((f) => `tests/${f}`);
/** @returns {string} */
export const versionPlaywright = (racine = RACINE) => JSON.parse(readFileSync(join(racine, 'pc/package-lock.json'), 'utf8')).packages['node_modules/playwright'].version;
/** Les écrans tournent sur des données inventées : aucune clé ne leur est donnée. @param {Record<string, string | undefined>} env */
export function environnement(env) {
  const e = { ...env, TZ: 'Europe/Paris' };
  for (const k of Object.keys(e)) if (/^QG_CLE|TOKEN|SECRET|PASSWORD/i.test(k)) delete e[k];
  return /** @type {Record<string, string | undefined>} */ (e);
}

/** Fichiers lancés ensemble : le nombre entier demandé, sinon deux. @param {string | undefined} v */
export const ensemble = (v) => (/^[1-9]\d*$/.test(v || '') ? Number(v) : 2);
/** Avertissement au journal, jamais un refus, avant que la limite ne coupe. @param {number} ms */
export const lent = (ms) => (ms >= ALERTE * MINUTE ? `::warning::Tests d’écran en ${Math.round(ms / 1000)} s : ils sont coupés à ${LIMITE} minutes, à accélérer.` : '');

/** Raisons de refuser (vide = vert). @param {string} tap sortie TAP de node --test @param {number | null} code code de sortie, null = arrêté @param {string} [arret] code de l'arrêt, ETIMEDOUT = la limite @returns {string[]} */
export function juger(tap, code, arret) {
  const n = (/** @type {string} */ k) => { const m = [...tap.matchAll(new RegExp(`^# ${k} (\\d+)$`, 'gm'))].pop(); return m ? Number(m[1]) : NaN; };
  const c = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map((k) => [k, n(k)]));
  const noms = (/** @type {RegExp} */ re) => [...tap.matchAll(re)].map((m) => `  - ${m[1].trim()}`), r = /** @type {string[]} */ ([]), ROUGES = /^\s*not ok \d+ - (.*)$/gm;
  const coupe = code !== null ? '' : arret === 'ETIMEDOUT' ? `tests d’écran arrêtés par la limite de ${LIMITE} minutes` : `tests d’écran arrêtés avant la fin (${arret || 'arrêt extérieur'})`;
  if (Object.values(c).some(Number.isNaN)) { const rouges = noms(ROUGES); return [coupe || 'résultat illisible ou coupé : pas compté comme réussi', ...(rouges.length ? ['en échec avant l’arrêt :', ...rouges] : [])]; }
  if (!c.tests) r.push('aucun test d’écran lancé');
  // node compte réussi un fichier qui ne contient aucun test (ou qui s'arrête avant) : son nom est alors celui du fichier
  const vides = noms(/^\s*ok \d+ - (\S+\.test\.js)$/gm);
  if (vides.length) r.push('fichier(s) sans aucun test lancé :', ...vides);
  if (c.fail) r.push(`${c.fail} test(s) d’écran en échec :`, ...noms(ROUGES));
  if (c.skipped) r.push(`${c.skipped} test(s) d’écran sauté(s) :`, ...noms(/^\s*ok \d+ - (.*?) # SKIP/gm));
  if (c.cancelled) r.push(`${c.cancelled} test(s) d’écran annulé(s)`);
  if (c.todo) r.push(`${c.todo} test(s) d’écran marqué(s) « à faire »`);
  if (!r.length && code !== 0) r.push(coupe || `tests d’écran sortis en erreur (code ${code})`);
  return r;
}

/**
 * Navigateur prêt : essai de démarrage, sinon installation, 3 fois au plus.
 * @param {{ demarre: () => string, installer: () => boolean, pause: () => Promise<void>, dire: (t: string) => void }} o demarre : '' = il démarre, sinon la raison
 */
export async function preparer({ demarre, installer, pause, dire }) {
  let raison = demarre();
  for (let i = 1; raison && i <= 3; i++) {
    if (i > 1) await pause();
    dire(`Navigateur pas prêt (${raison}) : installation, essai ${i} sur 3.`);
    raison = installer() ? demarre() : `installation en échec ou trop longue, essai ${i} ; ${demarre()}`;
  }
  if (raison) dire(`::error::Navigateur impossible à démarrer après 3 essais : ${raison}`);
  return !raison;
}

async function principal() {
  const env = environnement(process.env), windows = process.platform === 'win32', debut = Date.now();
  // npm et npx sont des .cmd sous Windows : il leur faut l'interpréteur ; aucun argument ne vient de l'extérieur
  const lancer = (/** @type {string} */ c, /** @type {string[]} */ a) => spawnSync(c, a, { cwd: RACINE, env, stdio: 'inherit', timeout: 3 * MINUTE, killSignal: 'SIGKILL', shell: windows }).status === 0;
  const fichiers = fichiersEcran();
  if (!fichiers.length) { console.log('::error::Aucun fichier de tests d’écran trouvé dans tests/.'); return 1; }
  const pret = await preparer({
    // un processus neuf à chaque fois : un « module absent » reste en mémoire dans celui-ci
    demarre: () => {
      const r = spawnSync(process.execPath, ['-e', "require('playwright').chromium.launch().then((b) => b.close()).catch((e) => { console.error(e.message); process.exit(1); })"], { cwd: RACINE, env, encoding: 'utf8', timeout: MINUTE, killSignal: 'SIGKILL' });
      return r.status === 0 ? '' : (r.stderr || '').split('\n').find((l) => /Error|Executable|Cannot|missing/i.test(l))?.trim() || 'pas de réponse en une minute';
    },
    // --no-save : package.json et son verrou restent tels quels, et le verrou garde les versions des autres bibliothèques
    installer: () => lancer('npm', ['install', '--no-save', '--no-audit', '--no-fund', `playwright@${versionPlaywright()}`]) && lancer('npx', ['playwright', 'install', '--only-shell', 'chromium']),
    pause: () => new Promise((ok) => { setTimeout(ok, 10e3); }), dire: (t) => console.log(t)
  });
  if (!pret) return 1;
  console.log(`Navigateur prêt en ${Math.round((Date.now() - debut) / 1000)} s. Fichiers : ${fichiers.join(', ')}`);
  if (!lancer(process.execPath, ['scripts/reglages-prives.mjs', '--essais', '--exemple'])) return 1; // étape 72 : réglages privés inventés
  const t = Date.now();
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-concurrency=${ensemble(process.env.QG_ECRANS_PARALLELE)}`, ...fichiers], { cwd: RACINE, env, encoding: 'utf8', timeout: LIMITE * MINUTE, killSignal: 'SIGKILL', maxBuffer: 1 << 28 });
  const refus = juger(r.stdout || '', r.status, /** @type {any} */ (r.error)?.code);
  if (refus.length) { console.log(r.stdout || '', r.stderr || ''); console.log(`::error::Tests d’écran refusés après ${Math.round((Date.now() - t) / 1000)} s : ${refus[0]}`); console.log(refus.join('\n')); return 1; }
  if (lent(Date.now() - t)) console.log(lent(Date.now() - t));
  console.log(`Tests d’écran : ${/^# pass (\d+)$/m.exec(r.stdout)?.[1]} réussis, 0 sauté, en ${Math.round((Date.now() - t) / 1000)} s.`);
  return 0;
}

const lance = () => { try { return realpathSync(process.argv[1] || '') === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (lance()) process.exitCode = await principal();
