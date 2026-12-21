#!/usr/bin/env node
// Lot 15a (20/12/2026, ordre de Franck relayé par le coordinateur : « pourquoi tu n'obliges pas à travailler comme un
// expert développeur professionnel ? »). Étape de la recette (.github/workflows/recette.yml, clone complet) :
// tout lot qui change du code (tout fichier hors docs/ et hors *.md) doit porter docs/lots/LOT-<n>.json avec
//   { lot, auteur, relecteur (≠ auteur), verdict: "pro", graves: 0, base: <SHA d'avant le lot>, relu: <SHA relu>,
//     rapport: "docs/lots/LOT-<n>-relecture.md" (≥ 200 caractères, verdict pro et SHA relu écrits dedans), rapport_sha256 }.
// Contrôles : fiche présente, verdict « pro », 0 GRAVE, relecteur différent de l'auteur, rapport commité à l'empreinte
// annoncée, SHA relu connu et contenu dans la recette, et AUCUN commit de code (hors fusions, hors code déjà sur main)
// qui ne soit pas contenu dans un SHA relu : un code changé après la relecture met la recette au rouge.
// Limite dite : la sincérité du verdict n'est pas prouvable par la machine ; le rapport est commité et son empreinte figée.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// relecture 1 (MOYEN 1) et 4 : seuls les textes .md de docs/ et les fiches de lot sont hors code (docs/*.sql, CLAUDE.md, skills : code)
const HORS_TEXTE = (f) => /^docs\/.+\.md$/.test(f) || /^docs\/lots\/LOT-[A-Za-z0-9-]+\.json$/.test(f);
const FICHE = /^docs\/lots\/LOT-[A-Za-z0-9-]+\.json$/;

// Lot 9.0 (méthode étape 9, M9 b et M-4) : aucun NOUVEAU montant décimal en clair (dépôt public). Toute ligne AJOUTÉE par la
// branche (git diff <principale>...HEAD) dans tout fichier, docs/*.md compris, qui porte un montant d'au moins 4 chiffres avant
// la virgule est refusée. Un retrait n'est jamais bloqué. Le message ne donne que fichier:ligne (journal public), jamais la valeur.
// Exceptions (liste fermée) : tests/donnees-inventees/ ; ligne qui FINIT par le marqueur « // inventé », « # inventé »,
// « /* inventé */ » ou « <!-- inventé --> » (« non inventé », « réinventé », « inventé » dans la phrase : contrôlés) ; .enc sous
// tests/donnees/ ; binaires par leur extension (BINAIRES ci-dessous, contenu non lu). Tout autre fichier est lu en texte
// (--text --no-textconv : un .gitattributes « -diff » ou « binary » ne cache rien) ; une ligne ajoutée avec un octet nul
// (UTF-16, binaire au nom de texte) est refusée : convertir en UTF-8 (choix : refuser plutôt que décoder, rien d'illisible ne passe).
// Limite dite (non vu ; la relecture de chaque lot reste le contrôle de ces cas) : montant de moins de 4 chiffres avant la
// virgule ; euros entiers ; centimes entiers (forme du code, api/_faits.js) ; nombre JSON à 0 ou 1 décimale (JSON.stringify
// retire le zéro final) ; séparateurs autres qu'espace, U+00A0, U+202F, U+2009, U+2007, point (apostrophe : non vue) ou virgule
// des milliers au format anglais ; montant coupé en plusieurs chaînes ; contenu des binaires de la liste ; IP ou version à
// 4 parties de forme « x.123.45.67 » peuvent donner une fausse alerte (marquer ou reformuler).
// Avant chaque git push (la recette bloque après publication des branches, dépôt public) :
//   git fetch origin main && node scripts/controle-lot.mjs --montants
export const MOTIF_MONTANT = /\d[\d \u00a0\u202f\u2009\u2007.]*\d{3}[,.]\d{2}\b|\d{1,3}(?:,\d{3})+\.\d{2}\b/;
const MARQUE_INVENTE = /(?:\/\/|#|\/\*|<!--)[ \t]*inventée?s?[ \t]*(?:\*\/|-->)?\s*$/;
const BINAIRES = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'tif', 'tiff', 'heic', 'pdf', 'zip', 'gz', '7z', 'xlsx', 'xlsm', 'xls', 'docx', 'doc', 'odt', 'ods', 'woff', 'woff2', 'ttf', 'otf', 'eot', 'mp3', 'mp4', 'mov', 'wav'];
const SANS_MONTANT = (f) => /^tests\/donnees-inventees\//.test(f) || /^tests\/donnees\/.*\.enc$/.test(f);
function montantsAjoutes(git, principale) {
  /** @type {string[]} */ const trouves = [];
  /** @type {Set<string>} */ const nuls = new Set();
  let fichier = null, n = 0, entete = false;
  const exclus = BINAIRES.map((e) => `:(exclude,icase,glob)**/*.${e}`);
  for (const l of git('diff', '-M', '--text', '--no-textconv', '--no-color', '--no-ext-diff', '--no-relative', '--src-prefix=a/', '--dst-prefix=b/', '--unified=0', `${principale}...HEAD`, '--', '.', ...exclus).split('\n')) {
    if (l.startsWith('diff --git ')) { fichier = null; entete = true; continue; }
    // en-tête du fichier (jusqu'au 1er @@) : « +++ b/<chemin> »
    if (entete && l.startsWith('+++ ')) { fichier = l === '+++ /dev/null' ? null : l.slice(4).replace(/\t$/, '').replace(/^"(.*)"$/, '$1').replace(/^b\//, ''); continue; }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (h) { n = Number(h[1]); entete = false; continue; }
    if (entete || !fichier || !l.startsWith('+')) continue;
    const t = l.slice(1).normalize('NFC');
    if (t.includes('\0')) { if (!nuls.has(fichier)) { nuls.add(fichier); trouves.push({ m: `${fichier}:${n}`, nul: true }); } }
    else if (!SANS_MONTANT(fichier) && !MARQUE_INVENTE.test(t) && MOTIF_MONTANT.test(t)) trouves.push({ m: `${fichier}:${n}` });
    n++;
  }
  return trouves;
}

/** @param {{ cwd?: string, principale?: string, montantsSeuls?: boolean }} [o] */
export function controlerLot({ cwd = process.cwd(), principale = 'origin/main', montantsSeuls = false } = {}) {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const ok = (...a) => { try { git(...a); return true; } catch { return false; } };
  const lignes = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  /** @type {string[]} */ const erreurs = [];
  // relecture 4 (MOYEN) : un .md de docs/ cité par le code (api/, scripts/, public/, compta/, robots/, pc/) est lu en production : c'est du code
  // chemin écrit entre guillemets ('../docs/X.md', "docs/X.md") : fichier ouvert par le code (une simple mention en commentaire ne compte pas)
  const echappe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const citeParLeCode = (f) => ok('grep', '-q', '-E', `['"](\\.\\./)*${echappe(f)}['"]`, 'HEAD', '--', 'api', 'scripts', 'public', 'compta', 'robots', 'pc');
  const HORS_CODE = (f) => HORS_TEXTE(f) && !(/\.md$/.test(f) && citeParLeCode(f));
  // commits propres à ce lot (hors commits déjà sur la branche principale). Fusion : seul ce qu'elle ajoute à TOUS ses parents
  // compte (--cc : « fusion piégée », relecture 1 GRAVE 1) ; une fusion propre de main n'ajoute rien.
  const commits = lignes(git('log', '--format=%H', `${principale}..HEAD`));
  const parents = (c) => git('rev-list', '--parents', '-n', '1', c).split(' ').slice(1);
  // relecture 2 (GRAVE 1) : une fusion est comparée à la fusion automatique de ses parents (git merge-tree) : tout écart
  // (code ajouté, code de main annulé par « -s ours » ou par un conflit résolu) est du code à faire relire
  // relecture 3 : arbre lu même en cas de conflit (seuls les fichiers résolus à la main comptent) ; fusion à plus de 2 parents
  // = toujours du code à faire relire (« -s ours » à 3 parents annulait un correctif de main)
  const ecartFusion = (c, p) => {
    if (p.length !== 2) return ['(fusion à plus de 2 parents)'];
    const m = spawnSync('git', ['-c', 'core.quotepath=off', 'merge-tree', '--write-tree', p[0], p[1]], { cwd, encoding: 'utf8' });
    const arbre = /^[0-9a-f]{40}$/.test(String(m.stdout || '').split('\n')[0]) ? m.stdout.split('\n')[0] : null;
    return arbre ? lignes(git('diff', '--no-renames', '--name-only', arbre, c)) : ['(fusion illisible)'];
  };
  const fichiersDe = (c) => { const p = parents(c); return p.length > 1 ? ecartFusion(c, p) : lignes(git('diff-tree', '--root', '--no-renames', '--no-commit-id', '--name-only', '-r', c)); };
  for (const { m, nul } of montantsAjoutes(git, principale)) {
    erreurs.push(nul ? `texte illisible ajouté (octet nul : UTF-16 ou binaire) : ${m} (à convertir en UTF-8 pour être contrôlé)`
      : `montant décimal ajouté en clair : ${m} (dépôt public ; données inventées : tests/donnees-inventees/ ou ligne finie par « // inventé », « # inventé », « <!-- inventé --> »)`);
  }
  if (montantsSeuls) return { erreurs, lots: [], commitsCode: 0 };
  const parCommit = commits.map((c) => ({ c, f: fichiersDe(c) }));
  const code = parCommit.filter((x) => x.f.some((f) => !HORS_CODE(f)));
  if (!code.length) return { erreurs, lots: [], commitsCode: 0 };
  const fiches = [...new Set(parCommit.flatMap((x) => x.f).filter((f) => FICHE.test(f)))].filter((f) => existsSync(join(cwd, f)));
  if (!fiches.length) {
    erreurs.push(`code changé (${code.length} commit(s)) sans docs/lots/LOT-<n>.json : verdict « pro » d'un relecteur indépendant et SHA relu obligatoires`);
    return { erreurs, lots: [], commitsCode: code.length };
  }
  /** @type {{ base: string, relu: string }[]} */ const relus = [];
  const lots = fiches.map((f) => {
    let l;
    try { l = JSON.parse(readFileSync(join(cwd, f), 'utf8')); } catch (e) { erreurs.push(`${f} : JSON illisible`); return { fichier: f }; }
    const dire = (m) => erreurs.push(`${f} : ${m}`);
    if (l.verdict !== 'pro') dire(`verdict « ${l.verdict} » (attendu « pro »)`);
    if (l.graves !== 0) dire(`GRAVE restants : ${l.graves} (attendu 0)`);
    if (!l.auteur || !l.relecteur || String(l.auteur).trim().toLowerCase() === String(l.relecteur).trim().toLowerCase()) dire('relecteur absent ou identique à l’auteur (relecture indépendante obligatoire)');
    const rapport = l.rapport && /^docs\/lots\/LOT-[A-Za-z0-9-]+-relecture\.md$/.test(l.rapport) && existsSync(join(cwd, l.rapport)) ? readFileSync(join(cwd, l.rapport), 'utf8') : null;
    if (rapport === null) dire('rapport du relecteur absent (attendu docs/lots/LOT-<n>-relecture.md)');
    // relecture 2 (MOYEN 1 et 2) : verdict écrit « Verdict : pro » (jamais « non »), SHA de base et SHA relu recopiés
    // relecture 3 : 1re ligne exacte « Verdict : pro » ; SHA de base et relu recopiés en entier (40 caractères)
    else if (rapport.trim().length < 200 || rapport.split('\n')[0].trim() !== 'Verdict : pro' || !/^[0-9a-f]{40}$/.test(String(l.relu)) || !/^[0-9a-f]{40}$/.test(String(l.base)) || !rapport.includes(l.relu) || !rapport.includes(l.base)) dire('rapport du relecteur : 1re ligne « Verdict : pro », SHA de base et relu en entier (40 caractères), 200 caractères au moins');
    else if (createHash('sha256').update(readFileSync(join(cwd, l.rapport))).digest('hex') !== l.rapport_sha256) dire('empreinte du rapport du relecteur différente de rapport_sha256 (rapport changé après coup)');
    const connu = (x) => /^[0-9a-f]{7,40}$/.test(String(x || '')) && ok('cat-file', '-e', `${x}^{commit}`);
    // relecture 1 (GRAVE 2) : une fiche ne couvre que les commits de base..relu, jamais le code d'un autre fil fusionné avant base
    if (!connu(l.relu) || !connu(l.base)) dire('SHA relu ou SHA de base inconnu');
    else if (!ok('merge-base', '--is-ancestor', l.relu, 'HEAD')) dire('SHA relu absent de la recette');
    else if (!ok('merge-base', '--is-ancestor', l.base, l.relu) || l.base === l.relu) dire('SHA de base pas antérieur au SHA relu');
    else relus.push({ base: l.base, relu: l.relu });
    return { fichier: f, lot: l.lot, relu: l.relu };
  });
  for (const { c } of code) {
    if (!relus.some((r) => ok('merge-base', '--is-ancestor', c, r.relu) && !ok('merge-base', '--is-ancestor', c, r.base))) erreurs.push(`commit ${c.slice(0, 8)} (${git('log', '-1', '--format=%s', c).slice(0, 70)}) : code changé après la relecture ou jamais relu`);
  }
  return { erreurs, lots, commitsCode: code.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const t0 = Date.now();
  const r = controlerLot({ montantsSeuls: process.argv.includes('--montants') });
  for (const e of r.erreurs) console.log(`::error::Liste pro : ${e}`);
  console.log(`Contrôle des lots : ${r.commitsCode} commit(s) de code, ${r.lots.length} fiche(s), ${r.erreurs.length} erreur(s), ${Date.now() - t0} ms.`);
  process.exit(r.erreurs.length ? 1 : 0);
}
