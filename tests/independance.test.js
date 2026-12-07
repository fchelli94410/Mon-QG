// IND1 (cahier des charges agenda § 4.15, DC01 ; spec technique § 14 ; plan de tests RA-3) : aucune donnée de l'utilisateur
// dans le code de l'organisation. Ce test est écrit au lot 1a, avant tout code.
//  - Les valeurs cherchées sont LUES dans les réglages (config/organisation.json + réglages existants, lecture seule) ;
//    aucune valeur de l'utilisateur n'est écrite ici. Les noms qui ne sont que dans le code sont rangés en empreintes
//    (SHA-256 du mot normalisé, sans sel) : elles évitent seulement d'écrire ces noms en clair, ce n'est pas un secret
//    (dépôt privé).
//  - Familles : 1 prénom et noms ; 2 sociétés, lieux, fournisseurs ; 3 années fixes (année du jour − 10 à + 3, pas de liste
//    de valeurs) ; 4 adresses mail. Recherche sans accents des deux côtés et sans la casse, sauf les mots ambigus (certains
//    noms de fournisseurs sont aussi des mots courants : liste lue dans config/organisation.json › motsAmbigus, casse
//    exacte). Prénom et nom repérés aussi dans un identifiant (camelCase, souligné) et au pluriel.
//  - Hors commentaires (lecteur qui suit les guillemets, les gabarits `…${}…`, les expressions régulières et les blocs) ;
//    « \n », « \t » écrits dans le code sont remplacés par une espace.
//  - Les lignes déjà présentes le jour du relevé sont dans tests/donnees/independance-exception.json, sous forme
//    d'empreintes courtes (ni texte ni numéro de ligne). Ligne fautive hors exception = échec ; empreinte disparue = échec
//    (« retire-la » : seulement si la ligne n'est plus dans le fichier ; une ligne restée mais qui ne correspond plus, par
//    exemple une année sortie de la fenêtre, est tolérée et part au prochain IND1_FIGER). IND1_FIGER=1 n'ajoute jamais
//    rien : il échoue s'il reste une ligne nouvelle ou si la liste des fichiers scannés rétrécit, et n'écrit que
//    l'intersection avec l'exception existante. Création : seulement si le fichier manque et n'est pas suivi par git
//    (sinon IND1_CREER=1). Le périmètre (racine, exclusions, ponts) est gelé par une empreinte gardée dans l'exception,
//    que IND1_FIGER ne réécrit jamais : changer le périmètre = changer cette empreinte à la main (visible au diff).
//      IND1_FIGER=1 TZ=Europe/Paris node --test tests/independance.test.js
//  NON COUVERT (relecture) : un nom absent des réglages ; un nom coupé en morceaux ('Fra' + 'nck') ; les comptes (IBAN,
//  SIRET) et les montants ; les noms de fichiers (ex. le robot `methode-*.yml`, nom existant toléré, à renommer avec la
//  famille 1) ; le contenu des fichiers exclus ci-dessous.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const RACINE = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const lire = (p) => readFileSync(join(RACINE, p), 'utf8');
const json = (p) => JSON.parse(lire(p));
const FICHIER_EXCEPTION = 'tests/donnees/independance-exception.json';

// Plafonds (lignes figées le 07/12/2026) : ne peuvent que baisser. Planchers : garde contre un test qui ne lirait plus rien.
const PLAFONDS = { 1: 239, 2: 125, 3: 17, 4: 11 };
const PLANCHERS = { empreintes: { 1: 16, 2: 7 }, mots: { 1: 2, 2: 61 }, fichiers: 120 };
const MAX_EXCLUSIONS = 100;

// ——— Périmètre : on part des entrées à la racine du dépôt ; toute entrée non classée fait échouer le test.
const RACINE_SCANNEE = ['api', 'public', 'robots', 'scripts', 'outils', '.github', 'vercel.json', 'eslint.config.js', 'package.json', 'tsconfig.json'];
const RACINE_EXCLUE = {
  '.git': 'historique de git', node_modules: 'dépendances installées', '.claude': 'réglages de l’outil Claude Code, pas l’appli',
  pc: 'robot du PC : compta (règle du projet)', config: 'réglages : c’est là que les valeurs doivent être', docs: 'documents',
  reports: 'documents', research_notes: 'documents', tests: 'tests et données de test (hors IND1)', 'CLAUDE.md': 'document',
  'README.md': 'document', 'package-lock.json': 'généré par npm', '.gitignore': 'réglage de git',
};
const SOUS_DOSSIERS_EXCLUS = { 'public/vendor': 'bibliothèque tierce minifiée', 'public/icons': 'images' };
const EXTENSIONS_EXCLUES = /\.(png|jpe?g|gif|ico|webp|pdf|zip|woff2?|ttf|eot|mp3|mp4|xlsx|docx)$/i;
// Compta : préfixes des règles du projet, puis chaque autre fichier exclu avec sa raison. MODULES_COMPTA : importés par au
// moins un fichier compta ; ENTREES_COMPTA : pages, robots, scripts, robots GitHub et actions appelées par une porte
// d'aiguillage (api/home.js, api/_garde.js, api/_outils_notes.js appellent la compta sans en faire partie). Dans les deux
// cas, jamais importés par l'organisation (vérifié plus bas sur les import réels). En cas de doute : scanné (DOUTE_SCANNES).
const PREFIXES_COMPTA = ['api/_lmnp', 'api/_compta', 'api/_banque', 'api/_sites', 'pc/', 'robots/pointage', 'public/lmnp'];
const PORTES = ['api/home.js', 'api/_garde.js', 'api/_outils_notes.js'];
// Ponts : fichiers scannés (importés directement par l'organisation) qui appellent aussi la compta.
const PONTS_SCANNES = ['api/_bilan_nuit.js', 'api/_boite_question.js', 'api/_calendrier.js', 'api/_conservation.js', 'api/_facturx.js', 'api/_locataires.js',
  'api/_papiers_demandes.js', 'api/_rien_en_trop.js', 'api/_tri_collecte.js', 'api/_tri_pieces.js', 'api/_verite.js'];
const DOUTE_SCANNES = ['api/_boite.js', 'api/_mails_envoyes.js', 'api/_cle_pc.js', 'api/_home_ops.js', 'api/_config.js', 'api/_formats.js',
  'api/_commun.js', 'robots/commun.mjs', 'robots/agenda-du-jour.mjs', 'robots/ecran.mjs', 'api/_agenda_societes.js'];
const D = 'déclaration d’impôt', E = 'écritures et comptes des sociétés', P = 'pièces et collecte', C = 'contrôle de la compta',
  X = 'export de la compta', S = 'suivi des exigences compta', M = 'moteur d’un outil compta', R = 'écran d’un outil compta';
const MODULES_COMPTA = {
  'api/_agenda_collecte.js': P, 'api/_annee_close.js': C, 'api/_autocontrole.js': C, 'api/_avant_depot.js': D,
  'api/_boite_arrivee.js': P, 'api/_boites.js': P, 'api/_case_generique.js': P, 'api/_chelsy.js': M, 'api/_chiffres_connus.js': P,
  'api/_cloture.js': E, 'api/_collecte_voyants.js': P, 'api/_comparer_cases.js': D, 'api/_comptes_annuels.js': E,
  'api/_controle_quotidien.js': C, 'api/_controles.js': C, 'api/_controles_compta.js': C, 'api/_copie_test.js': C, 'api/_declaration_archives.js': D,
  'api/_declaration_controles.js': D, 'api/_doublons.js': P, 'api/_dri3916.js': D, 'api/_ecart_n1.js': C, 'api/_ecritures.js': E,
  'api/_export_pdf.js': X, 'api/_export_tables.js': X, 'api/_facture_controle.js': P, 'api/_fci.js': M,
  'api/_fec.js': E, 'api/_fec_conformite.js': E, 'api/_feuille.js': D, 'api/_fiche_passage.js': P, 'api/_foncier.js': D, 'api/_gestion.js': M,
  'api/_gestion_debits.js': M, 'api/_historique_versements.js': P, 'api/_liasse_is.js': E, 'api/_nom_range.js': P,
  'api/_paypal.js': P, 'api/_perso.js': M, 'api/_pieces.js': P, 'api/_plan_b.js': D,
  'api/_porte.js': C, 'api/_rapprochement.js': P, 'api/_registre39c.js': E, 'api/_reglees.js': C,
  'api/_regles_gel.js': C, 'api/_releves.js': E, 'api/_saisie_relue.js': D, 'api/_signature.js': D, 'api/_societes_annuel.js': E,
  'api/_societes_suivi.js': E, 'api/_suivi.js': S, 'api/_suivi_deduits.js': E, 'api/_suivi_lire.js': S, 'api/_suivi_reel.js': S,
  'api/_tva_declarations.js': E, 'api/_veille.js': D,
};
const ENTREES_COMPTA = {
  'api/_controle_controle.js': `${C}, action de la porte home.js`, 'api/_moyen_paiement.js': `${P}, action des portes home.js et _outils_notes.js`,
  'api/_ops_compta.js': `${R}, action de la porte home.js`, 'api/_pieces_taux.js': `${P}, action de la porte _outils_notes.js`,
  'api/_reglees_ecrire.js': `${C}, action de la porte _outils_notes.js`, 'api/_trancher.js': `${C}, action de la porte home.js`,
  'api/_export_mensuel.js': `${X}, op=export-mensuel lancée par le robot compta pieces.yml`,
  'api/_regime.js': `${D}, règle fiscale lue seulement par ses tests`,
  ...Object.fromEntries(['apres-depot.js', 'chelsy.html', 'chelsy.js', 'comptes.html', 'comptes.js', 'decision-erreur.js', 'depenses.js', 'fci.html',
    'fci.js', 'feuille.js', 'gestion.html', 'gestion.js', 'liasse-is.js', 'ou-trouver.js', 'perso.html', 'perso.js', 'sites.html', 'sites.js',
    'suivi.html', 'suivi.js', 'trancher.js'].map((n) => [`public/${n}`, R])),
  'robots/depenses.mjs': 'robot des dépenses des sociétés', 'robots/ohm.mjs': 'robot des factures d’énergie', 'robots/releves_lecture.mjs': 'lecture des relevés bancaires',
  'robots/sites.mjs': 'robots des sites de factures', 'scripts/export-compta.mjs': X, 'scripts/mesure-rapprochement.mjs': P, 'scripts/plan-b.mjs': D,
  'scripts/tableau-sites-excel.py': 'tableau des sites de factures', '.github/workflows/lmnp-point.yml': 'point des documents compta',
  '.github/workflows/lmnp-pointage.yml': 'pointage bancaire', '.github/workflows/pieces.yml': 'fiches des pièces compta',
  '.github/workflows/robot-ohm.yml': 'robot des factures d’énergie', '.github/workflows/robots-sites.yml': 'robots des sites de factures',
};
const EXCLUS_COMPTA = { ...MODULES_COMPTA, ...ENTREES_COMPTA };
// Empreinte du périmètre (gelée dans l'exception, jamais réécrite par IND1_FIGER).
export const empreintePerimetre = () => createHash('sha256').update(JSON.stringify({
  RACINE_SCANNEE: [...RACINE_SCANNEE].sort(), RACINE_EXCLUE: Object.keys(RACINE_EXCLUE).sort(), SOUS_DOSSIERS_EXCLUS: Object.keys(SOUS_DOSSIERS_EXCLUS).sort(),
  EXTENSIONS_EXCLUES: EXTENSIONS_EXCLUES.source, PREFIXES_COMPTA, PORTES: [...PORTES].sort(), PONTS_SCANNES: [...PONTS_SCANNES].sort(),
  DOUTE_SCANNES: [...DOUTE_SCANNES].sort(), MODULES_COMPTA: Object.keys(MODULES_COMPTA).sort(), ENTREES_COMPTA: Object.keys(ENTREES_COMPTA).sort(),
})).digest('hex');
// Racine : fichiers suivis par git (ignore .env.local, coverage…) ; hors dépôt git, liste du dossier.
function entreesRacine() {
  try {
    const l = execFileSync('git', ['ls-files', '-z'], { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return [...new Set(l.split('\0').filter(Boolean).map((p) => p.split('/')[0]))];
  } catch { return readdirSync(RACINE); }
}
function suiviParGit(p) {
  try { execFileSync('git', ['ls-files', '--error-unmatch', p], { cwd: RACINE, stdio: 'ignore' }); return true; } catch { return false; }
}

function parcourir(d) {
  if (SOUS_DOSSIERS_EXCLUS[d]) return [];
  if (!statSync(join(RACINE, d)).isDirectory()) return [d];
  return readdirSync(join(RACINE, d)).filter((n) => n !== '__pycache__').flatMap((n) => parcourir(`${d}/${n}`));
}
const estCompta = (p) => PREFIXES_COMPTA.some((x) => p.startsWith(x)) || Boolean(EXCLUS_COMPTA[p]);
export const fichiersOrganisation = () => RACINE_SCANNEE.filter((d) => existsSync(join(RACINE, d))).flatMap(parcourir)
  .filter((p) => !EXTENSIONS_EXCLUES.test(p) && !estCompta(p)).sort();

// ——— Valeurs de l'utilisateur, lues dans les réglages (jamais écrites ici).
const sansParentheses = (s) => String(s || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
export function valeursUtilisateur(org = json('config/organisation.json')) {
  const lmnp = json('config/lmnp.json');
  const factures = json('config/factures.json');
  const demandes = json('config/demandes.json');
  const biens = (lmnp.biens || []).filter((b) => b.type === 'bien').flatMap((b) => [b.nomCourt, sansParentheses(b.nom)]);
  const societes = Object.values(factures.societes || {}).flatMap((s) => [s.nom, ...(s.noms || [])]);
  const contacts = Object.values(demandes.contacts || {}).map((c) => c.nom);
  const sci = (demandes.sci2072 || []).map((s) => s.nom);
  const net = (l) => [...new Set(l.map((x) => String(x || '').trim()).filter((x) => x.length >= 3))];
  const emp = org.empreintes || {};
  const ambigus = net(org.motsAmbigus || []);
  const tous2 = net([...(org.societes || []), ...(org.lieux || []), ...(org.fournisseurs || []), ...biens, ...societes, ...contacts, ...sci]);
  return {
    1: { mots: net([org.prenom, org.nom, ...(org.personnes || [])]), empreintes: emp.personnes || [] },
    2: { mots: tous2.filter((m) => !ambigus.includes(m)), ambigus, empreintes: emp.societesLieux || [] },
    4: { domaines: net((org.adresses || {}).domaines || []), identifiants: net((org.adresses || {}).identifiants || []) },
  };
}

// ——— Lecteur : rend, pour chaque ligne, sa partie « code » (commentaires retirés, textes et gabarits gardés).
const AVANT_REGEX = /[(,=:[!&|?{};+\-*%<>~^]$|(?:^|[^\w$])(?:return|typeof|case|in|of|delete|void|throw|new|else|do)$/;
function lecteurJs() {
  const etat = { bloc: false, pile: [], tpl: false };
  return (l) => {
    let out = '';
    let i = 0;
    const n = l.length;
    while (i < n) {
      const c = l[i];
      const d = l[i + 1];
      if (etat.bloc) { if (c === '*' && d === '/') { etat.bloc = false; i += 2; out += ' '; } else i++; continue; }
      if (etat.tpl) {
        if (c === '\\') { out += c + (d ?? ''); i += 2; continue; }
        if (c === '`') { etat.tpl = false; out += c; i++; continue; }
        if (c === '$' && d === '{') { etat.tpl = false; etat.pile.push(0); out += '${'; i += 2; continue; }
        out += c; i++; continue;
      }
      if (c === '/' && d === '/') break;
      if (c === '/' && d === '*') { etat.bloc = true; i += 2; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && l[j] !== c) j += l[j] === '\\' ? 2 : 1;
        out += l.slice(i, j + 1); i = j + 1; continue;
      }
      if (c === '`') { etat.tpl = true; out += c; i++; continue; }
      if (c === '/' && AVANT_REGEX.test(out.trimEnd() || '(')) {
        let j = i + 1; let classe = false;
        while (j < n && (classe || l[j] !== '/')) { if (l[j] === '\\') j++; else if (l[j] === '[') classe = true; else if (l[j] === ']') classe = false; j++; }
        out += l.slice(i, j + 1); i = j + 1; continue;
      }
      if (etat.pile.length && c === '{') etat.pile[etat.pile.length - 1]++;
      if (etat.pile.length && c === '}') {
        if (etat.pile[etat.pile.length - 1] === 0) { etat.pile.pop(); etat.tpl = true; out += c; i++; continue; }
        etat.pile[etat.pile.length - 1]--;
      }
      out += c; i++;
    }
    return out;
  };
}
function sansDiese(l) { // # hors guillemets, en début de ligne ou après une espace (YAML, shell, Python)
  let q = '';
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(l[i - 1]))) return l.slice(0, i);
  }
  return l;
}
export function lignesDeCode(chemin, texte) {
  const lignes = texte.split(/\r?\n/);
  if (/\.(json|webmanifest)$/.test(chemin)) return lignes;
  if (/\.(ya?ml|sh|py)$/.test(chemin)) return lignes.map(sansDiese);
  if (/\.bat$/i.test(chemin)) return lignes.map((l) => (/^\s*(rem\b|::)/i.test(l) ? '' : l));
  if (/\.css$/.test(chemin)) {
    let bloc = false;
    return lignes.map((l) => l.split(/(\/\*|\*\/)/).filter((x) => {
      if (x === '/*') { bloc = true; return false; }
      if (x === '*/') { bloc = false; return false; }
      return !bloc;
    }).join(' '));
  }
  if (/\.(html|svg)$/.test(chemin)) {
    const js = lecteurJs();
    let comm = false; let script = false;
    return lignes.map((l) => {
      let out = ''; let reste = l;
      while (reste) {
        if (comm) { const k = reste.indexOf('-->'); if (k < 0) { reste = ''; break; } comm = false; reste = reste.slice(k + 3); continue; }
        if (script) {
          const k = reste.search(/<\/script>/i);
          out += js(k < 0 ? reste : reste.slice(0, k));
          if (k < 0) break;
          script = false; out += '</script>'; reste = reste.slice(k + 9); continue;
        }
        const kc = reste.indexOf('<!--'); const ks = reste.search(/<script\b[^>]*>/i);
        if (kc < 0 && ks < 0) { out += reste; break; }
        if (kc >= 0 && (ks < 0 || kc < ks)) { out += reste.slice(0, kc); comm = true; reste = reste.slice(kc + 4); continue; }
        const fin = reste.indexOf('>', ks) + 1;
        out += reste.slice(0, fin); script = true; reste = reste.slice(fin);
      }
      return out;
    });
  }
  const js = lecteurJs();
  return lignes.map(js);
}

// ——— Familles.
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sansAccents = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '');
// même transformation des deux côtés : sans accents, « \n » → espace, identifiants coupés (camelCase, souligné)
export const transformer = (s) => sansAccents(s).replace(/\\[ntr]/g, ' ').replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').replace(/_+/g, ' ');
const motsRe = (mots, drapeaux, pluriel = '') => (mots.length
  ? new RegExp(`(?<![\\p{L}\\d])(?:${mots.map(transformer).sort((a, b) => b.length - a.length).map(echapper).join('|')})${pluriel}(?![\\p{L}\\d])`, drapeaux)
  : null);
export const normaliser = (s) => sansAccents(String(s)).toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
const CACHE = new Map();
export const empreinte = (s, n = 16) => {
  const k = `${n}:${s}`;
  if (!CACHE.has(k)) CACHE.set(k, createHash('sha256').update(s).digest('hex').slice(0, n));
  return CACHE.get(k);
};
function contientEmpreinte(ligne, liste) {
  if (!liste.size) return false;
  const m = normaliser(ligne).split(' ').filter(Boolean);
  for (let i = 0; i < m.length; i++) for (let n = 1; n <= 3 && i + n <= m.length; n++) if (liste.has(empreinte(m.slice(i, i + n).join(' ')))) return true;
  return false;
}
// Années : année du jour − 10 à + 3. Liste PERMANENTE (pas l'exception) : versions d'API exactes et numéros de formulaires.
const AN = new Date().getFullYear();
const FENETRES = new Map();
const annees = (an) => {
  if (!FENETRES.has(an)) FENETRES.set(an, new RegExp(`(?<!\\d)(?:${Array.from({ length: 14 }, (_, i) => an - 10 + i).join('|')})(?!\\d)`));
  return FENETRES.get(an);
};
export const PERMANENTS = [
  /\bPROTOCOL = '2025-06-18'/g, /\bNOTION_VERSION = '2026-03-11'/g, /'X-GitHub-Api-Version': '2022-11-28'/g, // versions d'API (MCP, Notion, GitHub)
  /(?<!\d)(?:2031|2033|2035|2042|2044|2047|2050|2051|2053|2065|2072|2074|2086)(?!\d)/g, // numéros de formulaires fiscaux
];

export function familles(code, v, an = AN) {
  const r = [];
  const t = transformer(code);
  v.re1 ??= motsRe(v[1].mots, 'iu', 's?');
  v.re2 ??= motsRe(v[2].mots, 'iu');
  v.re2c ??= motsRe(v[2].ambigus, 'u');
  v.e1 ??= new Set(v[1].empreintes);
  v.e2 ??= new Set(v[2].empreintes);
  v.re4 ??= (v[4].domaines.length || v[4].identifiants.length)
    ? new RegExp([...v[4].domaines.map((d) => echapper(d).replace(/\\\./g, '\\\\?\\.')), ...v[4].identifiants.map(echapper)].join('|'), 'i')
    : null;
  if ((v.re1 && v.re1.test(t)) || contientEmpreinte(t, v.e1)) r.push(1);
  if ((v.re2 && v.re2.test(t)) || (v.re2c && v.re2c.test(t)) || contientEmpreinte(t, v.e2)) r.push(2);
  if (annees(an).test(PERMANENTS.reduce((s, re) => s.replace(re, ' '), code))) r.push(3);
  if (v.re4 && v.re4.test(code)) r.push(4);
  return r;
}

// Relevé : { fichier: { famille: [empreintes des lignes fautives] } }
export function releve(v = valeursUtilisateur(), fichiers = fichiersOrganisation()) {
  const out = {};
  for (const f of fichiers) {
    for (const code of lignesDeCode(f, lire(f))) {
      if (!code.trim()) continue;
      for (const fam of familles(code, v)) ((out[f] ??= {})[fam] ??= []).push(empreinte(code.trim().replace(/\s+/g, ' '), 12));
    }
  }
  return out;
}
const compter = (r) => {
  const c = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const f of Object.values(r)) for (const [fam, l] of Object.entries(f)) c[fam] += l.length;
  return c;
};
const empreinteLigne = (code) => empreinte(code.trim().replace(/\s+/g, ' '), 12);
const PRESENTES = new Map();
function lignesPresentes(f) {
  if (!PRESENTES.has(f)) {
    PRESENTES.set(f, new Set(existsSync(join(RACINE, f)) && statSync(join(RACINE, f)).isFile()
      ? lignesDeCode(f, lire(f)).filter((l) => l.trim()).map(empreinteLigne) : []));
  }
  return PRESENTES.get(f);
}
// Différence de multiensembles : lignes du relevé absentes de l'exception (nouvelles) et l'inverse (disparues).
function comparer(r, ex) {
  const nouvelles = []; const disparues = []; const garde = {};
  for (const f of new Set([...Object.keys(r), ...Object.keys(ex)])) {
    for (const fam of ['1', '2', '3', '4']) {
      const reste = [...((ex[f] || {})[fam] || [])];
      for (const h of (r[f] || {})[fam] || []) {
        const i = reste.indexOf(h);
        if (i >= 0) { reste.splice(i, 1); ((garde[f] ??= {})[fam] ??= []).push(h); } else nouvelles.push(`${f} (famille ${fam})`);
      }
      // disparue = ligne qui n'est plus dans le fichier ; restée mais sortie des familles (année vieillie) = tolérée
      for (const h of reste) if (!lignesPresentes(f).has(h)) disparues.push(`${f} (famille ${fam}, ${h})`);
    }
  }
  return { nouvelles, disparues, garde };
}

test('IND1 : périmètre classé depuis la racine, exclusions compta vérifiées sur les import réels', () => {
  const inconnues = entreesRacine().filter((n) => !RACINE_SCANNEE.includes(n) && !RACINE_EXCLUE[n]);
  assert.deepEqual(inconnues, [], `entrées à la racine non classées (les scanner ou les exclure avec une raison) : ${inconnues.join(', ')}`);
  assert.ok(Object.keys(EXCLUS_COMPTA).length <= MAX_EXCLUSIONS, `liste d’exclusions compta trop longue (${Object.keys(EXCLUS_COMPTA).length} > ${MAX_EXCLUSIONS})`);
  const absents = Object.keys(EXCLUS_COMPTA).filter((p) => !existsSync(join(RACINE, p)));
  assert.deepEqual(absents, [], `fichiers exclus qui n’existent plus : les retirer de la liste : ${absents.join(', ')}`);
  for (const p of DOUTE_SCANNES) assert.ok(!estCompta(p), `${p} : fichier à trancher, scanné en cas de doute`);
  for (const p of PONTS_SCANNES) assert.ok(!estCompta(p) && existsSync(join(RACINE, p)), `${p} : pont, doit exister et rester scanné`);
  // import réels : un fichier exclu ne doit être importé que par la compta (ou une porte d'aiguillage)
  const tous = ['api', 'public', 'robots', 'scripts'].flatMap(parcourir).filter((p) => /\.(m?js|html)$/.test(p));
  const importeurs = {};
  for (const f of tous) {
    for (const m of lire(f).matchAll(/(?:from\s*|import\s*\(\s*|src=)['"]([^'"]+)['"]/g)) {
      const c = m[1].split('?')[0];
      if (!c.startsWith('.') && !c.startsWith('/')) continue;
      const cible = c.startsWith('/') ? `public${c}` : posix.normalize(posix.join(posix.dirname(f), c));
      (importeurs[cible] ??= []).push(f);
    }
  }
  const fautifs = Object.keys(EXCLUS_COMPTA).flatMap((p) => (importeurs[p] || [])
    .filter((x) => !estCompta(x) && !PORTES.includes(x) && !DOUTE_SCANNES.includes(x) && !PONTS_SCANNES.includes(x)).map((x) => `${p} importé par ${x}`));
  assert.deepEqual(fautifs, [], `fichier exclu comme compta mais importé par l’organisation : le scanner (le retirer de EXCLUS_COMPTA) : ${fautifs.join(' ; ')}`);
  const orphelins = Object.keys(MODULES_COMPTA).filter((p) => !(importeurs[p] || []).some((x) => x !== p && estCompta(x)));
  assert.deepEqual(orphelins, [], `module exclu qu’aucun fichier compta n’importe : le scanner, ou le ranger dans ENTREES_COMPTA avec sa raison : ${orphelins.join(', ')}`);
  for (const [p, r] of Object.entries(ENTREES_COMPTA)) assert.ok(r && r.length >= 10, `${p} : entrée compta sans raison`);
  if (existsSync(join(RACINE, FICHIER_EXCEPTION))) {
    assert.equal(json(FICHIER_EXCEPTION).empreinte_perimetre, empreintePerimetre(),
      'périmètre changé (racine, exclusions, ponts, doute) : si c’est voulu, recopier à la main la nouvelle empreinte dans l’exception (visible au diff)');
  }
});

test('IND1 : les valeurs de l’utilisateur sont lues dans les réglages (planchers, garde contre un test vide)', () => {
  const v = valeursUtilisateur();
  assert.ok(v[1].mots.length >= PLANCHERS.mots[1], `famille 1 : ${v[1].mots.length} mots lus, plancher ${PLANCHERS.mots[1]} (réglages vides = test refusé)`);
  assert.ok(v[2].mots.length + v[2].ambigus.length >= PLANCHERS.mots[2], `famille 2 : ${v[2].mots.length + v[2].ambigus.length} mots lus, plancher ${PLANCHERS.mots[2]}`);
  assert.ok(v[1].empreintes.length >= PLANCHERS.empreintes[1], `famille 1 : ${v[1].empreintes.length} empreintes, plancher ${PLANCHERS.empreintes[1]}`);
  assert.ok(v[2].empreintes.length >= PLANCHERS.empreintes[2], `famille 2 : ${v[2].empreintes.length} empreintes, plancher ${PLANCHERS.empreintes[2]}`);
  assert.ok([...v[1].empreintes, ...v[2].empreintes].every((h) => /^[0-9a-f]{16}$/.test(h)), 'empreintes de 16 signes hexadécimaux');
  assert.ok(v[4].domaines.length + v[4].identifiants.length >= 1, 'adresses lues dans config/organisation.json');
  const exemple = json('config/organisation.exemple.json');
  assert.deepEqual(Object.keys(exemple).sort(), Object.keys(json('config/organisation.json')).sort(), 'l’exemple vide a les mêmes clés que les réglages');
  const n = fichiersOrganisation().length;
  assert.ok(n >= PLANCHERS.fichiers, `${n} fichiers de l’organisation lus, plancher ${PLANCHERS.fichiers}`);
});

test('IND1 : aucune nouvelle valeur de l’utilisateur dans le code de l’organisation ; l’exception ne fait que rétrécir', () => {
  const r = releve();
  const c = compter(r);
  const existe = existsSync(join(RACINE, FICHIER_EXCEPTION));
  const scannes = fichiersOrganisation();
  // la liste des fichiers scannés ne rétrécit pas (un fichier encore présent dans le dépôt reste scanné)
  const sortis = existe ? (json(FICHIER_EXCEPTION).scannes || []).filter((f) => !scannes.includes(f) && existsSync(join(RACINE, f))) : [];
  if (process.env.IND1_FIGER === '1') {
    let fichiers = r;
    let perimetre = empreintePerimetre();
    if (existe) {
      const ex = json(FICHIER_EXCEPTION);
      assert.deepEqual(sortis, [], `IND1_FIGER refuse : fichiers qui ne sont plus scannés : ${sortis.join(', ')}`);
      const { nouvelles, garde } = comparer(r, ex.fichiers);
      assert.deepEqual(nouvelles, [], `IND1_FIGER n’ajoute jamais : lignes nouvelles à corriger d’abord : ${nouvelles.join(' ; ')}`);
      fichiers = garde;
      perimetre = ex.empreinte_perimetre; // jamais réécrite par IND1_FIGER
      for (const fam of [1, 2, 3, 4]) assert.ok(compter(fichiers)[fam] <= PLAFONDS[fam], `famille ${fam} au-dessus du plafond ${PLAFONDS[fam]}`);
    } else {
      assert.ok(!suiviParGit(FICHIER_EXCEPTION) || process.env.IND1_CREER === '1',
        `${FICHIER_EXCEPTION} est suivi par git mais manque : le remettre (git checkout) ; recréer seulement avec IND1_CREER=1`);
    }
    writeFileSync(join(RACINE, FICHIER_EXCEPTION), JSON.stringify({
      _note: 'IND1 : lignes du code de l’organisation qui contiennent encore une valeur de l’utilisateur (empreinte SHA-256 de la ligne, 12 signes ; ni texte ni numéro de ligne). Ne peut que rétrécir : chaque famille corrigée retire ses lignes. Familles : 1 prénom et noms, 2 sociétés, lieux et fournisseurs, 3 années fixes, 4 adresses mail. empreinte_perimetre : jamais réécrite par IND1_FIGER (la changer à la main si le périmètre change). scannes : fichiers lus, la liste ne peut que grandir.',
      fige_le: existe ? json(FICHIER_EXCEPTION).fige_le : new Date().toISOString().slice(0, 10),
      retreci_le: existe ? new Date().toISOString().slice(0, 10) : undefined,
      commande: 'IND1_FIGER=1 TZ=Europe/Paris node --test tests/independance.test.js',
      empreinte_perimetre: perimetre,
      scannes,
      comptes: compter(fichiers),
      fichiers: Object.fromEntries(Object.entries(fichiers).sort().map(([f, x]) => [f, Object.fromEntries(Object.entries(x).sort().map(([k, l]) => [k, [...l].sort()]))])),
    }, null, 1) + '\n');
    return;
  }
  assert.ok(existe, `${FICHIER_EXCEPTION} manque`);
  const ex = json(FICHIER_EXCEPTION);
  assert.deepEqual(sortis, [], `fichiers qui ne sont plus scannés (périmètre rétréci) : ${sortis.join(', ')}`);
  for (const fam of [1, 2, 3, 4]) {
    assert.ok(ex.comptes[fam] <= PLAFONDS[fam], `exception, famille ${fam} : ${ex.comptes[fam]} lignes au-dessus du plafond ${PLAFONDS[fam]}`);
    assert.equal(compter(ex.fichiers)[fam], ex.comptes[fam], `exception, famille ${fam} : le compte ne correspond pas aux empreintes`);
  }
  const { nouvelles, disparues } = comparer(r, ex.fichiers);
  assert.deepEqual(nouvelles, [], `valeur de l’utilisateur écrite en dur (la lire dans config/organisation.json ou les données) ; une ligne figée modifiée compte comme nouvelle : corriger sa valeur. Lignes : ${nouvelles.join(' ; ')}`);
  assert.deepEqual(disparues, [], `ligne corrigée ou disparue : retire-la de ${FICHIER_EXCEPTION} (commande IND1_FIGER=1, voir en tête) : ${disparues.join(' ; ')}`);
  for (const fam of [1, 2, 3, 4]) assert.ok(c[fam] <= PLAFONDS[fam], `famille ${fam} : ${c[fam]} lignes, plafond ${PLAFONDS[fam]}`);
});

test('IND1 : la recherche voit les cas difficiles et ignore commentaires, versions d’API et formulaires', () => {
  const org = json('config/organisation.json');
  const v = valeursUtilisateur();
  const P1 = org.prenom;
  assert.deepEqual(familles(`'Salutations.\\n${P1}'`, v), [1], 'prénom collé à « \\n »');
  assert.deepEqual(familles(`x = '${P1.toUpperCase()}'`, v), [1], 'prénom en capitales');
  assert.deepEqual(familles(`const regles${P1} = 1`, v), [1], 'prénom dans un identifiant camelCase');
  assert.deepEqual(familles(`les ${P1}s`, v), [1], 'prénom au pluriel');
  assert.deepEqual(familles(`'${AN + 1}-01-01'`, v), [3], 'année proche');
  assert.deepEqual(familles(`const PROTOCOL = '2025-06-18';`, v), [], 'version d’API connue, année dans la fenêtre : liste permanente');
  assert.deepEqual(familles('formulaire 2042 et 2033', v), [], 'numéros de formulaires');
  assert.deepEqual(familles('formulaires 2031, 2033 et 2035', v, 2033), [], 'numéros de formulaires DANS la fenêtre (année du jour 2033)');
  assert.deepEqual(familles(`'2032-01-01'`, v, 2033), [3], 'une vraie année dans la même fenêtre reste trouvée');
  assert.deepEqual(familles(`'${AN - 11}-01-01'`, v), [], 'année sortie de la fenêtre (vieillie) : plus cherchée');
  assert.ok(familles(`m = 'x@${org.adresses.domaines[0]}'`, v).includes(4), 'adresse');
  assert.ok(familles(`/@${org.adresses.domaines[0].replace('.', '\\.')}$/`, v).includes(4), 'adresse dans une expression régulière');
  for (const amb of v[2].ambigus.filter((m) => m !== m.toLowerCase())) {
    assert.ok(!familles(`une couleur ${amb.toLowerCase()} ici`, v).includes(2), 'mot ambigu en minuscules ignoré');
    assert.ok(familles(`une couleur ${amb} ici`, v).includes(2), 'mot ambigu avec sa casse trouvé');
  }
  assert.deepEqual(lignesDeCode('a.js', `// ${P1}\n/* ${P1}\n${P1} */ x = 2;\nx = 1; // ${P1}\nconst u = 'https://a.b'; // ${P1}`),
    ['', '', '  x = 2;', 'x = 1; ', "const u = 'https://a.b'; "], 'commentaires retirés, code gardé après un bloc, // dans un texte gardé');
  assert.equal(lignesDeCode('a.js', `const t = \`début\n// ${P1}\n* ${P1}\nfin\`;`)[1], `// ${P1}`, 'ligne // dans un gabarit gardée');
  assert.deepEqual(lignesDeCode('a.yml', `a: "x # ${P1}" # ${P1}`), [`a: "x # ${P1}" `], '# dans un texte gardé (YAML)');
});
