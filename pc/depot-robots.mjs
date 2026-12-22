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
// installés à côté puis échangés, les précédents gardés (une panne d'Internet ne laisse jamais les robots sans paquets, le retour se fait
// sans Internet) ; tour en cours = pas touché, et aucun tour ne démarre pendant la mise à jour (même verrou que pc/veilleur.bat).
// « tenue » = dernière version contrôlée : une version jamais contrôlée (coupure, installation refusée) n'est jamais dite « à jour ».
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
const defauts = () => ({ dossier: DOSSIER, verrou: VERROU, paquets: installerPaquets, controler: controlerVersion, maintenant: new Date(), bilan: cheminBilan(), taches: tachesAilleurs });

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
  try { // OneDrive d'abord : s'il est exigé et refuse, l'état du dossier ne change pas
    if (!o.bilan) throw new Error('dossier OneDrive « 00 - Claude » introuvable');
    fs.writeFileSync(o.bilan, JSON.stringify(etat, null, 1));
  } catch (e) { if (o.bilanExige) throw new Error(`bilan OneDrive pas écrit : ${e.message}`); console.log(`bilan OneDrive pas écrit : ${e.message}`); } // bilan vieux : Mon QG alerte au bout de 3 jours
  fs.writeFileSync(fichierEtat(o.dossier), JSON.stringify(etat, null, 1));
  return etat;
}
/** Tâches Windows qui ne lancent pas les robots depuis ce dossier (ex. réinstallées depuis un ancien dossier). @returns {string[]} */
export function tachesAilleurs(dossier) {
  if (process.platform !== 'win32') return [];
  return ['MonQG veilleur', 'Ranger documents'].filter((n) => {
    const r = spawnSync('schtasks', ['/query', '/tn', n, '/xml'], { encoding: 'latin1', windowsHide: true, timeout: 60000 });
    return r.status !== 0 || !r.stdout.replace(/\0/g, '').toLowerCase().includes(path.basename(dossier).toLowerCase());
  });
}
/** Tour des robots en cours ? Un verrou de plus de 6 h est celui d'un tour coupé (PC éteint) : il ne bloque plus. */
const tourEnCours = (o) => !!o.verrou && fs.existsSync(o.verrou) && o.maintenant.getTime() - fs.statSync(o.verrou).mtimeMs < 6 * 3600e3;
/** Fait le travail avec le verrou des tours pris (créé d'un coup : jamais deux à la fois), rendu à la fin même après une panne. */
function sousVerrou(o, faire) {
  if (!o.verrou) return faire();
  if (tourEnCours(o)) throw new Error('un tour des robots est en cours : rien changé, au prochain passage');
  fs.rmSync(o.verrou, { force: true });
  try { fs.writeFileSync(o.verrou, `mise à jour du dossier des robots ${process.pid}`, { flag: 'wx' }); } catch (e) { throw new Error(e.code === 'EEXIST' ? 'un tour des robots est en cours : rien changé, au prochain passage' : `verrou pas pris : ${e.message}`); }
  try { return faire(); } finally { fs.rmSync(o.verrou, { force: true }); }
}

const IMPORTS = /(?:^|;)[ \t]*(?:import\s*(?:[^'";()]*?\bfrom\s*)?|export\s*[^'";()]*?\bfrom\s*)['"](\.{1,2}\/[^'"]+)['"]/gm;
const IMPORTS_TARDIFS = /\bimport\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g; // import écrit dans une fonction, chargé plus tard
/** Fichiers importés (« ./… ») qui manquent, et erreurs de syntaxe, à partir des robots du PC. @returns {string[]} */
export function controlerVersion(dossier) {
  const pc = path.join(dossier, 'pc'), vus = new Set(), pb = [];
  const suivre = (f) => {
    if (vus.has(f)) return; vus.add(f);
    if (!fs.existsSync(f)) { pb.push(`fichier manquant : ${path.relative(dossier, f)}`); return; }
    if (!/\.m?js$/.test(f)) return;
    const texte = fs.readFileSync(f, 'utf8');
    for (const m of [...texte.matchAll(IMPORTS), ...texte.matchAll(IMPORTS_TARDIFS)]) suivre(path.resolve(path.dirname(f), m[1]));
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
 * Paquets npm de la version présente : tous préparés à côté d'abord, échangés ensuite. Rien à faire si la liste n'a pas changé.
 * Les paquets remplacés restent dans .git/avant-… : le retour à la version d'avant les reprend, sans Internet.
 * @param {string} dossier @param {(cwd: string) => void} [npm]
 */
export function installerPaquets(dossier, npm = npmCi) {
  const gitDir = path.join(dossier, '.git'), marque = '.robots-empreinte';
  const lue = (d) => { try { return fs.readFileSync(path.join(d, marque), 'utf8'); } catch { return ''; } };
  for (const n of fs.readdirSync(gitDir).filter((x) => x.startsWith('paquets-'))) try { fs.rmSync(path.join(gitDir, n), { recursive: true, force: true }); } catch { /* reste d'un passage coupé, encore tenu */ }
  const prets = [], preps = [];
  try {
    for (const sous of PAQUETS) {
      const ici = path.join(dossier, sous), liste = path.join(ici, 'package-lock.json'), en = path.join(ici, 'node_modules'), garde = path.join(gitDir, `avant-${sous || 'racine'}`);
      if (!fs.existsSync(liste)) continue;
      const e = empreinte(liste);
      if (lue(en) === e) continue;
      const prep = fs.mkdtempSync(path.join(gitDir, 'paquets-')); preps.push(prep);
      let neuf = garde;
      if (lue(garde) !== e) {
        for (const n of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(ici, n), path.join(prep, n));
        npm(prep);
        neuf = path.join(prep, 'node_modules');
        if (!fs.existsSync(neuf)) fs.mkdirSync(neuf);
        fs.writeFileSync(path.join(neuf, marque), e);
      }
      prets.push({ neuf, en, garde, vieux: path.join(prep, 'ancien') });
    }
    for (const { neuf, en, garde, vieux } of prets) {
      if (fs.existsSync(en)) fs.renameSync(en, vieux);
      try { fs.renameSync(neuf, en); } catch (x) { if (fs.existsSync(vieux)) fs.renameSync(vieux, en); throw x; }
      if (fs.existsSync(vieux)) { fs.rmSync(garde, { recursive: true, force: true }); fs.renameSync(vieux, garde); }
    }
  } finally { for (const p of preps) try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* fichier tenu : laissé dans .git, sans effet */ } }
}
function npmCi(cwd) {
  const r = spawnSync('npm ci --omit=dev --no-audit --no-fund', { cwd, shell: true, encoding: 'utf8', windowsHide: true, timeout: 15 * 60 * 1000 });
  if (r.status !== 0) throw new Error(`paquets npm pas installés : ${String(r.stderr || r.error || '').trim().split('\n').pop().slice(0, 120)}`);
}

/** Passe à la version donnée et la contrôle ; si elle ne tient pas, remet la dernière version contrôlée (« tenue »). @returns {string|null} version quittée */
function passerA(o, sha, tenue) {
  const ici = git(o.dossier, 'rev-parse', 'HEAD');
  if (git(o.dossier, 'status', '--porcelain')) throw new Error('un fichier du dossier des robots a été modifié à la main : rien changé');
  if (ici === sha && tenue === sha) { o.paquets(o.dossier); return null; }
  try {
    if (ici !== sha) git(o.dossier, 'checkout', '-q', '--detach', sha);
    o.paquets(o.dossier);
    const pb = o.controler(o.dossier);
    if (pb.length) throw new Error(`nouvelle version refusée : ${pb.slice(0, 3).join(' ; ')}`);
  } catch (e) {
    if (!tenue || tenue === sha) throw e; // jamais eu de version contrôlée : l'erreur reste dite à chaque passage
    git(o.dossier, 'checkout', '-q', '--detach', tenue);
    try { o.paquets(o.dossier); } catch (x) { throw new Error(`${e.message} ; paquets de l'ancienne version pas remis : ${x.message}`); }
    throw e;
  }
  return tenue && tenue !== sha ? tenue : null;
}

/** Bilan : { version, tenue, enLigne, precedente, quand, retardDepuis, erreur, epingle, enService }. retardDepuis = 1re fois où le dossier n'a pas pu suivre. */
function bilanDe(o, avant, plus) {
  const iso = o.maintenant.toISOString(), version = git(o.dossier, 'rev-parse', 'HEAD');
  const e = { precedente: null, tenue: null, epingle: false, enService: false, ...avant, erreur: '', ...plus, version, quand: iso };
  if (!e.erreur && e.enService) { const t = o.taches(o.dossier); if (t.length) e.erreur = `tâche Windows « ${t.join(' », « ')} » : ne lance pas les robots depuis ce dossier`; }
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
    const quittee = sousVerrou(o, () => passerA(o, enLigne, avant.tenue));
    return bilanDe(o, avant, { enLigne, tenue: enLigne, ...(quittee ? { precedente: quittee } : {}) });
  } catch (e) { return bilanDe(o, avant, { enLigne, erreur: e.message }); }
}

export function revenir(options = {}) {
  const o = { ...defauts(), ...options }, avant = lireEtat(o.dossier);
  if (!avant || !avant.precedente) throw new Error('aucune version d’avant notée : rien changé');
  if (avant.epingle) throw new Error('déjà revenu à la version d’avant : rien changé');
  sousVerrou(o, () => passerA(o, avant.precedente, avant.tenue));
  return bilanDe(o, avant, { tenue: avant.precedente, precedente: avant.tenue, epingle: true });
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
  try { passerA(o, enLigne, null); return bilanDe(o, null, { enLigne, tenue: enLigne }); } catch (e) { return bilanDe(o, null, { enLigne, erreur: e.message }); }
}

/**
 * Les tâches Windows pointent-elles sur ce dossier ? Noté par pc/taches-robots.ps1 : l'alerte ne part qu'une fois en service.
 * Mise en service = mise à jour réussie juste avant (jamais un vieux bilan, jamais une version pas contrôlée) et bilan OneDrive écrit.
 */
export function noterService(oui, options = {}) {
  const o = { ...defauts(), ...options, bilanExige: true };
  let avant = lireEtat(o.dossier);
  if (!avant) throw new Error('dossier des robots absent');
  if (oui) {
    avant = mettreAJour({ ...options, bilanExige: true });
    if (avant.erreur || avant.version !== avant.enLigne || avant.tenue !== avant.version) throw new Error(`pas mis en service : ${avant.erreur || 'dossier pas à jour'}`);
  }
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
