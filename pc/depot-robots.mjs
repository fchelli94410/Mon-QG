// D479 (22/12/2026) : dossier réservé aux robots du PC, tenu à la version en ligne (branche main).
// Avant : les tâches Windows lançaient les robots depuis le dossier de travail, resté des jours derrière la version en ligne
// sans que personne ne le voie. Ce dossier-ci ne sert qu'aux robots : personne n'y travaille.
//   node pc/depot-robots.mjs --installer   crée le dossier (une fois) ; ne touche à aucune tâche Windows
//   node pc/depot-robots.mjs --maj         met à jour (1re action de la tâche de nuit, avant les robots)
//   node pc/depot-robots.mjs --retour      revient à la version d'avant et y reste (alerte tant que ça dure)
//   node pc/depot-robots.mjs --reprendre   suit de nouveau la version en ligne
//   node pc/depot-robots.mjs --etat        dit où en est le dossier
// Le passage des tâches Windows sur ce dossier (et leur retour) se fait par pc/taches-robots.ps1, sur l'accord de l'utilisateur.
// Sûretés : jamais de « reset » ni de « clean » (un fichier modifié à la main bloque la mise à jour, il n'est pas perdu) ;
// nouvelle version contrôlée (syntaxe, fichiers importés présents), sinon retour immédiat à celle qui marchait ; paquets
// installés à côté puis échangés (une panne d'Internet ne laisse jamais les robots sans paquets) ; tour en cours = pas touché.
// Bilan écrit dans OneDrive « 00 - Claude/robots-pc-version.json », lu chaque nuit par Mon QG (api/_robots_pc.js), qui alerte.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const DOSSIER = path.join(os.homedir(), 'IndexDocs', 'robots-mon-qg');
const VERROU = path.join(os.homedir(), 'IndexDocs', 'veilleur-en-cours.txt');
export const BILAN = 'robots-pc-version.json';
const PAQUETS = ['', 'pc']; // dossiers qui ont leur package-lock.json

/** Réglages par défaut (les tests donnent les leurs). */
const defauts = () => ({ dossier: DOSSIER, verrou: VERROU, paquets: installerPaquets, controler: controlerVersion, maintenant: new Date(), bilan: cheminBilan() });

/** Lance git dans le dossier ; jamais de fenêtre ni de question. @returns {string} */
export function git(dossier, ...args) {
  const r = spawnSync('git', args, { cwd: dossier, encoding: 'utf8', windowsHide: true, timeout: 10 * 60 * 1000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } });
  if (r.error || r.status !== 0) throw new Error(`git ${args[0]} : ${String((r.error && r.error.message) || r.stderr || `code ${r.status}`).trim().split('\n').pop().slice(0, 160)}`);
  return r.stdout.trim();
}

const fichierEtat = (dossier) => path.join(dossier, '.git', 'robots-etat.json'); // dans .git : jamais un fichier du dépôt
export function lireEtat(dossier) { try { return JSON.parse(fs.readFileSync(fichierEtat(dossier), 'utf8')); } catch { return null; } }

/** Dossier OneDrive « 00 - Claude » de ce PC, ou null. */
export function cheminBilan(env = process.env) {
  const racines = [env.OneDriveCommercial, env.OneDrive, path.join(os.homedir(), 'Onedrive_FC', 'OneDrive - ALTEDIS')].filter(Boolean);
  const r = racines.find((x) => fs.existsSync(path.join(x, '00 - Claude')));
  return r ? path.join(r, '00 - Claude', BILAN) : null;
}

function ecrire(o, etat) {
  fs.writeFileSync(fichierEtat(o.dossier), JSON.stringify(etat, null, 1));
  try {
    if (!o.bilan) throw new Error('dossier OneDrive « 00 - Claude » introuvable');
    fs.writeFileSync(o.bilan, JSON.stringify(etat, null, 1));
  } catch (e) { if (o.bilanExige) throw new Error(`bilan OneDrive pas écrit : ${e.message}`); console.log(`bilan OneDrive pas écrit : ${e.message}`); } // bilan vieux : Mon QG alerte au bout de 3 jours
  return etat;
}
/** Tour des robots en cours ? Un verrou de plus de 6 h est celui d'un tour coupé (PC éteint) : il ne bloque plus. */
const tourEnCours = (o) => !!o.verrou && fs.existsSync(o.verrou) && o.maintenant.getTime() - fs.statSync(o.verrou).mtimeMs < 6 * 3600e3;

const IMPORTS = /(?:^|;)[ \t]*(?:import\s*(?:[^'";()]*?\bfrom\s*)?|export\s*[^'";()]*?\bfrom\s*)['"](\.{1,2}\/[^'"]+)['"]/gm;
/** Fichiers importés (« ./… ») qui manquent, et erreurs de syntaxe, à partir des robots du PC. @returns {string[]} */
export function controlerVersion(dossier) {
  const pc = path.join(dossier, 'pc'), vus = new Set(), pb = [];
  const suivre = (f) => {
    if (vus.has(f)) return; vus.add(f);
    if (!fs.existsSync(f)) { pb.push(`fichier manquant : ${path.relative(dossier, f)}`); return; }
    if (!/\.m?js$/.test(f)) return;
    const texte = fs.readFileSync(f, 'utf8');
    for (const m of texte.matchAll(IMPORTS)) suivre(path.resolve(path.dirname(f), m[1]));
  };
  const robots = fs.existsSync(pc) ? fs.readdirSync(pc).filter((n) => n.endsWith('.mjs')) : [];
  if (!robots.length) return ['aucun robot dans pc/'];
  for (const n of ['lancer-ranger.bat', 'veilleur.bat', 'factures.mjs', 'ranger.mjs']) if (!fs.existsSync(path.join(pc, n))) pb.push(`fichier manquant : pc/${n}`);
  for (const n of robots) suivre(path.join(pc, n));
  for (const f of vus) {
    if (!fs.existsSync(f) || !/\.m?js$/.test(f)) continue;
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) pb.push(`syntaxe : ${path.relative(dossier, f)}`);
  }
  return pb;
}

const empreinte = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
/**
 * Paquets npm de la version présente : installés dans un dossier à côté, puis échangés d'un coup. Rien à faire si la liste n'a pas changé.
 * @param {string} dossier @param {(cwd: string) => void} [npm]
 */
export function installerPaquets(dossier, npm = npmCi) {
  const gitDir = path.join(dossier, '.git');
  for (const n of fs.readdirSync(gitDir).filter((x) => x.startsWith('paquets-'))) try { fs.rmSync(path.join(gitDir, n), { recursive: true, force: true }); } catch { /* reste d'un passage coupé, encore tenu */ }
  for (const sous of PAQUETS) {
    const ici = path.join(dossier, sous), liste = path.join(ici, 'package-lock.json'), en = path.join(ici, 'node_modules');
    if (!fs.existsSync(liste)) continue;
    const e = empreinte(liste), temoin = path.join(en, '.robots-empreinte');
    if (fs.existsSync(temoin) && fs.readFileSync(temoin, 'utf8') === e) continue;
    const prep = fs.mkdtempSync(path.join(gitDir, 'paquets-')), vieux = path.join(prep, 'ancien');
    try {
      for (const n of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(ici, n), path.join(prep, n));
      npm(prep);
      const neuf = path.join(prep, 'node_modules');
      if (!fs.existsSync(neuf)) fs.mkdirSync(neuf);
      fs.writeFileSync(path.join(neuf, '.robots-empreinte'), e);
      if (fs.existsSync(en)) fs.renameSync(en, vieux);
      try { fs.renameSync(neuf, en); } catch (x) { if (fs.existsSync(vieux)) fs.renameSync(vieux, en); throw x; }
    } finally { try { fs.rmSync(prep, { recursive: true, force: true }); } catch { /* fichier tenu : laissé dans .git, sans effet */ } }
  }
}
function npmCi(cwd) {
  const r = spawnSync('npm ci --omit=dev --no-audit --no-fund', { cwd, shell: true, encoding: 'utf8', windowsHide: true, timeout: 15 * 60 * 1000 });
  if (r.status !== 0) throw new Error(`paquets npm pas installés : ${String(r.stderr || r.error || '').trim().split('\n').pop().slice(0, 120)}`);
}

/** Passe à la version donnée ; si elle ne tient pas, remet celle d'avant. */
function passerA(o, sha) {
  const avant = git(o.dossier, 'rev-parse', 'HEAD');
  if (git(o.dossier, 'status', '--porcelain')) throw new Error('un fichier du dossier des robots a été modifié à la main : rien changé');
  try {
    git(o.dossier, 'checkout', '-q', '--detach', sha);
    o.paquets(o.dossier);
    const pb = o.controler(o.dossier);
    if (pb.length) throw new Error(`nouvelle version refusée : ${pb.slice(0, 3).join(' ; ')}`);
  } catch (e) {
    git(o.dossier, 'checkout', '-q', '--detach', avant);
    try { o.paquets(o.dossier); } catch (x) { throw new Error(`${e.message} ; paquets de l'ancienne version pas remis : ${x.message}`); }
    throw e;
  }
  return avant;
}

/** Bilan : { version, enLigne, precedente, quand, retardDepuis, erreur, epingle, enService }. retardDepuis = 1re fois où le dossier n'a pas pu suivre. */
function bilanDe(o, avant, plus) {
  const iso = o.maintenant.toISOString(), version = git(o.dossier, 'rev-parse', 'HEAD');
  const e = { precedente: null, epingle: false, enService: false, ...avant, erreur: '', ...plus, version, quand: iso };
  e.retardDepuis = e.erreur || e.version !== e.enLigne ? (avant && avant.retardDepuis) || iso : null;
  return ecrire(o, e);
}

export function mettreAJour(options = {}) {
  const o = { ...defauts(), ...options }, avant = lireEtat(o.dossier);
  if (!avant) throw new Error(`dossier des robots absent (${o.dossier}) : lancer --installer`);
  let enLigne = avant.enLigne;
  try {
    git(o.dossier, 'fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main');
    enLigne = git(o.dossier, 'rev-parse', 'origin/main');
    if (avant.epingle) return bilanDe(o, avant, { enLigne });
    if (git(o.dossier, 'rev-parse', 'HEAD') === enLigne) { o.paquets(o.dossier); return bilanDe(o, avant, { enLigne }); }
    if (tourEnCours(o)) return bilanDe(o, avant, { enLigne, erreur: 'un tour des robots est en cours : mise à jour au prochain passage' });
    const precedente = passerA(o, enLigne);
    return bilanDe(o, avant, { enLigne, precedente });
  } catch (e) { return bilanDe(o, avant, { enLigne, erreur: e.message }); }
}

export function revenir(options = {}) {
  const o = { ...defauts(), ...options }, avant = lireEtat(o.dossier);
  if (!avant || !avant.precedente) throw new Error('aucune version d’avant notée : rien changé');
  if (avant.epingle) throw new Error('déjà revenu à la version d’avant : rien changé');
  if (tourEnCours(o)) throw new Error('un tour des robots est en cours : rien changé, recommencer après');
  const quittee = passerA(o, avant.precedente);
  return bilanDe(o, avant, { precedente: quittee, epingle: true });
}
export function reprendre(options = {}) {
  const o = { ...defauts(), ...options }, avant = lireEtat(o.dossier);
  if (!avant) throw new Error('dossier des robots absent');
  ecrire(o, { ...avant, epingle: false });
  return mettreAJour(options);
}

export function installer({ source, ...options } = {}) {
  const o = { ...defauts(), ...options };
  if (fs.existsSync(o.dossier)) throw new Error(`${o.dossier} existe déjà : rien changé`);
  fs.mkdirSync(path.dirname(o.dossier), { recursive: true });
  git(path.dirname(o.dossier), 'clone', '-q', '-c', 'core.autocrlf=true', '--branch', 'main', source, o.dossier); // autocrlf : fins de ligne Windows dans les .bat
  git(o.dossier, 'checkout', '-q', '--detach', 'origin/main');
  const enLigne = git(o.dossier, 'rev-parse', 'HEAD');
  let erreur = '';
  try { o.paquets(o.dossier); const pb = o.controler(o.dossier); if (pb.length) erreur = pb.slice(0, 3).join(' ; '); } catch (e) { erreur = e.message; }
  return bilanDe(o, null, { enLigne, erreur });
}

/** Les tâches Windows pointent-elles sur ce dossier ? Noté par pc/taches-robots.ps1 : l'alerte ne part qu'une fois en service. */
export function noterService(oui, options = {}) {
  const o = { ...defauts(), ...options, bilanExige: true }, avant = lireEtat(o.dossier); // sans bilan, l'alerte ne partirait jamais : refus
  if (!avant) throw new Error('dossier des robots absent');
  return ecrire(o, { ...avant, enService: !!oui });
}

export const phrase = (e) => `${e.quand.slice(0, 16).replace('T', ' ')} dossier des robots : version ${e.version.slice(0, 8)}, en ligne ${String(e.enLigne).slice(0, 8)}${e.epingle ? ', gardé exprès sur la version d’avant' : ''}${e.erreur ? `, PAS À JOUR : ${e.erreur}` : e.version === e.enLigne ? ', à jour' : ''}`;

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = (x) => process.argv.includes(x);
  try {
    const depot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
    const e = a('--installer') ? installer({ source: git(depot, 'remote', 'get-url', 'origin') }) : a('--maj') ? mettreAJour() : a('--retour') ? revenir() : a('--reprendre') ? reprendre()
      : a('--en-service') ? noterService(true) : a('--hors-service') ? noterService(false) : a('--etat') ? lireEtat(DOSSIER) : null;
    if (!e) { console.log(a('--etat') ? 'dossier des robots pas installé' : 'dire quoi faire : --installer, --maj, --retour, --reprendre ou --etat'); process.exit(1); }
    console.log(phrase(e));
    if (e.erreur) process.exitCode = 1;
  } catch (e) { console.log(`dossier des robots : ${e.message}`); process.exitCode = 1; }
}
