// Tableau « travail pro » (demande de Franck du 21/12/2026 10 h 35 : preuve à tout moment que le projet est conduit comme par un
// chef de projet et un développeur seniors). 16 métriques (14 du 21/12 10 h 35, 15 et 16 : rôle d'expert-comptable senior, 21/12 12 h 31), chacune verte, rouge ou non mesurée (= rouge), avec sa valeur et sa
// source. Une métrique rouge doit avoir une raison écrite dans config/tableau-pro.json (test bloquant tests/tableau-pro.test.js).
// Usage : node scripts/tableau-pro.mjs (écrit docs/TABLEAU-PRO.md).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { masquerMontants } from './feuille-de-route.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FEUILLE = 'docs/FEUILLE-DE-ROUTE.md';
const ETAT = /^(\d+)\. (✅|🔶|🔁|⬜)/;
// un « Prévu : … » placé après « Fini quand … : » n'est pas un critère : retiré avant le test
const sansPrevu = (/** @type {string} */ l) => l.replace(/(Fini quand[^:]*:)\s*Prévu ?:.*$/i, '$1');
const FINI = { test: (/** @type {string} */ l) => /Fini quand[^:]*: ?\S/.test(sansPrevu(l)) }, FIN_OUVERTE = { test: (/** @type {string} */ l) => /Fini quand[^:]*:\s*$/.test(sansPrevu(l)) }, DATE = /Prévu ?: ?\d\d\/\d\d|prévu le \d\d\/\d\d/i;

/** actions de la feuille : numéro, état, a « Fini quand », a une date (jj/mm) dans l'intitulé ou ses lignes @param {string} t */
export function actions(t) {
  const out = [];
  let attente = false; // « Fini quand … : » en fin de ligne : le critère est dans la sous-ligne suivante
  for (const l of String(t).split('\n')) {
    const m = ETAT.exec(l);
    if (m) { out.push({ n: Number(m[1]), etat: m[2], texte: l, fini: FINI.test(l), date: DATE.test(l) }); attente = FIN_OUVERTE.test(l); }
    else if (out.length && /^\s+\S/.test(l)) {
      const a = out[out.length - 1];
      if (/Fini quand/.test(l)) { a.fini = a.fini || FINI.test(l); attente = FIN_OUVERTE.test(l); } else if (attente) { a.fini = true; attente = false; }
      a.texte += `\n${l}`; if (DATE.test(l)) a.date = true;
    } else if (!/^\s*$/.test(l)) attente = false;
  }
  return out;
}
/** actions ✅ dont le texte (masqué) a changé après avoir été cochées, d'après l'historique git du fichier ;
 * null si pas d'historique ou si une version est illisible (non mesuré, jamais « 0 » par défaut) */
export function rouvertes(git = (/** @type {string[]} */ a) => execFileSync('git', a, { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  let shas;
  try { shas = git(['log', '--format=%H', '--reverse', '--', FEUILLE]).split('\n').filter(Boolean); } catch { return null; }
  if (!shas.length) return null;
  const gel = new Map(), res = new Set();
  for (const s of shas) {
    let t; try { t = git(['show', `${s}:${FEUILLE}`]); } catch { return null; }
    // textes comparés après masquage : un changement du masquage ne « rouvre » pas une action
    const vus = new Map(actions(masquerMontants(t)).map((a) => [a.n, a]));
    for (const [n, txt] of gel) if (!vus.has(n) || vus.get(n).texte !== txt) res.add(n);
    for (const a of vus.values()) if (a.etat === '✅' && !gel.has(a.n)) gel.set(a.n, a.texte);
  }
  return [...res].sort((a, b) => a - b);
}
/** lignes numérotées sans état reconnu (✅ 🔶 🔁 ⬜) @param {string} t */
export function sansEtat(t) { return String(t).split('\n').filter((l) => /^\d+\. /.test(l) && !ETAT.test(l)).map((l) => l.slice(0, 40)); }
/** numéros d'action présents plusieurs fois @param {{ n: number }[]} as */
export function doublons(as) { const vu = new Set(), d = new Set(); for (const a of as) (vu.has(a.n) ? d : vu).add(a.n); return [...d]; }
/** fiches de lot : toutes « pro », 0 grave */
export function fiches(dir = path.join(RACINE, 'docs/lots')) {
  const fs_ = fs.readdirSync(dir).filter((f) => /^LOT-[A-Za-z0-9-]+\.json$/.test(f));
  const mauvaises = fs_.filter((f) => { const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); return j.verdict !== 'pro' || j.graves !== 0; });
  return { n: fs_.length, mauvaises };
}
const lireConfig = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(path.join(RACINE, 'config', f), 'utf8'));
const SOURCE_OFFICIELLE = /\b(?:PCG|CGI|LPF|Code de commerce)\b[^;]*\d|\bBOI-[A-Z]+-[A-Z]/;
const lireRapport = (/** @type {string} */ r) => { if (!r || r.includes('..') || path.isAbsolute(r)) return ''; try { return fs.readFileSync(path.join(RACINE, r), 'utf8'); } catch { return ''; } };
/** rapport du dépôt commençant par « Verdict : pro » avec la ligne « Choix <id> : pro (expert-comptable, <relecteur>) » */
const rapportPro = (/** @type {any} */ c, lire = lireRapport) => {
  const t = lire(String(c.rapport || '')), esc = (/** @type {string} */ x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return /^Verdict : pro\b/.test(t) && new RegExp(`^Choix ${esc(c.id)} : pro \\(expert-comptable, ${esc(String(c.relecteur))}\\)`, 'm').test(t);
};
/** journal des choix comptables : sans source officielle, sans verdict « pro » d'un relecteur nommé */
export function decisionsCompta(j = lireConfig('decisions-compta.json'), lire = lireRapport) {
  const choix = j.choix || [];
  return { choix, sansSource: choix.filter((c) => !SOURCE_OFFICIELLE.test(c.source || '')).map((c) => c.id), sansVerdict: choix.filter((c) => c.verdict !== 'pro' || !String(c.relecteur || '').trim() || !String(c.auteur || '').trim() || c.relecteur === c.auteur || !rapportPro(c, lire)).map((c) => c.id) };
}
/** questions comptables posées à l’utilisateur depuis la date du journal */
export function questionsUtilisateur(j = lireConfig('questions-utilisateur.json')) {
  // journal abîmé (date ou liste absente) : compté comme une question, jamais vert par défaut
  if (!/^\d{4}-\d\d-\d\d$/.test(j.depuis || '') || !Array.isArray(j.questions)) return { depuis: j.depuis, comptables: ['journal illisible'] };
  // une ligne sans date lisible compte comme une question
  return { depuis: j.depuis, comptables: j.questions.filter((q) => q.comptable !== false && (!/^\d{4}-\d\d-\d\d$/.test(q.date || '') || q.date >= j.depuis)).map((q) => `${q.date} ${q.sujet}`) };
}
/** les 16 métriques @returns {{ id: string, nom: string, vert: boolean, valeur: string, source: string }[]} */
export function metriques() {
  const t = fs.existsSync(path.join(RACINE, FEUILLE)) ? fs.readFileSync(path.join(RACINE, FEUILLE), 'utf8') : '';
  const as = actions(t);
  // actions ✅ : finies avec leur preuve, gelées (jamais réécrites) ; la mesure porte sur les actions ouvertes
  const ouvertes = as.filter((a) => a.etat !== '✅');
  const exemptes = new Set(CONFIG().finiesSansFiniQuand || []);
  const sansFini = as.filter((a) => !a.fini && !(a.etat === '✅' && exemptes.has(a.n))).map((a) => a.n), sansDate = ouvertes.filter((a) => !a.date).map((a) => a.n), dbl = doublons(as), se = sansEtat(t);
  const relu = /^Relecture ?: pro \(\d\d\/\d\d\/\d{4}, [^)]+\)/m.test(t);
  const rv = rouvertes();
  const f = fiches(), dc = decisionsCompta(), qf = questionsUtilisateur();
  const nm = (/** @type {string} */ id, /** @type {string} */ nom, /** @type {string} */ source) => ({ id, nom, vert: false, valeur: 'non mesuré', source });
  return [
    { id: '1', nom: 'Actions avec « fini quand » et état, ouvertes avec date prévue, numéros uniques', vert: as.length > 0 && !sansFini.length && !sansDate.length && !dbl.length && !se.length, valeur: `${as.length} actions dont ${ouvertes.length} ouvertes ; sans « fini quand » : ${sansFini.length}${sansFini.length ? ` (${sansFini.join(', ')})` : ''} ; ouvertes sans date prévue : ${sansDate.length}${sansDate.length ? ` (${sansDate.join(', ')})` : ''} ; numéros en double : ${dbl.length} ; sans état : ${se.length}`, source: FEUILLE },
    { id: '2', nom: 'Plan relu « pro » (ligne « Relecture : pro (date, relecteur) »)', vert: relu, valeur: relu ? 'oui' : 'non', source: FEUILLE },
    { id: '3', nom: '0 action ✅ rouverte', vert: Array.isArray(rv) && rv.length === 0, valeur: rv === null ? 'non mesuré (pas d’historique git)' : `${rv.length}${rv.length ? ` (${rv.join(', ')})` : ''}`, source: `historique git de ${FEUILLE}` },
    nm('4', 'Écart durée prévue / réelle ≤ 30 %', 'journal des actions (à créer)'),
    nm('5', 'Avance sur les échéances fiscales', 'échéances par action (à créer)'),
    nm('6', '0 question hors liste, 0 changement sans ordre écrit', 'journal du coordinateur'),
    nm('7', '0 chiffre sans lien vers sa preuve', 'rapports de relecture'),
    nm('8', 'Tests 0 échec et chaque règle compta testée', 'recette + tableau règle ↔ test (à créer)'),
    { id: '9', nom: 'Aucune mise en ligne sans « pro »', vert: f.n > 0 && !f.mauvaises.length, valeur: `${f.n} fiches de lot, ${f.mauvaises.length} sans « pro »`, source: 'docs/lots/*.json + scripts/controle-lot.mjs (recette)' },
    nm('10', 'Rapprochement bancaire à 0,00 par compte et par mois', 'base (soldes)'),
    nm('11', 'Débit = crédit, 0 doublon, réimport = 0 ligne', 'base (journal)'),
    nm('12', 'Lignes de banque avec pièce ou « à prouver »', 'base (liens)'),
    nm('13', 'Compteur « justes » non régressif', 'base (liasse)'),
    nm('14', 'Production sans erreur, robots verts, restauration < 7 jours', 'Vercel, GitHub Actions, sauvegarde'),
    { id: '15', nom: 'Chaque choix comptable : règle, source officielle et verdict « pro » d’un expert-comptable indépendant', vert: dc.choix.length > 0 && !dc.sansSource.length && !dc.sansVerdict.length, valeur: `${dc.choix.length} choix ; sans source : ${dc.sansSource.length}${dc.sansSource.length ? ` (${dc.sansSource.join(', ')})` : ''} ; sans verdict « pro » : ${dc.sansVerdict.length}`, source: 'config/decisions-compta.json' },
    { id: '16', nom: '0 question comptable posée à l’utilisateur', vert: qf.comptables.length === 0, valeur: `${qf.comptables.length} depuis le ${qf.depuis}${qf.comptables.length ? ` (${qf.comptables.join(' ; ')})` : ''}`, source: 'config/questions-utilisateur.json' }
  ];
}
/** texte du tableau @param {ReturnType<typeof metriques>} ms @param {Record<string, string>} raisons */
export function tableau(ms, raisons) {
  const v = ms.filter((m) => m.vert).length;
  return ['# Tableau « travail pro »', '', `Généré par scripts/tableau-pro.mjs. Vert : ${v} sur ${ms.length}.`, '',
    '| N° | Métrique | État | Valeur | Source | Raison si rouge |', '|---|---|---|---|---|---|',
    ...ms.map((m) => `| ${m.id} | ${m.nom} | ${m.vert ? 'vert' : 'rouge'} | ${m.valeur} | ${m.source} | ${m.vert ? '' : raisons[m.id] || '**SANS RAISON**'} |`), ''].join('\n');
}
export const CONFIG = () => JSON.parse(fs.readFileSync(path.join(RACINE, 'config/tableau-pro.json'), 'utf8'));
export const RAISONS = () => CONFIG().raisons || {};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(RACINE, 'docs/TABLEAU-PRO.md'), tableau(metriques(), RAISONS()));
  console.log(tableau(metriques(), RAISONS()));
}
