#!/usr/bin/env node
// 22/12/2026 (lot vercel-cadence) : Vercel est payé à l'usage ; 100 constructions en 21 h 30 le 22/12, une par lot.
// --vercel  : réglage « Ignored Build Step » du projet (jamais dans vercel.json : il rallumerait le projet doublon).
//             Code 0 = rien à construire, code 1 = construire. Le moindre doute construit.
// --recette : étape de recette.yml, avant la mise en ligne : une construction par heure au plus, une toutes les deux heures de 23 h à 7 h.
//             24/12/2026 (lot cadence-coupure) : tant que Vercel coupe l'appli (402), une par demi-heure, jour et nuit ; retour automatique ensuite.
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Documents que l'appli lit en ligne (api/_suivi_lire.js) : ils se construisent comme du code. Tenu par tests/cadence.test.js.
export const LUS_EN_LIGNE = ['docs/MATRICE-EXIGENCES.md', 'docs/PROMPT-CADRAGE-COMPTA.md', 'docs/DECISIONS.md'];
const SANS_EFFET = /^(?:(?:docs|tests|scripts|\.github|\.claude)\/|(?:CLAUDE|README)\.md$)/;
// étape 72 : ce script tourne pendant la construction de Vercel, un correctif doit donc se construire
const A_LA_CONSTRUCTION = ['scripts/reglages-prives.mjs'];
/** @param {string} f */
export const sansEffet = (f) => SANS_EFFET.test(f) && !LUS_EN_LIGNE.includes(f) && !A_LA_CONSTRUCTION.includes(f);

// COUPURE : 100 déploiements gratuits par jour, un envoi en compte deux (mon-qg et le doublon annulé), donc 96 pour 48 envois
const MINUTE = 60e3, INTERVALLE = 60 * MINUTE, COUPURE = 30 * MINUTE, AVANCE = 13 * MINUTE, PAUSE = MINUTE;
const URGENCE = /^Urgence[ \t]*:[ \t]*(\S.{9,})$/m; // une raison sur la même ligne, pas un mot
const LIMITE = /limit|quota|exceed/i;

/** @param {string[]} args @param {number} [timeout] */
const git = (args, timeout = 60e3) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout, maxBuffer: 1 << 26 }).trim();
/** Fichiers changés ; sans détection de renommage, pour voir aussi le nom de départ. @param {string[]} bornes */
const fichiers = (...bornes) => git(['diff', '--name-only', '--no-renames', '-z', ...bornes, '--']).split('\0').filter(Boolean);

/** Vrai = construire. @param {Record<string, string | undefined>} env @param {typeof git} [lancer] */
export function aConstruire(env, lancer = git) {
  const avant = env.VERCEL_GIT_PREVIOUS_SHA || '';
  if (!/^[0-9a-f]{40}$/.test(avant)) return true;
  const la = () => { try { lancer(['cat-file', '-e', `${avant}^{commit}`]); return true; } catch { return false; } };
  // Vercel ne copie que 10 commits : la dernière version réussie est souvent plus ancienne
  const depots = ['origin', `https://github.com/${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}.git`];
  for (const d of depots) { if (la()) break; try { lancer(['fetch', '-q', '--depth=1', d, avant], 30e3); } catch { /* essai suivant */ } }
  if (!la()) return true;
  const l = lancer(['diff', '--name-only', '--no-renames', '-z', avant, 'HEAD', '--']).split('\0').filter(Boolean);
  // aucune différence = relance à la main ou commit vide : quelqu'un veut une construction
  return !l.length || !l.every(sansEffet);
}

/**
 * Attend l'heure de départ. « publier » : HEAD part ; « deja » : HEAD est déjà en ligne.
 * @param {{ tete: () => string, main: () => string, recette: () => string, contient: (a: string, b: string) => boolean,
 *   effet: (a: string, b: string) => boolean, messages: (a: string, b: string) => string,
 *   envois: () => { before: string, after: string, timestamp: string }[], dateMain: () => number,
 *   statut: (sha: string) => { state: string, description: string } | null, essayer: (sha: string) => boolean,
 *   reponse: () => Promise<number>, maintenant: () => number, dormir: (ms: number) => Promise<void>, dire: (t: string) => void }} o
 * @returns {Promise<'publier' | 'deja'>}
 */
export async function attendre(o) {
  const main = o.main();
  let tete = o.tete();
  if (o.contient(tete, main)) { o.dire('Déjà en ligne avec un lot précédent : rien à publier.'); return 'deja'; }
  // dernière construction refusée : Vercel compare à la dernière réussie et construirait, donc un lot comme les autres
  if (!o.effet(main, tete) && !rate(o, main)) { o.dire('Documents et tests seulement : envoyé tout de suite, Vercel ne construit rien.'); return 'publier'; }
  const urgence = (/** @type {string} */ a, /** @type {string} */ b) => URGENCE.exec(o.messages(a, b))?.[1];
  const raison = urgence(main, tete);
  if (raison) { o.dire(`Urgence : mise en ligne sans attendre (${raison}).`); return 'publier'; }

  const coupe = await estCoupe(o), { fin: prevue, avant } = depart(o, coupe);
  if (prevue <= o.maintenant()) return 'publier';
  const heure = new Date(prevue).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
  o.dire(`${coupe ? 'Vercel est coupé : une mise en ligne par demi-heure au plus' : 'Une mise en ligne par heure au plus, une toutes les deux heures de 23 h à 7 h'} : ce lot part vers ${heure} (heure de Paris), avec les lots prêts d'ici là. Panne en ligne : écrire « Urgence: raison » dans un commit du correctif.`);

  /** @type {Set<string>} */ const vus = new Set([tete]);
  let groupe = false;
  while (o.maintenant() < prevue) {
    if (!coupe && refuse(o, main, avant) && !(await estCoupe(o))) { o.dire('Vercel a refusé la dernière mise en ligne : ce lot part sans attendre.'); return 'publier'; }
    let r = ''; try { r = o.recette(); } catch { /* GitHub muet : on garde son lot, déjà testé */ }
    if (r && !vus.has(r) && o.contient(tete, r)) {
      const presse = urgence(tete, r);
      if (presse || (!groupe && prevue - o.maintenant() <= AVANCE)) {
        vus.add(r);
        o.dire(`${presse ? `Urgence reçue (${presse})` : 'Lots arrivés pendant l’attente'} : ${r.slice(0, 8)} pris, contrôles et tests relancés.`);
        if (o.essayer(r)) { tete = r; groupe = true; o.dire(`${r.slice(0, 8)} : tests réussis, il part.`); if (presse) return 'publier'; }
        else o.dire(`::warning::${r.slice(0, 8)} : contrôles ou tests en échec, ce passage garde son propre lot (déjà testé).`);
        continue;
      }
    }
    await o.dormir(Math.max(1, Math.min(PAUSE, prevue - o.maintenant())));
  }
  return 'publier';
}

/** Vercel coupe l'appli (limite gratuite) : réponse 402. Muet ou autre réponse = pas coupé, rythme ordinaire. @param {Parameters<typeof attendre>[0]} o */
async function estCoupe(o) { try { return await o.reponse() === 402; } catch { return false; } }
/** Heure du prochain départ, d'après le dernier envoi sur main qui a fait construire Vercel. @param {Parameters<typeof attendre>[0]} o @param {boolean} coupe */
function depart(o, coupe) {
  for (let essai = 1; essai <= 3; essai++) {
    try {
      const l = o.envois();
      if (!Array.isArray(l) || !l.length || l.some((e) => !(Date.parse(e?.timestamp) > 0) || !e.after)) throw new Error('liste illisible');
      const e = l.find((x) => { try { return o.effet(x.before, x.after); } catch { return true; } });
      return { fin: e ? borner(o, Date.parse(e.timestamp), coupe) : 0, avant: e?.before || '' };
    } catch { /* essai suivant */ }
  }
  o.dire('::warning::Heure du dernier envoi illisible : date du dernier commit en ligne utilisée.');
  return { fin: borner(o, o.dateMain(), coupe), avant: '' };
}
const heureParis = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' });
const nuit = (/** @type {number} */ t) => { const h = Number(heureParis.format(t)); return h >= 23 || h < 7; };
/** Une heure après t ; tant qu'il fait nuit (heure de Paris), jusqu'à deux ; une demi-heure, jour et nuit, si Vercel est coupé. Une date fausse n'allonge jamais l'attente. @param {Parameters<typeof attendre>[0]} o @param {number} t @param {boolean} coupe */
function borner(o, t, coupe) {
  const base = Math.min(t, o.maintenant());
  if (coupe) return base + COUPURE;
  let fin = base + INTERVALLE;
  while (nuit(fin) && fin < base + 2 * INTERVALLE) fin += MINUTE;
  return fin;
}

/** Dernière mise en ligne refusée par Vercel. Une seule fois de suite, et jamais pour une limite atteinte. @param {Parameters<typeof attendre>[0]} o @param {string} main @param {string} avant */
function refuse(o, main, avant) {
  const s = rate(o, main);
  return Boolean(s && !LIMITE.test(s.description || '') && !(avant && rate(o, avant)));
}
/** Refus de Vercel sur ce commit ; illisible = pas de refus connu. @param {Parameters<typeof attendre>[0]} o @param {string} sha */
function rate(o, sha) {
  try { const s = o.statut(sha); return s && /^(?:failure|error)$/.test(s.state) ? s : null; } catch { return null; }
}

/** @returns {Parameters<typeof attendre>[0]} */
function outils() {
  const depot = process.env.GITHUB_REPOSITORY || '', projet = (depot.split('/')[1] || '').toLowerCase();
  const gh = (/** @type {string} */ u) => JSON.parse(execFileSync('gh', ['api', `repos/${depot}/${u}`], { encoding: 'utf8', timeout: 20e3, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }));
  const tete = () => git(['rev-parse', 'HEAD']);
  const lire = (/** @type {string} */ b) => {
    for (let essai = 1; ; essai++) { try { git(['fetch', '-q', 'origin', b]); return git(['rev-parse', 'FETCH_HEAD']); } catch (e) { if (essai === 3) throw e; } }
  };
  // sans le jeton GitHub : le travail « tests » ne le donne pas non plus au code testé
  const env = { ...process.env }; delete env.GH_TOKEN;
  const bash = (/** @type {string} */ c) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', c], { stdio: 'inherit', env }).status === 0;
  return {
    tete, main: () => lire('main'), recette: () => lire('recette'),
    contient: (a, b) => { try { git(['merge-base', '--is-ancestor', a, b]); return true; } catch { return false; } },
    effet: (a, b) => { const l = fichiers(`${a}...${b}`); return !l.length || !l.every(sansEffet); },
    messages: (a, b) => git(['log', '--format=%B', `${a}..${b}`]),
    envois: () => gh('activity?ref=refs/heads/main&per_page=100'),
    dateMain: () => Date.parse(git(['log', '-1', '--format=%cI', 'origin/main'])),
    statut: (sha) => gh(`commits/${sha}/statuses?per_page=100`).find((/** @type {{ context: string }} */ s) => s.context.endsWith(` ${projet}`)) || null,
    reponse: async () => { const r = await fetch(`https://${projet}.vercel.app/`, { redirect: 'manual', signal: AbortSignal.timeout(10e3) }); await r.body?.cancel(); return r.status; },
    // mêmes contrôles que le travail « tests » : fiches (contrôleur déjà en ligne), bibliothèques, outil Excel, npm test
    essayer: (sha) => {
      const mien = tete();
      const bon = bash(`git checkout -qf --detach ${sha}; git show origin/main:scripts/controle-lot.mjs > /tmp/controle-lot-attente.mjs; node /tmp/controle-lot-attente.mjs
npm ci --no-audit --no-fund; python3 -m pip install --quiet --break-system-packages openpyxl || python3 -m pip install --quiet openpyxl
timeout -k 30 20m npm test; timeout -k 30 20m node scripts/tests-ecran.mjs; git checkout -qf ${sha}`);
      if (!bon && !bash(`git checkout -qf --detach ${mien}; npm ci --no-audit --no-fund || echo "::warning::bibliothèques pas réinstallées"`)) throw new Error('retour au lot testé impossible');
      return bon;
    },
    maintenant: () => Date.now(), dormir: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    dire: (t) => { console.log(t); const s = process.env.GITHUB_STEP_SUMMARY; if (s) appendFileSync(s, `- ${t.replace(/^::\w+::/, '')}\n`); }
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--vercel') {
    let oui = true; try { oui = aConstruire(process.env); } catch { /* doute : construire */ }
    console.log(oui ? 'À construire.' : 'Documents, tests ou fiches seulement : rien à construire.');
    process.exit(oui ? 1 : 0);
  } else if (process.argv[2] === '--recette') {
    const r = await attendre(outils());
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `deja=${r === 'deja' ? 1 : 0}\n`);
  } else { console.error('Usage : cadence.mjs --vercel | --recette'); process.exit(2); }
}
