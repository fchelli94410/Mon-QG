// Tableau « travail pro » (demande de Franck du 21/12/2026 10 h 35 : preuve à tout moment que le projet est conduit comme par un
// chef de projet et un développeur seniors). 17 métriques (14 du 21/12 10 h 35, 15 et 16 : rôle d'expert-comptable senior, 21/12 12 h 31 ; 17 : durée des robots, lot « robot incrémental »), chacune verte, rouge ou non mesurée (= rouge), avec sa valeur et sa
// source. Une métrique rouge doit avoir une raison écrite dans config/tableau-pro.json (test bloquant tests/tableau-pro.test.js).
// Usage : node scripts/tableau-pro.mjs (écrit docs/TABLEAU-PRO.md et docs/tableau-nuit.json, copie des métriques 10 à 14 mesurées chaque nuit). Métrique 17 mesurée seulement avec GH_TOKEN (API GitHub), sinon « non mesurée » = rouge.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { masquerMontants } from './feuille-de-route.mjs';
import { sourceOfficielle } from './controle-lot.mjs';
import { NOMS, sortieSure } from '../compta/preuves/tableau-nuit.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FEUILLE = 'docs/FEUILLE-DE-ROUTE.md';
// ❌ : action décochée (sa reprise est écrite dans config/tableau-pro.json) ; elle compte comme ouverte
const ETAT = /^(\d+(?: (?:bis|ter|quater|quinquies|sexies))?)\. (✅|🔶|🔁|⬜|❌)/;
const numero = (/** @type {string} */ n) => (/^\d+$/.test(n) ? Number(n) : n);
// un « Prévu : … » placé après « Fini quand … : » n'est pas un critère : retiré avant le test
const sansPrevu = (/** @type {string} */ l) => l.replace(/(Fini quand[^:]*:)\s*Prévu ?:.*$/i, '$1');
const FINI = { test: (/** @type {string} */ l) => /Fini quand[^:]*: ?\S/.test(sansPrevu(l)) }, FIN_OUVERTE = { test: (/** @type {string} */ l) => /Fini quand[^:]*:\s*$/.test(sansPrevu(l)) }, DATE = /Prévu ?: ?\d\d\/\d\d|prévu le \d\d\/\d\d/i;

/** actions de la feuille : numéro, état, a « Fini quand », a une date (jj/mm) dans l'intitulé ou ses lignes @param {string} t */
export function actions(t) {
  const out = [];
  let attente = false; // « Fini quand … : » en fin de ligne : le critère est dans la sous-ligne suivante
  for (const l of String(t).split('\n')) {
    const m = ETAT.exec(l);
    if (m) { out.push({ n: numero(m[1]), etat: m[2], texte: l, fini: FINI.test(l), date: DATE.test(l) }); attente = FIN_OUVERTE.test(l); }
    else if (out.length && /^\s+\S/.test(l)) {
      const a = out[out.length - 1];
      if (/Fini quand/.test(l)) { a.fini = a.fini || FINI.test(l); attente = FIN_OUVERTE.test(l); } else if (attente) { a.fini = true; attente = false; }
      a.texte += `\n${l}`; if (DATE.test(l)) a.date = true;
    } else if (!/^\s*$/.test(l)) attente = false;
  }
  return out;
}
/** actions ✅ dont le texte (masqué) a changé après avoir été cochées, d'après l'historique git du fichier ;
 * null si pas d'historique ou si une version est illisible (non mesuré, jamais « 0 » par défaut).
 * reprises : changements écrits (numéro, date, raison), un seul changement accepté par ligne, puis le texte est gelé de nouveau
 * @param {(a: string[]) => string} [git] @param {{ n: number | string, date: string, raison: string }[]} [reprises] */
export function rouvertes(git = (/** @type {string[]} */ a) => execFileSync('git', a, { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }), reprises = CONFIG().reprises || []) {
  const permis = reprises.filter((r) => /^\d\d\/\d\d\/\d{4}$/.test(r.date || '') && String(r.raison || '').trim().length >= 20).map((r) => String(r.n));
  let shas;
  try { shas = git(['log', '--format=%H', '--reverse', '--', FEUILLE]).split('\n').filter(Boolean); } catch { return null; }
  if (!shas.length) return null;
  const gel = new Map(), res = new Set();
  for (const s of shas) {
    let t; try { t = git(['show', `${s}:${FEUILLE}`]); } catch { return null; }
    // textes comparés après masquage : un changement du masquage ne « rouvre » pas une action
    const vus = new Map(actions(masquerMontants(t)).map((a) => [a.n, a]));
    for (const [n, txt] of gel) if (!vus.has(n) || vus.get(n).texte !== txt) {
      const i = vus.has(n) ? permis.indexOf(String(n)) : -1;
      if (i < 0) res.add(n); else { permis.splice(i, 1); gel.delete(n); }
    }
    for (const a of vus.values()) if (a.etat === '✅' && !gel.has(a.n)) gel.set(a.n, a.texte);
  }
  return [...res].sort((a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true }));
}
/** lignes numérotées sans état reconnu (✅ 🔶 🔁 ⬜ ❌) @param {string} t */
export function sansEtat(t) { return String(t).split('\n').filter((l) => /^\d+(?: [a-z]+)?\. /.test(l) && !ETAT.test(l)).map((l) => l.slice(0, 40)); }
/** numéros d'action présents plusieurs fois @param {{ n: number | string }[]} as */
export function doublons(as) { const vu = new Set(), d = new Set(); for (const a of as) (vu.has(a.n) ? d : vu).add(a.n); return [...d]; }
/** fiches de lot : toutes « pro », 0 grave */
export function fiches(dir = path.join(RACINE, 'docs/lots')) {
  const fs_ = fs.readdirSync(dir).filter((f) => /^LOT-[A-Za-z0-9-]+\.json$/.test(f));
  const mauvaises = fs_.filter((f) => { const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); return j.verdict !== 'pro' || j.graves !== 0; });
  return { n: fs_.length, mauvaises };
}
const lireConfig = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(path.join(RACINE, 'config', f), 'utf8'));
const lireRapport = (/** @type {string} */ r) => { if (!r || r.includes('..') || path.isAbsolute(r)) return ''; try { return fs.readFileSync(path.join(RACINE, r), 'utf8'); } catch { return ''; } };
/** rapport du dépôt commençant par « Verdict : pro » avec la ligne « Choix <id> : pro (expert-comptable, <relecteur>) » */
const rapportPro = (/** @type {any} */ c, lire = lireRapport) => {
  const t = lire(String(c.rapport || '')), esc = (/** @type {string} */ x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return /^Verdict : pro\b/.test(t) && new RegExp(`^Choix ${esc(c.id)} : pro \\(expert-comptable, ${esc(String(c.relecteur))}\\)`, 'm').test(t);
};
/** journal des choix comptables : sans source officielle, sans verdict « pro » d'un relecteur nommé */
export function decisionsCompta(j = lireConfig('decisions-compta.json'), lire = lireRapport) {
  const choix = j.choix || [];
  return { choix, sansSource: choix.filter((c) => !sourceOfficielle(c.source)).map((c) => c.id), sansVerdict: choix.filter((c) => c.verdict !== 'pro' || !String(c.relecteur || '').trim() || !String(c.auteur || '').trim() || c.relecteur === c.auteur || !rapportPro(c, lire)).map((c) => c.id) };
}
/** métrique 8 (lot 51e) : règles de classement testées (tests/regles-classement.json, tests/regles-choix.json › entites) et choix comptables testés, en partie
 * (sauf « entiere » : true sans manque connu) ou sans test ; les deux tableaux sont tenus à jour par leurs tests bloquants ; ligne absente ou mal écrite = sans test
 * @param {any} [journal] @param {any} [tableau] @param {any} [classement] */
export function reglesTestees(journal = lireConfig('decisions-compta.json'), tableau = lireTableau('regles-choix.json'), classement = lireTableau('regles-classement.json')) {
  const liste = (/** @type {any} */ x) => (Array.isArray(x) ? x : []), lignes = liste(tableau && tableau.choix), choix = liste(journal && journal.choix), nb = liste(classement && classement.regles).length + liste(tableau && tableau.entites).length;
  // choix découpé en parties (lot 51h-journal) : une partie mal écrite ou aucun essai = sans test ; une partie sans code = en partie
  const partieOk = (/** @type {any} */ p) => !!p && !!p.phrase && !!((p.titre && p.panne) || p.sans_code || p.hors_regle);
  const etat = (/** @type {any} */ c) => {
    const l = lignes.find((/** @type {any} */ x) => x && x.id === c.id);
    if (!l) return 'sans';
    if (l.parties !== undefined) return !liste(l.parties).some((p) => p && p.titre && p.panne) || !l.parties.every(partieOk) ? 'sans' : l.parties.some((/** @type {any} */ p) => p.sans_code) ? 'partie' : 'teste';
    return !l.titre || !Array.isArray(l.non_couvert) ? 'sans' : l.entiere === true && !l.non_couvert.length ? 'teste' : 'partie';
  };
  const sans = choix.filter((c) => etat(c) === 'sans').map((c) => c.id), partie = choix.filter((c) => etat(c) === 'partie').length;
  return { id: '8', nom: 'Tests 0 échec et chaque règle compta testée', vert: choix.length > 0 && nb > 0 && !sans.length && !partie, valeur: `${nb} règles de classement testées ; choix comptables : ${choix.length - sans.length - partie} testés, ${partie} en partie, ${sans.length} sans test${sans.length ? ` (${sans.join(', ')})` : ''} ; hors config/decisions-ecarts.json`, source: 'recette + tests/regles-classement.json et tests/regles-choix.json' };
}
/** tableau règle ↔ test ; null si absent ou illisible @param {string} f */
function lireTableau(f) { try { return JSON.parse(fs.readFileSync(path.join(RACINE, 'tests', f), 'utf8')); } catch { return null; } }
/** questions comptables posées à l’utilisateur depuis la date du journal */
export function questionsUtilisateur(j = lireConfig('questions-utilisateur.json')) {
  // journal abîmé (date ou liste absente) : compté comme une question, jamais vert par défaut
  if (!/^\d{4}-\d\d-\d\d$/.test(j.depuis || '') || !Array.isArray(j.questions)) return { depuis: j.depuis, comptables: ['journal illisible'] };
  // une ligne sans date lisible compte comme une question
  return { depuis: j.depuis, comptables: j.questions.filter((q) => q.comptable !== false && (!/^\d{4}-\d\d-\d\d$/.test(q.date || '') || q.date >= j.depuis)).map((q) => `${q.date} ${q.sujet}`) };
}
/**
 * Métrique 17 (lot « robot incrémental », 21/12/2026) : plus long passage réussi des 24 h avant le dernier, pour chaque robot, ≤ son plafond écrit dans
 * config/tableau-pro.json › plafondsRobots. Un robot non mesuré (pas de jeton, API en erreur, aucun passage réussi) rend la
 * métrique rouge avec sa raison : jamais un faux vert.
 * @param {{ workflow: string, nom: string, minutes: number }[]} plafonds @param {Map<string, { minutes: number, run: number } | { erreur: string }> | null} durees
 */
export function metrique17(plafonds, durees) {
  const base = { id: '17', nom: 'Plus long passage réussi de chaque robot, 24 h avant le dernier, ≤ son plafond', source: 'API GitHub actions/runs + config/tableau-pro.json › plafondsRobots' };
  if (!Array.isArray(plafonds) || !plafonds.length) return { ...base, vert: false, valeur: 'non mesurée (aucun plafond écrit)' };
  if (!durees) return { ...base, vert: false, valeur: `non mesurée (GH_TOKEN absent) ; plafonds : ${plafonds.map((p) => `${p.nom} ≤ ${p.minutes} min`).join(', ')}` };
  const parts = plafonds.map((p) => {
    const d = durees.get(p.workflow);
    if (!d || 'erreur' in d) return { ok: false, t: `${p.nom} non mesurée (${d && 'erreur' in d ? d.erreur : 'aucune mesure'})` };
    return { ok: d.minutes <= p.minutes, t: `${p.nom} ${d.minutes} min / ${p.minutes} (run ${d.run})` };
  });
  return { ...base, vert: parts.every((x) => x.ok), valeur: parts.map((x) => x.t).join(' ; ') };
}
const JOUR = 86400000;
/** durée (minutes, arrondie au-dessus) des tâches exécutées, du début de la première à la fin de la dernière ; null = vraie tâche sautée
 * @param {any} j réponse « jobs » de l'API @param {string} tache @param {number} run */
function minutesDesTaches(j, tache, run) {
  const non = new Error(`durée non lue (run ${run})`), l = j && j.jobs;
  if (!Array.isArray(l) || !l.length || l.length !== j.total_count) throw non;
  const vraie = l.find((x) => x.name === tache);
  if (!vraie) throw new Error(`tâche « ${tache} » absente (run ${run})`);
  if (vraie.conclusion === 'skipped') return null;
  const heures = l.filter((x) => x.conclusion !== 'skipped').map((x) => [Date.parse(x.started_at), Date.parse(x.completed_at)]);
  if (heures.some(([d, f]) => !(f >= d))) throw non;
  return Math.ceil((Math.max(...heures.map((h) => h[1])) - Math.min(...heures.map((h) => h[0]))) / 60000);
}
/**
 * Durée de chaque robot sur main, lue par l'API GitHub : le plus LONG des passages réussis des 24 h avant le dernier (lot 50c : un
 * passage court du matin ne cache plus une nuit longue). Dernier passage échoué, ou une seule lecture manquante = erreur dite.
 * La durée vient des tâches : `updated_at` change après coup, et l'attente en file n'est pas du travail du robot.
 * @param {{ workflow: string, tache: string }[]} plafonds @param {{ token: string, depot: string, fetch?: typeof fetch }} o
 */
export async function dureesRobots(plafonds, { token, depot, fetch: f = fetch }) {
  /** @type {Map<string, { minutes: number, run: number } | { erreur: string }>} */ const out = new Map();
  const lire = async (/** @type {string} */ chemin) => {
    let r; try { r = await f(`https://api.github.com/repos/${depot}/actions/${chemin}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'tableau-pro' } }); } catch { throw new Error('API GitHub injoignable'); }
    if (!r.ok) throw new Error(`API GitHub ${r.status}`);
    try { return await r.json(); } catch { throw new Error('API GitHub illisible'); }
  };
  for (const p of plafonds) {
    try {
      const liste = `workflows/${encodeURIComponent(p.workflow)}/runs?status=completed&branch=main&per_page=100`;
      const dernier = ((await lire(liste)).workflow_runs || []).find((/** @type {any} */ x) => !['cancelled', 'skipped'].includes(x.conclusion));
      if (!dernier) throw new Error('aucun passage réussi');
      if (dernier.conclusion !== 'success') throw new Error(`dernier passage terminé en « ${String(dernier.conclusion).replace(/[^a-z_]/g, '')} » (run ${Number(dernier.id)})`);
      const fin = Date.parse(dernier.created_at), iso = (/** @type {number} */ t) => new Date(t).toISOString().replace('.000Z', 'Z');
      if (!Number.isFinite(fin)) throw new Error(`durée non lue (run ${Number(dernier.id)})`);
      /** @type {Map<number, any>} */ const vus = new Map();
      for (let page = 1, total = 1; vus.size < total; page++) {
        const x = await lire(`${liste}&created=${iso(fin - JOUR)}..${iso(fin)}&page=${page}`);
        const avant = vus.size;
        for (const w of Array.isArray(x.workflow_runs) ? x.workflow_runs : []) vus.set(Number(w.id), w);
        // page qui n'apporte aucun passage nouveau, ou total absent : la fenêtre n'est pas lue en entier
        if (vus.size === avant || !(x.total_count > 0)) throw new Error('liste des passages incomplète');
        total = x.total_count;
      }
      const reussis = [...vus.values()].filter((x) => x.conclusion === 'success').map((x) => Number(x.id));
      /** @type {{ minutes: number, run: number } | null} */ let long = null;
      for (let i = 0; i < reussis.length; i += 10) {
        const lot = await Promise.all(reussis.slice(i, i + 10).map(async (run) => ({ run, minutes: minutesDesTaches(await lire(`runs/${run}/jobs?per_page=100`), p.tache, run) })));
        for (const { run, minutes } of lot) if (minutes !== null && (!long || minutes > long.minutes)) long = { minutes, run };
      }
      if (!long) throw new Error(`aucun passage avec sa tâche « ${p.tache} » en 24 h`);
      out.set(p.workflow, long);
    } catch (e) { out.set(p.workflow, { erreur: /** @type {Error} */ (e).message }); }
  }
  return out;
}
const NUIT = 'docs/tableau-nuit.json';
/** copie rangée dans le dépôt : { relu_le, mesure } ; null si absente ou illisible */
function lireCopieNuit() { try { return JSON.parse(fs.readFileSync(path.join(RACINE, NUIT), 'utf8')); } catch { return null; } }
/**
 * Métriques 10 à 14 (action 69) : mesurées chaque nuit par scripts/tableau-nuit.mjs (robot « Sauvegarde de la base », résumé du passage) ;
 * ici, leur dernière copie. Âge jugé au jour de la relecture, écrit dans la copie : ce tableau ne change pas tout seul avec la date.
 * @param {any} copie
 */
export function metriquesNuit(copie) {
  const relu = Date.parse(String(copie && copie.relu_le)), ok = !!copie && !Number.isNaN(relu) && sortieSure(copie.mesure), le = ok ? Date.parse(copie.mesure.le) : 0;
  const vieux = ok && !(relu - le <= 2 * 864e5);
  return Object.entries(NOMS).map(([id, { nom, source }], i) => {
    const m = ok ? copie.mesure.metriques[i] : null;
    return { id, nom, vert: !!m && m.vert && !vieux, valeur: m ? `${m.valeur} (mesuré le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris' }).format(new Date(le))}${vieux ? ', plus de 2 jours à la relecture' : ''})` : 'mesure de la nuit non lue : voir le résumé du dernier passage du robot « Sauvegarde de la base »', source };
  });
}
/** dernière annotation « tableau-nuit » du robot, null si aucune n'est lisible @param {(chemin: string) => Promise<any>} lire */
export async function lireNuitGithub(lire) {
  try {
    for (const r of (await lire('/actions/workflows/sauvegarde.yml/runs?status=completed&branch=main&per_page=5')).workflow_runs || []) {
      for (const j of (await lire(`/actions/runs/${r.id}/jobs`)).jobs || []) {
        const a = (await lire(`/check-runs/${j.id}/annotations`)).find((/** @type {any} */ x) => x.title === 'tableau-nuit');
        if (a) { const m = JSON.parse(a.message); return sortieSure(m) ? m : null; }
      }
    }
  } catch { /* accès refusé ou réponse illisible : non lue */ }
  return null;
}
/** dépôt « propriétaire/nom » : GITHUB_REPOSITORY, sinon l'adresse du dépôt git ; null si illisible */
function depotGit() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try { const u = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); return (/github\.com[/:]([^/]+\/[^/.\s]+)/.exec(u) || [])[1] || null; } catch { return null; }
}
/** les 17 métriques ; durees = mesures de la métrique 17 (null : non mesurée) ; nuit = copie de la mesure de la nuit @param {{ durees?: Map<string, any> | null, nuit?: any }} [o] @returns {{ id: string, nom: string, vert: boolean, valeur: string, source: string }[]} */
export function metriques({ durees = null, nuit = lireCopieNuit() } = {}) {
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
    reglesTestees(),
    { id: '9', nom: 'Aucune mise en ligne sans « pro »', vert: f.n > 0 && !f.mauvaises.length, valeur: `${f.n} fiches de lot, ${f.mauvaises.length} sans « pro »`, source: 'docs/lots/*.json + scripts/controle-lot.mjs (recette)' },
    ...metriquesNuit(nuit),
    { id: '15', nom: 'Chaque choix comptable : règle, source officielle et verdict « pro » d’un expert-comptable indépendant', vert: dc.choix.length > 0 && !dc.sansSource.length && !dc.sansVerdict.length, valeur: `${dc.choix.length} choix ; sans source : ${dc.sansSource.length}${dc.sansSource.length ? ` (${dc.sansSource.join(', ')})` : ''} ; sans verdict « pro » : ${dc.sansVerdict.length}`, source: 'config/decisions-compta.json' },
    { id: '16', nom: '0 question comptable posée à l’utilisateur', vert: qf.comptables.length === 0, valeur: `${qf.comptables.length} depuis le ${qf.depuis}${qf.comptables.length ? ` (${qf.comptables.join(' ; ')})` : ''}`, source: 'config/questions-utilisateur.json' },
    metrique17(CONFIG().plafondsRobots, durees)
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
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '', depot = depotGit();
  const durees = token && depot ? await dureesRobots(CONFIG().plafondsRobots || [], { token, depot }) : null;
  // mesure de la nuit relue avec « gh » (compte de la session) ; non lue = la copie d'avant reste, avec sa date
  const mesure = depot ? await lireNuitGithub(async (c) => JSON.parse(execFileSync('gh', ['api', `repos/${depot}${c}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))) : null;
  if (mesure) fs.writeFileSync(path.join(RACINE, NUIT), `${JSON.stringify({ relu_le: new Date().toISOString(), mesure }, null, 1)}\n`);
  else { console.error('mesure de la nuit non relue'); const c = lireCopieNuit(); if (c) fs.writeFileSync(path.join(RACINE, NUIT), `${JSON.stringify({ ...c, relu_le: new Date().toISOString() }, null, 1)}\n`); }
  const t = tableau(metriques({ durees }), RAISONS());
  fs.writeFileSync(path.join(RACINE, 'docs/TABLEAU-PRO.md'), t);
  console.log(t);
}
