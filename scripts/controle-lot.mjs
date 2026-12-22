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
const HORS_TEXTE = (f) => /^docs\/.+\.md$/.test(f) || /^docs\/(?:lots|lancements)\/LOT-[A-Za-z0-9-]+\.json$/.test(f);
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

// Consigne 24 de Franck (22/12/2026), « vérifier avant de lancer » et « vérifier avant de dire fini » :
//   - fiche de lancement docs/lancements/LOT-<n>.json, commitée avant le premier code du lot et figée ensuite ;
//     elle porte aussi les cas réels (dont un piège), les pannes possibles et l'avis d'un relecteur sur ces listes ;
//   - champ « fin » de docs/lots/LOT-<n>.json : chaque point de la demande, chaque cas et chaque panne, avec sa preuve ou la raison de ne pas l'avoir fait.
// Champs : docs/lancements/MODELE.json. Nouveaux lots seulement : un lot dont un commit de code part d'un état du dépôt
// qui n'a jamais eu ce modèle avait commencé avant la règle, il est exempté (et nommé dans le journal).
// Ce fichier reste seul (la recette le copie dans /tmp) : ne rien importer d'un autre fichier du dépôt.
// Limites dites (vues par la relecture, pas par la machine) : sincérité des textes ; branche partie exprès d'un vieux commit ;
// nouveau lot qui avale les vieux commits d'un autre fil sans fiche à eux. Vieux lot rebasé sur main : vu comme nouveau (fusionner main).
const MODELE = 'docs/lancements/MODELE.json';
const CONTROLES = ['etapes_avant', 'fichiers_libres', 'donnees_acces', 'risques', 'retour_arriere'];
// Lot lancement-24b (22/12, Franck : « la vraie raison, pour qu'on la corrige ») : cas réels, pannes possibles, avis avant le code.
const PANNES = ['reponse_illisible', 'service_sature', 'donnee_absente'];
// « à remplir » n'est le marqueur du modèle qu'en début de texte (relecture 24b : une phrase normale peut contenir ces mots)
const ecrit = (t) => typeof t === 'string' && !!t.trim() && !/^à remplir/i.test(t.trim().normalize('NFC'));
const rempli = (t) => ecrit(t) && t.trim().length >= 15;
const listeDe = (x) => (Array.isArray(x) ? x : []);
const texte = (t) => (typeof t === 'string' ? t.trim() : '');
const SANS_OBJET = /^[\s«"]*sans[\s-]+objet[\s:,.»"—–-]*/i;
/** « sans objet » accepté pour une panne, mais seulement suivi d'une vraie raison. @param {any} t */
const panneDite = (t) => rempli(t) && (!SANS_OBJET.test(t) || rempli(t.replace(SANS_OBJET, '')));
/** Défauts de la fiche de lancement. @param {any} l @param {any} auteur auteur du lot @returns {string[]} */
export function defautsLancement(l, auteur) {
  if (!l || typeof l !== 'object' || Array.isArray(l)) return ['fiche illisible (objet JSON attendu)'];
  const d = [];
  if (!listeDe(l.demande).length || !listeDe(l.demande).every(rempli)) d.push('« demande » : liste des points demandés, un texte par point');
  for (const c of ['existant', 'preuve_de_fin']) if (!rempli(l[c])) d.push(`« ${c} » absent ou trop court`);
  const cas = listeDe(l.cas_reels);
  if (cas.length < 2) d.push('« cas_reels » : au moins 2 cas, chacun avec « cas » et « attendu »');
  cas.forEach((c, i) => {
    if (!rempli(c?.cas)) d.push(`« cas_reels », cas ${i + 1} : « cas » trop court (15 caractères au moins)`);
    if (!ecrit(c?.attendu)) d.push(`« cas_reels », cas ${i + 1} : « attendu » vide`);
  });
  if (!cas.some((c) => c?.piege === true)) d.push('« cas_reels » : aucun cas piège (piege: true)');
  if (new Set(cas.map((c) => texte(c?.cas).toLowerCase().replace(/\s+/g, ' '))).size !== cas.length) d.push('« cas_reels » : cas en double');
  for (const p of PANNES) if (!panneDite(l.pannes?.[p])) d.push(`panne « ${p} » : ce que fait le code, ou « sans objet : » et la raison`);
  const avis = l.avis_avant_code;
  if (avis?.verdict !== 'pro' || !texte(avis.relecteur) || texte(avis.relecteur).toLowerCase() === texte(auteur).toLowerCase() || !rempli(avis.avis)) d.push('« avis_avant_code » : relecteur différent de l’auteur, verdict « pro » et son avis sur les cas et les pannes, avant le code');
  for (const c of CONTROLES) if (l.controles?.[c]?.ok !== true || !rempli(l.controles[c].preuve)) d.push(`contrôle « ${c} » : ok: true et sa preuve (un « non » se règle avant de lancer)`);
  return d;
}
/** Défauts de la fin du lot, comparée à la demande figée au lancement. @param {any} fin @param {any} lancement @returns {string[]} */
export function defautsFin(fin, lancement) {
  if (!fin || typeof fin !== 'object') return ['champ « fin » absent (points, cas, pannes, tests, retour_arriere, controle_en_ligne)'];
  const d = [];
  // chaque point de la demande et chaque cas réel : repris une fois, avec sa preuve ou la raison de ne pas l'avoir fait
  const comparer = (nom, attendus, donnes, cle) => {
    for (const t of attendus) if (donnes.filter((p) => texte(p?.[cle]) === t).length !== 1) d.push(`fin : ${nom} absent ou en double : « ${t.slice(0, 80)} »`);
    for (const p of donnes) {
      const t = texte(p?.[cle]);
      if (!attendus.includes(t)) d.push(`fin : ${nom} absent de la fiche de lancement (nouveau lot) : « ${t.slice(0, 80)} »`);
      else if (typeof p?.fait !== 'boolean') d.push(`fin : « fait » (true ou false) absent : « ${t.slice(0, 80)} »`);
      else if (!rempli(p.fait ? p.preuve : p.raison)) d.push(`fin : ${p.fait ? 'preuve' : 'raison'} absente ou trop courte : « ${t.slice(0, 80)} »`);
    }
  };
  comparer('point de la demande', listeDe(lancement?.demande).map(texte), listeDe(fin.points), 'demande');
  comparer('cas réel', listeDe(lancement?.cas_reels).map((c) => texte(c?.cas)), listeDe(fin.cas), 'cas');
  for (const p of PANNES) {
    const x = fin.pannes?.[p];
    if (!panneDite(x) && !(x?.fait === false && rempli(x.raison))) d.push(`fin : preuve pour la panne « ${p} » absente (texte ; « sans objet : » et la raison ; ou { "fait": false, "raison": … })`);
  }
  for (const c of ['tests', 'retour_arriere', 'controle_en_ligne']) if (!rempli(fin[c])) d.push(`fin : « ${c} » absent ou trop court`);
  return d;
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
  if (montantsSeuls) return { erreurs, lots: [], exemptes: [], commitsCode: 0 };
  const parCommit = commits.map((c) => ({ c, f: fichiersDe(c) }));
  const code = parCommit.filter((x) => x.f.some((f) => !HORS_CODE(f)));
  if (!code.length) return { erreurs, lots: [], exemptes: [], commitsCode: 0 };
  const fiches = [...new Set(parCommit.flatMap((x) => x.f).filter((f) => FICHE.test(f)))].filter((f) => existsSync(join(cwd, f)));
  if (!fiches.length) {
    erreurs.push(`code changé (${code.length} commit(s)) sans docs/lots/LOT-<n>.json : verdict « pro » d'un relecteur indépendant et SHA relu obligatoires`);
    return { erreurs, lots: [], exemptes: [], commitsCode: code.length };
  }
  /** @type {{ base: string, relu: string, fiche: string, fin: any, auteur: any }[]} */ const relus = [];
  const lots = fiches.map((f) => {
    let l;
    try { l = JSON.parse(readFileSync(join(cwd, f), 'utf8')); } catch { l = null; }
    if (!l || typeof l !== 'object') { erreurs.push(`${f} : JSON illisible`); return { fichier: f }; }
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
    else relus.push({ base: l.base, relu: l.relu, fiche: f, fin: l.fin, auteur: l.auteur });
    return { fichier: f, lot: l.lot, relu: l.relu };
  });
  /** @type {Map<string, typeof relus>} */ const lotsDe = new Map(code.map(({ c }) => [c, relus.filter((r) => ok('merge-base', '--is-ancestor', c, r.relu) && !ok('merge-base', '--is-ancestor', c, r.base))]));
  for (const [c, couvrants] of lotsDe) {
    if (!couvrants.length) erreurs.push(`commit ${c.slice(0, 8)} (${git('log', '-1', '--format=%s', c).slice(0, 70)}) : code changé après la relecture ou jamais relu`);
  }
  // consigne 24 : fiche de lancement et fin, nouveaux lots seulement
  const blob = (c, f) => { try { return git('rev-parse', '--verify', '-q', `${c}:${f}`); } catch { return null; } };
  const avant = (c, f) => parents(c).map((p) => blob(p, f));
  const chemin = (r) => r.fiche.replace('docs/lots/', 'docs/lancements/');
  const commitsDe = (r) => [...lotsDe].filter(([, l]) => l.includes(r)).map(([c]) => c);
  // relecture 1 (M1) : « le modèle a déjà existé avant ce commit », et non « il y est » (l'effacer n'exempte personne)
  const sansModele = (p) => !!p && !git('log', '-1', '--format=%H', p, '--', MODELE);
  const sansRegle = (c) => parents(c).some(sansModele);
  // relecture 1 (M2) : un commit appartient à la fiche la plus étroite qui le couvre ; un nouveau lot qui fusionne un vieux lot n'est pas exempté
  const taille = new Map(relus.map((r) => [r, commitsDe(r).length]));
  const possede = (r, c) => (lotsDe.get(c) || []).every((x) => (taille.get(x) || 0) >= (taille.get(r) || 0));
  // relecture 2 : ancien = un commit de code de sa propre ligne (premiers parents) d'avant la règle, fusions exclues (relecture 3) ; ou un vieux commit simple qui lui
  // appartient ; ou une fiche qui n'a que des fusions, dont une d'avant la règle. Un vieux fil fusionné avec conflit n'exempte pas.
  const anciens = relus.filter((r) => {
    const siens = commitsDe(r).filter((c) => possede(r, c));
    const ligne = new Set(lignes(git('rev-list', '--first-parent', `${r.base}..${r.relu}`)));
    return commitsDe(r).some((c) => ligne.has(c) && parents(c).length === 1 && sansModele(parents(c)[0]))
      || siens.some((c) => parents(c).length === 1 && sansRegle(c))
      || (siens.every((c) => parents(c).length > 1) && siens.some(sansRegle));
  });
  const lanceAvant = (c, r) => { const b = blob('HEAD', chemin(r)); return b !== null && avant(c, chemin(r)).includes(b); };
  for (const r of relus) {
    // relecture 1 (G1) : fiche sans aucun code nouveau (documents seuls, vieille fiche retouchée) : rien à exiger
    if (anciens.includes(r) || !taille.get(r)) continue;
    const dire = (m) => erreurs.push(`${r.fiche} : ${m}`);
    if (blob(principale, r.fiche) !== null) { dire('nom de lot déjà en ligne : prendre un nouveau nom, avec sa propre fiche de lancement'); continue; }
    if (blob('HEAD', chemin(r)) === null) { dire(`fiche de lancement absente : ${chemin(r)} à commiter avant le premier code (modèle : ${MODELE})`); continue; }
    let l = null;
    try { l = JSON.parse(git('show', `HEAD:${chemin(r)}`)); } catch { /* illisible : dit par defautsLancement */ }
    for (const m of defautsLancement(l, r.auteur)) dire(`${chemin(r)} : ${m}`);
    for (const m of defautsFin(r.fin, l)) dire(m);
  }
  // un commit peut être couvert par deux fiches (lots poussés ensemble) : une seule fiche en règle suffit
  for (const [c, couvrants] of lotsDe) {
    const presents = couvrants.filter((r) => blob('HEAD', chemin(r)) !== null);
    if (couvrants.some((r) => anciens.includes(r)) || !presents.length || presents.some((r) => lanceAvant(c, r))) continue;
    erreurs.push(`commit ${c.slice(0, 8)} (${git('log', '-1', '--format=%s', c).slice(0, 70)}) : ${chemin(presents[0])} doit être commitée avant le premier code du lot, puis ne plus changer (demande nouvelle = nouveau lot)`);
  }
  return { erreurs, lots, exemptes: anciens.map((r) => r.fiche), commitsCode: code.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // contrôle d'une fiche de lancement avant le premier code : node scripts/controle-lot.mjs --fiche docs/lancements/LOT-<n>.json
  const i = process.argv.indexOf('--fiche');
  if (i > 0) {
    let l = null;
    try { l = JSON.parse(readFileSync(process.argv[i + 1], 'utf8')); } catch { /* absente ou illisible : dit par defautsLancement */ }
    const d = defautsLancement(l, '');
    console.log(d.length ? d.join('\n') : 'Fiche de lancement complète : la commiter seule, puis coder.');
    process.exit(d.length ? 1 : 0);
  }
  const t0 = Date.now();
  const r = controlerLot({ montantsSeuls: process.argv.includes('--montants') });
  for (const e of r.erreurs) console.log(`::error::Liste pro : ${e}`);
  for (const f of r.exemptes) console.log(`${f} : commencé avant la fiche de lancement (consigne 24), pas exigée.`);
  console.log(`Contrôle des lots : ${r.commitsCode} commit(s) de code, ${r.lots.length} fiche(s), ${r.erreurs.length} erreur(s), ${Date.now() - t0} ms.`);
  process.exit(r.erreurs.length ? 1 : 0);
}
