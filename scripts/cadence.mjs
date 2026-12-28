#!/usr/bin/env node
// 22/12/2026 (lot vercel-cadence) : Vercel est payé à l'usage ; 100 constructions en 21 h 30 le 22/12, une par lot.
// --vercel  : réglage « Ignored Build Step » du projet (jamais dans vercel.json : il rallumerait le projet doublon).
//             Code 0 = rien à construire, code 1 = construire. Le moindre doute construit.
// --recette : étape de recette.yml, avant la mise en ligne : une construction par jour au plus (jour de Paris), la nuit (lot cadence-jour-3,
//             28/12/2026, Franck : « pour les mise en ligne fais une part jour »). Ne patiente jamais : le lot part, ou attend le passage de la nuit.
import { execFileSync } from 'node:child_process';
import { appendFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Documents que l'appli lit en ligne (api/_suivi_lire.js) : ils se construisent comme du code. Tenu par tests/cadence.test.js.
export const LUS_EN_LIGNE = ['docs/MATRICE-EXIGENCES.md', 'docs/PROMPT-CADRAGE-COMPTA.md', 'docs/DECISIONS.md'];
const SANS_EFFET = /^(?:(?:docs|tests|scripts|\.github|\.claude)\/|(?:CLAUDE|README)\.md$)/;
// étape 72 : ce script tourne pendant la construction de Vercel, un correctif doit donc se construire
const A_LA_CONSTRUCTION = ['scripts/reglages-prives.mjs'];
/** @param {string} f */
export const sansEffet = (f) => SANS_EFFET.test(f) && !LUS_EN_LIGNE.includes(f) && !A_LA_CONSTRUCTION.includes(f);

const JOUR = 24 * 3600e3, MATIN = 5; // de 0 h à 5 h (Paris), un envoi ordinaire part aussi : le passage de la nuit a pu être remplacé dans la file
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

/** @typedef {{ before: string, after: string, timestamp: string }} Envoi */
/**
 * « publier » : HEAD part ; « deja » : HEAD est déjà en ligne ; « attendre » : la nuit prochaine.
 * @param {{ tete: () => string, main: () => string, contient: (a: string, b: string) => boolean, effet: (a: string, b: string) => boolean,
 *   messages: (a: string, b: string) => string, envois: (branche: string) => Envoi[], statut: (sha: string) => { state: string, description: string } | null,
 *   prevu: string, maintenant: () => number, dire: (t: string) => void }} o
 *   prevu : « premier » ou « second » passage programmé de la nuit, « robot » : lancé par la maintenance, '' = envoi ordinaire
 * @returns {'publier' | 'deja' | 'attendre'}
 */
export function decider(o) {
  const main = o.main(), tete = o.tete(), t = o.maintenant(), heure = Number(heureParis.format(t));
  if (o.contient(tete, main)) { o.dire('Déjà en ligne avec un lot précédent : rien à publier.'); return 'deja'; }
  // dernière construction refusée : Vercel compare à la dernière réussie et construirait, donc un lot comme les autres
  if (!o.effet(main, tete) && !rate(o, main)) { o.dire('Documents et tests seulement : envoyé tout de suite, Vercel ne construit rien.'); return 'publier'; }
  const raison = URGENCE.exec(o.messages(main, tete))?.[1];
  if (raison) { o.dire(`Urgence : mise en ligne sans attendre (${raison}).`); return 'publier'; }

  const l = lireEnvois(o, 'main'), dernier = l?.find((e) => avecEffet(o, e));
  const attendre = (/** @type {string} */ pourquoi) => { o.dire(`${pourquoi} : départ ${heure < MATIN ? 'la nuit prochaine' : 'cette nuit'}, avec les lots prêts d'ici là (une mise en ligne par jour). Panne en ligne : écrire « Urgence: raison » dans un commit du correctif.`); return /** @type {const} */ ('attendre'); };
  if (o.prevu === 'robot') return attendre('Passage lancé par un robot, sans surveillance ensuite');
  // liste illisible : on ne sait pas si c'est le deuxième refus de suite
  if (l && refuse(o, main, dernier?.before || '')) { o.dire('Vercel a refusé la dernière mise en ligne : ce lot part sans attendre.'); return 'publier'; }
  if (!l) {
    o.dire('::warning::Heure de la dernière mise en ligne illisible : seul le premier passage de la nuit publie.');
    return o.prevu === 'premier' ? 'publier' : attendre('Dernière mise en ligne inconnue');
  }
  if (dernier && jourParis(Date.parse(dernier.timestamp)) === jourParis(t)) return attendre('Il y a déjà une mise en ligne aujourd’hui');
  if (o.prevu || heure < MATIN) return 'publier';
  // passages de la nuit sautés par GitHub, ou lot resté rouge : le plus ancien envoi de code qui attend encore
  const vieux = lireEnvois(o, 'recette')?.filter((e) => o.contient(e.after, tete) && !o.contient(e.after, main) && avecEffet(o, e)).at(-1);
  if (vieux && t - Date.parse(vieux.timestamp) > JOUR) { o.dire('::warning::Du code attend dans recette depuis plus de 24 h : ce lot part maintenant.'); return 'publier'; }
  return attendre('Lot prêt');
}

const heureParis = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' });
const jourParis = (/** @type {number} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
/** Envoi qui fait construire Vercel ; doute = oui. @param {Parameters<typeof decider>[0]} o @param {Envoi} e */
function avecEffet(o, e) { try { return o.effet(e.before, e.after); } catch { return true; } }
/** Envois sur une branche, du plus récent au plus ancien ; null = illisible. @param {Parameters<typeof decider>[0]} o @param {string} branche */
function lireEnvois(o, branche) {
  for (let essai = 1; essai <= 3; essai++) {
    try {
      const l = o.envois(branche);
      // une heure dans le futur (plus de 5 min d'écart d'horloge) ne prouve rien
      if (Array.isArray(l) && l.length && l.every((e) => Date.parse(e?.timestamp) > 0 && Date.parse(e.timestamp) < o.maintenant() + 5 * 60e3 && e.after)) return l;
    } catch { /* essai suivant */ }
  }
  return null;
}

/** Dernière mise en ligne refusée par Vercel. Une seule fois de suite, et jamais pour une limite atteinte. @param {Parameters<typeof decider>[0]} o @param {string} main @param {string} avant */
function refuse(o, main, avant) {
  const s = rate(o, main);
  return Boolean(s && !LIMITE.test(s.description || '') && !(avant && rate(o, avant)));
}
/** Refus de Vercel sur ce commit ; illisible = pas de refus connu. @param {Parameters<typeof decider>[0]} o @param {string} sha */
function rate(o, sha) {
  try { const s = o.statut(sha); return s && /^(?:failure|error)$/.test(s.state) ? s : null; } catch { return null; }
}

/** @returns {Parameters<typeof decider>[0]} */
function outils() {
  const depot = process.env.GITHUB_REPOSITORY || '', projet = (depot.split('/')[1] || '').toLowerCase();
  const gh = (/** @type {string} */ u) => JSON.parse(execFileSync('gh', ['api', `repos/${depot}/${u}`], { encoding: 'utf8', timeout: 20e3, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }));
  const lire = (/** @type {string} */ b) => {
    for (let essai = 1; ; essai++) { try { git(['fetch', '-q', 'origin', b]); return git(['rev-parse', 'FETCH_HEAD']); } catch (e) { if (essai === 3) throw e; } }
  };
  return {
    tete: () => git(['rev-parse', 'HEAD']), main: () => lire('main'), prevu: /^(?:premier|second|robot)$/.test(process.env.PASSAGE || '') ? String(process.env.PASSAGE) : '',
    contient: (a, b) => { try { git(['merge-base', '--is-ancestor', a, b]); return true; } catch { return false; } },
    effet: (a, b) => { const l = fichiers(`${a}...${b}`); return !l.length || !l.every(sansEffet); },
    messages: (a, b) => git(['log', '--format=%B', `${a}..${b}`]),
    envois: (branche) => gh(`activity?ref=refs/heads/${branche}&per_page=100`),
    statut: (sha) => gh(`commits/${sha}/statuses?per_page=100`).find((/** @type {{ context: string }} */ s) => s.context.endsWith(` ${projet}`)) || null,
    maintenant: () => Date.now(),
    dire: (t) => { console.log(t); const s = process.env.GITHUB_STEP_SUMMARY; if (s) appendFileSync(s, `- ${t.replace(/^::\w+::/, '')}\n`); }
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--vercel') {
    let oui = true; try { oui = aConstruire(process.env); } catch { /* doute : construire */ }
    console.log(oui ? 'À construire.' : 'Documents, tests ou fiches seulement : rien à construire.');
    process.exit(oui ? 1 : 0);
  } else if (process.argv[2] === '--recette') {
    const r = decider(outils());
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `publier=${r === 'publier' ? 1 : 0}\n`);
  } else { console.error('Usage : cadence.mjs --vercel | --recette'); process.exit(2); }
}
